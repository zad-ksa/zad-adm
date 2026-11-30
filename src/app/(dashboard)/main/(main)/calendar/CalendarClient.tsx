"use client";

import { useState, useTransition } from "react";
import { Building2, CalendarPlus, Eye } from "lucide-react";
import EventsCalendar from "@/components/calendar/EventsCalendar";
import EventFormDialog, { draftOf, emptyDraft, inputOf, type EventDraft } from "@/components/calendar/EventFormDialog";
import { Dialog } from "@/components/console/Dialog";
import Select from "@/components/console/Select";
import Switch from "@/components/console/Switch";
import { btn } from "@/components/console/ui";
import { notify } from "@/components/console/toastBus";
import { confirmAction } from "@/components/console/confirmBus";
import { CALENDAR_FROM, type CalendarEventView } from "@/lib/calendarEvents";
import {
  createCalendarEvent,
  deleteCalendarEvent,
  getCalendarForCharity,
  listCalendarCharities,
  setCalendarMark,
  setCharityCalendarEnabled,
  updateCalendarEvent,
} from "@/app/actions/calendar";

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
  const [draft, setDraft] = useState<EventDraft | null>(null);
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
      const input = inputOf(draft);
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
      message: e.own
        ? `ستُحذف «${e.title}» من تقويم الجمعية التي أضافتها.`
        : `ستُحذف «${e.title}» من التقويم عند زاد وعند الجمعيات.`,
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
      <button
        type="button"
        onClick={() => setDraft(emptyDraft(today < CALENDAR_FROM ? CALENDAR_FROM : today))}
        className={btn.primary}
      >
        <CalendarPlus className="size-4" />
        إضافة مناسبة
      </button>
    </>
  ) : null;

  return (
    <>
      <EventsCalendar
        events={events}
        today={today}
        markable={!!charityId}
        markLabel={charityId ? `مرتبطة بـ${charities.find((c) => c.id === charityId)?.name ?? "الجمعية"}` : undefined}
        onToggleMark={canManage && charityId ? toggleMark : undefined}
        onEdit={canManage ? (e) => setDraft(draftOf(e)) : undefined}
        onDelete={canManage ? remove : undefined}
        onAddOn={canManage ? (day) => setDraft(emptyDraft(day)) : undefined}
        toolbar={toolbar}
      />

      {draft && (
        <EventFormDialog
          draft={draft}
          onChange={setDraft}
          onClose={() => setDraft(null)}
          onSave={save}
          saving={saving}
          showCategory={draft.category !== "CHARITY"}
        />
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
