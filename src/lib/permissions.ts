// ADMIN is the only role with automatic, unconditional access to everything.
// Every other role (including former "admin-like" roles such as
// EXECUTIVE_DIRECTOR / GENERAL_MANAGER / ADMINISTRATIVE_SECRETARIAT) must be
// granted access explicitly through its permissions array / RoleDefinition,
// otherwise edits to a role's permissions have no visible effect.
export function isAdmin(role?: string | null): boolean {
  return role === "ADMIN";
}

// "Tier 1" (elevated meeting authority) now follows the same rule: ADMIN, or
// anyone explicitly granted "developer_mode" (full-access override), no
// longer any hardcoded role list.
export function isTier1(role?: string | null, permissions: string[] = []): boolean {
  if (isAdmin(role)) return true;
  return permissions.includes("developer_mode");
}


// All available permissions grouped by category
export const PERMISSION_GROUPS = [
  {
    title: "صلاحيات النظام الخاصة",
    permissions: [
      { id: "developer_mode", label: "صلاحية المطور (الوصول الشامل)" },
    ],
  },
  {
    title: "صلاحيات لوحة التحكم",
    permissions: [
      { id: "view_charities", label: "عرض تبويب الجمعيات (القائمة الجانبية)" },
      // Checked in nineteen places and defined in none, so nobody could be
      // granted it — and the "إدارة الجمعيات المتعاقدة" page was reachable only
      // by a developer_mode holder, not even by the ADMIN account.
      { id: "manage_charities", label: "إضافة وتعديل وحذف الجمعيات المتعاقدة" },
      // «إدارة الخدمات» في لوحة التحكم لا في صفحة الجمعية: ما بقي لها بعد أن صار
      // تحرير المراحل وتعميمها و«قريباً» تبعاً لمنح الخدمة هو صفحة «إدارة
      // الخدمات» في لوحة التحكم وزرّ «إضافة خدمة جديدة». والمُعرّف بقي
      // manage_services لأنه قيمةٌ محفوظة في مصفوفات حامليها.
      //
      // وقبل ذلك كانت مُسمّاة «إعدادات تبويبات الجمعيات» بمُعرّف
      // manage_charity_settings، وهو وسمٌ لم يصف شيئاً مما تفعله.
      { id: "manage_services", label: "إدارة الخدمات" },
      { id: "manage_charity_accounts", label: "إدارة حسابات الجمعيات" },
      // edit_contracts merged in here. The pair was never granted apart, and
      // the names were inverted: manage_ meant "view" while edit_ meant
      // "manage". One permission, named for what it actually does.
      { id: "manage_contracts", label: "العقود" },
      { id: "manage_employees", label: "إدارة الموظفين" },
      { id: "delete_employees", label: "حذف الموظفين" },
      { id: "view_all_tasks", label: "عرض وإدارة جميع مهام الموظفين" },
      { id: "manage_news", label: "الأخبار والإنجازات" },
      // آخر المستجدات: ثلاث درجات، وكلها في جمعيات حاملها وخدماته وحدها.
      // الاطّلاع يُظهر التبويب والجدول، والإضافة تشمل تعديلَ ما أضافه حاملها
      // وحذفَه، والتحرير يعدّل ويحذف ما أضافه غيره ويدير الأعمدة والخدمات
      // الفرعية. والمُعرّف الأول بقي لأنه محفوظٌ في مصفوفات حامليه.
      { id: "view_latest_updates", label: "آخر المستجدات (الاطّلاع)" },
      { id: "add_latest_updates", label: "آخر المستجدات (الإضافة، وتعديل ما أضافه وحذفه)" },
      { id: "manage_latest_updates", label: "آخر المستجدات (التحرير الكامل والأعمدة والخدمات الفرعية)" },
      // الاستبيانات المخصصة بدرجتين. والأولى تُرِي استبيانات الجميع وتُحرّرها،
      // والثانية ما أنشأه حاملُها وحدَه — يراه ويحرّره ويقرأ ردوده، ولا يرى
      // غيره. والأولى تحمل الثانيةَ عبر IMPLIES فلا تُمنحان معاً بيد أحد.
      //
      // والمُعرّف الأول بقي manage_surveys لأنه قيمةٌ محفوظةٌ في مصفوفات
      // حامليه وفي جلساتٍ مفتوحةٍ الآن.
      { id: "manage_surveys", label: "الاستبيانات المخصصة (جميع الاستبيانات)" },
      { id: "manage_own_surveys", label: "الاستبيانات المخصصة (ما أنشأه الموظف وحده)" },
      { id: "manage_meetings", label: "محاضر الاجتماعات" },
      // الخطة الإعلامية: تقويمُ منشورات الجمعية، يضعه زادٌ وتعتمده الجمعية.
      // وتُمنح يداً — ولم تُدرج في SERVICE_LINKED_PERMISSION_IDS — وإن كان
      // ربطُها بخدمة «الإعلامية» من شاشة الصلاحيات يبقى صفّاً واحداً متى أُريد.
      { id: "manage_media_plan", label: "الخطة الإعلامية" },
      // التقويم المشترك: يراه كلُّ موظَّف، وهذه للإضافة والتعديل والحذف وإظهاره للجمعيات.
      { id: "manage_calendar", label: "التقويم (إضافة وتعديل وإظهار للجمعيات)" },
      { id: "manage_communication", label: "إدارة التواصل" },
      { id: "manage_design_requests", label: "طلبات التصاميم" },
      { id: "delete_design_requests", label: "حذف طلبات التصاميم نهائياً" },
      { id: "review_all_requests", label: "متابعة جميع الاعتمادات وأين وصلت (اطّلاع فقط)" },
      { id: "manage_workflow", label: "إعداد سلاسل اعتماد الطلبات" },
      // الطلبات المالية: صفحتها لكل موظف يرفع فيها طلباً، وهاتان لمن يبتّ
      // ولمن يضبط. والأولى تُرِي الطلبات كلّها ولا تُعطي سلطةَ اعتماد —
      // السلطة بالاسم في خطوات السلسلة، كما في الاعتمادات العامة.
      { id: "approve_financial_requests", label: "اعتماد الطلبات المالية" },
      { id: "manage_financial_settings", label: "إعدادات الطلبات المالية (الضريبة والأنواع)" },
      // المعرّف بقي "manage_knowledge_tree" لأنه قيمة محفوظة في
      // Employee.permissions وفي جلسات مفتوحة الآن — تغييره يسلب الصلاحية
      // من حاملها حتى يُهاجَر الصفّان وتُحدَّث الجلسة. العنوان هو ما يراه
      // المستخدم، وهو الاسم الجديد.
      { id: "manage_knowledge_tree", label: "مكتبة النماذج (إضافة وتعديل)" },
      // تحضير موظفي زاد. تسجيل الحضور نفسه ليس صلاحية — كل موظف نشط
      // يسجّل حضوره؛ هاتان لمن يضبط النظام ومن يقرأ سجلات الآخرين.
      { id: "manage_zad_attendance", label: "إدارة تحضير موظفي زاد" },
      { id: "manage_landing", label: "التحكم في الواجهة الرئيسية" },
      // تعميد البريد الصادر إلى الجمعيات: من يملكها يعيّن معمِّد كل خدمة.
      // والتعميد نفسه لا يحتاجها — المعمِّد يُعيَّن بالاسم لا بالصلاحية.
      { id: "manage_mail_settings", label: "إعدادات البريد الداخلي" },
      { id: "manage_permissions", label: "إدارة الصلاحيات ومجموعاتها" },
      // أداة داخلية لصياغة وثائق مبادرات الجمعيات بالذكاء الاصطناعي — لا تظهر
      // إلا لحاملها. manage_project_builder صلاحية مستقلة أعلى: التحكم في
      // البرومبت العام وفي بيانات الجمعيات الثابتة (الرؤية/الرسالة/المجال)،
      // تُمنح use_project_builder تلقائياً عبر IMPLIES فلا تُحمل الأداة بلا
      // الوصول إليها.
      { id: "use_project_builder", label: "استخدام منشئ وثائق المبادرات" },
      {
        id: "manage_project_builder",
        label: "التحكم في منشئ وثائق المبادرات (الأوامر وبيانات الجمعيات)",
      },
    ],
  },
  {
    title: "صلاحيات صفحة الجمعية",
    permissions: [
      { id: "manage_strategy", label: "الاستراتيجية" },
      { id: "manage_governance", label: "الحوكمة" },
      // قسمان مستقلان لا قسمٌ واحد: «تنمية الموارد» خدمتها غير خدمة «المالية»،
      // وكانت صلاحيةٌ واحدة تفتحهما معاً فيُمنح أحدهما من أراد الآخر.
      { id: "manage_resource_development", label: "تنمية الموارد المالية" },
      { id: "manage_finance", label: "المالية" },
      // No manage_hr. It was offered for months, granted to four people, and
      // checked by not one line in the project — so granting it opened nothing
      // and withholding it closed nothing. Same fault, same fix, as view_hr on
      // the charity side.
    ],
  },
];

// Flat list of all permissions
export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.permissions);

export const ALL_PERMISSION_IDS: string[] = ALL_PERMISSIONS.map((p) => p.id);

/**
 * Ids that existed once and no longer do.
 *
 * They are still sitting in stored arrays on live employees, and something has
 * to decide what happens when one of those rows is saved again. The charity
 * side learned this the hard way: rejecting retired ids as "unknown" made
 * nineteen of twenty memberships unsavable — you could open the editor, change
 * nothing, and be told the data you were handed is invalid.
 *
 * So a retired id is DROPPED silently on the next save. Nothing is rewritten in
 * bulk: an id that grants nothing is harmless where it sits, and a migration
 * touching every employee row to delete a no-op is more risk than the no-op.
 */
export const RETIRED_PERMISSION_IDS: string[] = [
  // Merged into manage_contracts.
  "edit_contracts",
  // Never gated anything; see the note in the groups above.
  "manage_hr",
  // لا قيمة لها لذاتها: لا تفتح إلا تبويباً لا معنى له بلا خدمةٍ يراها صاحبه.
  // صارت تُستنتج في getSession لمن مُنح خدمةً — مباشرةً أو بمجموعة — فلا
  // تُمنح ولا تُنزع بيد أحد. وهي المُعرّف الوحيد المتقاعد الذي يظل الكود
  // يفحصه، لأنها تُضاف بعد التنقية لا قبلها.
  "view_services_overview",
  // «الوصول الشامل لجميع الجمعيات»: أُلغيت بطلب المالك. الوصول يُحدَّد
  // بالجمعيات المسنَدة للموظف، وdeveloper_mode وحدها تبقى تجاوزاً شاملاً.
  "view_all_charities",
  // أُعيدت تسميتها إلى manage_services لأن وسمها لم يصف عملها. المُعرّف
  // القديم يُنزع من المصفوفات المخزّنة عند أول حفظ، والجديد مُنح لحامليه
  // في هجرةٍ سابقة للنشر.
  "manage_charity_settings",
  // «البرامج والمشاريع»: لم تكن تُفحص في موضعٍ واحد من الموقع، وصفحتها التي لا
  // رابط إليها حُذفت معها. منحها وسحبها كانا سواءً.
  "manage_programs",
  // «المهام والمنجزات»: مهامُ الموظف ليست امتيازاً يُمنح. صار التبويب لكل
  // موظف، و«عرض جميع مهام الموظفين» وحدها ترفع السقف إلى مهام الآخرين.
  "manage_tasks",
  // «الاعتمادات (رفع طلب ومتابعته)»: التبويب والصفحة كانا مفتوحين للجميع أصلاً،
  // ولم تكن تحرس إلا رفع الطلب وعدّاد إشعاراته. ورفع طلبٍ ليس امتيازاً يُمنح،
  // فصار لكل موظف. والاعتماد ومتابعة الجميع بصلاحيتيهما كما كانا.
  "view_requests",
  // «إدارة الاعتمادات»: لم تكن تعني إلا البتّ في طلبٍ بلا سلسلة اعتماد. وصار
  // وجود السلسلة شرطاً للرفع، فلا يوجد طلبٌ يتيم تُنقذه.
  "manage_requests",
  // «عرض تقارير حضور جميع موظفي زاد»: ضُمّت إلى إدارة التحضير — من يضبط النظام
  // يقرأ تقاريره، وحاملاها كانا هما حاملي الإدارة نفسها.
  "view_zad_attendance_reports",
];

/**
 * صلاحيات أقسام الجمعية: لا تُمنح بيد أحد.
 *
 * تُربط بخدمةٍ في صفحة «الصلاحيات» فينالها من مُنح تلك الخدمة، في جمعياته
 * المسنَدة وحدها. ولذلك تُخفى من مُنتقيات الموظف والمسمى والمجموعة — وإلا
 * كان لها طريقان يتنازعان — وتبقى في الكتالوج ليُحرَّر ربطها.
 */
export const SERVICE_LINKED_PERMISSION_IDS: string[] = [
  "manage_strategy",
  "manage_governance",
  "manage_resource_development",
  "manage_finance",
];

/** Strips retired ids and de-duplicates. Does not judge the rest. */
export function sanitizePermissions(ids: string[] | null | undefined): string[] {
  return [...new Set(ids || [])].filter((id) => !RETIRED_PERMISSION_IDS.includes(id));
}

/**
 * Which permissions each one carries with it.
 *
 * This replaces a growing pile of `if (required === X && has(Y))` inside
 * hasPermission — there were three, all for view_requests, while every other
 * relationship in the system lived only in the head of whoever granted them.
 *
 * Every entry below was checked against live data first: in each case nobody
 * holds the implying permission without already holding the implied one. So
 * declaring these grants no one anything they did not already have. What it
 * changes is that the two can no longer drift apart, and that the grantor has
 * one fewer checkbox to keep in step by hand.
 */
export const IMPLIES: Record<string, string[]> = {
  // Both of these act on charities, so both need the tab that leads there.
  manage_services: ["view_charities"],
  manage_charities: ["view_charities"],
  // A destructive action implies the ordinary one it destroys from.
  delete_employees: ["manage_employees"],
  delete_design_requests: ["manage_design_requests"],
  manage_project_builder: ["use_project_builder"],
  // من رأى استبيانات الجميع رأى استبياناته — فلا تُمنح الدرجتان معاً بيد أحد،
  // ولا يُفحص في الكود إلا الأدنى حيث يكفي أيُّهما.
  manage_surveys: ["manage_own_surveys"],
  // لا إضافة ولا تحرير في جدولٍ لا يراه صاحبه.
  add_latest_updates: ["view_latest_updates"],
  manage_latest_updates: ["view_latest_updates", "add_latest_updates"],
};

/** Everything a stored array actually grants, once implications are applied. */
export function effectivePermissions(permissions: string[]): string[] {
  const out = new Set(permissions);
  for (const held of permissions) {
    for (const implied of IMPLIES[held] ?? []) out.add(implied);
  }
  return [...out];
}

// Role display labels
// امتدادُ `.ts` صريحٌ: اختبارات `lib` تعمل بـnode لا بمُحلِّل Next، وnode لا
// يُكمل امتداداً محذوفاً. وهذا الملف صار في سلسلة استيراد `surveyAccess`.
export { DEFAULT_ROLE_LABELS } from "./constants.ts";

/**
 * Check if a user has a specific permission.
 *
 * ADMIN passes unconditionally, which is what the comment at the top of this
 * file has always promised — but the promise was not implemented here: `role`
 * was accepted and never read. The ADMIN account was therefore treated as an
 * ordinary employee everywhere the call site did not separately remember to
 * check isAdmin(), and only fourteen files did. The most visible symptom was
 * that the "إدارة الجمعيات المتعاقدة" page was closed to the system
 * administrator.
 */
export function hasPermission(
  role: string,
  permissions: string[],
  required: string
): boolean {
  if (isAdmin(role)) return true;
  if (permissions.includes("developer_mode")) return true;
  if (permissions.includes(required)) return true;
  return permissions.some((held) => IMPLIES[held]?.includes(required));
}
