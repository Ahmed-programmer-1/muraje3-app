
// =====================================================
//  SCHEDULES PER LEVEL
// =====================================================
const D = 24*60*60*1000, H = 60*60*1000;
const SCHEDULES = {
  // سهل: ساعة ← يوم ← أسبوع ← شهر  (4 مراجعات)
  easy: [
    H,        // stage 0: 1 hour
    D,        // stage 1: 1 day
    7*D,      // stage 2: 1 week
    30*D,     // stage 3: 1 month
    // stage 4 = DONE
  ],
  // متوسط: ساعة ← يوم ← 3 أيام ← أسبوع ← أسبوعان ← شهر  (6 مراجعات)
  medium: [
    H,        // stage 0: 1 hour
    D,        // stage 1: 1 day
    3*D,      // stage 2: 3 days
    7*D,      // stage 3: 1 week
    14*D,     // stage 4: 2 weeks
    30*D,     // stage 5: 1 month
    // stage 6 = DONE
  ],
  // صعب: ساعة ← يوم ← يومان ← 5 أيام ← أسبوع ← 10 أيام ← شهر  (7 مراجعات)
  hard: [
    H,        // stage 0: 1 hour
    D,        // stage 1: 1 day
    2*D,      // stage 2: 2 days
    5*D,      // stage 3: 5 days
    7*D,      // stage 4: 1 week
    10*D,     // stage 5: 10 days
    30*D,     // stage 6: 1 month
    // stage 7 = DONE
  ]
};

function getDoneStage(level) {
  return SCHEDULES[level || 'medium'].length;
}

function getNextMs(stage, level) {
  const sched = SCHEDULES[level || 'medium'];
  if (stage >= sched.length) return null;
  return sched[stage];
}

const STAGE_LABELS = {
  easy:   ['بعد ساعة','بعد يوم','بعد أسبوع','بعد شهر'],
  medium: ['بعد ساعة','بعد يوم','بعد 3 أيام','بعد أسبوع','بعد أسبوعين','بعد شهر'],
  hard:   ['بعد ساعة','بعد يوم','بعد يومين','بعد 5 أيام','بعد أسبوع','بعد 10 أيام','بعد شهر'],
};

function getStageBadge(g) {
  const level = g.level || 'medium';
  const done = getDoneStage(level);
  if (g.stage >= done) return { label:'✅ مكتملة', cls:'stage-done' };
  const labels = STAGE_LABELS[level];
  const lbl = labels[g.stage] || `المرحلة ${g.stage+1}`;
  const cls = g.stage === 0 ? 'stage-0' : (g.stage <= 2 ? 'stage-daily' : 'stage-spread');
  return { label:`${lbl} · (${g.stage+1}/${done})`, cls };
}

function getStageReviewLabel(g) {
  const level = g.level || 'medium';
  const done = getDoneStage(level);
  if (g.stage >= done) return 'مكتملة';
  const labels = STAGE_LABELS[level];
  return labels[g.stage] || `المراجعة ${g.stage+1}`;
}

// =====================================================
//  DATA
// =====================================================
let currentScope = 'main'; // 'main' or 'folder:<id>'
function scopeKey(base) {
  return currentScope === 'main' ? base : (base + '__' + currentScope.replace(':','_'));
}

function loadData() {
  try { return JSON.parse(localStorage.getItem(scopeKey('murajea_v3')) || '[]'); }
  catch(e) { return []; }
}
function saveData(groups) { localStorage.setItem(scopeKey('murajea_v3'), JSON.stringify(groups)); }

// ترحيل لمرة واحدة: الموقع رجع لفكرته الأساسية (حفظ الكلمات بس)، فبنمسح أي بيانات جمل قديمة
// كانت اتحفظت من ميزة "جلب جملة تلقائيًا" اللي اتشالت بالكامل من الموقع
(function migrateRemoveExampleSentences() {
  try {
    const flag = 'murajea_examples_removed_migration_v1';
    if (localStorage.getItem(flag)) return;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || key.indexOf('murajea_v3') !== 0) continue;
      try {
        const groups = JSON.parse(localStorage.getItem(key) || '[]');
        let changed = false;
        groups.forEach(g => {
          if (g.noExamples !== undefined) { delete g.noExamples; changed = true; }
          (g.words||[]).forEach(w => {
            if (w.example !== undefined || w.exampleSource !== undefined || w.exampleChecked !== undefined || w.exampleAttemptVersion !== undefined) {
              delete w.example;
              delete w.exampleSource;
              delete w.exampleChecked;
              delete w.exampleAttemptVersion;
              changed = true;
            }
          });
        });
        if (changed) localStorage.setItem(key, JSON.stringify(groups));
      } catch(e) {}
    }
    localStorage.setItem(flag, '1');
  } catch(e) {}
})();

function loadStarred() {
  try { return JSON.parse(localStorage.getItem(scopeKey('murajea_starred')) || '[]'); }
  catch(e) { return []; }
}
function saveStarred(arr) { localStorage.setItem(scopeKey('murajea_starred'), JSON.stringify(arr)); }

let currentReviewGroupId = null;
let isFreeReview = false;
let selectedLevel = 'medium';
let editSelectedLevel = 'medium';

// play-all state
let playAllWords = [];
let playAllIdx = 0;
let playAllActive = false;
let playAllPaused = false;
let dictPlayAllWords = [];
let dictPlayAllIdx = 0;
let dictPlayActive = false;

// =====================================================
//  LEVEL SELECTOR (ADD)
// =====================================================
function selectLevel(lv) {
  selectedLevel = lv;
  ['easy','medium','hard'].forEach(l => {
    const el = document.getElementById('lvl-' + l);
    el.className = 'level-btn' + (l === lv ? ` selected-${l}` : '');
  });
}
selectLevel('medium');

function selectEditLevel(lv) {
  editSelectedLevel = lv;
  ['easy','medium','hard'].forEach(l => {
    const el = document.getElementById('edit-lvl-' + l);
    if (el) el.className = 'level-btn' + (l === lv ? ` selected-${l}` : '');
  });
}

// =====================================================
//  SCHEDULE INFO TABS
// =====================================================
function showSched(lv, btn) {
  document.querySelectorAll('.sched-content').forEach(e => e.classList.remove('show'));
  document.getElementById('sched-' + lv).classList.add('show');
  document.querySelectorAll('.sched-tab').forEach(b => b.className = 'sched-tab');
  btn.className = `sched-tab active-${lv}`;
}

// =====================================================
//  TABS
// =====================================================
function switchTab(name) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.tab[data-tab]').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  const btn = document.querySelector('.tab[data-tab="' + name + '"]');
  if (btn) btn.classList.add('active');
  if (name === 'groups') renderGroups();
  if (name === 'dict') renderDict();
  if (name === 'starred') renderStarred();
  if (name === 'stats') { renderStats(); renderHeatmapAndStreak(); renderBadges(); }
  if (name === 'weak') renderWeak();
  if (name === 'folders') renderFolders();
  if (name === 'settings') { setAccent(speechAccent); populateVoiceSelect(); renderFolderThemeSettingsCard(); const lb=document.getElementById('last-backup-info'); if(lb){ const t=parseInt(localStorage.getItem('murajea_last_backup')||'0'); lb.textContent = t ? `آخر نسخة احتياطية: ${new Date(t).toLocaleString('ar-EG')}` : 'لسه معملتش نسخة احتياطية.'; } }
  if (name === 'pronounce') { populatePronounceGroupSelect(); }
  if (name === 'passages') { renderPassages(); }
}

// =====================================================
//  COURSES MENU (زرار "الكورسات" في الهيدر)
// =====================================================
// عشان تضيف كورس جديد لما يخلص، غيّر url من null لرابط الصفحة بس — القائمة هتحدّث نفسها أوتوماتيك
// عشان تضيف/تخفي عناصر قائمة "أخرى"، استخدم لوحة الأدمن (قسم "عناصر تبويب أخرى") — بتتحدث في جدول menu_items مباشرة

async function renderCoursesMenu() {
  const wrap = document.getElementById('courses-dropdown');
  if (!wrap) return;
  wrap.innerHTML = '<div class="courses-dropdown-item">جاري التحميل...</div>';

  if (typeof supabaseClient === 'undefined' || !supabaseClient) return;
  const { data, error } = await supabaseClient.from('menu_items').select('*').eq('visible', true).order('sort_order');
  if (error || !data) { wrap.innerHTML = '<div class="courses-dropdown-item">تعذّر التحميل</div>'; return; }

  wrap.innerHTML = data.map(m => {
    const style = m.id === 'agents' ? 'color:var(--gold);font-weight:900;border-bottom:1px solid var(--border);margin-bottom:4px;padding-bottom:10px;' : '';
    if (m.url) {
      return `<a class="courses-dropdown-item" href="${m.url}" style="${style}">${m.icon} ${escapeHtmlSafe(m.label)}<span>◀</span></a>`;
    }
    return `<div class="courses-dropdown-item locked" onclick="alert('🚧 عذرًا، الصفحة قيد التحديث')" style="${style}">${m.icon} ${escapeHtmlSafe(m.label)}<span class="soon-badge">قريبًا</span></div>`;
  }).join('');
}

function escapeHtmlSafe(str) {
  if (str == null) return '';
  return String(str).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
}

function toggleCoursesMenu() {
  const dd = document.getElementById('courses-dropdown');
  if (!dd) return;
  if (dd.children.length === 0) renderCoursesMenu();
  dd.classList.toggle('open');
}

document.addEventListener('click', (e) => {
  const wrap = document.querySelector('.courses-menu-wrap');
  const dd = document.getElementById('courses-dropdown');
  if (wrap && dd && !wrap.contains(e.target)) dd.classList.remove('open');
});

// =====================================================
//  ADD GROUP
// =====================================================
function addGroup() {
  const name = document.getElementById('group-name').value.trim();
  const wordsRaw = document.getElementById('group-words').value.trim();
  if (!name) { alert('اكتب اسم المجموعة!'); return; }
  if (!wordsRaw) { alert('اكتب الكلمات!'); return; }

  const words = wordsRaw.split('\n').map(w => {
    const parts = w.trim().split(',');
    return { word: parts[0].trim(), meaning: parts[1] ? parts[1].trim() : '' };
  }).filter(w => w.word);

  const groups = loadData();
  const newId = Date.now().toString();
  groups.push({
    id: newId,
    name, words, level: selectedLevel,
    createdAt: Date.now(), stage: 0,
    nextReview: Date.now() + getNextMs(0, selectedLevel),
    lastReviewedAt: null,
    reviews: [],
  });
  saveData(groups);
  recordActivity();

  document.getElementById('group-name').value = '';
  document.getElementById('group-words').value = '';
  selectLevel('medium');
  switchTab('groups');
  checkAlerts();
  checkBackupReminder();
  alert(`✅ تم إضافة "${name}" بـ ${words.length} كلمة!\nالمستوى: ${selectedLevel === 'easy' ? 'سهل 🟢' : selectedLevel === 'medium' ? 'متوسط 🟡' : 'صعب 🔴'}`);
}

// =====================================================
//  EDIT GROUP
// =====================================================
function openEdit(id) {
  const groups = loadData();
  const g = groups.find(x => x.id === id);
  if (!g) return;
  document.getElementById('edit-group-id').value = id;
  document.getElementById('edit-group-name').value = g.name;
  document.getElementById('edit-group-words').value = g.words.map(w => w.word + (w.meaning ? ', ' + w.meaning : '')).join('\n');
  editSelectedLevel = g.level || 'medium';
  selectEditLevel(editSelectedLevel);
  document.getElementById('edit-overlay').classList.add('show');
}

function closeEdit() {
  document.getElementById('edit-overlay').classList.remove('show');
}

function saveEdit() {
  const id = document.getElementById('edit-group-id').value;
  const name = document.getElementById('edit-group-name').value.trim();
  const wordsRaw = document.getElementById('edit-group-words').value.trim();
  if (!name || !wordsRaw) { alert('يرجى ملء جميع الحقول'); return; }

  const words = wordsRaw.split('\n').map(w => {
    const parts = w.trim().split(',');
    return { word: parts[0].trim(), meaning: parts[1] ? parts[1].trim() : '' };
  }).filter(w => w.word);

  const groups = loadData();
  const idx = groups.findIndex(g => g.id === id);
  if (idx === -1) return;

  const oldLevel = groups[idx].level || 'medium';
  groups[idx].name = name;
  groups[idx].words = words;

  // if level changed, recalculate stage + nextReview
  if (groups[idx].level !== editSelectedLevel) {
    groups[idx].level = editSelectedLevel;
    groups[idx].stage = 0;
    groups[idx].nextReview = Date.now() + getNextMs(0, editSelectedLevel);
    groups[idx].reviews = [];
  }

  saveData(groups);
  closeEdit();
  renderGroups();
  alert('✅ تم حفظ التعديلات!');
}

// =====================================================
//  RENDER GROUPS
// =====================================================
function renderGroups() {
  const groups = loadData();
  const now = Date.now();
  const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;

  const due = groups.filter(g => g.stage < getDoneStage(g.level||'medium') && g.nextReview <= now);
  const upcoming = groups.filter(g => g.stage < getDoneStage(g.level||'medium') && g.nextReview > now);
  const done = groups.filter(g => g.stage >= getDoneStage(g.level||'medium'));

  const dueSection = document.getElementById('due-section');
  const dueList = document.getElementById('due-list');
  const mainList = document.getElementById('groups-list');

  if (due.length > 0) {
    dueSection.style.display = 'block';
    dueList.innerHTML = due.map(g => groupCardHTML(g, now)).join('');
  } else {
    dueSection.style.display = 'none';
  }

  if (upcoming.length === 0 && done.length === 0 && due.length === 0) {
    mainList.innerHTML = `<div class="empty"><div class="empty-icon">📚</div><h3>لا توجد مجموعات بعد</h3><p>اضغط على "إضافة" لتبدأ التعلم!</p></div>`;
    return;
  }

  let html = '';
  if (upcoming.length > 0) {
    html += `<div style="font-size:.8rem;color:var(--muted);font-weight:700;margin-bottom:10px;margin-top:4px;">⏳ قادمة</div>`;
    html += upcoming.map(g => groupCardHTML(g, now)).join('');
  }
  if (done.length > 0) {
    html += `<div style="font-size:.8rem;color:var(--muted);font-weight:700;margin-bottom:10px;margin-top:20px;">✅ مكتملة</div>`;
    html += done.map(g => groupCardHTML(g, now)).join('');
  }
  mainList.innerHTML = html;
}

function groupCardHTML(g, now) {
  const level = g.level || 'medium';
  const done = getDoneStage(level);
  const isDone = g.stage >= done;
  const isDue = !isDone && g.nextReview <= now;
  const badge = getStageBadge(g);
  const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;

  const levelLabels = { easy:'سهل 🟢', medium:'متوسط 🟡', hard:'صعب 🔴' };
  const levelCls = { easy:'lb-easy', medium:'lb-medium', hard:'lb-hard' };

  let nextReviewHTML = '';
  if (!isDone) {
    const diff = g.nextReview - now;
    if (diff <= 0) {
      const overdueDiff = now - g.nextReview;
      let deadlineWarn = '';
      if (overdueDiff > 0) {
        const remaining = THREE_DAYS - overdueDiff;
        if (remaining <= 0) {
          deadlineWarn = `<div class="deadline-warn">🚨 انتهت المهلة! ستُعاد للمرحلة السابقة</div>`;
        } else if (remaining < THREE_DAYS) {
          deadlineWarn = `<div class="deadline-warn">⏰ تبقى ${formatDuration(remaining)} لتفادي فقدان التقدم</div>`;
        }
      }
      nextReviewHTML = `<div class="next-review overdue">🔴 متأخرة! راجعها الآن</div>${deadlineWarn}`;
    } else {
      nextReviewHTML = `<div class="next-review">🕐 المراجعة القادمة: ${formatDuration(diff)}</div>`;
    }
  }

  const wordsPreview = g.words.slice(0,6).map(w =>
    `<span class="word-chip">${w.word}${w.meaning ? ' · '+w.meaning : ''}</span>`
  ).join('') + (g.words.length > 6 ? `<span class="word-chip" style="color:var(--muted)">+${g.words.length-6}</span>` : '');

  return `<div class="group-card">
    <div class="group-header">
      <div>
        <div class="group-name">${g.name}</div>
        <div class="group-meta">
          <span>${g.words.length} كلمة · ${formatDate(g.createdAt)}</span>
          <span class="level-badge-small ${levelCls[level]}">${levelLabels[level]}</span>
          ${g.fromPassage ? `<span class="level-badge-small" style="background:#0e749022;color:#0e7490;">📄 من قطعة قراءة</span>` : ''}
        </div>
      </div>
      <span class="stage-badge ${badge.cls}">${badge.label}</span>
    </div>
    <div class="words-preview">${wordsPreview}</div>
    ${nextReviewHTML}
    <div class="actions">
      ${!isDone ? `<button class="btn btn-primary btn-sm" onclick="startReview('${g.id}',false)">${isDue?'🚀 راجع الآن':'📅 مراجعة مجدولة'}</button>` : ''}
      <button class="btn btn-free btn-sm" onclick="startReview('${g.id}',true)">💜 مراجعة حرة</button>
      <button class="btn btn-quiz btn-sm" onclick="startQuiz('${g.id}')">🧪 اختبر نفسك</button>
      <button class="btn btn-ghost btn-sm" onclick="openEdit('${g.id}')">✏️ تعديل</button>
      <button class="btn btn-danger btn-sm" onclick="deleteGroup('${g.id}')">🗑️ حذف</button>
    </div>
  </div>`;
}

function deleteGroup(id) {
  const groups = loadData();
  const idx = groups.findIndex(g => g.id === id);
  if (idx === -1) return;
  const removed = groups[idx];
  const scopeAtDelete = currentScope;
  groups.splice(idx, 1);
  saveData(groups);
  renderGroups();
  checkAlerts();
  showToast(`🗑️ تم حذف مجموعة "${removed.name}"`, () => {
    const backupScope = currentScope;
    currentScope = scopeAtDelete;
    const gs = loadData();
    gs.splice(idx, 0, removed);
    saveData(gs);
    currentScope = backupScope;
    renderGroups();
    checkAlerts();
  });
}

// =====================================================
//  REVIEW
// =====================================================
function reviewWordItemHTML(w, i) {
  const starred = loadStarred();
  const key = w.word.toLowerCase().trim() + '_' + (w.meaning || '').toLowerCase().trim();
  const isStarred = starred.some(s => s._key === key);
  const wordEsc = w.word.replace(/'/g,"\\'");
  const meaningEsc = (w.meaning||'').replace(/'/g,"\\'");

  return `<div class="review-word-item" id="rwi-${i}" style="flex-direction:column;align-items:stretch;gap:0;">
    <div style="display:flex;align-items:center;justify-content:space-between;">
      <div style="flex:1;overflow:hidden">
        <div class="review-word">${w.word}</div>
        ${w.meaning ? `<div style="font-size:.8rem;color:var(--muted);direction:rtl;text-align:right">${w.meaning}</div>` : ''}
      </div>
      <button class="star-btn${isStarred?' starred':''}" id="star-${i}" onclick="toggleStarInReview(${i},'${wordEsc}','${meaningEsc}')">⭐</button>
      <button class="play-btn" id="pbtn-${i}" onclick="speak('${wordEsc}',this,${i})">▶️</button>
    </div>
  </div>`;
}

// يحدّث كارت كلمة واحدة في شاشة المراجعة (لو مفتوحة)، من غير ما يعيد رسم الكل
function refreshReviewWordIfOpen(groupId, wordIndex) {
  if (currentReviewGroupId !== groupId) return;
  const el = document.getElementById('rwi-' + wordIndex);
  if (!el) return;
  const groups = loadData();
  const group = groups.find(g => g.id === groupId);
  const w = group?.words[wordIndex];
  if (!w) return;
  el.outerHTML = reviewWordItemHTML(w, wordIndex);
}

function startReview(id, free) {
  const groups = loadData();
  const group = groups.find(g => g.id === id);
  if (!group) return;

  currentReviewGroupId = id;
  isFreeReview = free;
  stopPlayAll();

  document.getElementById('modal-group-name').textContent = '📖 ' + group.name;
  document.getElementById('modal-subtitle').textContent =
    `${free ? 'مراجعة حرة' : getStageReviewLabel(group)} · ${group.words.length} كلمة`;

  document.getElementById('modal-free-note').style.display = free ? 'flex' : 'none';

  const doneBtn = document.getElementById('modal-done-btn');
  doneBtn.style.background = free ? 'linear-gradient(135deg,var(--purple),#a855f7)' : '';
  doneBtn.textContent = free ? '✅ انتهيت (مراجعة حرة)' : '🎉 انتهيت من المراجعة!';

  document.getElementById('modal-words').innerHTML = group.words.map((w, i) => reviewWordItemHTML(w, i)).join('');

  // init play-all state
  playAllWords = group.words.map(w => w.word);
  playAllIdx = 0;
  playAllActive = false;
  document.getElementById('play-all-btn').textContent = '🔊 استماع للكل';
  document.getElementById('play-all-btn').classList.remove('playing');
  document.getElementById('play-all-progress').textContent = '';
  document.getElementById('stop-all-btn').style.display = 'none';

  document.getElementById('modal-overlay').classList.add('show');
}

// ---- SPEAK individual ----
function speak(word, btn, idx) {
  if (!playAllActive) stopPlayAll();
  doSpeak(word, () => {
    if (btn) btn.classList.remove('playing');
    if (idx !== undefined) document.getElementById('rwi-'+idx)?.classList.remove('currently-playing');
  });
  document.querySelectorAll('.play-btn').forEach(b => b.classList.remove('playing'));
  document.querySelectorAll('.review-word-item').forEach(b => b.classList.remove('currently-playing'));
  if (btn) btn.classList.add('playing');
  if (idx !== undefined) document.getElementById('rwi-'+idx)?.classList.add('currently-playing');
}

// Core speak: fast, no lag
function doSpeak(word, onEnd) {
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(word);
  u.lang = (typeof speechAccent !== 'undefined' && speechAccent) ? speechAccent : 'en-US';
  const _voiceURI = localStorage.getItem('murajea_voice_uri');
  if (_voiceURI) {
    const _v = window.speechSynthesis.getVoices().find(vv => vv.voiceURI === _voiceURI);
    if (_v) u.voice = _v;
  }
  u.rate = 1.1;
  u.pitch = 1.0;
  u.volume = 1;
  if (onEnd) u.onend = onEnd;
  if (onEnd) u.onerror = onEnd;
  // Chrome bug fix: keep synthesis alive
  window.speechSynthesis.speak(u);
}

// ---- PLAY ALL in modal ----
function togglePlayAll() {
  if (!playAllActive && !playAllPaused) {
    // Fresh start
    playAllActive = true;
    playAllPaused = false;
    playAllIdx = 0;
    _updatePlayAllUI();
    playNextWord();
  } else if (playAllActive && !playAllPaused) {
    // Pause
    playAllActive = false;
    playAllPaused = true;
    window.speechSynthesis.cancel();
    _updatePlayAllUI();
  } else if (playAllPaused) {
    // Resume from where we left off
    playAllActive = true;
    playAllPaused = false;
    _updatePlayAllUI();
    playNextWord();
  }
}

function _updatePlayAllUI() {
  const btn = document.getElementById('play-all-btn');
  const stopBtn = document.getElementById('stop-all-btn');
  const pauseBtn = document.getElementById('pause-all-btn');
  if (!btn) return;
  if (playAllActive) {
    btn.innerHTML = '▶️ جارٍ التشغيل...';
    btn.classList.add('playing');
    if (stopBtn) stopBtn.style.display = 'inline-flex';
    if (pauseBtn) pauseBtn.style.display = 'inline-flex';
  } else if (playAllPaused) {
    btn.innerHTML = '▶️ استئناف';
    btn.classList.remove('playing');
    if (stopBtn) stopBtn.style.display = 'inline-flex';
    if (pauseBtn) { pauseBtn.style.display = 'inline-flex'; pauseBtn.textContent = '⏸ إيقاف مؤقت'; }
  } else {
    btn.innerHTML = '🔊 استماع للكل';
    btn.classList.remove('playing');
    if (stopBtn) stopBtn.style.display = 'none';
    if (pauseBtn) pauseBtn.style.display = 'none';
    document.getElementById('play-all-progress').textContent = '';
  }
}

function playNextWord() {
  if (!playAllActive || playAllIdx >= playAllWords.length) {
    stopPlayAll(); return;
  }
  const i = playAllIdx;
  const word = playAllWords[i];
  const progEl = document.getElementById('play-all-progress');
  if (progEl) progEl.textContent = `${i+1} / ${playAllWords.length} — ${word}`;

  // highlight + auto-scroll
  document.querySelectorAll('.review-word-item').forEach((el,j) => {
    el.classList.toggle('currently-playing', j === i);
  });
  document.querySelectorAll('.play-btn').forEach(b => b.classList.remove('playing'));
  const btn = document.getElementById('pbtn-'+i);
  if (btn) btn.classList.add('playing');

  // Auto-scroll the current item into view inside the scrollable list
  const rwi = document.getElementById('rwi-'+i);
  if (rwi) rwi.scrollIntoView({ behavior:'smooth', block:'nearest' });

  doSpeak(word, () => {
    if (btn) btn.classList.remove('playing');
    document.getElementById('rwi-'+i)?.classList.remove('currently-playing');
    if (playAllActive) {
      playAllIdx++;
      setTimeout(playNextWord, 350); // shorter gap for snappier feel
    }
  });
}

function stopPlayAll() {
  playAllActive = false;
  playAllPaused = false;
  playAllIdx = 0;
  window.speechSynthesis.cancel();
  document.querySelectorAll('.play-btn').forEach(b => b.classList.remove('playing'));
  document.querySelectorAll('.review-word-item').forEach(b => b.classList.remove('currently-playing'));
  _updatePlayAllUI();
}

function closeModal() {
  stopPlayAll();
  document.getElementById('modal-overlay').classList.remove('show');
  currentReviewGroupId = null;
  isFreeReview = false;
}

// ---- STAR in review ----
function toggleStarInReview(idx, word, meaning) {
  const starred = loadStarred();
  const key = word.toLowerCase().trim() + '_' + meaning.toLowerCase().trim();
  const existIdx = starred.findIndex(s => s._key === key);
  const btn = document.getElementById('star-'+idx);
  if (existIdx >= 0) {
    starred.splice(existIdx, 1);
    if (btn) { btn.classList.remove('starred'); btn.title = 'حفظ الكلمة'; }
  } else {
    starred.push({ word, meaning, _key: key, addedAt: Date.now() });
    if (btn) { btn.classList.add('starred'); btn.title = 'إزالة من المحفوظات'; }
  }
  saveStarred(starred);
}

// =====================================================
//  COMPLETE REVIEW + DEADLINE CHECK
// =====================================================
function completeReview() {
  if (!currentReviewGroupId) return;
  const groups = loadData();
  const group = groups.find(g => g.id === currentReviewGroupId);
  if (!group) return;
  recordActivity();

  if (isFreeReview) {
    group.reviews.push({ stage: group.stage, completedAt: Date.now(), free: true });
    saveData(groups);
    closeModal();
    renderGroups();
    showSuccess('💜 مراجعة حرة!', `راجعت "${group.name}" بحرية\nمواعيد التذكير المجدولة لم تتغير ✅`);
    return;
  }

  const level = group.level || 'medium';
  const now = Date.now();
  const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;

  // Deadline check: if overdue > 3 days → reset to previous stage
  if (group.nextReview && (now - group.nextReview) > THREE_DAYS && group.stage > 0) {
    group.stage = Math.max(0, group.stage - 1);
    group.reviews.push({ stage: group.stage, completedAt: now, penalized: true });
    group.nextReview = now + (getNextMs(group.stage, level) || 0);
    group.lastReviewedAt = now;
    saveData(groups);
    closeModal();
    renderGroups();
    showSuccess('⚠️ تأخرت كثيراً!', `عُدت للمرحلة السابقة بسبب تأخر المراجعة أكثر من 3 أيام.\nاحرص على المراجعة في الوقت المحدد!`);
    return;
  }

  group.reviews.push({ stage: group.stage, completedAt: now });
  group.stage += 1;
  group.lastReviewedAt = now;

  const done = getDoneStage(level);
  const isDone = group.stage >= done;
  if (!isDone) {
    const nextMs = getNextMs(group.stage, level);
    if (nextMs) group.nextReview = now + nextMs;
  }

  saveData(groups);
  closeModal();
  renderGroups();
  checkAlerts();

  let nextHint = '';
  if (!isDone) {
    const nextMs = getNextMs(group.stage, level);
    nextHint = nextMs ? `\nالمراجعة القادمة بعد ${formatDuration(nextMs)} 🚀` : '';
  }
  const msg = isDone
    ? `🏆 أتممت جميع مراجعات "${group.name}"!\nهذه الكلمات أصبحت في ذاكرتك! 💪`
    : `رائع! أتممت ${getStageReviewLabel(group)}${nextHint}`;

  showSuccess(isDone ? '🏆 ممتاز جداً!' : '🌟 أحسنت!', msg);
}

// =====================================================
//  DICTIONARY
// =====================================================
let dictFilter = 'all';

function renderDict() {
  const groups = loadData();
  const search = (document.getElementById('dict-search')?.value || '').toLowerCase().trim();
  const starred = loadStarred();

  const filtersEl = document.getElementById('dict-filters');
  filtersEl.innerHTML = `<button class="dict-filter-btn ${dictFilter==='all'?'active':''}" onclick="setDictFilter('all')">الكل</button>` +
    groups.map(g => `<button class="dict-filter-btn ${dictFilter===g.id?'active':''}" onclick="setDictFilter('${g.id}')">${g.name}</button>`).join('');

  // Collect words
  let allWords = [];
  groups.forEach(g => {
    if (dictFilter !== 'all' && dictFilter !== g.id) return;
    g.words.forEach((w,i) => allWords.push({ ...w, groupName: g.name, groupId: g.id, wordIndex: i }));
  });

  // Deduplicate: same word + same meaning → keep one
  const seen = new Map();
  allWords = allWords.filter(w => {
    const key = w.word.toLowerCase().trim() + '|||' + (w.meaning || '').toLowerCase().trim();
    if (seen.has(key)) return false;
    seen.set(key, true);
    return true;
  });

  if (search) {
    allWords = allWords.filter(w =>
      w.word.toLowerCase().includes(search) || (w.meaning||'').toLowerCase().includes(search)
    );
  }

  allWords.sort((a,b) => a.word.localeCompare(b.word));

  document.getElementById('dict-count').textContent = `${allWords.length} كلمة${search?' (نتائج البحث)':''}`;

  if (allWords.length === 0) {
    document.getElementById('dict-grid').innerHTML = `<div class="dict-empty" style="grid-column:1/-1;">${groups.length===0?'📚 لا توجد كلمات بعد':'🔍 لا توجد نتائج'}</div>`;
    dictPlayAllWords = [];
    return;
  }

  dictPlayAllWords = allWords.map(w => w.word);

  document.getElementById('dict-grid').innerHTML = allWords.map(w => {
    const key = w.word.toLowerCase().trim() + '_' + (w.meaning||'').toLowerCase().trim();
    const isSt = starred.some(s => s._key === key);
    return `<div class="dict-word-card${isSt?' starred-word':''}">
      <div style="overflow:hidden;flex:1">
        <div class="dict-word-text">${w.word}</div>
        ${w.meaning ? `<div class="dict-word-meaning">${w.meaning}</div>` : ''}
        <div class="dict-group-label">${w.groupName}</div>
      </div>
      <div class="dict-btns">
        <button class="dict-star${isSt?' starred':''}" onclick="toggleStarDict('${w.word.replace(/'/g,"\\'")}','${(w.meaning||'').replace(/'/g,"\\'")}',this)" title="${isSt?'إزالة':'حفظ الكلمة'}">⭐</button>
        <button class="dict-play" onclick="openWordDetail('${w.groupId}',${w.wordIndex})" title="جملة مثال وملاحظتي">📝</button>
        <button class="dict-play" onclick="speakWord('${w.word.replace(/'/g,"\\'")}',this)" title="استمع">▶️</button>
      </div>
    </div>`;
  }).join('');
}

function setDictFilter(id) { dictFilter = id; renderDict(); }

function toggleStarDict(word, meaning, btn) {
  const starred = loadStarred();
  const key = word.toLowerCase().trim() + '_' + meaning.toLowerCase().trim();
  const idx = starred.findIndex(s => s._key === key);
  if (idx >= 0) {
    starred.splice(idx, 1);
    btn.classList.remove('starred');
    btn.closest('.dict-word-card').classList.remove('starred-word');
  } else {
    starred.push({ word, meaning, _key: key, addedAt: Date.now() });
    btn.classList.add('starred');
    btn.closest('.dict-word-card').classList.add('starred-word');
  }
  saveStarred(starred);
}

function speakWord(word, btn) {
  if (btn) {
    document.querySelectorAll('.dict-play').forEach(b => b.style.background='');
    btn.style.background = 'var(--accent)';
  }
  doSpeak(word, () => { if(btn) btn.style.background = ''; });
}

// Dict play all — play / pause / resume / full stop
let dictPlayPaused = false;
function dictPlayAll() {
  if (!dictPlayActive && !dictPlayPaused) {
    if (!dictPlayAllWords.length) return;
    dictPlayActive = true;
    dictPlayPaused = false;
    dictPlayAllIdx = 0;
    _updateDictPlayUI();
    dictPlayNext();
  } else if (dictPlayActive && !dictPlayPaused) {
    // pause
    dictPlayActive = false;
    dictPlayPaused = true;
    window.speechSynthesis.cancel();
    _updateDictPlayUI();
  } else if (dictPlayPaused) {
    // resume from where we left off
    dictPlayActive = true;
    dictPlayPaused = false;
    _updateDictPlayUI();
    dictPlayNext();
  }
}
function dictStopPlayAll() {
  dictPlayActive = false;
  dictPlayPaused = false;
  dictPlayAllIdx = 0;
  window.speechSynthesis.cancel();
  _updateDictPlayUI();
}
function _updateDictPlayUI() {
  const btn = document.getElementById('dict-play-all-btn');
  const stopBtn = document.getElementById('dict-stop-all-btn');
  if (!btn) return;
  if (dictPlayActive) {
    btn.textContent = '⏸ إيقاف مؤقت';
    if (stopBtn) stopBtn.style.display = 'inline-flex';
  } else if (dictPlayPaused) {
    btn.textContent = '▶️ استئناف';
    if (stopBtn) stopBtn.style.display = 'inline-flex';
  } else {
    btn.textContent = '🔊 استماع للكل';
    const p = document.getElementById('dict-play-progress');
    if (p) p.textContent = '';
    if (stopBtn) stopBtn.style.display = 'none';
  }
}

function dictPlayNext() {
  if (!dictPlayActive || dictPlayAllIdx >= dictPlayAllWords.length) {
    if (dictPlayAllIdx >= dictPlayAllWords.length) dictStopPlayAll();
    return;
  }
  const i = dictPlayAllIdx;
  const word = dictPlayAllWords[i];
  const p = document.getElementById('dict-play-progress');
  if (p) p.textContent = `${i+1}/${dictPlayAllWords.length} — ${word}`;
  doSpeak(word, () => {
    if (dictPlayActive) {
      dictPlayAllIdx++;
      setTimeout(dictPlayNext, 350);
    }
  });
}

// =====================================================
//  STARRED
// =====================================================
function renderStarred() {
  const starred = loadStarred();
  const grid = document.getElementById('starred-grid');
  const quizBtn = document.getElementById('starred-quiz-btn');
  if (quizBtn) quizBtn.style.display = starred.length >= 2 ? 'inline-flex' : 'none';
  if (!starred.length) {
    grid.innerHTML = `<div class="star-empty" style="grid-column:1/-1;text-align:center;padding:40px;color:var(--muted)">
      <div class="star-empty-icon">⭐</div>
      <p>لا توجد كلمات محفوظة بعد<br>اضغط ⭐ على أي كلمة لحفظها هنا</p>
    </div>`;
    return;
  }
  grid.innerHTML = starred.map(w => `
    <div class="dict-word-card starred-word">
      <div style="overflow:hidden;flex:1">
        <div class="dict-word-text">${w.word}</div>
        ${w.meaning ? `<div class="dict-word-meaning">${w.meaning}</div>` : ''}
      </div>
      <div class="dict-btns">
        <button class="dict-star starred" onclick="removeFromStarred('${w._key}',this)" title="إزالة">⭐</button>
        <button class="dict-play" onclick="speakWord('${w.word.replace(/'/g,"\\'")}',this)">▶️</button>
      </div>
    </div>`).join('');
}

function removeFromStarred(key, btn) {
  const starred = loadStarred().filter(s => s._key !== key);
  saveStarred(starred);
  renderStarred();
}

function starredPlayAll() {
  const starred = loadStarred();
  if (!starred.length) return;
  let idx = 0;
  const words = starred.map(s => s.word);
  const progress = document.getElementById('starred-play-progress');
  function next() {
    if (idx >= words.length) { progress.textContent=''; return; }
    progress.textContent = `${idx+1}/${words.length} — ${words[idx]}`;
    const u = new SpeechSynthesisUtterance(words[idx]);
    u.lang = 'en-GB'; u.rate = 1.0;
    u.onend = () => { idx++; setTimeout(next, 500); };
    window.speechSynthesis.speak(u);
  }
  window.speechSynthesis.cancel();
  next();
}

// =====================================================
//  SUCCESS
// =====================================================
function showSuccess(title, sub) {
  document.getElementById('success-msg').textContent = title;
  document.getElementById('success-sub').textContent = sub;
  document.getElementById('success-overlay').classList.add('show');
  launchConfetti();
}
function hideSuccess() {
  document.getElementById('success-overlay').classList.remove('show');
  document.getElementById('confetti-container').innerHTML = '';
}
function launchConfetti() {
  const container = document.getElementById('confetti-container');
  container.innerHTML = '';
  const colors = ['#3b82f6','#06b6d4','#10b981','#f59e0b','#ef4444','#8b5cf6','#ec4899'];
  for (let i=0;i<80;i++) {
    const el = document.createElement('div');
    const color = colors[Math.floor(Math.random()*colors.length)];
    const size = Math.random()*10+6;
    el.style.cssText = `position:absolute;left:${Math.random()*100}%;top:-20px;width:${size}px;height:${size}px;background:${color};border-radius:${Math.random()>.5?'50%':'2px'};animation:fall ${Math.random()*2+2}s linear ${Math.random()*2}s forwards;`;
    container.appendChild(el);
  }
  const style = document.createElement('style');
  style.textContent = `@keyframes fall{to{top:110vh;transform:rotate(720deg) translateX(${Math.random()*200-100}px);}}`;
  container.appendChild(style);
}

// =====================================================
//  THEME (نهاري / ليلي)
// =====================================================
function applyTheme(theme) {
  document.body.classList.toggle('light-mode', theme === 'light');
  const btn = document.getElementById('theme-toggle-btn');
  if (btn) btn.textContent = theme === 'light' ? '🌙 وضع ليلي' : '☀️ وضع نهاري';
  localStorage.setItem('murajea_theme', theme);
}
function toggleTheme() {
  const current = localStorage.getItem('murajea_theme') || 'dark';
  applyTheme(current === 'light' ? 'dark' : 'light');
}

// إخفاء/إظهار كل رسائل وتنبيهات الأعلى (اختبار شامل، نقاط ضعف، نسخة احتياطية، مواعيد نهائية، مراجعات مستحقة) دفعة واحدة
function applyTopBannersPref() {
  const hidden = localStorage.getItem('murajea_hide_top_banners') === '1';
  document.body.classList.toggle('hide-top-banners', hidden);
  const btn = document.getElementById('banners-toggle-btn');
  if (btn) btn.textContent = hidden ? '🙉 إظهار الرسائل' : '🙈 إخفاء الرسائل';
}
function toggleTopBanners() {
  const hidden = localStorage.getItem('murajea_hide_top_banners') === '1';
  localStorage.setItem('murajea_hide_top_banners', hidden ? '0' : '1');
  applyTopBannersPref();
}

// =====================================================
//  QUIZ ENGINE — utilities
// =====================================================
function levenshtein(a, b) {
  a = (a||'').toLowerCase(); b = (b||'').toLowerCase();
  const m = a.length, n = b.length;
  const dp = Array.from({length:m+1}, () => new Array(n+1).fill(0));
  for (let i=0;i<=m;i++) dp[i][0] = i;
  for (let j=0;j<=n;j++) dp[0][j] = j;
  for (let i=1;i<=m;i++) {
    for (let j=1;j<=n;j++) {
      if (a[i-1] === b[j-1]) dp[i][j] = dp[i-1][j-1];
      else dp[i][j] = 1 + Math.min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1]);
    }
  }
  return dp[m][n];
}
function shuffleArr(arr) {
  const a = arr.slice();
  for (let i=a.length-1;i>0;i--) { const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
function seededRng(seedStr) {
  let h = 0;
  for (let i=0;i<seedStr.length;i++) { h = (Math.imul(31,h) + seedStr.charCodeAt(i)) | 0; }
  let seed = h >>> 0;
  return function() { seed = (seed*1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}
function seededShuffle(arr, rng) {
  const a = arr.slice();
  for (let i=a.length-1;i>0;i--) { const j = Math.floor(rng()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
function escJs(s) { return (s||'').replace(/\\/g,'\\\\').replace(/'/g,"\\'"); }

// =====================================================
//  QUIZ ENGINE — word stats (for weak-words detection)
// =====================================================
function loadWordStats() { try { return JSON.parse(localStorage.getItem(scopeKey('murajea_word_stats')) || '{}'); } catch(e) { return {}; } }
function saveWordStats(s) { localStorage.setItem(scopeKey('murajea_word_stats'), JSON.stringify(s)); }
function recordWordResult(word, correct, forceClear) {
  const stats = loadWordStats();
  const key = (word||'').toLowerCase().trim();
  if (!key) return;
  if (!stats[key]) stats[key] = { word, attempts:0, correct:0, wrong:0, lastWrongAt:0, streak:0 };
  const s = stats[key];
  s.word = word;
  s.attempts++;
  if (correct) {
    s.correct++;
    s.streak = (s.streak||0) + 1;
    // 3 إجابات صح متتالية = الكلمة اتحفظت، تتشال من نقاط الضعف نهائيًا
    if (s.streak >= 3) { s.wrong = 0; }
    // في اختبار "نقاط الضعف" تحديدًا: إجابة صح واحدة كفاية عشان الكلمة تتشال من الخانة دي نهائيًا
    if (forceClear) { s.wrong = 0; s.streak = Math.max(s.streak, 3); }
  } else {
    s.wrong = (s.wrong||0) + 1;
    s.lastWrongAt = Date.now();
    s.streak = 0; // أي غلطة تصفّر عداد الإتقان — لازم يثبت 3 مرات صح من جديد
  }
  saveWordStats(stats);
}
function loadQuizHistory() { try { return JSON.parse(localStorage.getItem(scopeKey('murajea_quiz_history')) || '[]'); } catch(e) { return []; } }
function saveQuizHistory(h) { localStorage.setItem(scopeKey('murajea_quiz_history'), JSON.stringify(h.slice(-50))); }

// أي كلمة غلطت فيها ولسه ما ثبتتش (3 صح متتالية) بتفضل هنا تلقائيًا — ولو حفظتها (3 صح ورا بعض) بتتشال
function computeWeakWords() {
  const stats = loadWordStats();
  const arr = Object.values(stats).filter(s => (s.wrong||0) >= 1 && (s.streak||0) < 3);
  arr.sort((a,b) => (b.wrong||0) - (a.wrong||0) || (b.attempts||0) - (a.attempts||0));
  return arr;
}
function renderWeak() {
  const grid = document.getElementById('weak-grid');
  const weak = computeWeakWords();
  document.getElementById('weak-count').textContent = weak.length ? `${weak.length} كلمة محتاجة تركيز إضافي` : '';
  const quizBtn = document.getElementById('weak-quiz-btn');
  if (quizBtn) quizBtn.style.display = weak.length >= 1 ? 'inline-flex' : 'none';
  if (!weak.length) {
    grid.innerHTML = `<div class="empty" style="grid-column:1/-1;"><div class="empty-icon">🧠</div><h3>مفيش نقاط ضعف واضحة!</h3><p>حل شوية اختبارات الأول عشان نقدر نكتشف نقاط ضعفك بدقة.</p></div>`;
    return;
  }
  grid.innerHTML = weak.map(s => {
    const acc = Math.round((s.correct/s.attempts)*100);
    const wrong = s.wrong||0;
    const tag = wrong >= 4 ? '🔥🔥 كلمة صعبة جدًا — ركّز عليها أكتر' : wrong >= 2 ? '🔥 محتاجة تركيز أكبر' : '🔴 ضعيفة';
    const borderColor = wrong >= 4 ? '#dc2626' : wrong >= 2 ? '#ef4444' : '#ef444455';
    return `<div class="dict-word-card" style="border-color:${borderColor}">
      <div style="overflow:hidden;flex:1">
        <div class="dict-word-text">${s.word}</div>
        <div class="dict-word-meaning" style="color:var(--red)">${tag} — أخطأت ${wrong} من ${s.attempts} محاولة (دقة ${acc}%)</div>
      </div>
      <button class="dict-play" onclick="speakWord('${escJs(s.word)}',this)">▶️</button>
    </div>`;
  }).join('');
}

// =====================================================
//  QUIZ ENGINE — question building
// =====================================================
function pickDistractorMeanings(words, correctWord, count) {
  const pool = words.filter(w => w.word !== correctWord.word && (w.meaning||'').trim());
  let opts = shuffleArr(pool).slice(0, count).map(w => w.meaning);
  if (opts.length < count) {
    let extra = [];
    loadData().forEach(gr => gr.words.forEach(w => {
      if ((w.meaning||'').trim() && w.meaning !== correctWord.meaning && !opts.includes(w.meaning)) extra.push(w.meaning);
    }));
    extra = shuffleArr(extra);
    while (opts.length < count && extra.length) opts.push(extra.pop());
  }
  return opts;
}
function pickDistractorWords(words, correctWord, count) {
  const pool = words.filter(w => w.word !== correctWord.word);
  let opts = shuffleArr(pool).slice(0, count).map(w => w.word);
  if (opts.length < count) {
    let extra = [];
    loadData().forEach(gr => gr.words.forEach(w => {
      if (w.word !== correctWord.word && !opts.includes(w.word)) extra.push(w.word);
    }));
    extra = shuffleArr(extra);
    while (opts.length < count && extra.length) opts.push(extra.pop());
  }
  return opts;
}
function buildQuizQuestions(words, rng, mode) {
  const n = words.length;
  if (mode === 'typeOnly') {
    const shuffledAll = rng ? seededShuffle(words, rng) : shuffleArr(words);
    return shuffledAll.map(w => ({ type:2, word:w.word, meaning:(w.meaning||'').trim() }));
  }
  const base = Math.floor(n/3), rem = n % 3;
  const c1 = base, c3 = base, c2 = base + rem; // remainder goes to type 2
  const shuffled = rng ? seededShuffle(words, rng) : shuffleArr(words);
  const t1 = shuffled.slice(0, c1);
  const t2 = shuffled.slice(c1, c1+c2);
  const t3 = shuffled.slice(c1+c2, c1+c2+c3);
  const questions = [];
  t1.forEach(w => {
    const meaning = (w.meaning||'').trim() || w.word;
    const distract = pickDistractorMeanings(words, w, 3);
    while (distract.length < 3) distract.push('—');
    const options = shuffleArr([meaning, ...distract]);
    questions.push({ type:1, word:w.word, meaning, options, correct: meaning });
  });
  t2.forEach(w => questions.push({ type:2, word:w.word, meaning:(w.meaning||'').trim() }));
  t3.forEach(w => {
    const meaning = (w.meaning||'').trim() || w.word;
    const distract = pickDistractorWords(words, w, 3);
    while (distract.length < 3) distract.push('—');
    const options = shuffleArr([w.word, ...distract]);
    questions.push({ type:3, word:w.word, meaning, options, correct: w.word });
  });
  return rng ? seededShuffle(questions, rng) : shuffleArr(questions);
}

// =====================================================
//  QUIZ ENGINE — session control
// =====================================================
let quizState = null;

// =====================================================
//  QUIZ PROGRESS PERSISTENCE — resume if interrupted mid-quiz
// =====================================================
function saveQuizProgress() {
  if (!quizState) return;
  try { localStorage.setItem(scopeKey('murajea_quiz_progress'), JSON.stringify(quizState)); } catch(e) {}
}
function loadQuizProgress() {
  try { return JSON.parse(localStorage.getItem(scopeKey('murajea_quiz_progress')) || 'null'); } catch(e) { return null; }
}
function clearQuizProgress() {
  localStorage.removeItem(scopeKey('murajea_quiz_progress'));
}
function restartQuiz() {
  if (!quizState) return;
  if (!confirm('هل تريد بدء الاختبار من جديد؟ سيتم حذف تقدمك الحالي في هذا الاختبار.')) return;
  const wasDaily = quizState.isDaily;
  const wasWeak = quizState.isWeakTest;
  const wasStarred = quizState.isStarredTest;
  const gid = quizState.groupId;
  clearQuizProgress();
  quizState = null;
  if (wasDaily) startDailyTest();
  else if (wasWeak) startWeakQuiz();
  else if (wasStarred) startStarredQuiz();
  else startQuiz(gid);
}

function startQuiz(groupId) {
  const group = loadData().find(g => g.id === groupId);
  if (!group) return;
  const words = group.words.filter(w => w.word);
  if (words.length < 2) { alert('لازم يكون في المجموعة كلمتين على الأقل عشان تقدر تعمل اختبار!'); return; }
  const saved = loadQuizProgress();
  if (saved && !saved.isDaily && saved.groupId === groupId && saved.idx < saved.questions.length) {
    quizState = saved;
    openQuizModal();
    showToast('▶️ تم استكمال اختبارك من حيث توقفت');
    return;
  }
  quizState = { groupId, questions: buildQuizQuestions(words, null), idx:0, score:0, wrongList:[], groupName: group.name, isDaily:false, locked:false, selectedCard:null, correctionPhase:false, correctionRemaining:[] };
  quizState.originalTotal = quizState.questions.length;
  quizState.meaningMap = {};
  words.forEach(w => { quizState.meaningMap[w.word.toLowerCase()] = w.meaning || ''; });
  saveQuizProgress();
  openQuizModal();
}

function startDailyTest() {
  const groups = loadData();
  let allWords = [];
  groups.forEach(g => g.words.forEach(w => { if (w.word) allWords.push(w); }));
  if (allWords.length < 4) { alert('محتاج على الأقل 4 كلمات في مجموعاتك عشان تقدر تعمل الاختبار الشامل!'); return; }
  const dateSeed = new Date().toISOString().slice(0,10);
  const saved = loadQuizProgress();
  if (saved && saved.isDaily && saved.dateSeed === dateSeed && saved.idx < saved.questions.length) {
    quizState = saved;
    openQuizModal();
    showToast('▶️ تم استكمال اختبارك الشامل من حيث توقفت');
    return;
  }
  const rng = seededRng('daily-' + dateSeed);
  let sampleSize = Math.min(40, Math.max(20, allWords.length));
  if (allWords.length < 20) sampleSize = allWords.length;
  const sample = seededShuffle(allWords, rng).slice(0, sampleSize);
  quizState = { questions: buildQuizQuestions(sample, rng), idx:0, score:0, wrongList:[], groupName:'الاختبار الشامل اليومي 🧪', isDaily:true, dateSeed, locked:false, selectedCard:null, correctionPhase:false, correctionRemaining:[] };
  quizState.originalTotal = quizState.questions.length;
  quizState.meaningMap = {};
  sample.forEach(w => { quizState.meaningMap[w.word.toLowerCase()] = w.meaning || ''; });
  saveQuizProgress();
  openQuizModal();
}

function openQuizModal() {
  document.getElementById('quiz-overlay').classList.add('show');
  document.getElementById('quiz-results').style.display = 'none';
  document.getElementById('quiz-body').style.display = 'block';
  renderQuizQuestion();
}
function closeQuiz() {
  window.speechSynthesis.cancel();
  document.getElementById('quiz-overlay').classList.remove('show');
  quizState = null;
}

function renderQuizQuestion() {
  const q = quizState.questions[quizState.idx];
  quizState.locked = false;
  quizState.selectedCard = null;
  saveQuizProgress();
  document.getElementById('quiz-title').textContent = '🧪 ' + quizState.groupName;
  const total = quizState.originalTotal || quizState.questions.length;
  if (quizState.correctionPhase) {
    document.getElementById('quiz-progress').textContent = `🔁 تصحيح: ${quizState.correctionRemaining.length} متبقية`;
    document.getElementById('quiz-progress-fill').style.width = '100%';
  } else {
    document.getElementById('quiz-progress').textContent = `${quizState.idx+1} / ${total}`;
    document.getElementById('quiz-progress-fill').style.width = (quizState.idx / total * 100) + '%';
  }
  const body = document.getElementById('quiz-question-area');
  const banner = quizState.correctionPhase ? '<div class="quiz-type-lbl" style="color:var(--gold);background:#78350f22;padding:10px 12px;border-radius:10px;margin-bottom:12px;">🔁 جولة تصحيح — دي كلمات غلطت فيها، لازم تجاوبها صح عشان تخلص الاختبار</div>' : '';

  if (q.type === 1) {
    body.innerHTML = banner + `
      <div class="quiz-type-lbl">🔊 استمع للكلمة واختر معناها الصحيح</div>
      <button class="quiz-big-speak" onclick="doSpeak('${escJs(q.word)}')">🔊 استمع للكلمة</button>
      <div class="quiz-options" id="quiz-options">
        ${q.options.map(opt => `<button class="quiz-opt" data-opt="${opt.replace(/"/g,'&quot;')}" onclick="answerType1(this,'${escJs(opt)}')">${opt}</button>`).join('')}
      </div>`;
    setTimeout(() => doSpeak(q.word), 300);
  } else if (q.type === 2) {
    body.innerHTML = banner + `
      <div class="quiz-type-lbl">🔊 استمع واكتب الكلمة الإنجليزية بالظبط</div>
      <button class="quiz-big-speak" onclick="doSpeak('${escJs(q.word)}')">🔊 استمع للكلمة</button>
      <input type="text" id="quiz-type-input" class="quiz-type-input" placeholder="type here..." dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false">
      <button class="btn btn-primary" style="width:100%;justify-content:center;margin-top:14px" onclick="answerType2()">تأكيد الإجابة ✅</button>
      <div id="quiz-type-feedback" class="quiz-feedback"></div>`;
    setTimeout(() => { doSpeak(q.word); document.getElementById('quiz-type-input')?.focus(); }, 300);
    document.getElementById('quiz-type-input')?.addEventListener('keydown', e => { if (e.key === 'Enter') answerType2(); });
  } else {
    body.innerHTML = banner + `
      <div class="quiz-type-lbl">👁️ اقرأ المعنى، اسمع كل بطاقة، واختر الكلمة الصحيحة</div>
      <div class="quiz-meaning-box">${q.meaning}</div>
      <div class="quiz-options quiz-hidden-cards" id="quiz-options">
        ${q.options.map((opt,i) => `
          <div class="quiz-hidden-card" id="hc-${i}" onclick="selectHiddenCard(${i})">
            <button class="quiz-hidden-speak" onclick="event.stopPropagation();doSpeak('${escJs(opt)}')">🔊</button>
            <div class="quiz-hidden-pick" id="hc-label-${i}">بطاقة ${i+1}</div>
          </div>`).join('')}
      </div>
      <button class="btn btn-success" id="quiz-confirm-btn" style="width:100%;justify-content:center;margin-top:16px" onclick="quizConfirmBtnClick()" disabled>✅ تأكيد</button>`;
    quizState.selectedCard = null;
  }
}

function selectHiddenCard(i) {
  if (quizState.locked) return;
  quizState.selectedCard = i;
  document.querySelectorAll('.quiz-hidden-card').forEach((el,j) => el.classList.toggle('hc-selected', j===i));
  const btn = document.getElementById('quiz-confirm-btn');
  if (btn) btn.disabled = false;
}

function quizConfirmBtnClick() {
  if (!quizState.locked) confirmType3();
  else nextQuizQuestion();
}

function confirmType3() {
  if (quizState.selectedCard === null || quizState.selectedCard === undefined) return;
  quizState.locked = true;
  const q = quizState.questions[quizState.idx];
  const i = quizState.selectedCard;
  const chosenWord = q.options[i];
  const correct = chosenWord === q.correct;
  q.options.forEach((opt,j) => {
    const card = document.getElementById('hc-'+j);
    const label = document.getElementById('hc-label-'+j);
    if (!card || !label) return;
    label.textContent = opt;
    card.classList.remove('hc-selected');
    card.style.cursor = 'default';
    if (opt === q.correct) card.classList.add('qopt-correct');
    else if (j === i && !correct) card.classList.add('qopt-wrong');
  });
  recordWordResult(q.word, correct, quizState.isWeakTest && correct);
  if (correct) { if (!q.isCorrection) quizState.score++; }
  else quizState.wrongList.push({word:q.word, meaning:q.meaning});
  if (q.isCorrection && correct) {
    quizState.correctionRemaining = (quizState.correctionRemaining||[]).filter(w => w !== q.word);
  }
  const btn = document.getElementById('quiz-confirm-btn');
  if (btn) {
    btn.disabled = false;
    btn.classList.remove('btn-success');
    btn.classList.add('btn-primary');
    let willEnd = (quizState.idx + 1 >= quizState.questions.length);
    if (willEnd) {
      if (!quizState.correctionPhase) {
        const uniqueWrongNow = [...new Set(quizState.wrongList.map(w=>w.word))];
        if (uniqueWrongNow.length) willEnd = false;
      } else if ((quizState.correctionRemaining||[]).length) {
        willEnd = false;
      }
    }
    btn.textContent = willEnd ? '📊 عرض النتيجة ▶️' : '➡️ التالي';
  }
}

function answerType1(btn, chosen) {
  if (quizState.locked) return; quizState.locked = true;
  const q = quizState.questions[quizState.idx];
  const correct = chosen === q.correct;
  document.querySelectorAll('.quiz-opt').forEach(b => {
    b.disabled = true;
    if (b.dataset.opt === q.correct) b.classList.add('qopt-correct');
    else if (b === btn && !correct) b.classList.add('qopt-wrong');
  });
  recordWordResult(q.word, correct, quizState.isWeakTest && correct);
  if (correct) { if (!q.isCorrection) quizState.score++; }
  else quizState.wrongList.push({word:q.word, meaning:q.meaning});
  if (q.isCorrection && correct) {
    quizState.correctionRemaining = (quizState.correctionRemaining||[]).filter(w => w !== q.word);
  }
  setTimeout(nextQuizQuestion, 900);
}
function answerType2() {
  if (quizState.locked) return; quizState.locked = true;
  const q = quizState.questions[quizState.idx];
  const input = document.getElementById('quiz-type-input');
  const typed = (input?.value || '').trim();
  const dist = levenshtein(typed, q.word);
  const correct = typed.length > 0 && dist <= 1;
  const fb = document.getElementById('quiz-type-feedback');
  if (input) input.disabled = true;
  if (dist === 0 && typed.length > 0) fb.innerHTML = `<span style="color:var(--green)">✅ إجابة صحيحة تمامًا!</span>`;
  else if (correct) fb.innerHTML = `<span style="color:var(--gold)">⚠️ قريب جدًا! الصحيح هو "<b class="eng" style="font-family:monospace">${q.word}</b>" — اتحسبت لك نقطة، بس حاول تظبطها المرة الجاية.</span>`;
  else fb.innerHTML = `<span style="color:var(--red)">❌ إجابة خاطئة. الصحيح هو "<b style="font-family:monospace">${q.word}</b>"</span>`;
  recordWordResult(q.word, correct, quizState.isWeakTest && correct);
  if (correct) { if (!q.isCorrection) quizState.score++; }
  else quizState.wrongList.push({word:q.word, meaning:q.meaning});
  if (q.isCorrection && correct) {
    quizState.correctionRemaining = (quizState.correctionRemaining||[]).filter(w => w !== q.word);
  }
  setTimeout(nextQuizQuestion, correct ? 900 : 1700);
}
function _appendCorrectionRound(wordList) {
  const meaningMap = quizState.meaningMap || {};
  const wordsObjs = wordList.map(w => ({ word: w, meaning: meaningMap[w.toLowerCase()] || '' }));
  const newQs = buildQuizQuestions(wordsObjs, null, quizState.isWeakTest ? 'typeOnly' : undefined).map(q => ({ ...q, isCorrection:true }));
  quizState.questions.push(...newQs);
}

function nextQuizQuestion() {
  quizState.idx++;
  if (quizState.idx >= quizState.questions.length) {
    if (!quizState.correctionPhase) {
      const uniqueWrong = [...new Set(quizState.wrongList.map(w => w.word))];
      if (uniqueWrong.length) {
        quizState.correctionPhase = true;
        quizState.correctionRemaining = uniqueWrong.slice();
      }
    }
    if (quizState.correctionPhase && (quizState.correctionRemaining||[]).length) {
      _appendCorrectionRound(quizState.correctionRemaining);
      renderQuizQuestion();
      return;
    }
    finishQuiz();
    return;
  }
  renderQuizQuestion();
}

function finishQuiz() {
  clearQuizProgress();
  recordActivity();
  const total = quizState.originalTotal || quizState.questions.length;
  const score = quizState.score;
  const pct = total ? Math.round((score/total)*100) : 0;
  let rating, ratingColor;
  if (pct >= 90) { rating = 'ممتاز جدًا! 🏆'; ratingColor = 'var(--green)'; }
  else if (pct >= 75) { rating = 'جيد جدًا 🌟'; ratingColor = 'var(--accent2)'; }
  else if (pct >= 50) { rating = 'جيد، يحتاج مراجعة 📘'; ratingColor = 'var(--gold)'; }
  else { rating = 'يحتاج مذاكرة أكتر 💪'; ratingColor = 'var(--red)'; }

  const mistakeMap = {};
  quizState.wrongList.forEach(w => { mistakeMap[w.word] = mistakeMap[w.word] || {count:0, meaning:w.meaning}; mistakeMap[w.word].count++; });
  const weakList = Object.keys(mistakeMap).map(w => ({ word:w, count:mistakeMap[w].count, meaning:mistakeMap[w].meaning }))
    .sort((a,b) => b.count - a.count);

  const history = loadQuizHistory();
  history.push({ date:Date.now(), groupName:quizState.groupName, isDaily:quizState.isDaily, isWeakTest:!!quizState.isWeakTest, isStarredTest:!!quizState.isStarredTest, total, score, pct, wrongWords:weakList.map(w=>w.word) });
  saveQuizHistory(history);

  if (quizState.isDaily) {
    localStorage.setItem(scopeKey('murajea_last_daily_test'), Date.now().toString());
    document.getElementById('daily-test-bar')?.classList.remove('show');
  }
  if (quizState.isWeakTest) {
    localStorage.setItem(scopeKey('murajea_last_weak_test'), Date.now().toString());
    document.getElementById('weak-test-bar')?.classList.remove('show');
  }
  checkWeakTest();

  document.getElementById('quiz-body').style.display = 'none';
  const res = document.getElementById('quiz-results');
  res.style.display = 'block';
  res.innerHTML = `
    <div style="text-align:center;padding:6px 0 20px;">
      <div style="font-size:3rem;">${pct>=75?'🏆':pct>=50?'🌟':'📘'}</div>
      <div style="font-family:'Tajawal',sans-serif;font-weight:900;font-size:1.6rem;color:${ratingColor};margin-top:8px;">${rating}</div>
      <div style="font-size:2.2rem;font-weight:900;margin-top:10px;">${score} / ${total}</div>
      <div style="color:var(--muted);font-size:.9rem;">${pct}% نسبة الإجابات الصحيحة</div>
    </div>
    ${weakList.length ? `
      <div style="margin-top:10px;">
        <div style="font-weight:700;color:var(--red);margin-bottom:10px;">📌 الكلمات التي أخطأت فيها (${weakList.length})</div>
        <div class="dict-words-grid">
          ${weakList.map(w => `<div class="dict-word-card"><div style="overflow:hidden;flex:1"><div class="dict-word-text">${w.word}</div>${w.meaning?`<div class="dict-word-meaning">${w.meaning}</div>`:''}<div class="dict-group-label">أخطأت ${w.count} ${w.count===1?'مرة':'مرات'}</div></div><button class="dict-play" onclick="speakWord('${escJs(w.word)}',this)">▶️</button></div>`).join('')}
        </div>
      </div>` : `<div style="text-align:center;color:var(--green);font-weight:700;margin-top:10px;">🎉 مفيش ولا غلطة! حفظ ممتاز</div>`}
    <button class="btn btn-primary" style="width:100%;justify-content:center;margin-top:20px" onclick="closeQuiz()">تمام، رجوع 👍</button>
  `;
  if (pct >= 75) launchConfetti();
}

// =====================================================
//  DAILY COMPREHENSIVE TEST — every 18 hours
// =====================================================
const DAILY_TEST_INTERVAL = 18 * 60 * 60 * 1000;
function checkDailyTest() {
  const bar = document.getElementById('daily-test-bar');
  if (!bar) return;
  let totalWords = 0;
  loadData().forEach(g => totalWords += g.words.length);
  if (totalWords < 4) { bar.classList.remove('show'); return; }
  const last = parseInt(localStorage.getItem(scopeKey('murajea_last_daily_test')) || '0');
  if (last === 0) { localStorage.setItem(scopeKey('murajea_last_daily_test'), Date.now().toString()); return; }
  bar.classList.toggle('show', Date.now() - last >= DAILY_TEST_INTERVAL);
}
function scheduleDailyTestNotification() {
  const last = parseInt(localStorage.getItem(scopeKey('murajea_last_daily_test')) || '0');
  if (!last) return;
  const diff = (last + DAILY_TEST_INTERVAL) - Date.now();
  if (diff > 0 && diff < DAILY_TEST_INTERVAL && 'Notification' in window && Notification.permission === 'granted') {
    setTimeout(() => {
      new Notification('🧪 مُراجِع - اختبارك الشامل جاهز!', { body:'حان وقت اختبارك الدوري الشامل (كل 18 ساعة) — اختبر كل كلماتك الآن!' });
      checkDailyTest();
    }, diff);
  }
}

// =====================================================
//  WEAK-WORDS SPACED TEST — every 2 days (تذكير متباعد لنقاط الضعف)
// =====================================================
const WEAK_TEST_INTERVAL = 2 * 24 * 60 * 60 * 1000;
function checkWeakTest() {
  const bar = document.getElementById('weak-test-bar');
  if (!bar) return;
  const weak = computeWeakWords();
  if (weak.length < 1) { bar.classList.remove('show'); return; }
  const countEl = document.getElementById('weak-test-count');
  if (countEl) countEl.textContent = weak.length;
  const last = parseInt(localStorage.getItem(scopeKey('murajea_last_weak_test')) || '0');
  if (last === 0) { localStorage.setItem(scopeKey('murajea_last_weak_test'), Date.now().toString()); return; }
  bar.classList.toggle('show', Date.now() - last >= WEAK_TEST_INTERVAL);
}

// =====================================================
//  FOLDERS (مساحات كلمات منفصلة كاملة القوة)
// =====================================================
function loadFolders() { try { return JSON.parse(localStorage.getItem('murajea_folders') || '[]'); } catch(e) { return []; } }
function saveFolders(f) { localStorage.setItem('murajea_folders', JSON.stringify(f)); }

function createFolder() {
  const name = prompt('اسم المجلد الجديد (مثلاً: بيزنس، كلمات مدرسية...)');
  if (!name || !name.trim()) return;
  const folders = loadFolders();
  const id = 'f_' + Date.now().toString(36);
  folders.push({ id, name: name.trim(), createdAt: Date.now() });
  saveFolders(folders);
  renderFolders();
  renderHeaderFolders();
  enterFolder(id);
}

function deleteFolder(id, ev) {
  if (ev) ev.stopPropagation();
  if (!confirm('هل تريد حذف هذا المجلد وكل ما بداخله؟ هذا الإجراء لا يمكن التراجع عنه.')) return;
  const folders = loadFolders().filter(f => f.id !== id);
  saveFolders(folders);
  // clean up folder-scoped storage
  ['murajea_v3','murajea_starred','murajea_word_stats','murajea_quiz_history','murajea_last_daily_test'].forEach(base => {
    localStorage.removeItem(base + '__folder_' + id);
  });
  const themes = loadFolderThemes();
  if (themes[id]) { delete themes[id]; saveFolderThemes(themes); }
  renderFolders();
  renderHeaderFolders();
}

// =====================================================
//  استيل المجلد الكامل (Per-Folder Full Site Theme)
//  كل مجلد ممكن يكون له استيل مختلف تمامًا للموقع كله (ألوان/خلفيات)
//  يتفعّل بس وانت جوه المجلد ده، ويرجع الوضع الطبيعي فور الخروج منه
// =====================================================
const FOLDER_THEME_PRESETS = {
  default: {
    name: 'الافتراضي', dots: ['#0a0e1a','#8b5cf6','#3b82f6'],
    vars: { '--bg':'#0a0e1a','--surface':'#111827','--surface2':'#1a2235','--accent':'#3b82f6','--accent2':'#06b6d4','--purple':'#8b5cf6','--border':'#1e293b' }
  },
  business: {
    name: 'بيزنس', dots: ['#1c1917','#d4af37','#44403c'],
    vars: { '--bg':'#141210','--surface':'#1c1917','--surface2':'#292524','--accent':'#d4af37','--accent2':'#b8860b','--purple':'#d4af37','--border':'#3f3a34' }
  },
  nature: {
    name: 'طبيعة', dots: ['#0c1f17','#22c55e','#16a34a'],
    vars: { '--bg':'#0a1a12','--surface':'#0f2419','--surface2':'#153a26','--accent':'#22c55e','--accent2':'#4ade80','--purple':'#16a34a','--border':'#1e3a2a' }
  },
  sunset: {
    name: 'غروب', dots: ['#1f1410','#f97316','#ec4899'],
    vars: { '--bg':'#1a1210','--surface':'#241815','--surface2':'#31201b','--accent':'#f97316','--accent2':'#ec4899','--purple':'#f59e0b','--border':'#43291f' }
  },
  ocean: {
    name: 'محيط', dots: ['#071a24','#06b6d4','#0ea5e9'],
    vars: { '--bg':'#061620','--surface':'#0a2130','--surface2':'#0f2c3f','--accent':'#06b6d4','--accent2':'#0ea5e9','--purple':'#0891b2','--border':'#164459' }
  },
};

function loadFolderThemes() {
  try { return JSON.parse(localStorage.getItem('murajea_folder_themes') || '{}'); } catch(e) { return {}; }
}
function saveFolderThemes(obj) {
  localStorage.setItem('murajea_folder_themes', JSON.stringify(obj));
}
function getFolderThemeKey(folderId) {
  const themes = loadFolderThemes();
  return themes[folderId] || 'default';
}
function applySiteTheme(key) {
  const preset = FOLDER_THEME_PRESETS[key] || FOLDER_THEME_PRESETS.default;
  const root = document.documentElement.style;
  Object.entries(preset.vars).forEach(([k,v]) => root.setProperty(k, v));
}
function resetSiteTheme() {
  const root = document.documentElement.style;
  Object.keys(FOLDER_THEME_PRESETS.default.vars).forEach(k => root.removeProperty(k));
}

// بيتنادى من داخل switchTab('settings') — بيوري كارت الاستيل بس لو إنت جوه مجلد، ويخفيه في باقي الأحوال
function renderFolderThemeSettingsCard() {
  const card = document.getElementById('folder-theme-settings-card');
  if (!card) return;
  if (currentScope === 'main' || !currentScope.startsWith('folder:')) {
    card.style.display = 'none';
    return;
  }
  const folderId = currentScope.slice(7);
  const folder = loadFolders().find(f => f.id === folderId);
  if (!folder) { card.style.display = 'none'; return; }

  card.style.display = 'block';
  document.getElementById('folder-theme-settings-name').textContent = folder.name;
  const active = getFolderThemeKey(folderId);
  const row = document.getElementById('folder-theme-picker-row');
  row.innerHTML = Object.entries(FOLDER_THEME_PRESETS).map(([key, p]) => `
    <div class="theme-preview-card${key === active ? ' active' : ''}" onclick="chooseFolderTheme('${folderId}','${key}')">
      <div class="tp-dots">${p.dots.map(c => `<span style="background:${c}"></span>`).join('')}</div>
      ${p.name}
    </div>`).join('');
}
function chooseFolderTheme(folderId, key) {
  const themes = loadFolderThemes();
  themes[folderId] = key;
  saveFolderThemes(themes);
  applySiteTheme(key);
  renderFolderThemeSettingsCard(); // إعادة رسم لتحديث علامة "active"
  showToast('🎨 اتغيّر استيل المجلد!');
}

function enterFolder(id) {
  const folder = loadFolders().find(f => f.id === id);
  if (!folder) return;
  currentScope = 'folder:' + id;
  document.getElementById('folder-scope-label').textContent = '📁 أنت داخل مجلد: ' + folder.name;
  document.getElementById('folder-scope-bar').classList.add('show');
  applySiteTheme(getFolderThemeKey(id));
  renderHeaderFolders();
  switchTab('groups');
}

function exitFolder() {
  currentScope = 'main';
  document.getElementById('folder-scope-bar').classList.remove('show');
  resetSiteTheme();
  renderHeaderFolders();
  switchTab('groups');
}

// شرائط سريعة للمجلدات بجانب شارة الحماسة ووضع النهار/الليل في الهيدر
function renderHeaderFolders() {
  const row = document.getElementById('header-folders-row');
  if (!row) return;
  if (currentScope !== 'main') { row.innerHTML = ''; return; }
  const folders = loadFolders();
  row.innerHTML = folders.map(f => `<button class="header-folder-chip" onclick="enterFolder('${f.id}')">📁 ${f.name}</button>`).join('');
}

function renderFolders() {
  const folders = loadFolders();
  const grid = document.getElementById('folders-grid');
  if (!grid) return;
  let html = `<div class="new-folder-btn" onclick="createFolder()"><span style="font-size:1.6rem;">➕</span><span>مجلد جديد</span></div>`;
  html += folders.map(f => {
    const scopeBackup = currentScope;
    currentScope = 'folder:' + f.id;
    const groups = loadData();
    const wordsCount = groups.reduce((s,g) => s + g.words.length, 0);
    currentScope = scopeBackup;
    return `<div class="folder-card" onclick="enterFolder('${f.id}')">
      <div class="folder-icon">📁</div>
      <div class="folder-name">${f.name}</div>
      <div class="folder-meta">${groups.length} مجموعة · ${wordsCount} كلمة</div>
      <div class="folder-actions">
        <button class="btn btn-ghost btn-sm" onclick="enterFolder('${f.id}');event.stopPropagation();">افتح 📂</button>
        <button class="btn btn-danger btn-sm" onclick="deleteFolder('${f.id}', event)">🗑️</button>
      </div>
    </div>`;
  }).join('');
  grid.innerHTML = html;
}

// =====================================================
//  READING PASSAGES (قطع القراءة)
// =====================================================
function loadPassages() { try { return JSON.parse(localStorage.getItem(scopeKey('murajea_passages')) || '[]'); } catch(e) { return []; } }
function savePassages(arr) { localStorage.setItem(scopeKey('murajea_passages'), JSON.stringify(arr)); }

function extractPassageWords(text) {
  const matches = text.match(/[A-Za-z']+/g) || [];
  const seen = new Set();
  const result = [];
  matches.forEach(raw => {
    const cleaned = raw.replace(/^'+|'+$/g, '');
    const key = cleaned.toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push(cleaned);
  });
  return result;
}

function splitIntoSentences(text) {
  return text.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
}

function speakPassagePreview() {
  const text = document.getElementById('passage-input').value.trim();
  if (!text) return;
  doSpeak(text);
}
function translatePassagePreview() {
  const text = document.getElementById('passage-input').value.trim();
  const out = document.getElementById('passage-translate-output');
  out.style.display = 'block';
  if (!text) { out.textContent = 'اكتب أو الصق القطعة الأول.'; return; }
  out.textContent = '⏳ جارٍ الترجمة...';
  translateToArabic(text).then(tr => { out.textContent = tr || 'تعذّرت الترجمة، حاول تاني.'; });
}
function addPassage() {
  const input = document.getElementById('passage-input');
  const text = input.value.trim();
  if (!text) { alert('اكتب أو الصق قطعة القراءة الأول!'); return; }
  if (text.split(/\s+/).length < 3) { alert('القطعة قصيرة جدًا — اكتب جملة أو أكتر.'); return; }
  const passages = loadPassages();
  passages.push({ id: 'p_' + Date.now().toString(36), text, createdAt: Date.now() });
  savePassages(passages);
  input.value = '';
  document.getElementById('passage-translate-output').style.display = 'none';
  renderPassages();
  showToast('✅ اتضافت القطعة!');
}
function deletePassage(id) {
  if (!confirm('هل تريد حذف قطعة القراءة دي؟')) return;
  savePassages(loadPassages().filter(p => p.id !== id));
  renderPassages();
}
function speakPassageById(id) {
  const p = loadPassages().find(x => x.id === id);
  if (p) doSpeak(p.text);
}
function translateWholePassage(id) {
  const p = loadPassages().find(x => x.id === id);
  if (!p) return;
  const out = document.getElementById('passage-translate-' + id);
  if (!out) return;
  out.style.display = 'block';
  out.textContent = '⏳ جارٍ الترجمة...';
  translateToArabic(p.text).then(tr => { out.textContent = tr || 'تعذّرت الترجمة، حاول تاني.'; });
}

// فكّ كلمات القطعة كشرائح (chips) تظهر جوه نفس الكارت مباشرة — بدون إنشاء أي مجموعة
// وبدون أي نقل أو ربط بتبويب "المجموعات" إطلاقًا (الكلمات بتفضل ملك القطعة فقط)
function toggleDecomposeWords(id) {
  const box = document.getElementById(`passage-decompose-${id}`);
  const btn = document.getElementById(`decompose-btn-${id}`);
  if (!box) return;
  const isOpen = box.style.display !== 'none';
  if (isOpen) { box.style.display = 'none'; if (btn) btn.textContent = '📦 فكّ الكلمات'; return; }
  box.style.display = 'block';
  if (btn) btn.textContent = '📦 اخفاء الكلمات';
  renderDecomposeWordsBox(id);

  // نسجّل إن القطعة دي اتفكّت كلماتها ولو مرة (لغرض الشارات فقط) من غير ما نلمس بيانات المجموعات
  const passages = loadPassages();
  const p = passages.find(x => x.id === id);
  if (p && !p.wordsRevealed) { p.wordsRevealed = true; savePassages(passages); }
}

function renderDecomposeWordsBox(id) {
  const box = document.getElementById(`passage-decompose-${id}`);
  const passages = loadPassages();
  const p = passages.find(x => x.id === id);
  if (!box || !p) return;
  const words = extractPassageWords(p.text);
  box.innerHTML = `
    <div style="font-size:.8rem;color:var(--text-secondary,#94a3b8);margin-bottom:8px;">
      ${words.length} كلمة من القطعة — دوس على أي كلمة تسمعها، ودوس على 🌐 عشان تشوف معناها
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;">
      ${words.map((w, i) => `
        <div class="passage-word-chip" style="display:flex;align-items:center;gap:6px;background:var(--surface2);border:1px solid var(--border);border-radius:10px;padding:6px 10px;">
          <span style="direction:ltr;font-weight:700;font-size:.85rem;">${w}</span>
          <button class="btn btn-ghost btn-sm" style="padding:2px 6px;" onclick="speakWord('${w.replace(/'/g,"\\'")}',this)" title="استماع">🔊</button>
          <button class="btn btn-ghost btn-sm" style="padding:2px 6px;" onclick="togglePassageWordMeaning('${id}', ${i})" title="المعنى">🌐</button>
        </div>
        <span id="passage-word-meaning-${id}-${i}" style="display:none;font-size:.78rem;color:var(--text-secondary,#94a3b8);direction:rtl;"></span>
      `).join('')}
    </div>`;
}

async function togglePassageWordMeaning(id, i) {
  const el = document.getElementById(`passage-word-meaning-${id}-${i}`);
  if (!el) return;
  if (el.style.display !== 'none') { el.style.display = 'none'; return; }
  const passages = loadPassages();
  const p = passages.find(x => x.id === id);
  if (!p) return;
  const words = extractPassageWords(p.text);
  const w = words[i];
  if (!w) return;
  el.style.display = 'inline';
  if (!el.textContent) {
    el.textContent = '⏳...';
    const tr = await translateToArabic(w);
    el.textContent = tr ? `= ${tr}` : 'تعذّرت الترجمة';
  }
}

function renderPassages() {
  const passages = loadPassages();
  const grid = document.getElementById('passages-grid');
  const countEl = document.getElementById('passages-count');
  if (!grid) return;
  if (countEl) countEl.textContent = passages.length ? `${passages.length} قطعة قراءة` : '';
  if (!passages.length) {
    grid.innerHTML = `<div class="empty" style="grid-column:1/-1;"><div class="empty-icon">📄</div><h3>مفيش قطع قراءة لسه</h3><p>ضيف أول قطعة من الكارت اللي فوق.</p></div>`;
    return;
  }
  grid.innerHTML = passages.map(p => {
    const words = extractPassageWords(p.text);
    const preview = p.text.length > 90 ? p.text.slice(0,90) + '…' : p.text;
    return `<div class="folder-card" style="cursor:default;">
      <div class="folder-icon">📄</div>
      <div class="folder-name" style="direction:ltr;text-align:left;font-size:.85rem;font-weight:600;line-height:1.5;">${preview}</div>
      <div class="folder-meta">${words.length} كلمة</div>
      <div class="folder-actions" style="flex-wrap:wrap;">
        <button class="btn btn-quiz btn-sm" onclick="startPassageQuiz('${p.id}')">🧪 اختبر نفسك</button>
        <button class="btn btn-primary btn-sm" id="decompose-btn-${p.id}" onclick="toggleDecomposeWords('${p.id}')">📦 فكّ الكلمات</button>
        <button class="btn btn-ghost btn-sm" onclick="openPassageRead('${p.id}')">🎙️ اقرأ بصوتك</button>
        <button class="btn btn-ghost btn-sm" onclick="speakPassageById('${p.id}')">🔊 استماع للقطعة</button>
        <button class="btn btn-ghost btn-sm" onclick="translateWholePassage('${p.id}')">🌐 ترجمة</button>
        <button class="btn btn-danger btn-sm" onclick="deletePassage('${p.id}')">🗑️ حذف القطعة</button>
      </div>
      <div id="passage-decompose-${p.id}" style="display:none;margin-top:10px;padding:10px;background:var(--bg);border:1px solid var(--border);border-radius:10px;"></div>
      <div id="passage-translate-${p.id}" style="display:none;margin-top:10px;padding:10px;background:var(--bg);border:1px solid var(--border);border-radius:10px;direction:rtl;text-align:right;font-size:.85rem;"></div>
    </div>`;
  }).join('');
}

// اختبار على كل كلمات القطعة (يشمل كل الكلمات حتى البسيطة، حسب طلبك)
async function startPassageQuiz(id) {
  const p = loadPassages().find(x => x.id === id);
  if (!p) return;
  const words = extractPassageWords(p.text);
  if (words.length < 2) { alert('القطعة لازم يكون فيها كلمتين مختلفتين على الأقل!'); return; }
  showToast('⏳ بنجهّز أسئلة الاختبار...');
  const meaningMap = {};
  for (const w of words) {
    const tr = await translateToArabic(w);
    meaningMap[w.toLowerCase()] = tr || '';
  }
  const wordsObjs = words.map(w => ({ word: w, meaning: meaningMap[w.toLowerCase()] || '' }));
  quizState = { questions: buildQuizQuestions(wordsObjs, null), idx:0, score:0, wrongList:[], groupName:'اختبار قطعة قراءة 📄', isDaily:false, locked:false, selectedCard:null, correctionPhase:false, correctionRemaining:[] };
  quizState.originalTotal = quizState.questions.length;
  quizState.meaningMap = meaningMap;
  saveQuizProgress();
  openQuizModal();
}



// مراجعة كل كلمة في القطعة لوحدها: صوت + ترجمة تلقائية سريعة
async function openPassageReview(id) {
  const p = loadPassages().find(x => x.id === id);
  if (!p) return;
  const words = extractPassageWords(p.text);
  document.getElementById('passage-review-title').textContent = `📖 مراجعة كلمات القطعة (${words.length} كلمة)`;
  const status = document.getElementById('passage-review-status');
  const list = document.getElementById('passage-review-list');
  status.textContent = '⏳ جارٍ تجهيز الترجمات...';
  list.innerHTML = '';
  document.getElementById('passage-review-overlay').classList.add('show');
  const rows = [];
  for (const w of words) {
    const tr = await translateToArabic(w);
    rows.push({ word: w, meaning: tr || '؟' });
  }
  status.textContent = '';
  list.innerHTML = rows.map(r => `
    <div class="dict-word-card" style="margin-bottom:8px;">
      <div style="overflow:hidden;flex:1">
        <div class="dict-word-text" style="direction:ltr;">${r.word}</div>
        <div class="dict-word-meaning">${r.meaning}</div>
      </div>
      <button class="play-btn" style="width:32px;height:32px;flex-shrink:0;" onclick="doSpeak('${escJs(r.word)}')">▶️</button>
    </div>
  `).join('');
}
function closePassageReview() {
  document.getElementById('passage-review-overlay').classList.remove('show');
}

// قراءة القطعة بصوتك جملة جملة، وتقييم مفصل لكل جملة على حدة
let passageReadState = null;
function openPassageRead(id) {
  const p = loadPassages().find(x => x.id === id);
  if (!p) return;
  const sentences = splitIntoSentences(p.text);
  if (!sentences.length) { alert('القطعة فاضية!'); return; }
  passageReadState = { sentences, idx: 0, results: [] };
  document.getElementById('passage-read-overlay').classList.add('show');
  renderPassageReadSentence();
}
function renderPassageReadSentence() {
  const st = passageReadState;
  if (!st) return;
  document.getElementById('passage-read-progress').textContent = `جملة ${st.idx+1} من ${st.sentences.length}`;
  document.getElementById('passage-read-sentence').textContent = st.sentences[st.idx];
  document.getElementById('passage-read-result').innerHTML = '';
  renderPassageReadSummary();
}
function passageReadListen() {
  if (!passageReadState) return;
  doSpeak(passageReadState.sentences[passageReadState.idx]);
}
function passageReadRecord() {
  const st = passageReadState;
  if (!st) return;
  const sentence = st.sentences[st.idx];
  const resultBox = document.getElementById('passage-read-result');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { resultBox.innerHTML = '<span style="color:var(--red)">⚠️ متصفحك مش بيدعم التعرف على الصوت. جرب كروم أو إيدج.</span>'; return; }
  const rec = new SR();
  rec.lang = speechAccent;
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  resultBox.innerHTML = '<span style="color:var(--accent)">🎤 اتكلم دلوقتي...</span>';
  rec.onresult = (e) => {
    const said = e.results[0][0].transcript.trim();
    const dist = levenshtein(said.toLowerCase(), sentence.toLowerCase());
    const maxLen = Math.max(said.length, sentence.length, 1);
    const similarity = Math.round((1 - dist/maxLen) * 100);
    let msg;
    if (similarity >= 85) msg = `<span style="color:var(--green)">✅ ممتاز! (${similarity}%) سمعنا: "${said}"</span>`;
    else if (similarity >= 60) msg = `<span style="color:var(--gold)">🙂 قريب (${similarity}%). سمعنا: "${said}"</span>`;
    else msg = `<span style="color:var(--red)">❌ مش قريب (${similarity}%). سمعنا: "${said}"</span>`;
    resultBox.innerHTML = msg;
    st.results[st.idx] = similarity;
    renderPassageReadSummary();
  };
  rec.onerror = (e) => { resultBox.innerHTML = `<span style="color:var(--red)">⚠️ حصل خطأ (${e.error})</span>`; };
  rec.start();
}
function passageReadNext() {
  const st = passageReadState;
  if (!st) return;
  if (st.idx + 1 >= st.sentences.length) { showToast('🎉 خلصت قراءة القطعة كلها!'); return; }
  st.idx++;
  renderPassageReadSentence();
}
function renderPassageReadSummary() {
  const st = passageReadState;
  const box = document.getElementById('passage-read-summary');
  if (!st || !box) return;
  const rows = st.sentences.map((s,i) => {
    const r = st.results[i];
    const label = r === undefined ? '⚪ لسه' : r >= 85 ? `✅ ${r}%` : r >= 60 ? `🙂 ${r}%` : `❌ ${r}%`;
    const shortS = s.length > 40 ? s.slice(0,40) + '…' : s;
    return `<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--border);font-size:.8rem;"><span style="direction:ltr;text-align:left;flex:1;overflow:hidden;white-space:nowrap;">${i+1}. ${shortS}</span><span style="flex-shrink:0;">${label}</span></div>`;
  }).join('');
  box.innerHTML = `<div style="font-weight:700;margin-bottom:6px;">📊 تفاصيل كل جملة:</div>${rows}`;
}
function closePassageRead() {
  document.getElementById('passage-read-overlay').classList.remove('show');
  passageReadState = null;
}

// =====================================================
//  الترجمة (Translation)
// =====================================================

// ترجمة جملة إنجليزية للعربي (API مجاني بدون مفتاح) — تترجم الجملة كاملة مرة واحدة بسياقها
function _sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// المصدر الأساسي: Google Translate (مجاني بدون مفتاح)
async function _translateViaGoogle(text) {
  const res = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&dt=t&q=' + encodeURIComponent(text));
  if (!res.ok) throw new Error('google-status-' + res.status);
  const data = await res.json();
  const result = (data[0] || []).map(seg => seg[0]).join('').trim();
  if (!result) throw new Error('google-empty');
  return result;
}

// مصدر احتياطي لو جوجل فشل أو رفض الطلب (rate limit مثلاً)
async function _translateViaMyMemory(text) {
  const res = await fetch('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) + '&langpair=en|ar');
  if (!res.ok) throw new Error('mymemory-status-' + res.status);
  const data = await res.json();
  const result = data?.responseData?.translatedText;
  if (!result) throw new Error('mymemory-empty');
  return result.trim();
}

// جوجل بيرفض أحيانًا الجمل الطويلة جدًا (حد أقصى لطول الرابط) — نقسّمها لأجزاء قصيرة ونترجم كل جزء
function _splitLongText(text) {
  if (text.length <= 350) return [text];
  const parts = text.split(/(?<=[.!?،؛])\s+/).filter(Boolean);
  if (parts.length > 1) return parts;
  // لو مفيش علامات ترقيم نقسم كل 300 حرف تقريبًا
  const chunks = [];
  for (let i = 0; i < text.length; i += 300) chunks.push(text.slice(i, i + 300));
  return chunks;
}

// محاولة ترجمة نص واحد: جوجل، وبمحاولة إعادة عند الفشل، ثم مصدر احتياطي
async function _translateOnce(text) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try { return await _translateViaGoogle(text); }
    catch (e) { if (attempt === 0) await _sleep(600); }
  }
  try { return await _translateViaMyMemory(text); }
  catch (e) { return null; }
}

// طابور تسلسلي: يمنع إطلاق طلبات ترجمة كتير مرة واحدة (سبب شائع لفشل الترجمة مع مجموعات فيها كلمات كتير)
let _translateQueue = Promise.resolve();
function _queueTranslate(job) {
  const run = _translateQueue.then(() => _sleep(150).then(job));
  _translateQueue = run.catch(() => {});
  return run;
}

// الدالة العامة المستخدمة في كل الأزرار: تترجم الجملة كاملة بسياقها، وتقسّمها لو كانت طويلة جدًا
async function translateToArabic(text) {
  text = (text || '').trim();
  if (!text) return null;
  return _queueTranslate(async () => {
    const parts = _splitLongText(text);
    if (parts.length === 1) return await _translateOnce(parts[0]);
    const results = [];
    for (const part of parts) {
      const r = await _translateOnce(part);
      if (r === null) return null; // لو أي جزء فشل نرجع فشل كامل عشان نعرض رسالة واضحة بدل ترجمة ناقصة
      results.push(r);
    }
    return results.join(' ');
  });
}

// زر الترجمة في تبويب "ترجمة" المستقل
function translateFreeText() {
  const input = document.getElementById('translate-input').value.trim();
  const out = document.getElementById('translate-output');
  if (!input) { out.textContent = 'اكتب جملة إنجليزية الأول.'; return; }
  out.textContent = '⏳ جارٍ الترجمة...';
  out.classList.add('loading');
  translateToArabic(input).then(tr => {
    out.classList.remove('loading');
    out.textContent = tr || 'تعذّرت الترجمة، حاول مرة أخرى.';
  });
}

// زر ترجمة صغير يظهر جنب أي جملة إنجليزية (مراجعة / تفاصيل الكلمة) — يترجم فقط عند الضغط عليه
function translateInlineToggle(btn, text) {
  const box = btn.closest('.review-sentence-box') || btn.parentElement;
  let out = box.querySelector('.sentence-translation');
  if (out) { out.remove(); return; }
  out = document.createElement('div');
  out.className = 'sentence-translation';
  out.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px dashed var(--border);font-size:.85rem;color:var(--accent2);direction:rtl;text-align:right;';
  out.textContent = '⏳ جارٍ الترجمة...';
  box.appendChild(out);
  translateToArabic(text).then(tr => {
    out.textContent = tr ? '🔹 ' + tr : 'تعذّرت الترجمة، حاول مرة أخرى.';
  });
}

let wordDetailCtx = null; // { groupId, wordIndex }
function openWordDetail(groupId, wordIndex) {
  const group = loadData().find(g => g.id === groupId);
  if (!group) return;
  const w = group.words[wordIndex];
  if (!w) return;
  wordDetailCtx = { groupId, wordIndex };
  document.getElementById('wd-word').textContent = w.word;
  document.getElementById('wd-meaning').textContent = w.meaning || '';
  document.getElementById('wd-note').value = w.note || '';
  document.getElementById('word-detail-overlay').classList.add('show');
}
function closeWordDetail() {
  document.getElementById('word-detail-overlay').classList.remove('show');
  wordDetailCtx = null;
}
function saveWordDetail() {
  if (!wordDetailCtx) return;
  const groups = loadData();
  const group = groups.find(g => g.id === wordDetailCtx.groupId);
  if (!group) return;
  const w = group.words[wordDetailCtx.wordIndex];
  if (!w) return;
  w.note = document.getElementById('wd-note').value.trim();
  saveData(groups);
  closeWordDetail();
  renderDict(); renderGroups();
}

// =====================================================
//  STARRED-WORDS QUIZ — شامل لكل الكلمات المحفوظة، عشوائي
// =====================================================
function startStarredQuiz() {
  const starred = loadStarred();
  if (starred.length < 2) { alert('محتاج على الأقل كلمتين محفوظتين عشان تقدر تعمل اختبار!'); return; }
  const saved = loadQuizProgress();
  if (saved && saved.isStarredTest && saved.idx < saved.questions.length) {
    quizState = saved;
    openQuizModal();
    showToast('▶️ تم استكمال اختبار الكلمات المحفوظة من حيث توقفت');
    return;
  }
  const words = starred.map(s => ({ word: s.word, meaning: s.meaning || '' }));
  const meaningMap = {};
  words.forEach(w => { meaningMap[w.word.toLowerCase()] = w.meaning; });
  quizState = { questions: buildQuizQuestions(words, null), idx:0, score:0, wrongList:[], groupName:'اختبار الكلمات المحفوظة ⭐', isDaily:false, isStarredTest:true, locked:false, selectedCard:null, correctionPhase:false, correctionRemaining:[] };
  quizState.originalTotal = quizState.questions.length;
  quizState.meaningMap = meaningMap;
  saveQuizProgress();
  openQuizModal();
}

// =====================================================
//  WEAK-WORDS-ONLY QUIZ
// =====================================================
function startWeakQuiz() {
  const weak = computeWeakWords();
  if (weak.length < 1) { alert('مفيش نقاط ضعف واضحة عندك دلوقتي!'); return; }
  const saved = loadQuizProgress();
  if (saved && saved.isWeakTest && saved.idx < saved.questions.length) {
    quizState = saved;
    openQuizModal();
    showToast('▶️ تم استكمال اختبار نقاط الضعف من حيث توقفت');
    return;
  }
  // find meanings for these words from current scope's groups
  const groups = loadData();
  const meaningMap = {};
  groups.forEach(g => g.words.forEach(w => { meaningMap[w.word.toLowerCase()] = w.meaning || ''; }));
  const words = weak.map(s => ({ word: s.word, meaning: meaningMap[s.word.toLowerCase()] || '' }));
  quizState = { questions: buildQuizQuestions(words, null, 'typeOnly'), idx:0, score:0, wrongList:[], groupName:'اختبار نقاط الضعف 🧠', isDaily:false, isWeakTest:true, locked:false, selectedCard:null, correctionPhase:false, correctionRemaining:[] };
  quizState.originalTotal = quizState.questions.length;
  quizState.meaningMap = meaningMap;
  saveQuizProgress();
  openQuizModal();
}

// =====================================================
//  STREAK + HEATMAP + BADGES
// =====================================================
function loadActivity() { try { return JSON.parse(localStorage.getItem('murajea_activity') || '{}'); } catch(e) { return {}; } }
function saveActivity(a) { localStorage.setItem('murajea_activity', JSON.stringify(a)); }
function todayKey() { return new Date().toISOString().slice(0,10); }
function recordActivity() {
  const activity = loadActivity();
  const today = todayKey();
  activity.dates = activity.dates || {};
  activity.dates[today] = (activity.dates[today] || 0) + 1;
  saveActivity(activity);
  updateStreak();
}
function updateStreak() {
  const activity = loadActivity();
  const dates = Object.keys(activity.dates || {}).sort();
  if (!dates.length) return;
  let streak = 1;
  for (let i = dates.length - 1; i > 0; i--) {
    const d1 = new Date(dates[i]), d2 = new Date(dates[i-1]);
    if ((d1 - d2) === 86400000) streak++; else break;
  }
  const lastDate = dates[dates.length-1];
  const today = todayKey();
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0,10);
  if (lastDate !== today && lastDate !== yesterday) streak = 0;
  activity.currentStreak = streak;
  activity.bestStreak = Math.max(activity.bestStreak || 0, streak);
  saveActivity(activity);
  renderStreakBadge();
}
function renderStreakBadge() {
  const activity = loadActivity();
  const badge = document.getElementById('header-streak-badge');
  if (!badge) return;
  if ((activity.currentStreak || 0) > 0) {
    badge.style.display = 'flex';
    badge.textContent = `🔥 ${activity.currentStreak} يوم متتالي`;
  } else {
    badge.style.display = 'none';
  }
}
function renderHeatmapAndStreak() {
  const activity = loadActivity();
  const dates = activity.dates || {};
  const info = document.getElementById('streak-info');
  if (info) {
    info.innerHTML = `
      <div class="stat-box" style="flex:1;min-width:120px;"><div class="stat-num" style="color:var(--orange)">${activity.currentStreak||0}</div><div class="stat-label">🔥 يوم متتالي حاليًا</div></div>
      <div class="stat-box" style="flex:1;min-width:120px;"><div class="stat-num" style="color:var(--gold)">${activity.bestStreak||0}</div><div class="stat-label">🏆 أفضل رقم قياسي</div></div>
    `;
  }
  const grid = document.getElementById('heatmap-grid');
  if (grid) {
    let cells = '';
    for (let i = 41; i >= 0; i--) {
      const d = new Date(Date.now() - i*86400000).toISOString().slice(0,10);
      const c = dates[d] || 0;
      const cls = c === 0 ? '' : (c <= 1 ? 'h1' : (c <= 3 ? 'h2' : 'h3'));
      cells += `<div class="heat-cell ${cls}" title="${d} — ${c} نشاط"></div>`;
    }
    grid.innerHTML = cells;
  }
}
function renderBadges() {
  const grid = document.getElementById('badges-grid');
  if (!grid) return;
  const activity = loadActivity();
  const groups = loadData();
  const totalWords = groups.reduce((s,g) => s + g.words.length, 0);
  const history = loadQuizHistory();
  const last3 = history.slice(-3);
  const threeExcellent = last3.length === 3 && last3.every(h => h.pct >= 90);
  const starred = loadStarred();
  const folders = loadFolders();
  const dailyCount = history.filter(h => h.isDaily).length;
  const perfectCount = history.filter(h => h.pct === 100).length;
  const doneGroups = groups.filter(g => g.stage >= getDoneStage(g.level||'medium'));
  const totalCorrect = history.reduce((s,h) => s + (h.score||0), 0);
  const biggestGroup = groups.reduce((m,g) => Math.max(m, g.words.length), 0);
  const last10 = history.slice(-10);
  const avgLast10 = last10.length ? Math.round(last10.reduce((s,h)=>s+h.pct,0)/last10.length) : 0;
  const passages = loadPassages();
  const decomposedPassages = passages.filter(p => p.wordsRevealed);
  const weakTestCount = history.filter(h => h.isWeakTest).length;
  const starredTestCount = history.filter(h => h.isStarredTest).length;
  const wordStats = loadWordStats();
  const statsCount = Object.keys(wordStats).length;
  const noWeakLeft = statsCount >= 5 && computeWeakWords().length === 0;
  const masteredCount = Object.values(wordStats).filter(s => (s.streak||0) >= 3).length;
  const totalAttempts = Object.values(wordStats).reduce((s,x) => s + (x.attempts||0), 0);
  const hardGroups = groups.filter(g => (g.level||'medium') === 'hard').length;
  const easyGroups = groups.filter(g => (g.level||'medium') === 'easy').length;
  const allLast10Perfect = last10.length >= 10 && last10.every(h => h.pct === 100);
  const badges = [
    { icon:'🌱', name:'أول مجموعة', unlocked: groups.length >= 1 },
    { icon:'🌿', name:'5 مجموعات', unlocked: groups.length >= 5 },
    { icon:'🌳', name:'10 مجموعات', unlocked: groups.length >= 10 },
    { icon:'🌲', name:'20 مجموعة', unlocked: groups.length >= 20 },
    { icon:'📚', name:'أول 50 كلمة', unlocked: totalWords >= 50 },
    { icon:'📖', name:'أول 100 كلمة', unlocked: totalWords >= 100 },
    { icon:'📗', name:'250 كلمة', unlocked: totalWords >= 250 },
    { icon:'📕', name:'500 كلمة', unlocked: totalWords >= 500 },
    { icon:'📘', name:'1000 كلمة', unlocked: totalWords >= 1000 },
    { icon:'🧪', name:'أول اختبار', unlocked: history.length >= 1 },
    { icon:'🎯', name:'10 اختبارات', unlocked: history.length >= 10 },
    { icon:'🏅', name:'50 اختبار', unlocked: history.length >= 50 },
    { icon:'🎖️', name:'100 اختبار', unlocked: history.length >= 100 },
    { icon:'💯', name:'أول علامة كاملة', unlocked: perfectCount >= 1 },
    { icon:'🥇', name:'5 علامات كاملة', unlocked: perfectCount >= 5 },
    { icon:'🌟', name:'3 اختبارات ممتازة متتالية', unlocked: threeExcellent },
    { icon:'📈', name:'متوسط 90%+ في آخر 10 اختبارات', unlocked: avgLast10 >= 90 && last10.length >= 10 },
    { icon:'🔥', name:'أسبوع كامل', unlocked: (activity.bestStreak||0) >= 7 },
    { icon:'🏆', name:'شهر متواصل', unlocked: (activity.bestStreak||0) >= 30 },
    { icon:'👑', name:'100 يوم متواصل', unlocked: (activity.bestStreak||0) >= 100 },
    { icon:'⭐', name:'أول كلمة محفوظة', unlocked: starred.length >= 1 },
    { icon:'🌠', name:'20 كلمة محفوظة', unlocked: starred.length >= 20 },
    { icon:'💫', name:'50 كلمة محفوظة', unlocked: starred.length >= 50 },
    { icon:'📁', name:'أول مجلد', unlocked: folders.length >= 1 },
    { icon:'🗂️', name:'3 مجلدات', unlocked: folders.length >= 3 },
    { icon:'✅', name:'أول مجموعة مكتملة', unlocked: doneGroups.length >= 1 },
    { icon:'🎓', name:'5 مجموعات مكتملة', unlocked: doneGroups.length >= 5 },
    { icon:'🧠', name:'20 مجموعة مكتملة', unlocked: doneGroups.length >= 20 },
    { icon:'💪', name:'مجموعة عملاقة (30+ كلمة)', unlocked: biggestGroup >= 30 },
    { icon:'🌙', name:'أول اختبار شامل يومي', unlocked: dailyCount >= 1 },
    { icon:'🌞', name:'10 اختبارات شاملة يومية', unlocked: dailyCount >= 10 },
    { icon:'☀️', name:'30 اختبار شامل يومي', unlocked: dailyCount >= 30 },
    { icon:'🚀', name:'500 إجابة صحيحة إجمالًا', unlocked: totalCorrect >= 500 },
    { icon:'⚡', name:'1000 إجابة صحيحة إجمالًا', unlocked: totalCorrect >= 1000 },
    { icon:'📄', name:'أول قطعة قراءة', unlocked: passages.length >= 1 },
    { icon:'📰', name:'5 قطع قراءة', unlocked: passages.length >= 5 },
    { icon:'🗞️', name:'10 قطع قراءة', unlocked: passages.length >= 10 },
    { icon:'📦', name:'أول قطعة فكّيت كلماتها', unlocked: decomposedPassages.length >= 1 },
    { icon:'🧩', name:'5 قطع فكّيت كلماتها', unlocked: decomposedPassages.length >= 5 },
    { icon:'🧠🧪', name:'أول اختبار نقاط ضعف', unlocked: weakTestCount >= 1 },
    { icon:'🧠🔥', name:'10 اختبارات نقاط ضعف', unlocked: weakTestCount >= 10 },
    { icon:'🧹', name:'صفّرت كل نقاط ضعفك', unlocked: noWeakLeft },
    { icon:'⭐🧪', name:'أول اختبار كلمات محفوظة', unlocked: starredTestCount >= 1 },
    { icon:'🌟🧪', name:'10 اختبارات كلمات محفوظة', unlocked: starredTestCount >= 10 },
    { icon:'🧠✅', name:'أتقنت 10 كلمات', unlocked: masteredCount >= 10 },
    { icon:'🧠🏅', name:'أتقنت 50 كلمة', unlocked: masteredCount >= 50 },
    { icon:'🧠👑', name:'أتقنت 100 كلمة', unlocked: masteredCount >= 100 },
    { icon:'🔁', name:'200 محاولة إجابة', unlocked: totalAttempts >= 200 },
    { icon:'💠', name:'1000 محاولة إجابة', unlocked: totalAttempts >= 1000 },
    { icon:'🔴', name:'3 مجموعات صعبة', unlocked: hardGroups >= 3 },
    { icon:'🔺', name:'10 مجموعات صعبة', unlocked: hardGroups >= 10 },
    { icon:'🟢', name:'5 مجموعات سهلة', unlocked: easyGroups >= 5 },
    { icon:'📊', name:'كل آخر 10 اختبارات 100%', unlocked: allLast10Perfect },
    { icon:'🎊', name:'20 علامة كاملة', unlocked: perfectCount >= 20 },
    { icon:'🏔️', name:'مجموعة عملاقة جدًا (50+ كلمة)', unlocked: biggestGroup >= 50 },
    { icon:'💎', name:'2000 كلمة إجمالًا', unlocked: totalWords >= 2000 },
    { icon:'🏛️', name:'50 مجموعة', unlocked: groups.length >= 50 },
    { icon:'🌈', name:'100 كلمة محفوظة', unlocked: starred.length >= 100 },
    { icon:'🗃️', name:'10 مجلدات', unlocked: folders.length >= 10 },
    { icon:'📜', name:'250 اختبار', unlocked: history.length >= 250 },
    { icon:'🌌', name:'200 يوم متواصل', unlocked: (activity.bestStreak||0) >= 200 },
    { icon:'📰', name:'20 قطعة قراءة', unlocked: passages.length >= 20 },
  ];
  grid.innerHTML = badges.map(b => `
    <div class="badge-card ${b.unlocked?'unlocked':''}">
      <div class="b-icon">${b.icon}</div>
      <div class="b-name">${b.name}</div>
    </div>
  `).join('');
}

// =====================================================
//  UNDO DELETE (toast)
// =====================================================
function showToast(message, undoFn) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${message}</span>`;
  if (undoFn) {
    const btn = document.createElement('button');
    btn.textContent = 'تراجع ↩️';
    btn.onclick = () => { undoFn(); el.remove(); };
    el.appendChild(btn);
  }
  container.appendChild(el);
  setTimeout(() => el.remove(), 6000);
}

// =====================================================
//  BACKUP REMINDER
// =====================================================
function checkBackupReminder() {
  const bar = document.getElementById('backup-reminder');
  if (!bar) return;
  const groups = loadData();
  const totalWords = groups.reduce((s,g) => s + g.words.length, 0);
  const lastBackup = parseInt(localStorage.getItem('murajea_last_backup') || '0');
  const snooze = parseInt(localStorage.getItem('murajea_backup_snooze') || '0');
  if (Date.now() < snooze) { bar.classList.remove('show'); return; }
  const needsBackup = totalWords >= 20 && (lastBackup === 0 || (Date.now() - lastBackup) > 14*24*60*60*1000);
  bar.classList.toggle('show', needsBackup && currentScope === 'main');
}
function snoozeBackupReminder() {
  localStorage.setItem('murajea_backup_snooze', (Date.now() + 3*24*60*60*1000).toString());
  document.getElementById('backup-reminder').classList.remove('show');
}

// =====================================================
//  SORT / FILTER GROUPS
// =====================================================
let groupSortMode = localStorage.getItem('murajea_sort_mode') || 'recent';
function setGroupSort(mode) {
  groupSortMode = mode;
  localStorage.setItem('murajea_sort_mode', mode);
  renderStats();
}
function groupWeaknessScore(g) {
  const stats = loadWordStats();
  let total = 0, wrong = 0;
  g.words.forEach(w => {
    const s = stats[w.word.toLowerCase().trim()];
    if (s) { total += s.attempts; wrong += s.wrong; }
  });
  return total > 0 ? wrong/total : -1; // no data => rank last
}
function sortGroupsBy(groups, mode) {
  const arr = groups.slice();
  if (mode === 'alpha') arr.sort((a,b) => a.name.localeCompare(b.name));
  else if (mode === 'weakest') arr.sort((a,b) => groupWeaknessScore(b) - groupWeaknessScore(a));
  else if (mode === 'due') arr.sort((a,b) => (a.nextReview||Infinity) - (b.nextReview||Infinity));
  else arr.sort((a,b) => b.createdAt - a.createdAt);
  return arr;
}

// =====================================================
//  ACCENT TOGGLE (US / UK)
// =====================================================
let speechAccent = localStorage.getItem('murajea_accent') || 'en-US';
function setAccent(accent) {
  speechAccent = accent;
  localStorage.setItem('murajea_accent', accent);
  document.getElementById('accent-us-btn')?.classList.toggle('btn-primary', accent==='en-US');
  document.getElementById('accent-uk-btn')?.classList.toggle('btn-primary', accent==='en-GB');
}

// =====================================================
//  VOICE SELECTION (رجل / امرأة / فتاة...)
// =====================================================
function _guessVoiceGender(voice) {
  const n = voice.name.toLowerCase();
  const female = ['zira','samantha','victoria','karen','moira','tessa','fiona','susan','allison','ava','serena','kate','emma','joanna','ada','sara','laura','shelley','anna','female','woman','girl','salli','ivy','kendra','kimberly','amy','aria','jenny','sonia','libby','maisie','olivia'];
  const male = ['david','daniel','alex','fred','george','james','mark','tom','oliver','ryan','justin','matthew','arthur','eric','brian','male','man','guy','conrad','ryan','christopher','eric','roger'];
  if (female.some(x => n.includes(x))) return 'female';
  if (male.some(x => n.includes(x))) return 'male';
  return null;
}
function populateVoiceSelect() {
  const sel = document.getElementById('voice-select');
  if (!sel) return;
  let voices = window.speechSynthesis.getVoices();
  let enVoices = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith('en'));
  if (!enVoices.length) enVoices = voices;
  const saved = localStorage.getItem('murajea_voice_uri') || '';
  sel.innerHTML = '<option value="">🔊 الصوت الافتراضي (تلقائي)</option>' + enVoices.map(v => {
    const g = _guessVoiceGender(v);
    const icon = g === 'female' ? '👩' : g === 'male' ? '👨' : '🗣️';
    const label = g === 'female' ? 'صوت امرأة/فتاة' : g === 'male' ? 'صوت رجل' : 'صوت';
    return `<option value="${v.voiceURI}" ${v.voiceURI===saved?'selected':''}>${icon} ${v.name} — ${label} (${v.lang})</option>`;
  }).join('');
}
function onVoiceSelectChange() {
  const sel = document.getElementById('voice-select');
  localStorage.setItem('murajea_voice_uri', sel.value);
  doSpeak('Hello, this is how I will sound.');
}
if ('speechSynthesis' in window) {
  window.speechSynthesis.addEventListener('voiceschanged', populateVoiceSelect);
}

// =====================================================
//  PRONUNCIATION PRACTICE — GROUP / MULTI-WORD / SINGLE-WORD PICKER
// =====================================================
function populatePronounceGroupSelect() {
  const sel = document.getElementById('pronounce-group-select');
  if (!sel) return;
  const groups = loadData();
  sel.innerHTML = '<option value="">-- اختر مجموعة --</option>' + groups.map(g => `<option value="${g.id}">${g.name} (${g.words.length} كلمة)</option>`).join('');
  document.getElementById('pronounce-words-picker').style.display = 'none';
}
function onPronounceGroupChange() {
  const sel = document.getElementById('pronounce-group-select');
  const picker = document.getElementById('pronounce-words-picker');
  const list = document.getElementById('pronounce-words-list');
  const gid = sel.value;
  if (!gid) { picker.style.display = 'none'; return; }
  const group = loadData().find(g => g.id === gid);
  if (!group) { picker.style.display = 'none'; return; }
  list.innerHTML = group.words.map((w,i) => `
    <label style="display:flex;align-items:center;gap:6px;background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:6px 10px;font-size:.85rem;">
      <input type="checkbox" class="pronounce-word-check" value="${i}" checked>
      <span style="direction:ltr;font-family:monospace">${w.word}</span>
    </label>`).join('');
  document.getElementById('pronounce-select-all').checked = true;
  picker.dataset.groupId = gid;
  picker.style.display = 'block';
}
function togglePronounceSelectAll(cb) {
  document.querySelectorAll('.pronounce-word-check').forEach(el => el.checked = cb.checked);
}
let pronounceQueue = [];
let pronounceQueueIdx = 0;
function startPronounceQueue() {
  const picker = document.getElementById('pronounce-words-picker');
  const gid = picker.dataset.groupId;
  const group = loadData().find(g => g.id === gid);
  if (!group) return;
  const checked = Array.from(document.querySelectorAll('.pronounce-word-check:checked')).map(el => parseInt(el.value, 10));
  if (!checked.length) { alert('اختر كلمة واحدة على الأقل!'); return; }
  pronounceQueue = checked.map(i => group.words[i].word);
  pronounceQueueIdx = 0;
  document.getElementById('pronounce-queue-box').style.display = 'block';
  document.getElementById('pronounce-queue-box').scrollIntoView({ behavior:'smooth', block:'nearest' });
  renderPronounceQueueWord();
}
function renderPronounceQueueWord() {
  if (pronounceQueueIdx >= pronounceQueue.length) {
    stopPronounceQueue();
    alert('🎉 خلصت تمرين النطق على كل الكلمات المحددة!');
    return;
  }
  document.getElementById('pronounce-queue-progress').textContent = `${pronounceQueueIdx+1} / ${pronounceQueue.length}`;
  document.getElementById('pronounce-queue-word').textContent = pronounceQueue[pronounceQueueIdx];
  document.getElementById('pronounce-queue-result').innerHTML = '';
  doSpeak(pronounceQueue[pronounceQueueIdx]);
}
function pronounceQueueListen() { doSpeak(pronounceQueue[pronounceQueueIdx]); }
function pronounceQueueNext() { pronounceQueueIdx++; renderPronounceQueueWord(); }
function stopPronounceQueue() {
  document.getElementById('pronounce-queue-box').style.display = 'none';
  pronounceQueue = []; pronounceQueueIdx = 0;
}
function pronounceQueueRecord() {
  const word = pronounceQueue[pronounceQueueIdx];
  const resultBox = document.getElementById('pronounce-queue-result');
  if (!word) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { resultBox.innerHTML = '<span style="color:var(--red)">⚠️ متصفحك مش بيدعم التعرف على الصوت. جرب كروم أو إيدج.</span>'; return; }
  const rec = new SR();
  rec.lang = speechAccent;
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  resultBox.innerHTML = '<span style="color:var(--accent)">🎤 بنسمعك... اتكلم دلوقتي!</span>';
  rec.onresult = (e) => {
    const said = e.results[0][0].transcript.trim();
    const dist = levenshtein(said.toLowerCase(), word.toLowerCase());
    const maxLen = Math.max(said.length, word.length, 1);
    const similarity = Math.round((1 - dist/maxLen) * 100);
    let msg;
    if (similarity >= 85) msg = `<span style="color:var(--green)">✅ ممتاز! نطقك قريب جدًا (${similarity}%). سمعنا: "${said}"</span>`;
    else if (similarity >= 60) msg = `<span style="color:var(--gold)">🙂 قريب (${similarity}%). سمعنا: "${said}" — حاول تاني.</span>`;
    else msg = `<span style="color:var(--red)">❌ مش قريب (${similarity}%). سمعنا: "${said}" بدل "${word}".</span>`;
    resultBox.innerHTML = msg;
  };
  rec.onerror = (e) => { resultBox.innerHTML = `<span style="color:var(--red)">⚠️ حصل خطأ في التسجيل (${e.error}). تأكد إن النت شغال والميكروفون متاح.</span>`; };
  rec.start();
}

// =====================================================
//  PRONUNCIATION PRACTICE (needs live internet — browser support varies)
// =====================================================
function startPronunciationPractice() {
  const raw = document.getElementById('pronounce-word-input').value.trim();
  const resultBox = document.getElementById('pronounce-result');
  if (!raw) { resultBox.innerHTML = '<span style="color:var(--red)">اكتب الكلمة الأول!</span>'; return; }
  // لو كتبت أكتر من كلمة مفصولة بفاصلة (زي: Apple, juice, like) نبدأ طابور تمرين عليهم كلهم
  const list = raw.split(',').map(w => w.trim()).filter(Boolean);
  if (list.length > 1) {
    resultBox.innerHTML = '';
    pronounceQueue = list;
    pronounceQueueIdx = 0;
    document.getElementById('pronounce-queue-box').style.display = 'block';
    document.getElementById('pronounce-queue-box').scrollIntoView({ behavior:'smooth', block:'nearest' });
    renderPronounceQueueWord();
    return;
  }
  const word = list[0];
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    resultBox.innerHTML = '<span style="color:var(--red)">⚠️ متصفحك مش بيدعم التعرف على الصوت. جرب كروم أو إيدج.</span>';
    return;
  }
  const rec = new SR();
  rec.lang = speechAccent;
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  resultBox.innerHTML = '<span style="color:var(--accent)">🎤 بنسمعك... اتكلم دلوقتي!</span>';
  rec.onresult = (e) => {
    const said = e.results[0][0].transcript.trim();
    const dist = levenshtein(said.toLowerCase(), word.toLowerCase());
    const maxLen = Math.max(said.length, word.length, 1);
    const similarity = Math.round((1 - dist/maxLen) * 100);
    let msg;
    if (similarity >= 85) msg = `<span style="color:var(--green)">✅ ممتاز! نطقك قريب جدًا (${similarity}%). سمعنا: "${said}"</span>`;
    else if (similarity >= 60) msg = `<span style="color:var(--gold)">🙂 قريب (${similarity}%). سمعنا: "${said}" — حاول تاني.</span>`;
    else msg = `<span style="color:var(--red)">❌ مش قريب (${similarity}%). سمعنا: "${said}" بدل "${word}".</span>`;
    resultBox.innerHTML = msg;
  };
  rec.onerror = (e) => { resultBox.innerHTML = `<span style="color:var(--red)">⚠️ حصل خطأ في التسجيل (${e.error}). تأكد إن النت شغال والميكروفون متاح.</span>`; };
  rec.start();
}

// =====================================================
//  EXPORT: PDF (via native print dialog — fully offline)
// =====================================================
function exportToPDF() {
  const backupScope = currentScope;
  currentScope = 'main';
  const mainGroups = loadData();
  currentScope = backupScope;
  const folders = loadFolders();
  let sections = [`<h1>مُراجِع — كل كلماتي</h1><div class="pdf-date">تاريخ التصدير: ${new Date().toLocaleDateString('ar-EG')}</div>`];
  function buildGroupsHtml(groups, title) {
    if (!groups.length) return '';
    let h = `<h2>${title}</h2>`;
    groups.forEach(g => {
      h += `<h3>${g.name} (${g.words.length} كلمة)</h3><table><tr><th>Word</th><th>المعنى</th></tr>`;
      g.words.forEach(w => {
        h += `<tr><td class="eng">${w.word}</td><td>${w.meaning||''}</td></tr>`;
      });
      h += `</table>`;
    });
    return h;
  }
  sections.push(buildGroupsHtml(mainGroups, '📂 الصفحة الرئيسية'));
  folders.forEach(f => {
    currentScope = 'folder:' + f.id;
    const g = loadData();
    currentScope = backupScope;
    sections.push(buildGroupsHtml(g, '📁 مجلد: ' + f.name));
  });
  const win = window.open('', '_blank');
  win.document.write(`
    <html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>مُراجِع - PDF</title>
    <style>
      body{font-family:'Tajawal',Arial,sans-serif;padding:20px;color:#111;}
      h1{color:#3b82f6;} h2{color:#8b5cf6;margin-top:30px;border-bottom:2px solid #ddd;padding-bottom:6px;}
      h3{color:#111;margin-top:18px;}
      table{width:100%;border-collapse:collapse;margin-bottom:16px;font-size:13px;}
      th,td{border:1px solid #ccc;padding:6px 10px;text-align:right;}
      th{background:#f1f1f1;}
      .eng{direction:ltr;text-align:left;font-family:monospace;}
      .pdf-date{color:#888;font-size:12px;margin-bottom:20px;}
    </style></head><body>${sections.join('')}</body></html>
  `);
  win.document.close();
  setTimeout(() => win.print(), 400);
}

// =====================================================
//  EXPORT / IMPORT: full JSON backup (fully offline)
// =====================================================
function exportFullBackup() {
  const backup = { version:1, exportedAt:Date.now(), main:{}, folders: loadFolders(), folderData:{} };
  const backupScope = currentScope;
  currentScope = 'main';
  backup.main = { groups: loadData(), starred: loadStarred(), wordStats: loadWordStats(), quizHistory: loadQuizHistory() };
  backup.folders.forEach(f => {
    currentScope = 'folder:' + f.id;
    backup.folderData[f.id] = { groups: loadData(), starred: loadStarred(), wordStats: loadWordStats(), quizHistory: loadQuizHistory() };
  });
  currentScope = backupScope;
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type:'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `murajea-backup-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  localStorage.setItem('murajea_last_backup', Date.now().toString());
  checkBackupReminder();
  alert('✅ تم تصدير النسخة الاحتياطية بنجاح!');
}
function importFullBackup(ev) {
  const file = ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const backup = JSON.parse(e.target.result);
      if (!confirm('استيراد النسخة الاحتياطية هيستبدل كل بياناتك الحالية (الرئيسية والمجلدات). متأكد؟')) return;
      const backupScope = currentScope;
      currentScope = 'main';
      saveData(backup.main.groups || []);
      saveStarred(backup.main.starred || []);
      saveWordStats(backup.main.wordStats || {});
      saveQuizHistory(backup.main.quizHistory || []);
      saveFolders(backup.folders || []);
      (backup.folders || []).forEach(f => {
        currentScope = 'folder:' + f.id;
        const fd = (backup.folderData || {})[f.id] || {};
        saveData(fd.groups || []);
        saveStarred(fd.starred || []);
        saveWordStats(fd.wordStats || {});
        saveQuizHistory(fd.quizHistory || []);
      });
      currentScope = backupScope;
      alert('✅ تم استيراد النسخة الاحتياطية بنجاح! الصفحة هتتحدث دلوقتي.');
      location.reload();
    } catch (err) {
      alert('❌ الملف ده مش نسخة احتياطية صالحة من مُراجِع.');
    }
  };
  reader.readAsText(file);
}
document.addEventListener('DOMContentLoaded', () => {
  applyTopBannersPref();
  const lastBackup = parseInt(localStorage.getItem('murajea_last_backup') || '0');
  const info = document.getElementById('last-backup-info');
  if (info) info.textContent = lastBackup ? `آخر نسخة احتياطية: ${new Date(lastBackup).toLocaleString('ar-EG')}` : 'لسه معملتش نسخة احتياطية.';
});

// =====================================================
//  ALERTS + DEADLINE CHECK
// =====================================================
let barExpanded = { deadline:false, alerts:false };
function toggleBarExpand(which) {
  barExpanded[which] = !barExpanded[which];
  const row = document.getElementById(which+'-list');
  const btn = document.getElementById(which+'-toggle-btn');
  if (row) row.classList.toggle('expanded', barExpanded[which]);
  if (btn) btn.textContent = barExpanded[which] ? '✕ إخفاء' : '📋 عرض التفاصيل';
}

function checkAlerts() {
  const groups = loadData();
  const now = Date.now();
  const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;

  const due = groups.filter(g => g.stage < getDoneStage(g.level||'medium') && g.nextReview <= now);
  const critical = due.filter(g => g.nextReview && (now - g.nextReview) > THREE_DAYS * 0.5); // warn at 1.5 days

  // Deadline bar
  const deadlineBar = document.getElementById('deadline-bar');
  const deadlineList = document.getElementById('deadline-list');
  const deadlineCountEl = document.getElementById('deadline-count');
  const deadlineToggleBtn = document.getElementById('deadline-toggle-btn');
  const nearDeadline = due.filter(g => {
    const overdue = now - g.nextReview;
    return overdue > 0 && overdue < THREE_DAYS;
  });
  if (nearDeadline.length > 0) {
    deadlineBar.classList.add('show');
    if (deadlineCountEl) deadlineCountEl.textContent = nearDeadline.length;
    deadlineList.innerHTML = nearDeadline.map(g => {
      const remaining = THREE_DAYS - (now - g.nextReview);
      return `<span class="deadline-item" onclick="startReview('${g.id}',false)">⏰ ${g.name} — تبقى ${formatDuration(remaining)}</span>`;
    }).join('');
    if (deadlineToggleBtn) deadlineToggleBtn.style.display = nearDeadline.length > 3 ? 'inline-block' : 'none';
  } else {
    deadlineBar.classList.remove('show');
  }

  // Due alerts bar
  const bar = document.getElementById('alerts-bar');
  const list = document.getElementById('alerts-list');
  const alertsCountEl = document.getElementById('alerts-count');
  const alertsToggleBtn = document.getElementById('alerts-toggle-btn');
  if (due.length > 0) {
    bar.classList.add('show');
    if (alertsCountEl) alertsCountEl.textContent = due.length;
    list.innerHTML = due.map(g =>
      `<span class="alert-item" onclick="startReview('${g.id}',false)">📚 ${g.name} (${getStageReviewLabel(g)})</span>`
    ).join('');
    if (alertsToggleBtn) alertsToggleBtn.style.display = due.length > 3 ? 'inline-block' : 'none';
  } else {
    bar.classList.remove('show');
  }
}

// =====================================================
//  STATS
// =====================================================
function renderStats() {
  const groups = loadData();
  const done = groups.filter(g => g.stage >= getDoneStage(g.level||'medium'));
  const totalWords = groups.reduce((s,g) => s + g.words.length, 0);
  document.getElementById('stat-total').textContent = groups.length;
  document.getElementById('stat-done').textContent = done.length;
  document.getElementById('stat-words').textContent = totalWords;
  const sortSel = document.getElementById('group-sort-select');
  if (sortSel) sortSel.value = groupSortMode;

  const sortedGroups = sortGroupsBy(groups, groupSortMode);
  document.getElementById('stats-all-groups').innerHTML = groups.length === 0
    ? '<div class="empty"><div class="empty-icon">📊</div><h3>لا توجد إحصائيات بعد</h3></div>'
    : sortedGroups.map(g => {
        const level = g.level || 'medium';
        const total = getDoneStage(level);
        const pct = Math.min(g.stage / total * 100, 100);
        const badge = getStageBadge(g);
        const levelLabels = {easy:'سهل 🟢',medium:'متوسط 🟡',hard:'صعب 🔴'};
        return `<div class="group-card" style="cursor:default">
          <div class="group-header">
            <div>
              <div class="group-name">${g.name}</div>
              <div class="group-meta"><span>${g.words.length} كلمة · ${g.reviews.filter(r=>!r.free).length} مجدولة · ${g.reviews.filter(r=>r.free).length} حرة</span><span style="font-size:.7rem;color:var(--muted)">${levelLabels[level]}</span></div>
            </div>
            <span class="stage-badge ${badge.cls}">${badge.label}</span>
          </div>
          <div style="height:6px;background:var(--border);border-radius:99px;margin-top:12px;overflow:hidden">
            <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,var(--accent),var(--green));border-radius:99px;transition:width .5s"></div>
          </div>
          <div style="font-size:.75rem;color:var(--muted);margin-top:6px;">${Math.round(pct)}% مكتمل (${g.stage}/${total} مراجعة)</div>
        </div>`;
      }).join('');
}

// =====================================================
//  HELPERS
// =====================================================
function formatDuration(ms) {
  if (ms <= 0) return 'الآن';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (h >= 24*7) return `${Math.round(h/24)} يوم تقريباً`;
  if (h >= 24) return `${Math.floor(h/24)} يوم و ${h%24} ساعة`;
  if (h > 0) return `${h} ساعة و ${m} دقيقة`;
  return `${m} دقيقة`;
}
function formatDate(ts) {
  return new Date(ts).toLocaleDateString('ar-EG', { day:'numeric', month:'short' });
}

// =====================================================
//  INIT
// =====================================================
document.addEventListener('DOMContentLoaded', () => {
  // Warm up speech synthesis to eliminate first-word lag
  if ('speechSynthesis' in window) {
    const warmUp = () => {
      const u = new SpeechSynthesisUtterance('');
      u.volume = 0;
      window.speechSynthesis.speak(u);
    };
    if (window.speechSynthesis.getVoices().length > 0) {
      warmUp();
    } else {
      window.speechSynthesis.addEventListener('voiceschanged', warmUp, { once: true });
    }
  }

  applyTheme(localStorage.getItem('murajea_theme') || 'dark');
  const fy = document.getElementById('footer-year');
  if (fy) fy.textContent = new Date().getFullYear();
  updateStreak();
  renderStreakBadge();
  renderHeaderFolders();

  renderGroups();
  checkAlerts();
  checkDailyTest();
  checkWeakTest();
  checkBackupReminder();
  setInterval(() => { checkAlerts(); renderGroups(); checkDailyTest(); checkWeakTest(); checkBackupReminder(); }, 60000);

  if ('Notification' in window && Notification.permission === 'default') {
    setTimeout(() => {
      Notification.requestPermission().then(perm => {
        if (perm === 'granted') { scheduleNotifications(); scheduleDailyTestNotification(); }
      });
    }, 2000);
  }
  if (Notification.permission === 'granted') { scheduleNotifications(); scheduleDailyTestNotification(); }
});

function scheduleNotifications() {
  const groups = loadData();
  const now = Date.now();
  groups.forEach(g => {
    if (g.stage >= getDoneStage(g.level||'medium')) return;
    const diff = g.nextReview - now;
    if (diff > 0 && diff < 24*60*60*1000) {
      setTimeout(() => {
        new Notification('📚 مُراجِع - وقت المراجعة!', {
          body: `راجع "${g.name}" الآن — ${getStageReviewLabel(g)}`,
          icon: '📚'
        });
      }, diff);
    }
  });
}

document.getElementById('modal-overlay').addEventListener('click', function(e) {
  if (e.target === this) closeModal();
});
document.getElementById('edit-overlay').addEventListener('click', function(e) {
  if (e.target === this) closeEdit();
});


// =====================================================
//  حراسة تسجيل الدخول + تسجيل الخروج (صفحة الموقع الرئيسية)
// =====================================================
async function handleAuthLogout() {
  await signOutUser();
  window.location.href = 'index.html';
}

// عند تحميل الصفحة: لو المستخدم مش مسجّل دخول، رجّعه لصفحة تسجيل الدخول
document.addEventListener('DOMContentLoaded', async () => {
  if (typeof getCurrentUser === 'function') {
    try {
      const user = await getCurrentUser();
      if (!user) { window.location.href = 'index.html'; return; }
      if (typeof recordSignupIpIfNeeded === 'function') recordSignupIpIfNeeded(user);
    } catch (err) {
      console.warn('[verbmaster] تعذّر التحقق من الجلسة الحالية:', err);
      window.location.href = 'index.html';
      return;
    }
  }
});
