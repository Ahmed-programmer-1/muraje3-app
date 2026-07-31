/*
  auth.js — النسخة الحقيقية (متصلة بـ Supabase فعليًا)
  =====================================================
  التسجيل بالإيميل (تأكيد عبر رابط في الإيميل — مجاني تمامًا)،
  ورقم الهاتف بقى خانة اختيارية بس (بدون تحقق SMS)، وفيه تسجيل دخول بجوجل.

  ⚠️ عشان روابط تأكيد الإيميل تشتغل، لازم يكون في Supabase:
     Authentication → Providers → Email: مفعّل (متفعّل بشكل افتراضي)
     Authentication → Emails → Confirm signup: مفعّل

  ⚠️ عشان تسجيل الدخول بجوجل يشتغل لازم تعمل:
     Authentication → Providers → Google: فعّلها وحط
     Client ID و Client Secret اللي بتاخدهم من Google Cloud Console.

  التعديل الوحيد المطلوب منك تحت: احط رابط ومفتاح مشروعك،
  (خدهم من لوحة تحكم Supabase → Settings → API)
*/

// 🔑 عدّل السطرين دول بس ببيانات مشروعك
const SUPABASE_URL = 'https://gumgztycbubrpnlqlvej.supabase.co';       // مثال: https://xxxxx.supabase.co
const SUPABASE_ANON_KEY = 'sb_publishable_h4iyIIyWH9-xBGwac9C2SQ_AH0b6Lmk';       // Anon Public Key

// إنشاء الاتصال بقاعدة البيانات (يشتغل تلقائيًا بمجرد ما تحط البيانات فوق)
let supabaseClient = null;
if (window.supabase && typeof window.supabase.createClient === 'function') {
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
} else {
  console.warn('[auth.js] مكتبة Supabase مش متحمّلة! تأكد إن سطر ده موجود قبل auth.js في الصفحة:\n<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js"></' + 'script>');
}

const NOT_READY_ERROR = 'نظام تسجيل الدخول غير مفعّل حاليًا (مكتبة Supabase غير محمّلة)';

/**
 * جلب عنوان IP العام بتاع المستخدم من خدمة خارجية مجانية (ipify).
 * بيرجع null بهدوء لو فشل الطلب (مثلاً النت بطيء أو الخدمة واقفة) — عشان
 * مايعطلش عملية التسجيل أو الدخول لو حصل أي عطل هنا.
 */
async function fetchPublicIp() {
  try {
    const res = await fetch('https://api.ipify.org?format=json');
    if (!res.ok) return null;
    const data = await res.json();
    return data.ip || null;
  } catch (e) {
    return null;
  }
}

/**
 * تسجيل IP أول تسجيل دخول/حساب للمستخدم — بيتسجّل مرة واحدة بس لكل مستخدم
 * (بفضل onConflict + ignoreDuplicates)، فمينفعش يتحدّث بعد كده حتى لو غيّر شبكته.
 * الهدف: مراجعة يدوية لاحقًا من لوحة الأدمن لو نفس الـ IP اتكرر مع إيميلات كتير
 * (مؤشر محتمل لحساب واحد بيعمل حسابات وهمية كتير، مش قرار حظر أوتوماتيكي).
 * ⚠️ ده مش توثيق قاطع — ممكن يتلف بـ VPN أو يشتغل غلط لو أكتر من شخص حقيقي
 * (زي إخوات في البيت) بيستخدموا نفس الشبكة، فلازم يفضل قرار بشري مش أوتوماتيك.
 */
async function recordSignupIpIfNeeded(user) {
  if (!supabaseClient || !user) return;
  try {
    const ip = await fetchPublicIp();
    await supabaseClient.from('signup_ips').upsert({
      user_id: user.id,
      email: user.email || null,
      display_name: (user.user_metadata && user.user_metadata.display_name) || null,
      promo_code: (user.user_metadata && user.user_metadata.promo_code) || null,
      ip_address: ip,
    }, { onConflict: 'user_id', ignoreDuplicates: true });
  } catch (e) {
    console.warn('[auth.js] تعذّر تسجيل IP التسجيل (مش مشكلة، مش هيوقف الدخول):', e);
  }
}

/**
 * تسجيل حساب جديد بالإيميل. بيبعت رابط تأكيد تلقائيًا لإيميل المستخدم.
 * الحساب بيفضل "غير مؤكد" لحد ما يضغط على الرابط اللي وصله بالإيميل.
 * رقم الهاتف وكود البرومو بيتسجّلوا كبيانات إضافية (metadata) بس، من غير أي تحقق.
 */
async function signUpUser(email, password, displayName, phone, promoCode) {
  if (!supabaseClient) return { success: false, error: NOT_READY_ERROR };
  const { data, error } = await supabaseClient.auth.signUp({
    email,
    password,
    options: {
      data: {
        display_name: displayName,
        phone: phone || null,
        promo_code: promoCode || null
      },
      emailRedirectTo: window.location.origin + window.location.pathname.replace(/index\.html?$/, '') + 'index2.html'
    }
  });
  if (error) return { success: false, error: translateAuthError(error.message) };
  if (data.user) recordSignupIpIfNeeded(data.user);
  return { success: true, user: data.user };
}

/**
 * تسجيل الدخول بالإيميل والباسورد.
 */
async function signInUser(email, password) {
  if (!supabaseClient) return { success: false, error: NOT_READY_ERROR };
  const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) return { success: false, error: translateAuthError(error.message) };
  return { success: true, user: data.user };
}

/**
 * تسجيل الدخول / التسجيل عبر جوجل (نفس الدالة بتشتغل للحالتين،
 * Supabase بينشئ الحساب أول مرة تلقائيًا).
 * بيحوّل المستخدم لجوجل، وبعد الموافقة بيرجع لـ redirectTo.
 */
async function signInWithGoogle(redirectTo) {
  if (!supabaseClient) return { success: false, error: NOT_READY_ERROR };
  const { data, error } = await supabaseClient.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: redirectTo || (window.location.origin + window.location.pathname.replace(/index\.html?$/, '') + 'index2.html') }
  });
  if (error) return { success: false, error: translateAuthError(error.message) };
  return { success: true, data };
}

/**
 * تسجيل الخروج من الحساب الحالي.
 */
async function signOutUser() {
  if (!supabaseClient) return { success: true };
  const { error } = await supabaseClient.auth.signOut();
  return { success: !error };
}

/**
 * إرجاع بيانات المستخدم الحالي (لو مسجّل دخول) — Supabase بتحفظ الجلسة تلقائيًا
 * في المتصفح، فمش محتاج تسجّل دخول تاني كل مرة تفتح الصفحة.
 */
async function getCurrentUser() {
  if (!supabaseClient) return null;
  const { data } = await supabaseClient.auth.getUser();
  return data.user || null;
}

/**
 * الاستماع لأي تغيير في حالة تسجيل الدخول (دخول/خروج) وتنفيذ callback عند حدوثه.
 */
function onAuthChange(callback) {
  if (!supabaseClient) return;
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    callback(session ? session.user : null);
  });
}

/**
 * ترجمة رسائل الخطأ الشائعة من Supabase للعربي، عشان تبقى مفهومة للطالب.
 */
function translateAuthError(msg) {
  const map = {
    'Invalid login credentials': 'الإيميل أو كلمة السر غلط',
    'Email not confirmed': 'لازم تأكد إيميلك الأول (دوّر على رسالة التأكيد في بريدك، أو في Spam)',
    'User already registered': 'الإيميل ده متسجّل بالفعل، جرّب تسجّل دخول بدل حساب جديد',
    'Password should be at least 6 characters': 'كلمة السر لازم تكون 6 حروف/أرقام على الأقل',
    'Unable to validate email address: invalid format': 'صيغة الإيميل مش صحيحة',
    'signups not allowed for this instance': 'التسجيل مقفول حاليًا',
  };
  return map[msg] || msg;
}

console.log('[auth.js] تم تحميل ملف تسجيل الدخول (متصل بـ Supabase) — تسجيل بالإيميل + جوجل.');
