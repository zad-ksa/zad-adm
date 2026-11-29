"use server";

import { prisma } from "@/lib/db";
import { AuthError, requireCharityMembership } from "@/lib/guards";
import { isCalendarEnabled } from "@/lib/calendarData";

/**
 * أفعالُ التقويم من جهة الجمعية: علامةُ «مرتبطة بالجمعية»، وتسجيلُ الفتح.
 *
 * والحارسُ عضويّةٌ نشطةٌ في الجمعية، والتبويبُ مُشعَلٌ لها — فرابطٌ يُنادى
 * مباشرةً لا يعمل لجمعيةٍ لم يُظهَر لها التقويم. ولا صلاحيّةَ فوق العضويّة:
 * كلُّ عضوٍ يُعلِّم، كما قرّر صاحبُ الخدمة.
 */

async function guard(charityId: string) {
  try {
    const { session, membershipId } = await requireCharityMembership(charityId);
    if (!(await isCalendarEnabled(charityId))) return { error: "لم يفعل التقويم لجمعيتكم" as const };
    return { session, membershipId };
  } catch (error) {
    if (error instanceof AuthError) return { error: error.message || ("غير مصرح" as const) };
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
