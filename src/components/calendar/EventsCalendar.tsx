"use client";

import { useMemo, useState } from "react";
import { CalendarDays, Eye, EyeOff, Pencil, Sparkles, Star, Trash2 } from "lucide-react";
import { Dialog } from "@/components/console/Dialog";
import { Segmented } from "@/components/console/layout";
import { Badge, btn, cx } from "@/components/console/ui";
import { WEEKDAY_LABELS } from "@/lib/attendanceTime";
import {
  WEEKDAY_INITIALS,
  formatDateWithWeekday,
  formatDayMonth,
  monthGrid,
  monthLabel,
  toISODate,
  type MonthKey,
} from "@/lib/calendarGrid";
import {
  CALENDAR_CATEGORIES,
  CALENDAR_FROM,
  CALENDAR_TO,
  categoryOf,
  compareEvents,
  eventsByDay,
  overlaps,
  type CalendarCategory,
  type CalendarEventView,
} from "@/lib/calendarEvents";

/**
 * التقويمُ المشترك — رسمٌ واحدٌ للطرفين: زادٌ تُضيف وتُعدِّل، والجمعيةُ تقرأ
 * وتُعلِّم «مرتبطة بالجمعية». والفرقُ في الدوالّ المُمرَّرة لا في الرسم.
 */

const HIJRI = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function hijriOf(iso: string): string {
  try {
    return HIJRI.format(new Date(`${iso}T00:00:00Z`));
  } catch {
    return "";
  }
}

function monthKeyOf(iso: string): MonthKey {
  return { year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) - 1 };
}

function rangeOf({ year, month }: MonthKey): { from: string; to: string } {
  const from = toISODate(new Date(Date.UTC(year, month, 1)));
  const to = toISODate(new Date(Date.UTC(year, month + 1, 0)));
  return { from, to };
}

const FIRST = monthKeyOf(CALENDAR_FROM);
const LAST = monthKeyOf(CALENDAR_TO);
const keyNum = (k: MonthKey) => k.year * 12 + k.month;

/** «من … إلى …» أو اليومُ وحدَه. */
export function eventDates(e: Pick<CalendarEventView, "startsOn" | "endsOn">): string {
  if (!e.endsOn) return formatDateWithWeekday(e.startsOn, WEEKDAY_LABELS);
  return `من ${formatDayMonth(e.startsOn, WEEKDAY_LABELS)} إلى ${formatDateWithWeekday(e.endsOn, WEEKDAY_LABELS)}`;
}

export default function EventsCalendar({
  events,
  today,
  markable,
  markLabel = "مرتبطة بالجمعية",
  onToggleMark,
  onEdit,
  onDelete,
  onAddOn,
  canEdit,
  onToggleHidden,
  hiddenLabel = "إخفاء عن جمعيتنا",
  toolbar,
}: {
  events: CalendarEventView[];
  today: string;
  /** تُعرض النجمةُ وفلترُها — حين تكون في السياق جمعية. */
  markable: boolean;
  markLabel?: string;
  onToggleMark?: (event: CalendarEventView) => void;
  onEdit?: (event: CalendarEventView) => void;
  onDelete?: (event: CalendarEventView) => void;
  /** زرُّ إضافةٍ في اليوم — لزادٍ وحدَها. */
  onAddOn?: (day: string) => void;
  /** هل يُعدَّل هذا ويُحذف؟ — الجمعيةُ لا تُعدِّل إلا مناسباتِها. وبلا دالّةٍ: كلُّها. */
  canEdit?: (event: CalendarEventView) => boolean;
  /** إخفاءُ مناسبةٍ من زادٍ عن الجمعية وحدَها — أو إعادتُها. */
  onToggleHidden?: (event: CalendarEventView) => void;
  hiddenLabel?: string;
  toolbar?: React.ReactNode;
}) {
  // السنةُ كلُّها في صفحةٍ واحدة: من شهر اليوم (أو أوّل المدى) إلى آخره.
  // وما فات لا يُعرض: الشهورُ الماضيةُ لا تُرسم، وأيامُ الشهر الجاري الماضيةُ
  // باهتةٌ بلا مناسبات.
  const months = useMemo(() => {
    const t = monthKeyOf(today);
    let k = keyNum(t) < keyNum(FIRST) ? FIRST : t;
    const list: MonthKey[] = [];
    while (keyNum(k) <= keyNum(LAST)) {
      list.push(k);
      k = k.month === 11 ? { year: k.year + 1, month: 0 } : { year: k.year, month: k.month + 1 };
    }
    return list;
  }, [today]);
  const [view, setView] = useState<"year" | "list">("year");
  // التصفيةُ استثناءٌ لا اختيار: كلُّ شيءٍ ظاهرٌ تلقائياً، والمضغوطُ يُخفى.
  const [hidden, setHidden] = useState<Set<CalendarCategory>>(new Set());
  const [onlyMarked, setOnlyMarked] = useState(false);
  // المُخفاةُ عن الجمعية لا تُعرض، إلا حين يُطلب عرضُها لإعادتها.
  const [showHidden, setShowHidden] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      events.filter(
        (e) =>
          (e.endsOn ?? e.startsOn) >= today &&
          !hidden.has(e.category) &&
          (!onlyMarked || e.marked) &&
          // وعند زادٍ تُعرض كلُّها: الإخفاءُ شأنُ الجمعية في تقويمها.
          (!onToggleHidden || (showHidden ? e.hidden : !e.hidden))
      ),
    [events, hidden, onlyMarked, showHidden, onToggleHidden, today]
  );
  const byDay = useMemo(() => eventsByDay(filtered, today, CALENDAR_TO), [filtered, today]);
  const newCount = events.filter((e) => e.isNew).length;
  const hiddenCount = events.filter((e) => e.hidden && (e.endsOn ?? e.startsOn) >= today).length;
  const editable = (e: CalendarEventView) => (canEdit ? canEdit(e) : true);
  const open = openId ? events.find((e) => e.id === openId) ?? null : null;

  const toggleCat = (key: CalendarCategory) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const jump = (k: MonthKey) =>
    document.getElementById(`cal-${k.year}-${k.month}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {months.map((k) => (
            <button
              key={keyNum(k)}
              type="button"
              onClick={() => jump(k)}
              className="h-7 rounded-md px-2 text-caption font-medium text-slate-600 transition hover:bg-primary/10 hover:text-primary dark:text-slate-300"
            >
              {monthLabel(k)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {toolbar}
          <Segmented
            label="طريقة العرض"
            value={view}
            onChange={setView}
            options={[
              { id: "year", label: "السنة" },
              { id: "list", label: "القائمة" },
            ]}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {CALENDAR_CATEGORIES.filter((c) => c.key !== "CHARITY" || markable).map((c) => {
          const on = !hidden.has(c.key);
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => toggleCat(c.key)}
              aria-pressed={on}
              title={on ? "اضغط للإخفاء" : "اضغط للإظهار"}
              className={cx(
                "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-caption font-medium transition",
                on ? c.chip : "border-dashed border-slate-300 bg-white text-slate-400 line-through hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500"
              )}
            >
              <span className={cx("size-2 rounded-full", on ? c.dot : "bg-slate-300 dark:bg-slate-600")} />
              {c.label}
            </button>
          );
        })}
        {markable && (
          <button
            type="button"
            onClick={() => setOnlyMarked((v) => !v)}
            aria-pressed={onlyMarked}
            className={cx(
              "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-caption font-medium transition",
              onlyMarked
                ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            )}
          >
            <Star className="size-3.5" />
            {markLabel} فقط
          </button>
        )}
        {onToggleHidden && (hiddenCount > 0 || showHidden) && (
          <button
            type="button"
            onClick={() => setShowHidden((v) => !v)}
            aria-pressed={showHidden}
            className={cx(
              "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-caption font-medium transition",
              showHidden
                ? "border-slate-400 bg-slate-100 text-slate-800 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            )}
          >
            <EyeOff className="size-3.5" />
            {showHidden ? "رجوع للتقويم" : `المخفية (${hiddenCount})`}
          </button>
        )}
        {newCount > 0 && (
          <span className="ms-auto inline-flex items-center gap-1 text-caption font-semibold text-red-600">
            <Sparkles className="size-3.5" />
            {newCount} جديد
          </span>
        )}
      </div>

      {months.map((k) => {
        const { from, to } = rangeOf(k);
        const monthEvents = filtered.filter((e) => overlaps(e, from, to)).sort(compareEvents);
        return (
          <section key={keyNum(k)} id={`cal-${k.year}-${k.month}`} className="scroll-mt-20 space-y-2">
            <h2 className="sticky top-0 z-10 -mx-1 bg-slate-50/95 px-1 py-1.5 text-section font-semibold backdrop-blur dark:bg-slate-900/95">
              {monthLabel(k)}
            </h2>
            {view === "year" ? (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40">
                  {WEEKDAY_LABELS.map((name, i) => (
                    <div key={name} className="px-2 py-1.5 text-center text-caption font-semibold text-slate-500">
                      <span className="hidden sm:inline">{name}</span>
                      <span className="sm:hidden">{WEEKDAY_INITIALS[i]}</span>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7">
                  {monthGrid(k)
                    .flat()
                    .map((cell) => {
                      if (!cell.inMonth) {
                        return (
                          <div
                            key={cell.date}
                            className="border-b border-s border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40"
                          />
                        );
                      }
                      const past = cell.date < today;
                      const list = past ? [] : byDay.get(cell.date) ?? [];
                      const shown = list.slice(0, 4);
                      return (
                        <div
                          key={cell.date}
                          className={cx(
                            "group relative min-h-[6.5rem] border-b border-s border-slate-100 p-1 dark:border-slate-800",
                            past && "bg-slate-50/60 dark:bg-slate-900/40"
                          )}
                        >
                          <div className="mb-1 flex items-center justify-between">
                            <span
                              className={cx(
                                "grid size-6 place-items-center rounded-full text-caption font-semibold",
                                cell.date === today
                                  ? "bg-primary text-white"
                                  : past
                                    ? "text-slate-300 dark:text-slate-600"
                                    : "text-slate-600 dark:text-slate-300"
                              )}
                            >
                              {cell.day}
                            </span>
                            {onAddOn && !past && cell.date >= CALENDAR_FROM && cell.date <= CALENDAR_TO && (
                              <button
                                type="button"
                                onClick={() => onAddOn(cell.date)}
                                aria-label={`إضافة مناسبة في ${cell.date}`}
                                className="grid size-5 place-items-center rounded-md text-slate-300 opacity-0 transition hover:bg-primary/10 hover:text-primary focus-visible:opacity-100 group-hover:opacity-100"
                              >
                                +
                              </button>
                            )}
                          </div>
                          <div className="space-y-0.5">
                            {shown.map((e) => {
                              const c = categoryOf(e.category);
                              return (
                                <button
                                  key={e.id}
                                  type="button"
                                  onClick={() => setOpenId(e.id)}
                                  title={e.title}
                                  className={cx(
                                    "flex w-full items-center gap-1 rounded border px-1 py-0.5 text-start text-[11px] leading-4 transition hover:shadow-sm",
                                    c.chip,
                                    e.endsOn && "opacity-80"
                                  )}
                                >
                                  {e.marked && <Star className="size-3 shrink-0 fill-amber-400 text-amber-500" />}
                                  <span className="min-w-0 flex-1 truncate">{e.title}</span>
                                  {e.isNew && <span className="size-1.5 shrink-0 rounded-full bg-red-500" />}
                                </button>
                              );
                            })}
                            {list.length > shown.length && (
                              <button
                                type="button"
                                onClick={() => setOpenDay(cell.date)}
                                className="w-full text-start text-[11px] font-medium text-slate-500 hover:text-primary"
                              >
                                +{list.length - shown.length} أخرى
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            ) : monthEvents.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-meta text-slate-500 dark:border-slate-800">
                لا مناسبات في هذا الشهر
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {monthEvents.map((e) => (
                    <EventRow
                      key={e.id}
                      e={e}
                      markable={markable}
                      markLabel={markLabel}
                      onToggleMark={onToggleMark}
                      onOpen={() => setOpenId(e.id)}
                    />
                  ))}
                </ul>
              </div>
            )}
          </section>
        );
      })}

      {openDay && (
        <Dialog
          size="md"
          icon={<CalendarDays className="size-5" />}
          title={formatDateWithWeekday(openDay, WEEKDAY_LABELS)}
          onClose={() => setOpenDay(null)}
        >
          <p className="mb-2 text-meta text-slate-500">{hijriOf(openDay)}</p>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {(byDay.get(openDay) ?? []).map((e) => (
              <EventRow
                key={e.id}
                e={e}
                markable={markable}
                markLabel={markLabel}
                onToggleMark={onToggleMark}
                onOpen={() => {
                  setOpenDay(null);
                  setOpenId(e.id);
                }}
              />
            ))}
          </ul>
        </Dialog>
      )}

      {open && (
        <Dialog
          size="md"
          icon={<CalendarDays className="size-5" />}
          title={open.title}
          onClose={() => setOpenId(null)}
          footer={
            <div className="flex w-full flex-wrap items-center gap-2">
              {markable && onToggleMark && (
                <button type="button" onClick={() => onToggleMark(open)} className={btn.secondary}>
                  <Star className={cx("size-4", open.marked ? "fill-amber-400 text-amber-500" : "text-slate-400")} />
                  {open.marked ? `إلغاء «${markLabel}»` : markLabel}
                </button>
              )}
              {onToggleHidden && !open.own && (
                <button type="button" onClick={() => onToggleHidden(open)} className={btn.secondary}>
                  {open.hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                  {open.hidden ? "إظهار في تقويمنا" : hiddenLabel}
                </button>
              )}
              <span className="flex-1" />
              {onEdit && editable(open) && (
                <button type="button" onClick={() => { setOpenId(null); onEdit(open); }} className={btn.secondary}>
                  <Pencil className="size-4" />
                  تعديل
                </button>
              )}
              {onDelete && editable(open) && (
                <button type="button" onClick={() => { setOpenId(null); onDelete(open); }} className={btn.iconDanger} aria-label="حذف">
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
          }
        >
          <div className="space-y-3 text-body">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={cx("inline-flex h-6 items-center gap-1 rounded-full border px-2.5 text-caption font-medium", categoryOf(open.category).chip)}>
                <span className={cx("size-1.5 rounded-full", categoryOf(open.category).dot)} />
                {categoryOf(open.category).label}
              </span>
              {open.isNew && <Badge tone="danger">جديد</Badge>}
              {open.approximate && <Badge tone="neutral">تاريخ تقريبي</Badge>}
              {open.marked && <Badge tone="gold">{markLabel}</Badge>}
              {open.hidden && <Badge tone="neutral">مخفية عن الجمعية</Badge>}
            </div>
            <div>
              <p className="font-semibold text-slate-800 dark:text-slate-100">{eventDates(open)}</p>
              <p className="text-meta text-slate-500">
                {open.endsOn ? `${hijriOf(open.startsOn)} — ${hijriOf(open.endsOn)}` : hijriOf(open.startsOn)}
              </p>
            </div>
            {open.description && (
              <p className="whitespace-pre-wrap leading-7 text-slate-700 dark:text-slate-300">{open.description}</p>
            )}
            {open.approximate && (
              <p className="text-meta text-slate-500">التاريخ تقريبي: يتبع رؤية الهلال أو لم يُعلن رسمياً بعد.</p>
            )}
          </div>
        </Dialog>
      )}
    </div>
  );
}

function EventRow({
  e,
  markable,
  markLabel,
  onToggleMark,
  onOpen,
}: {
  e: CalendarEventView;
  markable: boolean;
  markLabel: string;
  onToggleMark?: (event: CalendarEventView) => void;
  onOpen: () => void;
}) {
  const c = categoryOf(e.category);
  return (
    <li className="flex items-center gap-2 px-3 py-2">
      {markable && onToggleMark && (
        <button
          type="button"
          onClick={() => onToggleMark(e)}
          aria-label={e.marked ? `إلغاء «${markLabel}»` : markLabel}
          aria-pressed={e.marked}
          className={cx(btn.icon, "size-7")}
        >
          <Star className={cx("size-4", e.marked ? "fill-amber-400 text-amber-500" : "text-slate-300")} />
        </button>
      )}
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-start">
        <span className="w-44 shrink-0 text-caption font-semibold text-slate-600 dark:text-slate-300">
          {e.endsOn ? `${formatDayMonth(e.startsOn)} — ${formatDayMonth(e.endsOn)}` : formatDayMonth(e.startsOn, WEEKDAY_LABELS)}
        </span>
        <span className="min-w-0 flex-1 basis-48 text-meta font-semibold text-slate-800 dark:text-slate-100">{e.title}</span>
        <span className="flex shrink-0 items-center gap-1.5">
          {e.isNew && <Badge tone="danger">جديد</Badge>}
          {e.approximate && <Badge tone="neutral">تقريبي</Badge>}
          {e.hidden && <Badge tone="neutral">مخفية</Badge>}
          <span className={cx("inline-flex h-5 items-center gap-1 rounded-full border px-2 text-caption font-medium", c.chip)}>
            <span className={cx("size-1.5 rounded-full", c.dot)} />
            {c.label}
          </span>
        </span>
      </button>
    </li>
  );
}
