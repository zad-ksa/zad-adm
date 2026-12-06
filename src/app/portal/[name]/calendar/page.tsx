import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { getSession } from "@/lib/auth";
import { PageHeader } from "@/components/console/layout";
import { Note } from "@/components/console/ui";
import { resolveCharityPortal } from "@/lib/portalAccess";
import { isCalendarEnabled, loadCalendarEvents, riyadhToday } from "@/lib/calendarData";
import PortalCalendarClient from "./PortalCalendarClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }): Promise<Metadata> {
  const { name } = await params;
  return { title: `التقويم | ${decodeURIComponent(name)}` };
}

/**
 * التقويمُ في بوّابة الجمعية: تقرؤه كلُّ عضويّةٍ، وتُعلِّم ما يرتبط بجمعيتها.
 * و«جديد» يُحسب قبل تسجيل هذا الفتح، فيبقى ظاهراً طوال الزيارة ويزول بعدها.
 */
export default async function PortalCalendarPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const session = await getSession();
  if (!session || session.userType !== "CHARITY_USER") redirect("/");

  const { charity } = await resolveCharityPortal(name);
  const header = (
    <PageHeader
      icon={<CalendarDays className="size-5" />}
      title="التقويم"
      description="المناسبات والإجازات والمواسم والأيام الوطنية والعالمية"
    />
  );

  if (!(await isCalendarEnabled(charity.id))) {
    return (
      <div className="space-y-4" dir="rtl">
        {header}
        <Note tone="warn">لم يفعل التقويم لجمعيتكم بعد.</Note>
      </div>
    );
  }

  const events = await loadCalendarEvents({
    charityId: charity.id,
    member: { charityUserId: session.id, charityId: charity.id },
  });

  return (
    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500" dir="rtl">
      {header}
      <PortalCalendarClient charityId={charity.id} initialEvents={events} today={riyadhToday()} />
    </div>
  );
}
