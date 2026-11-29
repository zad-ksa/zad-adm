"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import EventsCalendar from "@/components/calendar/EventsCalendar";
import { notify } from "@/components/console/toastBus";
import type { CalendarEventView } from "@/lib/calendarEvents";
import { markCalendarSeen, setPortalCalendarMark } from "@/app/actions/calendarPortal";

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
  const router = useRouter();
  const seen = useRef(false);

  useEffect(() => {
    if (seen.current) return;
    seen.current = true;
    void markCalendarSeen(charityId).then((res) => {
      if ("success" in res) router.refresh();
    });
  }, [charityId, router]);

  const toggleMark = async (e: CalendarEventView) => {
    const next = !e.marked;
    setEvents((list) => list.map((x) => (x.id === e.id ? { ...x, marked: next } : x)));
    const res = await setPortalCalendarMark(charityId, e.id, next);
    if ("error" in res) {
      notify("error", res.error ?? "تعذّر الحفظ");
      setEvents((list) => list.map((x) => (x.id === e.id ? { ...x, marked: !next } : x)));
    }
  };

  return <EventsCalendar events={events} today={today} markable onToggleMark={toggleMark} />;
}
