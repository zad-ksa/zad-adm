// التقويمُ المشترك: منطقٌ خالصٌ للطرفين، بلا خادمٍ ولا قاعدة — يُختبر وحدَه.
//
// المناسبةُ يومٌ أو فترة («YYYY-MM-DD» نصّاً لا لحظة)، يضعها زاد وتراها كلُّ
// جمعيةٍ فُعِّل لها التبويب. و«مرتبطة بالجمعية» علامةٌ لكلِّ جمعيةٍ على حدة.

export const CALENDAR_CATEGORIES = [
  { key: "SCHOOL", label: "دراسي", dot: "bg-sky-500", chip: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200" },
  { key: "HOLIDAY", label: "إجازة رسمية", dot: "bg-rose-500", chip: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200" },
  { key: "NATIONAL", label: "وطني", dot: "bg-emerald-600", chip: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200" },
  { key: "RELIGIOUS", label: "ديني", dot: "bg-teal-500", chip: "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-200" },
  { key: "INTERNATIONAL", label: "يوم عالمي", dot: "bg-violet-500", chip: "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200" },
  { key: "SEASON", label: "موسم", dot: "bg-amber-500", chip: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200" },
  // مناسباتُ الجمعية الخاصّة: تُضاف من بوّابتها، ولا تراها جمعيةٌ غيرُها.
  { key: "CHARITY", label: "مناسبات الجمعية", dot: "bg-fuchsia-500", chip: "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-800 dark:border-fuchsia-500/30 dark:bg-fuchsia-500/10 dark:text-fuchsia-200" },
  { key: "OTHER", label: "أخرى", dot: "bg-slate-400", chip: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200" },
] as const;

export type CalendarCategory = (typeof CALENDAR_CATEGORIES)[number]["key"];

const CATEGORY_KEYS = new Set<string>(CALENDAR_CATEGORIES.map((c) => c.key));

export function toCategory(value: string | null | undefined): CalendarCategory {
  return (value && CATEGORY_KEYS.has(value) ? value : "OTHER") as CalendarCategory;
}

export function categoryOf(value: string | null | undefined) {
  const key = toCategory(value);
  return CALENDAR_CATEGORIES.find((c) => c.key === key)!;
}

/** مدى التقويم المعروض: من أوّل ديسمبر ٢٠٢٦ إلى آخر ٢٠٢٧. */
export const CALENDAR_FROM = "2026-12-01";
export const CALENDAR_TO = "2027-12-31";

export type CalendarEventView = {
  id: string;
  title: string;
  description: string | null;
  startsOn: string;
  endsOn: string | null;
  category: CalendarCategory;
  approximate: boolean;
  /** مرتبطةٌ بالجمعية المعروضة (إن عُرضت جمعية). */
  marked: boolean;
  /** جديدةٌ على هذا العضو — في البوّابة وحدَها. */
  isNew: boolean;
  /** مناسبةٌ أضافتها الجمعيةُ المعروضةُ لنفسها — تُعدِّلها وتحذفها. */
  own: boolean;
  /** مناسبةٌ من زادٍ أخفتها الجمعيةُ المعروضةُ عن نفسها. */
  hidden: boolean;
};

/**
 * هل المناسبةُ جديدةٌ على العضو؟ ما أُضيف بعد آخر فتحٍ له للصفحة — وإن لم
 * يفتحها قطّ فبعد إشعال التبويب لجمعيته: ما سبق الإشعالَ ليس خبراً.
 */
export function isNewFor(createdAt: Date, seenAt: Date | null, enabledAt: Date | null): boolean {
  const since = seenAt ?? enabledAt;
  if (!since) return false;
  return createdAt.getTime() > since.getTime();
}

/** حدُّ «جديد» نفسُه — لاستعلام العدّ في الخادم. */
export function newSince(seenAt: Date | null, enabledAt: Date | null): Date | null {
  return seenAt ?? enabledAt ?? null;
}

function addDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** هل تقع المناسبةُ (يوماً أو فترةً) على هذا اليوم؟ */
export function coversDay(e: Pick<CalendarEventView, "startsOn" | "endsOn">, day: string): boolean {
  return day >= e.startsOn && day <= (e.endsOn ?? e.startsOn);
}

/** هل تمسّ المناسبةُ المدى [from, to]؟ */
export function overlaps(e: Pick<CalendarEventView, "startsOn" | "endsOn">, from: string, to: string): boolean {
  return e.startsOn <= to && (e.endsOn ?? e.startsOn) >= from;
}

/**
 * مناسباتُ كلِّ يومٍ في المدى — والفترةُ تُكتب في كلِّ أيامها.
 * والترتيبُ داخل اليوم: الأيامُ المفردةُ قبل الفترات (هي الخبر)، ثمّ بالعنوان.
 */
export function eventsByDay<T extends Pick<CalendarEventView, "startsOn" | "endsOn" | "title">>(
  events: T[],
  from: string,
  to: string
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const e of events) {
    let day = e.startsOn < from ? from : e.startsOn;
    const last = (e.endsOn ?? e.startsOn) > to ? to : e.endsOn ?? e.startsOn;
    while (day <= last) {
      const list = map.get(day) ?? [];
      list.push(e);
      map.set(day, list);
      day = addDay(day);
    }
  }
  for (const list of map.values()) {
    list.sort((a, b) => Number(!!a.endsOn) - Number(!!b.endsOn) || a.title.localeCompare(b.title, "ar"));
  }
  return map;
}

/** ترتيبُ القائمة: بيوم البدء ثمّ بالعنوان. */
export function compareEvents(a: CalendarEventView, b: CalendarEventView): number {
  return a.startsOn.localeCompare(b.startsOn) || a.title.localeCompare(b.title, "ar");
}

/** تنظيفُ مُدخَل مناسبةٍ من الشاشة — يُرجع رسالةَ خطأٍ أو القيمَ النظيفة. */
export function cleanEventInput(raw: {
  title?: unknown;
  description?: unknown;
  startsOn?: unknown;
  endsOn?: unknown;
  category?: unknown;
  approximate?: unknown;
}):
  | { error: string }
  | {
      value: {
        title: string;
        description: string | null;
        startsOn: string;
        endsOn: string | null;
        category: CalendarCategory;
        approximate: boolean;
      };
    } {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const title = typeof raw.title === "string" ? raw.title.trim().replace(/\s+/g, " ") : "";
  if (!title) return { error: "اكتب اسم المناسبة" };
  if (title.length > 200) return { error: "اسم المناسبة طويل جداً" };
  const startsOn = typeof raw.startsOn === "string" ? raw.startsOn : "";
  if (!iso.test(startsOn) || isNaN(Date.parse(startsOn))) return { error: "اختر تاريخ المناسبة" };
  let endsOn = typeof raw.endsOn === "string" && raw.endsOn ? raw.endsOn : null;
  if (endsOn && (!iso.test(endsOn) || isNaN(Date.parse(endsOn)))) return { error: "تاريخ النهاية غير صحيح" };
  if (endsOn && endsOn < startsOn) return { error: "تاريخ النهاية قبل تاريخ البداية" };
  if (endsOn === startsOn) endsOn = null;
  const description =
    typeof raw.description === "string" && raw.description.trim() ? raw.description.trim().slice(0, 2000) : null;
  return {
    value: {
      title,
      description,
      startsOn,
      endsOn,
      category: toCategory(typeof raw.category === "string" ? raw.category : null),
      approximate: raw.approximate === true,
    },
  };
}
