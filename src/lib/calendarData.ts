import { prisma } from "@/lib/db";
import { toISODate } from "@/lib/calendarGrid";
import { CALENDAR_FROM, CALENDAR_TO, isNewFor, newSince, toCategory, type CalendarEventView } from "@/lib/calendarEvents";

/**
 * قراءاتُ التقويم من الخادم — في موضعٍ واحدٍ يقرؤه الشريطُ والصفحتان والأفعال.
 *
 * وكلُّها محروسةٌ بـtry: الجداولُ قد لا تكون أُنشئت بعد (`prisma/sql/calendar.sql`)،
 * وتخطيطُ البوّابة يحمل كلَّ صفحاتها — فاستعلامٌ يُخفق لا يُسقطها.
 */

/** هل فُعِّل تبويبُ «التقويم» لهذه الجمعية؟ ومُطفأٌ عند الشكّ. */
export async function isCalendarEnabled(charityId: string): Promise<boolean> {
  try {
    const row = await prisma.charity.findUnique({ where: { id: charityId }, select: { calendarEnabled: true } });
    return row?.calendarEnabled ?? false;
  } catch (error) {
    console.error("isCalendarEnabled", error);
    return false;
  }
}

/** حدُّ «جديد» لعضوٍ في جمعية: آخرُ فتحٍ له، أو إشعالُ التبويب. */
async function newBoundary(charityUserId: string, charityId: string): Promise<Date | null> {
  const [link, charity] = await Promise.all([
    prisma.charityUserCharity.findUnique({
      where: { charityUserId_charityId: { charityUserId, charityId } },
      select: { calendarSeenAt: true },
    }),
    prisma.charity.findUnique({ where: { id: charityId }, select: { calendarEnabledAt: true } }),
  ]);
  return newSince(link?.calendarSeenAt ?? null, charity?.calendarEnabledAt ?? null);
}

/** عددُ المناسبات الجديدة على العضو — شارةُ التبويب. */
export async function countNewCalendarEvents(charityUserId: string, charityId: string): Promise<number> {
  try {
    const since = await newBoundary(charityUserId, charityId);
    if (!since) return 0;
    // مناسباتُ زادٍ وحدَها: ما أضافته الجمعيةُ لنفسها ليس خبراً من زاد.
    return await prisma.calendarEvent.count({ where: { createdAt: { gt: since }, charityId: null } });
  } catch (error) {
    console.error("countNewCalendarEvents", error);
    return 0;
  }
}

/**
 * مناسباتُ التقويم كلُّها في مداه، ومعها علامةُ الجمعية المعروضة إن عُرضت،
 * و«جديد» للعضو إن مُرِّر.
 */
export async function loadCalendarEvents(opts: {
  charityId?: string | null;
  member?: { charityUserId: string; charityId: string };
}): Promise<CalendarEventView[]> {
  const since = opts.member ? await newBoundary(opts.member.charityUserId, opts.member.charityId) : null;
  const rows = await prisma.calendarEvent.findMany({
    where: {
      // مناسباتُ زادٍ المشتركة، ومعها مناسباتُ الجمعية المعروضة وحدَها.
      startsOn: { lte: new Date(`${CALENDAR_TO}T00:00:00Z`) },
      AND: [
        opts.charityId ? { OR: [{ charityId: null }, { charityId: opts.charityId }] } : { charityId: null },
        {
          OR: [
            { endsOn: { gte: new Date(`${CALENDAR_FROM}T00:00:00Z`) } },
            { endsOn: null, startsOn: { gte: new Date(`${CALENDAR_FROM}T00:00:00Z`) } },
          ],
        },
      ],
    },
    orderBy: [{ startsOn: "asc" }, { title: "asc" }],
    select: {
      id: true,
      title: true,
      description: true,
      startsOn: true,
      endsOn: true,
      category: true,
      approximate: true,
      createdAt: true,
      charityId: true,
      marks: opts.charityId ? { where: { charityId: opts.charityId }, select: { id: true } } : false,
      hidden: opts.charityId ? { where: { charityId: opts.charityId }, select: { id: true } } : false,
    },
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    startsOn: toISODate(r.startsOn),
    endsOn: r.endsOn ? toISODate(r.endsOn) : null,
    category: toCategory(r.category),
    approximate: r.approximate,
    marked: !!opts.charityId && (r.marks?.length ?? 0) > 0,
    isNew: opts.member && !r.charityId ? isNewFor(r.createdAt, since, null) : false,
    own: !!r.charityId,
    hidden: (r.hidden?.length ?? 0) > 0,
  }));
}

/** اليومُ في الرياض «YYYY-MM-DD» — يومُ التقويم لا يومُ الخادم. */
export function riyadhToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date());
}
