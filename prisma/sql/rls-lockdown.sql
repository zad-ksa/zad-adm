-- إغلاق واجهة البيانات العامة: RLS على كل جدول، وسحب منوح anon و authenticated.
--
-- المشكلة التي كتب لها: سوبابيز يفتح لكل جدول في public واجهة REST عامة
-- (PostREST)، ويمنح دورَي anon و authenticated كل شيء عليها افتراضيا — قراءة
-- وإضافة وتعديل وحذف. والجدول بلا RLS لا يرد شيئا من ذلك. فمن يملك مفتاح
-- anon — وهو مفتاح علني بطبعه — يقرأ «Employee» و«CharityUser» و«DonorAccount»
-- و«InternalMail» كاملة، ويحذف منها.
--
-- والقفل طبقتان، وكلتاهما هنا:
--   ١) RLS على كل جدول. وبلا سياسة واحدة: لا سياسة = لا صف. وهذا ما يسكت
--      تحذير سوبابيز أيضا، فهو يقرأ هذه الراية.
--   ٢) سحب المنوح نفسه. فلا يحتاج المنع إلى سياسة إن لم يكن ثمة منوح، وهذه
--      الطبقة تبقى قائمة لو مكن أحد RLS خطأ أو كتب سياسة واسعة.
--
-- ولا يكسر التطبيق: بريزما تتصل بدور postgres، وله rolbypassrls، وهو مالك
-- الجداول كلها — فلا RLS تمسه ولا منوح يلزمه. ولا شيء في المشروع يتصل بدور
-- anon أو authenticated: لا supabase-js فيه، ولا مفتاح anon في بيئته، والملفات
-- على Backblaze وكلاودناري لا على تخزين سوبابيز.
--
-- ولا يمس المخططات التي يديرها سوبابيز (auth و storage و realtime و vault):
-- هي شأنه، وRLS فيها مضبوط منه.
--
-- إضافي بالكامل، ويعيد التشغيل بلا تغيير.
--
-- وللتحقق بعده: node scripts/rls-status.js

-- ١) RLS على كل جدول في public — الموجود الآن وما غفل عنه.
DO $$
DECLARE t record;
BEGIN
  FOR t IN
    SELECT c.relname
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relkind = 'r'
       AND NOT c.relrowsecurity
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);
  END LOOP;
END $$;

-- ٢) سحب كل منوح للدورين العامين على ما هو موجود.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM anon, authenticated;

-- ودخول المخطط نفسه. ويبقى لـPUBLIC منوح USAGE من مالك القاعدة، ولا يسحب هنا:
-- لا معنى له بلا منوح على جدول، وسحبه من PUBLIC يمس أدوارا أخرى.
REVOKE USAGE ON SCHEMA public FROM anon, authenticated;

-- ٣) ولا يعود المنوح مع كل جدول جديد. وهذه هي منوحات دور postgres الافتراضية،
-- وهو الدور الذي تنشئ بريزما به الجداول — فما ينشأ بعد اليوم ينشأ مغلقا.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON ROUTINES FROM anon, authenticated;

-- أما RLS فلا ترث: كل جدول جديد يحتاج ALTER TABLE ... ENABLE ROW LEVEL SECURITY،
-- أو إعادة تشغيل هذا الملف — وهو يعيدها على ما استجد وحده.
