import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/permissions";
import { PageHeader } from "@/components/console/layout";
import { Note } from "@/components/console/ui";
import { loadCalendarEvents, riyadhToday } from "@/lib/calendarData";
import CalendarClient from "./CalendarClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "التقويم" };

/**
 * التقويمُ المشترك من جهة زاد — يراه كلُّ موظَّف، ويحرّره حاملُ «التقويم».
 */
export default async function CalendarPage() {
  const session = await getSession();
  if (!session?.id) redirect("/login");
  if (session.userType === "CHARITY_USER") redirect("/");

  const canManage = hasPermission(session.role, session.permissions || [], "manage_calendar");
  const header = (
    <PageHeader
      icon={<CalendarDays className="size-5" />}
      title="التقويم"
      description="ديسمبر ٢٠٢٦ وعام ٢٠٢٧: الدراسة والإجازات والمواسم والأيام الوطنية والعالمية"
    />
  );

  const data = await Promise.all([
    loadCalendarEvents({}),
    canManage
      ? prisma.charity.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } })
      : Promise.resolve([]),
  ]).catch((error) => {
    console.error("calendar page", error);
    return null;
  });

  if (!data) {
    return (
      <div className="space-y-4" dir="rtl">
        {header}
        <Note tone="warn">لم يُنشأ التقويم في قاعدة البيانات بعد — شغّل prisma/sql/calendar.sql ثم calendar-seed.sql.</Note>
      </div>
    );
  }

  const [events, charities] = data;
  return (
    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500" dir="rtl">
      {header}
      <CalendarClient initialEvents={events} today={riyadhToday()} canManage={canManage} charities={charities} />
    </div>
  );
}
