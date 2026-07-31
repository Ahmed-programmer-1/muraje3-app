/* =====================================================
   certificate.js — نظام الشهادات الأوتوماتيكي (أكاديمية مرجعي)
   =====================================================
   بيولّد شهادة PDF جاهزة للتحميل من قالب PNG ثابت + بيانات
   بتتحط عليه وقت التشغيل بالـ Canvas، وبعدين يتحول لـ PDF.

   فيه نوعين شهادة:
   1) generateCertificatePDF()        — شهادة إتمام كورس
   2) generateContestCertificatePDF() — شهادة مركز في مسابقة (بتتولّد للكل تلقائي بعد انتهاء أي مسابقة)

   ── طريقة التركيب ──────────────────────────────────────
   1) حط ملفي القالب "certificate-template.png" و "contest-certificate-template.png"
      في نفس المجلد اللي فيه الصفحة.
   2) في <head> الصفحة ضيف:
      <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@700;900&family=Aref+Ruqaa:wght@400;700&display=swap" rel="stylesheet">
      <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
   3) قبل </body>: <script src="certificate.js"></script>
   ======================================================= */

const CERT_MANAGER_NAME = 'أحمد حكيم';
const CERT_TEAM_SIGNATURE_TEXT = 'فريق مرجعي';

const CERT_COURSE_LAYOUT = {
  name:    { cx: 640, cy: 460, maxWidth: 640 },
  date:    { cx: 645, cy: 838, maxWidth: 210 },
  teamSig: { cx: 365, cy: 762, maxWidth: 230 },
  mgrSig:  { cx: 910, cy: 758, maxWidth: 230 },
};

const CERT_CONTEST_LAYOUT = {
  name:    { cx: 640, cy: 462, maxWidth: 600 },
  rank:    { cx: 560, cy: 535, maxWidth: 130 },
  contest: { cx: 600, cy: 585, maxWidth: 260 },
  date:    { cx: 645, cy: 838, maxWidth: 210 },
  teamSig: { cx: 365, cy: 758, maxWidth: 230 },
  mgrSig:  { cx: 910, cy: 758, maxWidth: 230 },
};

const ARABIC_ORDINALS = {
  1: 'الأول', 2: 'الثاني', 3: 'الثالث', 4: 'الرابع', 5: 'الخامس',
  6: 'السادس', 7: 'السابع', 8: 'الثامن', 9: 'التاسع', 10: 'العاشر',
};
function rankToArabic(rank) {
  return ARABIC_ORDINALS[rank] || `رقم ${rank}`;
}

async function loadFontsForCert() {
  try {
    await Promise.all([
      document.fonts.load('900 54px Tajawal'),
      document.fonts.load('900 34px Tajawal'),
      document.fonts.load('700 44px "Aref Ruqaa"'),
    ]);
  } catch (e) { /* هيرسم بخط بديل لو فشل، مش مشكلة كبيرة */ }
}

function loadCertImage(path) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('load-failed: ' + path));
    img.src = path;
  });
}

function savePdfFromCanvas(canvas, filename) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [canvas.width, canvas.height] });
  pdf.addImage(canvas.toDataURL('image/png', 1.0), 'PNG', 0, 0, canvas.width, canvas.height);
  pdf.save(filename);
}

function drawFittedText(ctx, text, layout, opts) {
  let size = opts.size;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = opts.color;
  ctx.direction = 'rtl';
  do {
    ctx.font = `${opts.weight} ${size}px "${opts.fontFamily}"`;
    const w = ctx.measureText(text).width;
    if (w <= layout.maxWidth || size <= 14) break;
    size -= 2;
  } while (true);
  ctx.fillText(text, layout.cx, layout.cy);
}

function drawSignatures(ctx, layout) {
  // توقيع فريق العمل — خط رقعة عربي جامد وملخبط بميلان بسيط زي التوقيع الحقيقي
  ctx.save();
  ctx.translate(layout.teamSig.cx, layout.teamSig.cy);
  ctx.rotate((-5 * Math.PI) / 180);
  drawFittedText(ctx, CERT_TEAM_SIGNATURE_TEXT, { cx: 0, cy: 0, maxWidth: layout.teamSig.maxWidth }, {
    fontFamily: 'Aref Ruqaa', weight: 700, size: 46, color: '#f2c94c',
  });
  ctx.restore();

  // توقيع مدير الأكاديمية — واضح ومنظم
  drawFittedText(ctx, CERT_MANAGER_NAME, layout.mgrSig, {
    fontFamily: 'Tajawal', weight: 900, size: 32, color: '#ffffff',
  });
}

/* ==================== شهادة إتمام كورس ==================== */
async function generateCertificatePDF({ studentName, courseName, date } = {}) {
  if (!studentName || !studentName.trim()) { alert('محتاجين اسم الطالب الأول عشان نولّد الشهادة'); return; }
  if (!window.jspdf) { alert('مكتبة jsPDF مش محمّلة.'); return; }

  const finalDate = date || new Date().toLocaleDateString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit' });
  await loadFontsForCert();

  let img;
  try { img = await loadCertImage('certificate-template.png'); }
  catch (e) { alert('تعذّر تحميل قالب الشهادة. تأكد إن ملف "certificate-template.png" موجود في نفس مجلد الصفحة.'); return; }

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);

  drawFittedText(ctx, studentName.trim(), CERT_COURSE_LAYOUT.name, { fontFamily: 'Tajawal', weight: 900, size: 54, color: '#f2c94c' });
  drawFittedText(ctx, finalDate, CERT_COURSE_LAYOUT.date, { fontFamily: 'Tajawal', weight: 700, size: 24, color: '#e8e8e8' });
  drawSignatures(ctx, CERT_COURSE_LAYOUT);

  const safeName = studentName.trim().replace(/[\\/:*?"<>|]/g, '');
  savePdfFromCanvas(canvas, `شهادة-${safeName}.pdf`);
}

/* ==================== شهادة مركز في مسابقة ==================== */
async function generateContestCertificatePDF({ studentName, contestName, rank, date } = {}) {
  if (!studentName || !studentName.trim()) return;
  if (!window.jspdf) { console.warn('jsPDF مش محمّل'); return; }

  const finalDate = date || new Date().toLocaleDateString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit' });
  await loadFontsForCert();

  let img;
  try { img = await loadCertImage('contest-certificate-template.png'); }
  catch (e) { console.warn('تعذّر تحميل قالب شهادة المسابقة'); return; }

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);

  drawFittedText(ctx, studentName.trim(), CERT_CONTEST_LAYOUT.name, { fontFamily: 'Tajawal', weight: 900, size: 46, color: '#2b2415' });
  drawFittedText(ctx, rankToArabic(rank), CERT_CONTEST_LAYOUT.rank, { fontFamily: 'Tajawal', weight: 900, size: 26, color: '#8b6914' });
  drawFittedText(ctx, contestName || 'مسابقة مرجعي', CERT_CONTEST_LAYOUT.contest, { fontFamily: 'Tajawal', weight: 800, size: 24, color: '#2b2415' });
  drawFittedText(ctx, finalDate, CERT_CONTEST_LAYOUT.date, { fontFamily: 'Tajawal', weight: 700, size: 22, color: '#5a4d33' });
  drawSignatures(ctx, CERT_CONTEST_LAYOUT);

  const safeName = studentName.trim().replace(/[\\/:*?"<>|]/g, '');
  savePdfFromCanvas(canvas, `شهادة-مسابقة-${safeName}.pdf`);
}
