"use client";

import { useState, useEffect, useRef, useTransition } from "react";
import { showsInternal } from "@/lib/charityScope";
import { DONOR_KINDS, GRANTS_HREF } from "@/lib/donorOrg";
import Link from "next/link";
import Image from "next/image";
import { User, ShieldAlert, Users, X, LogOut, LayoutDashboard, Building2, ClipboardList, ChevronRight, Edit, Eye, EyeOff, Camera, Loader2, AlertCircle, CheckCircle2, Newspaper, CheckSquare, Moon, Sun, LayoutGrid, FileText, Settings2, FileSignature, MessageSquare, Send, GitBranch, Bell, ShieldCheck, FolderTree, Clock, Sparkles, Receipt, Rss, ListChecks } from "lucide-react";
import { useTheme } from "next-themes";
import { logout } from "@/app/actions/auth";
import { updateProfile } from "@/app/actions/profile";
import { usePathname, useSearchParams } from "next/navigation";
import ZadLogo from "@/components/ZadLogo";
import { hasPermission } from "@/lib/permissions";
import { useRoleLabels } from "@/components/RoleLabelsProvider";
import { getSidebarCharities } from "@/app/actions/charity";
import { ChevronDown, Target, Scale, DollarSign, Mail, Palette, Megaphone, CalendarDays } from "lucide-react";
import dynamic from "next/dynamic";
import PrivacyPolicyModal from "@/components/PrivacyPolicyModal";

// --- Sub Tab Link Component ---
function SubTabLink({ href, label, isActive, onClick }: { href: string, label: string, isActive: boolean, onClick?: () => void }) {
  return (
    <Link href={href} onClick={onClick} className={`flex items-center px-1.5 py-1.5 rounded-lg text-caption font-semibold transition-all ${isActive ? "bg-primary/10 text-primary" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"}`}>
      <div className="w-1.5 h-1.5 rounded-full ml-1.5 shrink-0 bg-current opacity-50" />
      <span className="truncate">{label}</span>
    </Link>
  );
}

// --- Nav Item Component ---
function NavItem({ item, isActive, onClick }: { item: any, isActive: boolean, onClick?: () => void }) {
  return (
    <div className="relative group">
      <Link
        href={item.href}
        onClick={onClick}
        className={`flex items-center justify-start px-2.5 py-2 rounded-lg text-caption font-semibold transition-all group relative ${
          isActive
            ? "bg-primary text-white shadow-sm shadow-primary/20"
            : "text-slate-500 dark:text-slate-400 hover:bg-primary/5 dark:hover:bg-primary/10 hover:text-primary dark:hover:text-primary"
        }`}
      >
        <div className="relative shrink-0">
          <item.icon className={`w-4 h-4 ml-2.5 transition-all ${isActive ? "text-white" : "text-slate-400 group-hover:text-primary"}`} />
          {item.badge > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-3.5 flex items-center justify-center bg-red-500 text-white text-caption font-semibold rounded-full px-0.5 leading-none">
              {item.badge > 99 ? "99+" : item.badge}
            </span>
          )}
        </div>
        <span className="flex-1 flex items-center justify-between whitespace-nowrap">
          {item.label}
          {item.badge > 0 && (
            <span className="mr-1 min-w-[18px] h-4 flex items-center justify-center bg-red-500 text-white text-caption font-semibold rounded-full px-1">
              {item.badge > 99 ? "99+" : item.badge}
            </span>
          )}
        </span>
      </Link>
    </div>
  );
}

export default function EmployeeSidebar({
  session,
  isOpen,
  setIsOpen,
  unreadRequests = 0,
  unreadFinancial = 0,
  unreadMails = 0,
  unseenBookings = 0,
}: {
  session: any;
  isOpen: boolean;
  setIsOpen: (v: boolean) => void;
  unreadRequests?: number;
  unreadFinancial?: number;
  unreadMails?: number;
  /** حجوزاتُ مواعيدَ لم يرَها صاحبُ جدولها — شارةُ «الاجتماعات». */
  unseenBookings?: number;
}) {
  const roleLabels = useRoleLabels();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab");
  // صفحةُ المبادرة تُدخل من بابين: كشّافِ الجمعية، و«مبادراتي». والرابطُ واحدٌ
  // في الحالين (صفحةٌ ثانيةٌ لنفس المبادرة تعني حارسَين يفترقان)، وعلامةُ
  // البابِ `from=mine` — فيبقى الشريطُ على التبويب الذي خرج منه صاحبُه، ولا
  // يقفز إلى «الخدمات» فيفقد موضعَه.
  const fromMine = searchParams.get("from") === "mine";
  const decodedPathname = fromMine
    ? "/main/my-initiatives"
    : pathname
      ? decodeURIComponent(pathname)
      : "";
  
  const [expandedService, setExpandedService] = useState<string | null>(null);
  const [expandedCharity, setExpandedCharity] = useState<string | null>(null);

  const [userState, setUserState] = useState(session);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const { theme, setTheme } = useTheme();
  // The desktop rail is pinned open — there is no collapse control any more, so
  // the nav always renders with its labels. Kept as a named constant rather
  // than deleting every branch it guards: restoring a collapsible rail is then
  // one line, and the diff for pinning it stays reviewable.
  const isExpanded = true;
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const [charities, setCharities] = useState<any[]>([]);
  const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState(false);
  const [activePath, setActivePath] = useState(decodedPathname);

  useEffect(() => {
    setActivePath(decodedPathname);
  }, [decodedPathname]);

  useEffect(() => {
    let newGroup: string | null = expandedGroup;
    let newService: string | null = expandedService;
    let newCharity: string | null = expandedCharity;

    const path = activePath;

    if (path === "/main") newGroup = "";
    else if (path.startsWith("/main/charities") || path.startsWith("/main/contracts") || path.startsWith("/main/custom-surveys") || path.startsWith("/main/communication") || path.startsWith("/main/charity-meetings") || path.startsWith("/main/design-requests")) newGroup = "الجمعيات";
    else if (path.startsWith("/main/approvals") || path.startsWith("/main/financial-requests") || path.startsWith("/main/latest-updates") || path.startsWith("/main/news") || path.startsWith("/main/meetings") || path.startsWith("/main/tasks") || path.startsWith("/main/my-initiatives") || path.startsWith("/main/mail") || path.startsWith("/main/attendance")) newGroup = "زاد";
    else if (path.startsWith("/main/admin") || path.startsWith("/main/workflow-settings") || path.startsWith("/main/landing-settings")) newGroup = "لوحة التحكم";
    // تبويباتُ «تنمية الموارد المالية» مساراتٌ عُلويّةٌ لا تحت
    // `/main/resource-development`، فلم يكن الشرطُ أدناه يراها: من فتح صفحةَ
    // جهةٍ أو حدَّث صفحتَها وجد «الخدمات» مطويّةً والقسمَ مغلقاً، فلا يرى أين
    // هو من الشريط. وتُسمّى هنا بثابتها لا بنصٍّ مكتوبٍ ثانيةً.
    else if (
      DONOR_KINDS.some((k) => path === k.href || path.startsWith(`${k.href}/`)) ||
      path === GRANTS_HREF
    ) {
      newGroup = "الخدمات";
      newService = "resource-development";
    }
    else if (path.startsWith("/main/services-overview") || path.startsWith("/main/template-library") || path.startsWith("/main/strategy") || path.startsWith("/main/governance") || path.startsWith("/main/finance") || path.startsWith("/main/resource-development") || path.startsWith("/main/media") || path.startsWith("/main/programs")) {
      newGroup = "الخدمات";
      const parts = path.split('/');
      if (parts.length >= 4) {
        // /main/serviceId/charityName
        const serviceId = parts[2];
        const charityNameStr = decodeURIComponent(parts[3]);
        if (["strategy", "governance", "resource-development", "finance", "programs"].includes(serviceId)) {
          newService = serviceId;
          newCharity = `${serviceId}-${charityNameStr}`;
        }
      }
    }

    if (newGroup !== null) setExpandedGroup(newGroup);
    if (newService !== null) setExpandedService(newService);
    if (newCharity !== null) setExpandedCharity(newCharity);
  }, [activePath]);

  const handleLinkClick = (href: string) => {
    setActivePath(href);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setIsOpen(false);
    }
  };

  useEffect(() => {
    getSidebarCharities().then(res => setCharities(res || []));
  }, []);

  useEffect(() => {
    setUserState(session);
  }, [session]);

  // Adding an entry here is only half the job: renderGroup below picks items
  // out by label, so a label that appears in no group is dropped in silence.
  let navItems: { label: string; href: string; icon: any; badge?: number }[] = [];

  const role = userState?.role || "";
  const perms: string[] = userState?.permissions || [];
  const can = (p: string) => hasPermission(role, perms, p);

  navItems = [
    { label: "الرئيسية", href: "/main", icon: LayoutDashboard },
  ];

  if (can("view_charities")) {
    navItems.push({ label: "الجمعيات", href: "/main/charities", icon: Building2 });
  }
  // وحساباتُ الجمعيات: كانت لا تُبلَغ إلّا من بطاقةٍ في لوحة التحكم، وهي
  // شاشةُ عملٍ يوميّةٍ لا إعداداً يُضبط مرّة.
  if (can("manage_charity_accounts")) {
    navItems.push({ label: "حسابات الجمعيات", href: "/main/charity-accounts", icon: Users });
  }

  if (can("view_services_overview")) {
    navItems.push({ label: "عرض الخدمات", href: "/main/services-overview", icon: LayoutGrid });
  }
  if (can("manage_contracts")) {
    navItems.push({ label: "العقود", href: "/main/contracts", icon: FileSignature });
  }
  // الأدنى وحدَه يُفحص: حاملُ «جميع الاستبيانات» يحمله عبر IMPLIES، ومن لا
  // يرى إلا ما أنشأه يحتاج التبويبَ ليُنشئ.
  if (can("manage_own_surveys")) {
    navItems.push({ label: "الاستبيانات", href: "/main/custom-surveys", icon: ClipboardList });
  }
  if (can("manage_communication")) {
    navItems.push({ label: "التواصل", href: "/main/communication", icon: MessageSquare });
    navItems.push({ label: "الاجتماعات", href: "/main/charity-meetings", icon: Users, badge: unseenBookings });
  }
  if (can("manage_design_requests")) {
    navItems.push({ label: "طلبات التصاميم", href: "/main/design-requests", icon: Palette });
  }
  if (can("manage_news")) {
    navItems.push({ label: "الأخبار والإنجازات", href: "/main/news", icon: Newspaper });
  }
  if (can("view_latest_updates")) {
    navItems.push({ label: "آخر المستجدات", href: "/main/latest-updates", icon: Rss });
  }
  if (can("manage_meetings")) {
    navItems.push({ label: "محاضر الاجتماعات", href: "/main/meetings", icon: FileText });
  }
  if (can("use_project_builder")) {
    navItems.push({ label: "منشئ وثائق المبادرات", href: "/main/project-builder", icon: Sparkles });
    // وطلباتُ الجمعيات بصلاحيّة المنشئ نفسِها: من يكتب الوثيقةَ هو من يملك
    // الأداةَ التي تكتبها، فلا صلاحيّةَ ثانيةٌ تُمنح وتُنسى. وموضعُها في
    // مجموعة «الجمعيات» لا «زاد»: هي طابورُ طلباتٍ واردةٌ من الجمعيات
    // كطلبات التصاميم، والمنشئُ أداةُ تنفيذها لا بابُها.
    navItems.push({ label: "طلبات وثائق المشاريع", href: "/main/doc-requests", icon: FileText });
  }
  // ولكل موظف كذلك: المبادراتُ التي كُتب اسمُه مديراً لها في خطط الجمعيات.
  // ولا صلاحيةَ لها: ما كُلِّفتَ به ليس امتيازاً يُمنح، والصفحةُ لا تعرض لأحدٍ
  // إلا مبادراتِه.
  navItems.push({ label: "مبادراتي", href: "/main/my-initiatives", icon: ListChecks });

  // لكل موظف بلا استثناء: مهامه هو. والوسم يتبدّل لمن يرى مهام الجميع.
  {
    const isManager = can("view_all_tasks") || perms.includes("developer_mode");
    navItems.push({ label: isManager ? "المهام والمنجزات" : "مهامي", href: "/main/tasks", icon: CheckSquare });
  }
  // لكل موظف: تسجيل حضورك ليس امتيازاً. أما ضبط النظام وقراءة سجلات
  // الآخرين فخلف صلاحيتيهما داخل الصفحة نفسها.
  navItems.push({ label: "التحضير", href: "/main/attendance", icon: Clock });
  navItems.push({ label: "البريد الداخلي", href: "/main/mail", icon: Mail, badge: unreadMails });
  navItems.push({ label: "الاعتمادات", href: "/main/approvals", icon: Send, badge: unreadRequests });
  // لكل موظف: الرفعُ لا يحتاج صلاحية، والسلسلةُ تقرّر من يبتّ. والصلاحيتان
  // المالِيّتان تُوسِّعان ما يُرى وتفتحان الإعدادات داخل الصفحة.
  navItems.push({ label: "الطلبات المالية", href: "/main/financial-requests", icon: Receipt, badge: unreadFinancial });
  // لكل موظف: التقويمُ المشترك يُقرأ بلا صلاحية، وتحريرُه بـ«التقويم» داخل الصفحة.
  navItems.push({ label: "التقويم", href: "/main/calendar", icon: CalendarDays });
  // Kept in step with the gate on /main/admin itself: a tab that leads to a
  // redirect is worse than no tab, and a permission whose only entry point is
  // behind a tab it does not reveal is worse still.
  if (
    can("manage_employees") ||
    can("manage_charities") ||
    can("manage_charity_accounts") ||
    can("manage_permissions") ||
    can("manage_services") ||
    can("manage_landing")
  ) {
    navItems.push({ label: "لوحة التحكم", href: "/main/admin", icon: Settings2 });
  }
  if (can("manage_workflow")) {
    navItems.push({ label: "سلاسل الاعتماد", href: "/main/workflow-settings", icon: GitBranch });
  }
  // التحكم في الواجهة الرئيسية مقصود ألا يكون له رابط في القائمة الجانبية —
  // بطاقته في /main/admin (لوحة التحكم) هي المدخل الوحيد له، فلا يتكرر الوصول
  // لنفس الصفحة بطريقتين.

  const sidebarContent = (
    <div className="bg-white dark:bg-slate-900 flex flex-col h-full border-l border-slate-200 dark:border-slate-800 shadow-[4px_0_24px_rgba(0,0,0,0.02)] relative transition-all duration-300">
      
      {/* Header / Logo */}
      <div className="flex items-center justify-start px-5 h-14 border-b border-slate-100 dark:border-slate-700/50 dark:border-slate-800 shrink-0">
        <div className="w-full h-full flex items-center relative pr-1">
          <ZadLogo isOpen={true} className="h-8 w-auto" />
        </div>
      </div>

      {/* Mobile Close Button */}
      <div className="lg:hidden absolute top-6 left-6 z-50">
        <button onClick={() => setIsOpen(false)} className="text-slate-400 hover:text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 p-2 rounded-lg transition-colors">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-2.5 py-2 space-y-4 flex flex-col relative">
        {(() => {
          // Accordion: only one group open at a time; collapsing/switching a group
          // also resets its inner service/charity tree so it re-opens collapsed.
          const toggleGroup = (title: string) => {
            setExpandedService(null);
            setExpandedCharity(null);
            setExpandedGroup(prev => (prev === title ? null : title));
          };

          const renderGroup = (title: string, labels: string[]) => {
            const items = labels.map(label => navItems.find(i => i.label === label)).filter(Boolean) as typeof navItems;
            if (items.length === 0) return null;

            const isCollapsed = title ? expandedGroup !== title : false;

            // مجموعُ شارات المجموعة، يظهر على رأسها **حين تُطوى**.
            //
            // فالمطويَّةُ تُخفي بنودَها بـ`max-h-0 opacity-0`، فتُخفي معها كلَّ
            // شارةٍ فيها: بريدٌ غيرُ مقروءٍ أو اعتمادٌ منتظرٌ داخل مجموعةٍ مغلقةٍ
            // لا أثرَ له في الشريط كلِّه. والأكورديون يُبقي واحدةً مفتوحةً فقط،
            // فأكثرُ المجموعات مطويّةٌ في كلِّ لحظة — ومن لم يكن في «زاد» لم يعلم
            // أنّ بريداً وصله حتى يفتحها بيده.
            //
            // ويُجمع العددُ ولا يُكتفى بنقطة: «٣» تُخبر أنّ هناك ثلاثةً تنتظر،
            // والنقطةُ تُخبر أنّ هناك شيئاً — والفرقُ بينهما قرارُ مَن يفتح.
            const groupBadge = items.reduce((sum, item) => sum + (item.badge ?? 0), 0);

            return (
              <div className="mb-2">
                {isExpanded && title && (
                  <button
                    onClick={() => toggleGroup(title)}
                    className="flex items-center justify-between w-full px-2 mb-2 group cursor-pointer outline-none"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="block text-caption font-semibold text-slate-400 uppercase tracking-wider group-hover:text-primary transition-colors">{title}</span>
                      {isCollapsed && groupBadge > 0 && (
                        <span className="min-w-[18px] h-4 flex items-center justify-center bg-red-500 text-white text-caption font-semibold rounded-full px-1 leading-none">
                          {groupBadge > 99 ? "99+" : groupBadge}
                        </span>
                      )}
                    </span>
                    <ChevronRight className={`w-3.5 h-3.5 text-slate-400 group-hover:text-primary transition-transform duration-200 ${isCollapsed ? 'rotate-180' : 'rotate-90'}`} />
                  </button>
                )}
                <div className={`space-y-0.5 overflow-hidden transition-all duration-300 ease-in-out ${isExpanded && isCollapsed ? 'max-h-0 opacity-0' : 'max-h-[500px] opacity-100'}`}>
                  {items.map((item) => {
                    const isActive = activePath.startsWith(item.href) && (item.href !== "/main" || activePath === "/main");
                    return <NavItem key={item.href} item={item} isActive={isActive} onClick={() => handleLinkClick(item.href)} />;
                  })}
                </div>
              </div>
            );
          };

          const renderServicesGroup = () => {
            const allServices = [
              { id: "strategy", label: "الاستراتيجية", icon: Target, required: "manage_strategy" },
              { id: "governance", label: "الحوكمة", icon: Scale, required: "manage_governance" },
              { id: "resource-development", label: "تنمية الموارد المالية", icon: Users, required: "manage_resource_development" },
              { id: "finance", label: "المالية", icon: DollarSign, required: "manage_finance" },
              // الخطة الإعلامية: تحتها جمعياتُ الموظَّف التي تشملها خدمةُ
              // «الإعلامية»، كلٌّ رابطٌ واحدٌ إلى تقويمها.
              { id: "media", label: "الإعلامية", icon: Megaphone, required: "manage_media_plan", serviceName: "الإعلامية" },
            ];

            const services = allServices.filter(svc => can(svc.required));
            const hasOverviewAccess = can("view_services_overview");
            const hasTemplateLibrary = can("manage_knowledge_tree");
            const hasServicesAccess = hasOverviewAccess || hasTemplateLibrary || services.length > 0;
            
            if (!hasServicesAccess) return null;

            const isServicesCollapsed = expandedGroup !== "الخدمات";
            const toggleServices = () => toggleGroup("الخدمات");

            return (
              <div className="mb-2">
                {isExpanded && (
                  <button 
                    onClick={toggleServices}
                    className="flex items-center justify-between w-full px-2 mb-2 group cursor-pointer outline-none"
                  >
                    <span className="block text-caption font-semibold text-slate-400 uppercase tracking-wider group-hover:text-primary transition-colors">الخدمات</span>
                    <ChevronRight className={`w-3.5 h-3.5 text-slate-400 group-hover:text-primary transition-transform duration-200 ${isServicesCollapsed ? 'rotate-180' : 'rotate-90'}`} />
                  </button>
                )}
                <div className={`space-y-0.5 overflow-hidden transition-all duration-300 ease-in-out ${isExpanded && isServicesCollapsed ? 'max-h-0 opacity-0' : 'max-h-[1500px] opacity-100'}`}>
                  {isExpanded && hasOverviewAccess && (
                    <Link
                      href="/main/services-overview"
                      onClick={() => handleLinkClick("/main/services-overview")}
                      className={`flex items-center w-full px-2.5 py-1.5 rounded-lg text-caption font-semibold transition-all group mt-1 ${activePath === "/main/services-overview" ? "bg-primary/10 text-primary" : "text-slate-500 hover:bg-primary/5 hover:text-primary"}`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5 ml-2" />
                      <span>الكل</span>
                    </Link>
                  )}

                  {isExpanded && hasTemplateLibrary && (
                    <Link
                      href="/main/template-library"
                      onClick={() => handleLinkClick("/main/template-library")}
                      className={`flex items-center w-full px-2.5 py-1.5 rounded-lg text-caption font-semibold transition-all group mt-1 ${activePath === "/main/template-library" ? "bg-primary/10 text-primary" : "text-slate-500 hover:bg-primary/5 hover:text-primary"}`}
                    >
                      <FolderTree className="w-3.5 h-3.5 ml-2" />
                      <span>مكتبة النماذج</span>
                    </Link>
                  )}
                  
                  {isExpanded && services.map(svc => (
                    <div key={svc.id} className="relative mt-1">
                      <button 
                        onClick={() => { setExpandedCharity(null); setExpandedService(prev => prev === svc.id ? null : svc.id); }}
                        className={`flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-caption font-semibold transition-all group ${expandedService === svc.id ? "bg-primary/5 text-primary" : "text-slate-500 hover:bg-primary/5 hover:text-primary"}`}
                      >
                        <div className="flex items-center">
                          <svc.icon className="w-3.5 h-3.5 ml-2" />
                          <span>{svc.label}</span>
                        </div>
                        <ChevronDown className={`w-3 h-3 transition-transform ${expandedService === svc.id ? 'rotate-180' : ''}`} />
                      </button>
                      
                      <div className={`overflow-hidden transition-all duration-300 ease-in-out ${expandedService === svc.id ? 'max-h-[1000px] opacity-100 mt-1 mb-2' : 'max-h-0 opacity-0'}`}>
                        <div className="mr-3 space-y-1 border-r-2 border-slate-100 dark:border-slate-800 pr-2">
                          {svc.id === "governance" ? (
                            <>
                              <SubTabLink href={`/main/governance?tab=manual`} label="دليل الحوكمة" isActive={activePath === `/main/governance` && (!currentTab || currentTab === 'manual')} onClick={() => handleLinkClick(`/main/governance?tab=manual`)} />
                              <SubTabLink href={`/main/governance?tab=services`} label="خدمات المركز" isActive={activePath === `/main/governance` && currentTab === 'services'} onClick={() => handleLinkClick(`/main/governance?tab=services`)} />
                            </>
                          ) : svc.id === "resource-development" ? (
                            // تنمية الموارد كالحوكمة: تبويباتٌ مستويةٌ لا قائمةُ
                            // جمعيات. فالجهةُ المانحة صارت كياناً للموقع كلِّه،
                            // وصفحتُها تجمع حسابات الجمعيات ومنحَها — فطيٌّ
                            // بجمعيةٍ ثم تبويبانِ لكلٍّ لم يبقَ له معنى.
                            <>
                              {DONOR_KINDS.map((kind) => (
                                <SubTabLink
                                  key={kind.value}
                                  href={kind.href}
                                  label={kind.label}
                                  isActive={activePath === kind.href || activePath.startsWith(`${kind.href}/`)}
                                  onClick={() => handleLinkClick(kind.href)}
                                />
                              ))}
                              {/* «المنح» ليست نوعاً من الجهات فليست في
                                  `DONOR_KINDS`: هي قطعٌ للبيان نفسه من الجهة
                                  الأخرى — كلُّ المنح لكل الجهات في جدولٍ واحد. */}
                              <SubTabLink
                                href={GRANTS_HREF}
                                label="المنح"
                                isActive={activePath === GRANTS_HREF}
                                onClick={() => handleLinkClick(GRANTS_HREF)}
                              />
                            </>
                          ) : (
                            // الكيان الداخلي («شركة زاد») يظهر تحت الاستراتيجية
                            // وتنمية الموارد وحدهما. ومصدر القائمة لا يستثنيه عن
                            // قصد، فالتصفية هنا حيث يُعرف القسم.
                            charities
                              .filter(charity => !charity.isInternal || showsInternal(svc.id))
                              // الاستراتيجية لمن له خدمتها وحده. والكيان الداخلي
                              // يبقى، فظهوره هنا مقصود ولا خدمة له (charityScope).
                              .filter(charity => svc.id !== "strategy" || charity.isInternal || charity.hasStrategyService)
                              // وكذلك كلُّ خدمةٍ سُمّيت في `serviceName`: لا
                              // تُسرد تحتها إلا جمعيةٌ تشملها الخدمة، فالصفحةُ
                              // تردّ غيرَها من حارسها (`requireCharitySection`).
                              .filter(charity => !svc.serviceName || charity.isInternal || (charity.serviceNames || []).includes(svc.serviceName))
                              .map(charity => {
                              // الاستراتيجية: الجمعية رابطٌ واحدٌ إلى صفحتها
                              // الجامعة. كانت طيّاً ثالثاً يسرد صفحاتها، فصار
                              // سردُها مربّعاتٍ في الصفحة نفسها.
                              // الاستراتيجيةُ والإعلاميّةُ: الجمعيةُ رابطٌ واحدٌ
                              // إلى صفحتها، لا طيّةٌ ثالثةٌ تُفتح على رابطٍ واحد.
                              const singleSection = svc.id === "strategy" ? "strategy" : svc.id === "media" ? "media" : null;
                              if (singleSection) {
                                const href = `/main/${singleSection}/${encodeURIComponent(charity.name)}`;
                                return (
                                  <SubTabLink
                                    key={charity.id}
                                    href={href}
                                    label={charity.name}
                                    isActive={activePath.startsWith(`/main/${singleSection}/${charity.name}`)}
                                    onClick={() => handleLinkClick(href)}
                                  />
                                );
                              }

                              const charityKey = `${svc.id}-${charity.name}`;
                              const isCharityExpanded = expandedCharity === charityKey;
                              const toggleCharity = () => setExpandedCharity(prev => prev === charityKey ? null : charityKey);

                              return (
                                <div key={charity.id}>
                                  <button
                                    onClick={toggleCharity}
                                    className={`flex items-center justify-between w-full px-1.5 py-1.5 rounded-lg text-caption font-semibold transition-all ${isCharityExpanded ? "text-primary bg-primary/5" : "text-slate-500 hover:text-primary hover:bg-slate-50 dark:hover:bg-slate-800"}`}
                                  >
                                    <span className="truncate text-right">{charity.name}</span>
                                    <ChevronDown className={`w-2.5 h-2.5 transition-transform shrink-0 ${isCharityExpanded ? 'rotate-180' : ''}`} />
                                  </button>

                                <div className={`overflow-hidden transition-all duration-300 ease-in-out ${isCharityExpanded ? 'max-h-[500px] opacity-100 mt-1 mb-2' : 'max-h-0 opacity-0'}`}>
                                  <div className="mr-2 space-y-0.5 border-r-2 border-slate-100 dark:border-slate-800 pr-1.5">
                                    {svc.id === "finance" && (
                                      <>
                                        <SubTabLink href={`/main/finance/${encodeURIComponent(charity.name)}`} label="الوضع المالي" isActive={activePath === `/main/finance/${charity.name}`} onClick={() => handleLinkClick(`/main/finance/${charity.name}`)} />
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          }))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          };

          return (
            <>
              {renderGroup("", ["الرئيسية"])}
              {isExpanded && <div className="h-px bg-slate-100 dark:bg-slate-800 mx-2" />}
              {renderServicesGroup()}
              {isExpanded && <div className="h-px bg-slate-100 dark:bg-slate-800 mx-2" />}
              {renderGroup("الجمعيات", ["الجمعيات", "حسابات الجمعيات", "العقود", "الاستبيانات", "التواصل", "الاجتماعات", "طلبات التصاميم", "طلبات وثائق المشاريع"])}
              {isExpanded && <div className="h-px bg-slate-100 dark:bg-slate-800 mx-2" />}
              {renderGroup("زاد", ["التحضير", "البريد الداخلي", "الاعتمادات", "الطلبات المالية", "التقويم", "آخر المستجدات", "الأخبار والإنجازات", "محاضر الاجتماعات", "منشئ وثائق المبادرات", "المهام والمنجزات", "مهامي", "مبادراتي"])}
              {isExpanded && <div className="h-px bg-slate-100 dark:bg-slate-800 mx-2" />}
              {renderGroup("لوحة التحكم", ["لوحة التحكم", "سلاسل الاعتماد"])}
            </>
          );
        })()}
      </div>

      {/* Privacy Policy Button */}
      <div className="shrink-0 px-3 py-2 border-t border-slate-100 dark:border-slate-800">
        <button
          onClick={() => setIsPrivacyModalOpen(true)}
          title={!isExpanded ? "سياسة الخصوصية" : undefined}
          className={`w-full flex items-center ${isExpanded ? "justify-start px-2.5" : "justify-center"} py-1.5 rounded-lg text-caption font-medium text-slate-400 dark:text-slate-500 hover:text-primary dark:hover:text-primary hover:bg-primary/5 dark:hover:bg-primary/10 transition-all`}
        >
          <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${isExpanded ? "ml-2" : ""}`} />
          {isExpanded && <span>سياسة الخصوصية</span>}
        </button>
      </div>

    </div>
  );

  return (
    <>
      <PrivacyPolicyModal isOpen={isPrivacyModalOpen} onClose={() => setIsPrivacyModalOpen(false)} />
      {/* Desktop Sidebar */}
      <aside 
        className="hidden lg:block shrink-0 w-56 h-screen z-20 print:hidden"
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer. `isOpen` now means only this — the desktop rail above
          is pinned — so it starts closed and the hamburger is what opens it. */}
      <div className={`fixed inset-0 z-[60] lg:hidden transition-all duration-300 print:hidden ${isOpen ? "visible" : "invisible pointer-events-none"}`}>
        <div className={`absolute inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity duration-300 ${isOpen ? "opacity-100" : "opacity-0"}`} onClick={() => setIsOpen(false)} />
        <div className={`absolute top-0 right-0 h-full w-56 max-w-[85vw] transform transition-transform duration-300 ease-in-out bg-white dark:bg-slate-800 shadow-2xl ${isOpen ? "translate-x-0" : "translate-x-full"}`}>
          {sidebarContent}
        </div>
      </div>

    </>
  );
}
