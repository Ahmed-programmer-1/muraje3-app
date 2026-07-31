/* =====================================================
   subscription.js — نظام الاشتراك (مُراجِع)
   =====================================================
   بيعمل حاجتين تلقائيًا في أي صفحة يتحط فيها:
   1) يفعّل الأسبوع المجاني تلقائيًا لأول مرة يدخل فيها المستخدم (مرة واحدة بس لكل حساب)
   2) يتحقق هل اشتراكه (تجريبي أو مدفوع) لسه شغال، ولو خلص يظهرله بانر بسيط

   ملحوظة: انتهاء التجربة/الاشتراك مايقفلش الموقع — الموقع فاضل مجاني للأبد.
   المميزات المدفوعة بس: تحميل PDFs، بدون إعلانات، مسابقات مميزة، كورسات حصرية.
   البانر هنا مجرد تذكير بسيط، مش حاجز يمنع الاستخدام.

   ── طريقة التركيب ──────────────────────────────────────
   حط السطر ده بعد auth.js في أي صفحة عايز تفعّل فيها الاشتراك:
   <script src="subscription.js"></script>
*/

async function initSubscriptionCheck() {
  if (typeof supabaseClient === 'undefined' || !supabaseClient) return;
  const { data } = await supabaseClient.auth.getUser();
  const user = data.user;
  if (!user) return;

  // فعّل الأسبوع المجاني (7 أيام) — هيفشل بصمت لو أصلًا موجود (unique index)
  try {
    const trialEnds = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    await supabaseClient.from('subscriptions').insert({
      user_id: user.id, plan_id: 'trial', status: 'active',
      ends_at: trialEnds, source: 'trial',
    });
  } catch (e) { /* الحساب أصلًا عنده تجربة مسجّلة من قبل، ولا مشكلة */ }

  const { data: subscribed } = await supabaseClient.rpc('is_subscribed', { uid: user.id });
  if (!subscribed) showSubscriptionBanner();
}

function showSubscriptionBanner() {
  if (document.getElementById('sub-banner')) return;
  const bar = document.createElement('div');
  bar.id = 'sub-banner';
  bar.style.cssText = `
    position:fixed; bottom:0; right:0; left:0; z-index:999;
    background:linear-gradient(135deg,#3b82f6,#06b6d4); color:#fff;
    padding:12px 18px; display:flex; align-items:center; justify-content:center;
    gap:14px; flex-wrap:wrap; font-family:'Cairo',sans-serif; font-size:.85rem; font-weight:800;
    box-shadow:0 -6px 20px rgba(0,0,0,.25);
  `;
  bar.innerHTML = `
    <span>🎁 خلص أسبوعك المجاني — اشترك وشيل الإعلانات + PDFs + مسابقات مميزة</span>
    <a href="subscribe.html" style="background:#fff;color:#1e3a8a;padding:6px 18px;border-radius:20px;text-decoration:none;font-weight:900;">اشترك الآن</a>
    <button onclick="document.getElementById('sub-banner').remove()" style="background:transparent;border:none;color:#fff;font-size:1.1rem;cursor:pointer;opacity:.8;">✕</button>
  `;
  document.body.appendChild(bar);
}

document.addEventListener('DOMContentLoaded', initSubscriptionCheck);
