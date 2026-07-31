/* =====================================================
   site-init.js — تحكم مشترك لكل صفحات الموقع
   =====================================================
   1) فوتر موحّد يتحقن في أي عنصر <div id="shared-footer-slot"></div>
   2) فحص وضع الصيانة — لو مفعّل، بيوقف الموقع كله (ما عدا admin.html)
      ويعرض رسالة الأدمن المخصصة
   3) اسم الموقع الديناميكي — أي عنصر عليه [data-site-name] بيتحدّث تلقائيًا

   ── طريقة التركيب ──────────────────────────────────────
   حط السطر ده بعد auth.js في أي صفحة:
   <script src="site-init.js" defer></script>
   وحط <div id="shared-footer-slot"></div> مكان ما عايز الفوتر يظهر
*/

function injectSharedFooter() {
  document.querySelectorAll('#shared-footer-slot').forEach(el => {
    el.innerHTML = `
      <div style="text-align:center;padding:26px 16px 20px;color:var(--muted,#64748b);font-size:.78rem;border-top:1px solid var(--border,#1e293b);margin-top:24px;font-family:'Cairo',sans-serif;">
        <div style="font-weight:800;margin-bottom:4px;">© جميع الحقوق محفوظة — <span data-site-name>أكاديمية مرجعي</span></div>
        <div>صُنع بواسطة فريق تطوير أحمد حكيم</div>
      </div>`;
  });
}

async function initSiteControl() {
  if (typeof supabaseClient === 'undefined' || !supabaseClient) return;

  // 1) فحص وضع الصيانة الأول والوحده — منفصل تمامًا عن أي حاجة تانية،
  //    عشان لو أي جزء تاني فشل، ده يفضل شغال لوحده
  try {
    const { data } = await supabaseClient.from('site_settings').select('maintenance_mode, maintenance_message').eq('id', 1).maybeSingle();
    const isAdminPage = window.location.pathname.endsWith('admin.html');
    if (data && data.maintenance_mode && !isAdminPage) {
      showMaintenanceScreen(data.maintenance_message || 'الموقع متوقف مؤقتًا للتحديثات 🛠️');
      return; // متكملش أي حاجة تانية، الموقع متوقف
    }
  } catch (e) { /* لو فشل الفحص، الموقع يفضل شغال عادي */ }

  // 2) اسم الموقع الديناميكي — منفصل، لو فشل مايأثرش على حاجة تانية
  try {
    const { data } = await supabaseClient.from('site_settings').select('site_name').eq('id', 1).maybeSingle();
    if (data && data.site_name) {
      document.querySelectorAll('[data-site-name]').forEach(el => { el.textContent = data.site_name; });
      document.title = document.title.replace(/مُراجِع|مرجعي|مراجعي/g, data.site_name.replace('أكاديمية ', ''));
    }
  } catch (e) { /* مش مشكلة كبيرة لو الاسم مش اتحدّث */ }
}

function showMaintenanceScreen(message) {
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  const overlay = document.createElement('div');
  overlay.style.cssText = `position:fixed;inset:0;background:#0a0e1a;color:#f1f5f9;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:30px;font-family:'Cairo',sans-serif;z-index:99999;`;
  overlay.innerHTML = `
    <div style="font-size:3.2rem;margin-bottom:18px;">🛠️</div>
    <div style="font-size:1.1rem;font-weight:800;max-width:440px;line-height:1.9;">${message}</div>`;
  document.body.appendChild(overlay);
}

// بيتنفذ فورًا (السكريبت ده defer، يعني الصفحة اتقرأت بالفعل) — من غير ما ننتظر
// DOMContentLoaded، عشان نسبق أي كود تاني ممكن يعمل إعادة توجيه قبل ما نتأكد
// إن الموقع مش متوقف
injectSharedFooter();
initSiteControl();
