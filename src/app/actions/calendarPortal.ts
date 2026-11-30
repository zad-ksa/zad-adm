"use server";

import { prisma } from "@/lib/db";
import { AuthError, requireCharityMembership } from "@/lib/guards";
import { isCalendarEnabled, loadCalendarEvents } from "@/lib/calendarData";
import { cleanEventInput } from "@/lib/calendarEvents";

/**
 * أفعالُ التقويم من جهة الجمعية: علامةُ «مرتبطة بالجمعية»، وتسجيلُ الفتح.
 *
 * والحارسُ عضويّةٌ نشطةٌ في الجمعية، والتبويبُ مُشعَلٌ لها — فرابطٌ يُنادى
 * مباشرةً لا يعمل لجمعيةٍ لم يُظهَر لها التقويم. ولا صلاحيّةَ فوق العضويّة:
 * كلُّ عضوٍ يُعلِّم، كما قرّر صاحبُ الخدمة.
 */

type Access =
  | { error: string }
  | { session: Awaited<ReturnType<typeof requireCharityMembership>>["session"]; membershipId: string };

async function guard(charityId: string): Promise<Access> {
  try {
    const { session, membershipId } = await requireCharityMembership(charityId);
    if (!(await isCalendarEnabled(charityId))) return { error: "لم يفعل التقويم لجمعيتكم" };
    return { session, membershipId };
  } catch (error) {
    if (error instanceof AuthError) return { error: error.message || "غير مصرح" };
    throw error;
  }
}

/** فتحُ الصفحة: يُسجَّل، فيزول «جديد» عند هذا العضو وحدَه. */
export async function markCalendarSeen(charityId: string) {
  const access = await guard(charityId);
  if ("error" in access) return access;
  try {
    await prisma.charityUserCharity.update({
      where: { id: access.membershipId },
      data: { calendarSeenAt: new Date() },
    });
    return { success: true as const };
  } catch (error) {
    console.error("markCalendarSeen", error);
    return { error: "تعذّر التسجيل" };
  }
}

/** «مرتبطة بالجمعية» — تُوضع أو تُرفع، ويراها زادٌ كذلك. */
export async function setPortalCalendarMark(charityId: string, eventId: string, marked: boolean) {
  const access = await guard(charityId);
  if ("error" in access) return access;
  try {
    if (marked) {
      await prisma.calendarEventCharity.upsert({
        where: { eventId_charityId: { eventId, charityId } },
        create: { eventId, charityId, markedSide: "CHARITY", markedByName: access.session.name ?? null },
        update: {},
      });
    } else {
      await prisma.calendarEventCharity.deleteMany({ where: { eventId, charityId } });
    }
    return { success: true as const };
  } catch (error) {
    console.error("setPortalCalendarMark", error);
    return { error: "تعذّر الحفظ" };
  }
}

/** إخفاءُ مناسبةٍ من زادٍ عن هذه الجمعية وحدَها — أو إعادتُها. */
export async function setPortalCalendarHidden(charityId: string, eventId: string, hidden: boolean) {
  const access = await guard(charityId);
  if ("error" in access) return access;
  try {
    const event = await prisma.calendarEvent.findUnique({ where: { id: eventId }, select: { charityId: true } });
    // مناسبةُ الجمعية نفسِها تُحذف لا تُخفى، ومناسبةُ جمعيةٍ أخرى ليست لها.
    if (!event || event.charityId) return { error: "المناسبة غير موجودة" };
    if (hidden) {
      await prisma.calendarEventHidden.upsert({
        where: { eventId_charityId: { eventId, charityId } },
        create: { eventId, charityId, hiddenByName: access.session.name ?? null },
        update: {},
      });
    } else {
      await prisma.calendarEventHidden.deleteMany({ where: { eventId, charityId } });
    }
    return { success: true as const };
  } catch (error) {
    console.error("setPortalCalendarHidden", error);
    return { error: "تعذّر الحفظ" };
  }
}

type PortalEventInput = {
  title: string;
  description?: string | null;
  startsOn: string;
  endsOn?: string | null;
};

const dateOf = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** مناسبةٌ تضيفها الجمعيةُ لنفسها — لا تراها جمعيةٌ غيرُها، وتصنيفُها ثابت. */
function cleanPortalInput(input: PortalEventInput) {
  const clean = cleanEventInput({ ...input, category: "CHARITY", approximate: false });
  if ("error" in clean) return clean;
  const v = clean.value;
  return {
    data: {
      title: v.title,
      description: v.description,
      startsOn: dateOf(v.startsOn),
      endsOn: v.endsOn ? dateOf(v.endsOn) : null,
      category: "CHARITY",
      approximate: false,
    },
  };
}

/** المناسبةُ للجمعية نفسِها؟ — من صفِّها لا من مُدخَل المتصفّح. */
async function ownEvent(charityId: string, eventId: string) {
  const event = await prisma.calendarEvent.findUnique({ where: { id: eventId }, select: { charityId: true } });
  return !!event && event.charityId === charityId;
}

export async function createPortalCalendarEvent(charityId: string, input: PortalEventInput) {
  const access = await guard(charityId);
  if ("error" in access) return access;
  const clean = cleanPortalInput(input);
  if ("error" in clean) return clean;
  try {
    const row = await prisma.calendarEvent.create({
      data: { ...clean.data, charityId, createdById: null, createdByName: access.session.name ?? null },
      select: { id: true },
    });
    return { success: true as const, id: row.id };
  } catch (error) {
    console.error("createPortalCalendarEvent", error);
    return { error: "تعذّر الحفظ" };
  }
}

export async function updatePortalCalendarEvent(charityId: string, eventId: string, input: PortalEventInput) {
  const access = await guard(charityId);
  if ("error" in access) return access;
  if (!(await ownEvent(charityId, eventId))) return { error: "لا تُعدَّل إلا مناسبات جمعيتكم" };
  const clean = cleanPortalInput(input);
  if ("error" in clean) return clean;
  try {
    await prisma.calendarEvent.update({ where: { id: eventId }, data: clean.data });
    return { success: true as const };
  } catch (error) {
    console.error("updatePortalCalendarEvent", error);
    return { error: "تعذّر الحفظ" };
  }
}

export async function deletePortalCalendarEvent(charityId: string, eventId: string) {
  const access = await guard(charityId);
  if ("error" in access) return access;
  if (!(await ownEvent(charityId, eventId))) return { error: "لا تُحذف إلا مناسبات جمعيتكم" };
  try {
    await prisma.calendarEvent.delete({ where: { id: eventId } });
    return { success: true as const };
  } catch (error) {
    console.error("deletePortalCalendarEvent", error);
    return { error: "تعذّر الحذف" };
  }
}

/** المناسباتُ بعد إضافةٍ أو تعديل — بعلامات الجمعية وإخفائها. */
export async function getPortalCalendar(charityId: string) {
  const access = await guard(charityId);
  if ("error" in access) return access;
  try {
    return { success: true as const, events: await loadCalendarEvents({ charityId }) };
  } catch (error) {
    console.error("getPortalCalendar", error);
    return { error: "تعذّر التحميل" };
  }
}
