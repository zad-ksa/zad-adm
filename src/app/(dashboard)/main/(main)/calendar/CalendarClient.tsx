"use client";

import { useState, useTransition } from "react";
import { Building2, CalendarPlus, Eye } from "lucide-react";
import EventsCalendar from "@/components/calendar/EventsCalendar";
import { Dialog } from "@/components/console/Dialog";
import DateField from "@/components/console/DateField";
import Select from "@/components/console/Select";
import Switch from "@/components/console/Switch";
import { Field, btn, cx, field } from "@/components/console/ui";
import { notify } from "@/components/console/toastBus";
import { confirmAction } from "@/components/console/confirmBus";
import {
  CALENDAR_CATEGORIES,
  CALENDAR_FROM,
  CALENDAR_TO,
  type CalendarCategory,
  type CalendarEventView,
} from "@/lib/calendarEvents";
import {
  createCalendarEvent,
  deleteCalendarEvent,
  getCalendarForCharity,
  listCalendarCharities,
  setCalendarMark,
  setCharityCalendarEnabled,
  updateCalendarEvent,
} from "@/app/actions/calendar";

type Draft = {
  id: string | null;
  title: string;
  description: string;
  startsOn: string;
  endsOn: string;
  category: CalendarCategory;
  approximate: boolean;
};

const emptyDraft = (day: string): Draft => ({
  id: null,
  title: "",
  description: "",
  startsOn: day,
  endsOn: "",
  category: "OTHER",
  approximate: false,
});

export default function CalendarClient({
  initialEvents,
  today,
  canManage,
  charities,
}: {
  initialEvents: CalendarEventView[];
  today: string;
  canManage: boolean;
  charities: { id: string; name: string }[];
}) {
  const [events, setEvents] = useState(initialEvents);
  const [charityId, setCharityId] = useState<string>("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, startSaving] = useTransition();
  const [visibility, setVisibility] = useState<{ id: string; name: string; calendarEnabled: boolean }[] | null>(null);
  const [busyCharity, setBusyCharity] = useState<string | null>(null);

  const reload = async (forCharity = charityId) => {
    const res = await getCalendarForCharity(forCharity || null);
    if ("error" in res) notify("error", res.error);
    else setEvents(res.events);
  };

  const chooseCharity = (id: string) => {
    setCharityId(id);
    void reload(id);
  };

  const toggleMark = async (e: CalendarEventView) => {
    if (!charityId) return;
    const next = !e.marked;
    setEvents((list) => list.map((x) => (x.id === e.id ? { ...x, marked: next } : x)));
    const res = await setCalendarMark(e.id, charityId, next);
    if ("error" in res) {
      notify("error", res.error);
      setEvents((list) => list.map((x) => (x.id === e.id ? { ...x, marked: !next } : x)));
    }
  };

  const save = () => {
    if (!draft) return;
    startSaving(async () => {
      const input = {
        title: draft.title,
        description: draft.description,
        startsOn: draft.startsOn,
        endsOn: draft.endsOn || null,
        category: draft.category,
        approximate: draft.approximate,
      };
      const res = draft.id ? await updateCalendarEvent(draft.id, input) : await createCalendarEvent(input);
      if ("error" in res) {
        notify("error", res.error);
        return;
      }
      notify("ok", draft.id ? "تم حفظ التعديل" : "تمت إضافة المناسبة");
      setDraft(null);
      await reload();
    });
  };

  const remove = async (e: CalendarEventView) => {
    const ok = await confirmAction({
      title: "حذف المناسبة",
      message: `ستُحذف «${e.title}» من التقويم عند زاد وعند الجمعيات.`,
      confirmLabel: "حذف",
      tone: "danger",
    });
    if (!ok) return;
    const res = await deleteCalendarEvent(e.id);
    if ("error" in res) notify("error", res.error);
    else {
      notify("ok", "تم الحذف");
      setEvents((list) => list.filter((x) => x.id !== e.id));
    }
  };

  const openVisibility = async () => {
    const res = await listCalendarCharities();
    if ("error" in res) notify("error", res.error);
    else setVisibility(res.charities);
  };

  const flipVisibility = async (id: string, next: boolean) => {
    setBusyCharity(id);
    setVisibility((list) => list?.map((c) => (c.id === id ? { ...c, calendarEnabled: next } : c)) ?? null);
    const res = await setCharityCalendarEnabled(id, next);
    setBusyCharity(null);
    if ("error" in res) {
      notify("error", res.error ?? "تعذّر الحفظ");
      setVisibility((list) => list?.map((c) => (c.id === id ? { ...c, calendarEnabled: !next } : c)) ?? null);
    }
  };

  const toolbar = canManage ? (
    <>
      <div className="w-56">
        <Select
          placeholder="علامات جمعية…"
          value={charityId}
          onSelect={chooseCharity}
          options={[{ value: "", label: "بدون جمعية" }, ...charities.map((c) => ({ value: c.id, label: c.name }))]}
        />
      </div>
      <button type="button" onClick={openVisibility} className={btn.secondary}>
        <Eye className="size-4" />
        الجمعيات
      </button>
      <button type="button" onClick={() => setDraft(emptyDraft(today < CALENDAR_FROM ? CALENDAR_FROM : today))} className={btn.primary}>
        <CalendarPlus className="size-4" />
        إضافة مناسبة
      </button>
    </>
  ) : null;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));

  return (
    <>
      <EventsCalendar
        events={events}
        today={today}
        markable={!!charityId}
        markLabel={charityId ? `مرتبطة بـ${charities.find((c) => c.id === charityId)?.name ?? "الجمعية"}` : undefined}
        onToggleMark={canManage && charityId ? toggleMark : undefined}
        onEdit={
          canManage
            ? (e) =>
                setDraft({
                  id: e.id,
                  title: e.title,
                  description: e.description ?? "",
                  startsOn: e.startsOn,
                  endsOn: e.endsOn ?? "",
                  category: e.category,
                  approximate: e.approximate,
                })
            : undefined
        }
        onDelete={canManage ? remove : undefined}
        onAddOn={canManage ? (day) => setDraft(emptyDraft(day)) : undefined}
        toolbar={toolbar}
      />

      {draft && (
        <Dialog
          size="md"
          icon={<CalendarPlus className="size-5" />}
          title={draft.id ? "تعديل مناسبة" : "إضافة مناسبة"}
          onClose={() => setDraft(null)}
          busy={saving}
          closeOnBackdrop={false}
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          footer={
            <div className="flex w-full justify-end gap-2">
              <button type="button" onClick={() => setDraft(null)} className={btn.secondary} disabled={saving}>
                إلغاء
              </button>
              <button type="submit" className={btn.primary} disabled={saving}>
                {saving ? "جارٍ الحفظ…" : "حفظ"}
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <Field id="ev-title" label="اسم المناسبة" required>
              <input id="ev-title" className={field} value={draft.title} onChange={(e) => set("title", e.target.value)} autoFocus />
            </Field>
            <Field id="ev-cat" label="التصنيف" required>
              <div className="flex flex-wrap gap-1.5">
                {CALENDAR_CATEGORIES.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => set("category", c.key)}
                    aria-pressed={draft.category === c.key}
                    className={cx(
                      "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-caption font-medium transition",
                      draft.category === c.key ? c.chip : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                    )}
                  >
                    <span className={cx("size-2 rounded-full", c.dot)} />
                    {c.label}
                  </button>
                ))}
              </div>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="ev-start" label="التاريخ" required>
                <DateField id="ev-start" value={draft.startsOn} onChange={(v) => set("startsOn", v)} min={CALENDAR_FROM} max={CALENDAR_TO} />
              </Field>
              <Field id="ev-end" label="إلى (للفترات)">
                <DateField
                  id="ev-end"
                  value={draft.endsOn}
                  onChange={(v) => set("endsOn", v)}
                  min={draft.startsOn || CALENDAR_FROM}
                  max={CALENDAR_TO}
                  placeholder="يوم واحد"
                />
              </Field>
            </div>
            <Switch checked={draft.approximate} onChange={(v) => set("approximate", v)} label="تاريخ تقريبي" />
            <Field id="ev-desc" label="الوصف">
              <textarea
                id="ev-desc"
                rows={3}
                className={cx(field, "h-auto py-2 leading-6")}
                value={draft.description}
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>
          </div>
        </Dialog>
      )}

      {visibility && (
        <Dialog size="md" icon={<Building2 className="size-5" />} title="إظهار التقويم للجمعيات" onClose={() => setVisibility(null)}>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibility.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate text-body font-medium">{c.name}</span>
                <Switch
                  checked={c.calendarEnabled}
                  onChange={(v) => flipVisibility(c.id, v)}
                  busy={busyCharity === c.id}
                  label={c.calendarEnabled ? "ظاهر" : "مخفي"}
                />
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  );
}
