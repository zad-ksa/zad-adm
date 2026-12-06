"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { AuthError, requireEmployee, requirePermission } from "@/lib/guards";
import { logAudit } from "@/lib/auditLog";
import { cleanEventInput } from "@/lib/calendarEvents";
import { loadCalendarEvents } from "@/lib/calendarData";

/**
 * أفعالُ التقويم من جهة زاد.
 *
 * يراه كلُّ موظَّف، والإضافةُ والتعديلُ والحذفُ وإظهارُه للجمعيات وعلاماتُها
 * نيابةً عنها بصلاحيّة `manage_calendar`. وأفعالُ الجمعية في `calendarPortal.ts`:
 * حارسُها عضويّةٌ لا صلاحيةُ موظَّف.
 */

type Session = Awaited<ReturnType<typeof requireEmployee>>;

async function guard<R>(permission: string | null, run: (session: Session) => Promise<R>): Promise<R | { error: string }> {
  try {
    const session = permission ? await requirePermission(permission) : await requireEmployee();
    return await run(session);
  } catch (error) {
    if (error instanceof AuthError) return { error: error.message || "غير مصرح" };
    console.error("calendar action", error);
    return { error: "تعذّر الحفظ — تأكد من تطبيق prisma/sql/calendar.sql" };
  }
}

function revalidateCalendar() {
  revalidatePath("/main/calendar");
  revalidatePath("/portal", "layout");
}

const dateOf = (iso: string) => new Date(`${iso}T00:00:00Z`);

export type CalendarEventInput = {
  title: string;
  description?: string | null;
  startsOn: string;
  endsOn?: string | null;
  category: string;
  approximate?: boolean;
};

export async function createCalendarEvent(input: CalendarEventInput) {
  return guard("manage_calendar", async (session) => {
    const clean = cleanEventInput(input);
    if ("error" in clean) return clean;
    // ومناسبةُ زادٍ مشتركةٌ دائماً: «مناسبات الجمعية» تصنيفُ ما تضيفه الجمعيةُ لنفسها.
    const v = { ...clean.value, category: clean.value.category === "CHARITY" ? ("OTHER" as const) : clean.value.category };
    const row = await prisma.calendarEvent.create({
      data: {
        ...v,
        startsOn: dateOf(v.startsOn),
        endsOn: v.endsOn ? dateOf(v.endsOn) : null,
        createdById: session.id,
        createdByName: session.name ?? null,
      },
      select: { id: true },
    });
    revalidateCalendar();
    return { success: true as const, id: row.id };
  });
}

export async function updateCalendarEvent(id: string, input: CalendarEventInput) {
  return guard("manage_calendar", async () => {
    const clean = cleanEventInput(input);
    if ("error" in clean) return clean;
    const owner = await prisma.calendarEvent.findUnique({ where: { id }, select: { charityId: true } });
    if (!owner) return { error: "المناسبة غير موجودة" };
    // مناسبةُ الجمعية تبقى في تصنيفها، ومناسبةُ زادٍ لا تُنقل إليه.
    const category = owner.charityId ? "CHARITY" : clean.value.category === "CHARITY" ? "OTHER" : clean.value.category;
    const v = { ...clean.value, category };
    // والتعديلُ لا يُحدِّث `createdAt`: «جديد» للمُضاف لا للمُعدَّل.
    await prisma.calendarEvent.update({
      where: { id },
      data: { ...v, startsOn: dateOf(v.startsOn), endsOn: v.endsOn ? dateOf(v.endsOn) : null },
    });
    revalidateCalendar();
    return { success: true as const };
  });
}

export async function deleteCalendarEvent(id: string) {
  return guard("manage_calendar", async (session) => {
    const row = await prisma.calendarEvent.delete({ where: { id }, select: { title: true } });
    await logAudit({
      actorType: "EMPLOYEE",
      actorId: session.id,
      actorName: session.name ?? null,
      action: "DELETE",
      targetType: "CalendarEvent",
      targetId: id,
      metadata: { title: row.title },
    });
    revalidateCalendar();
    return { success: true as const };
  });
}

/** الجمعياتُ وحالُ التقويم عندها — لنافذة الإظهار. */
export async function listCalendarCharities() {
  return guard("manage_calendar", async () => {
    const charities = await prisma.charity.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, calendarEnabled: true },
    });
    return { success: true as const, charities };
  });
}

/** إظهارُ التبويب لجمعيةٍ أو إخفاؤه. ووقتُ الإشعال يُكتب: ما قبله لا يُعدّ «جديداً». */
export async function setCharityCalendarEnabled(charityId: string, enabled: boolean) {
  return guard("manage_calendar", async (session) => {
    const current = await prisma.charity.findUnique({
      where: { id: charityId },
      select: { name: true, calendarEnabled: true, calendarEnabledAt: true },
    });
    if (!current) return { error: "الجمعية غير موجودة" };
    await prisma.charity.update({
      where: { id: charityId },
      data: {
        calendarEnabled: enabled,
        // أوّلُ إشعالٍ وحدَه يُكتب وقتُه: إطفاءٌ ثمّ إشعالٌ لا يمحو «جديداً» لم يُرَ.
        ...(enabled && !current.calendarEnabledAt ? { calendarEnabledAt: new Date() } : {}),
      },
    });
    await logAudit({
      actorType: "EMPLOYEE",
      actorId: session.id,
      actorName: session.name ?? null,
      action: "PERMISSION_CHANGE",
      targetType: "Charity",
      targetId: charityId,
      metadata: { charity: current.name, calendarEnabled: enabled },
    });
    revalidateCalendar();
    return { success: true as const };
  });
}

/** مناسباتُ التقويم بعلامات جمعيةٍ بعينها — حين يختارها موظَّفٌ في الصفحة. */
export async function getCalendarForCharity(charityId: string | null) {
  return guard(null, async () => {
    const events = await loadCalendarEvents({ charityId });
    return { success: true as const, events };
  });
}

/** «مرتبطة بالجمعية» نيابةً عنها — تُوضع أو تُرفع. */
export async function setCalendarMark(eventId: string, charityId: string, marked: boolean) {
  return guard("manage_calendar", async (session) => {
    if (marked) {
      await prisma.calendarEventCharity.upsert({
        where: { eventId_charityId: { eventId, charityId } },
        create: { eventId, charityId, markedSide: "ZAD", markedByName: session.name ?? null },
        update: {},
      });
    } else {
      await prisma.calendarEventCharity.deleteMany({ where: { eventId, charityId } });
    }
    revalidateCalendar();
    return { success: true as const };
  });
}
