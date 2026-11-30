"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus } from "lucide-react";
import EventsCalendar from "@/components/calendar/EventsCalendar";
import EventFormDialog, { draftOf, emptyDraft, inputOf, type EventDraft } from "@/components/calendar/EventFormDialog";
import { btn } from "@/components/console/ui";
import { notify } from "@/components/console/toastBus";
import { confirmAction } from "@/components/console/confirmBus";
import { CALENDAR_FROM, type CalendarEventView } from "@/lib/calendarEvents";
import {
  createPortalCalendarEvent,
  deletePortalCalendarEvent,
  getPortalCalendar,
  markCalendarSeen,
  setPortalCalendarHidden,
  setPortalCalendarMark,
  updatePortalCalendarEvent,
} from "@/app/actions/calendarPortal";

export default function PortalCalendarClient({
  charityId,
  initialEvents,
  today,
}: {
  charityId: string;
  initialEvents: CalendarEventView[];
  today: string;
}) {
  // الحالةُ من أوّل تحميلٍ لا من كلِّ تحديث: بعد تسجيل الفتح يُحدَّث الشريطُ
  // فتزول شارتُه، ويبقى «جديد» على المناسبات طوال هذه الزيارة.
  const [events, setEvents] = useState(initialEvents);
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [saving, startSaving] = useTransition();
  const router = useRouter();
  const seen = useRef(false);
  const newIds = useRef(new Set(initialEvents.filter((e) => e.isNew).map((e) => e.id)));

  useEffect(() => {
    if (seen.current) return;
    seen.current = true;
    void markCalendarSeen(charityId).then((res) => {
      if ("success" in res) router.refresh();
    });
  }, [charityId, router]);

  /** تحميلٌ بعد إضافةٍ أو تعديل — ويُبقي «جديد» على ما كان جديداً في هذه الزيارة. */
  const reload = async () => {
    const res = await getPortalCalendar(charityId);
    if ("error" in res) notify("error", res.error ?? "تعذّر التحميل");
    else setEvents(res.events.map((e) => ({ ...e, isNew: newIds.current.has(e.id) })));
  };

  const flip = async (
    e: CalendarEventView,
    key: "marked" | "hidden",
    call: (next: boolean) => Promise<{ error?: string } | { success: true }>
  ) => {
    const next = !e[key];
    setEvents((list) => list.map((x) => (x.id === e.id ? { ...x, [key]: next } : x)));
    const res = await call(next);
    if ("error" in res && res.error) {
      notify("error", res.error);
      setEvents((list) => list.map((x) => (x.id === e.id ? { ...x, [key]: !next } : x)));
    } else if (key === "hidden") {
      notify("ok", next ? "أُخفيت عن تقويم جمعيتكم" : "أُعيدت إلى تقويم جمعيتكم");
    }
  };

  const save = () => {
    if (!draft) return;
    startSaving(async () => {
      const input = inputOf(draft);
      const res = draft.id
        ? await updatePortalCalendarEvent(charityId, draft.id, input)
        : await createPortalCalendarEvent(charityId, input);
      if ("error" in res && res.error) {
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
      message: `ستُحذف «${e.title}» من تقويم جمعيتكم.`,
      confirmLabel: "حذف",
      tone: "danger",
    });
    if (!ok) return;
    const res = await deletePortalCalendarEvent(charityId, e.id);
    if ("error" in res && res.error) notify("error", res.error);
    else {
      notify("ok", "تم الحذف");
      setEvents((list) => list.filter((x) => x.id !== e.id));
    }
  };

  const add = (day: string) => setDraft(emptyDraft(day < CALENDAR_FROM ? CALENDAR_FROM : day, "CHARITY"));

  return (
    <>
      <EventsCalendar
        events={events}
        today={today}
        markable
        onToggleMark={(e) => flip(e, "marked", (next) => setPortalCalendarMark(charityId, e.id, next))}
        onToggleHidden={(e) => flip(e, "hidden", (next) => setPortalCalendarHidden(charityId, e.id, next))}
        canEdit={(e) => e.own}
        onEdit={(e) => setDraft(draftOf(e))}
        onDelete={remove}
        onAddOn={add}
        toolbar={
          <button type="button" onClick={() => add(today)} className={btn.primary}>
            <CalendarPlus className="size-4" />
            إضافة مناسبة
          </button>
        }
      />
      {draft && (
        <EventFormDialog
          draft={draft}
          onChange={setDraft}
          onClose={() => setDraft(null)}
          onSave={save}
          saving={saving}
          showCategory={false}
        />
      )}
    </>
  );
}
