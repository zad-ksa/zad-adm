import type { Prisma } from "@prisma/client";
import { DECIDED_ACTIONS } from "./requestDecisions";

/**
 * The shape every approvals list is loaded with.
 *
 * Shared because the page renders one copy and the client's 15-second poll
 * fetches another through a server action. When these were two literals, any
 * edit to one silently changed what appeared after a refresh versus on first
 * load — the same drift that had already bitten the decision-action list.
 */
export const REQUEST_INCLUDE = {
  createdBy: { select: { id: true, name: true, role: true, avatarUrl: true } },
  reviewedBy: { select: { id: true, name: true } },
  currentReviewer: { select: { id: true, name: true, role: true } },
  delegatedTo: { select: { id: true, name: true, role: true } },
  // Steps come with the chain now: the review modal names the person above
  // and below the current step, and cannot do that from an id alone. A chain
  // is a handful of rows, so this costs almost nothing.
  chain: {
    select: {
      id: true,
      name: true,
      steps: {
        select: { order: true, label: true, approver: { select: { id: true, name: true } } },
        orderBy: { order: "asc" as const },
      },
    },
  },
  logs: {
    include: {
      actor: { select: { id: true, name: true, role: true, avatarUrl: true } },
      delegatedTo: { select: { id: true, name: true, role: true } },
    },
    orderBy: { createdAt: "asc" as const },
  },
} satisfies Prisma.RequestInclude;

/**
 * Loads every relation in ONE query instead of one per relation.
 *
 * Prisma's default splits a findMany+include into a separate round trip per
 * relation — nine of them for the shape above. The SQL itself is trivial
 * (0.17ms measured), but the database sits in ap-southeast-2 and every round
 * trip pays that distance, so the count is what costs, not the work.
 *
 * Measured on this page: 1564ms median before, 319ms after.
 *
 * Kept as a shared const so both callers get it and neither can drift.
 */
export const RELATION_JOIN = { relationLoadStrategy: "join" } as const;

/**
 * What one employee may see: what they raised, what is sitting with them, and
 * what they personally decided.
 *
 * `currentReviewerId` and `delegatedToId` are matched only against the status
 * that makes them meaningful. That was defensive when written — the column kept
 * pointing at the last reviewer after approval — and stays as a guard for rows
 * created before that was fixed.
 *
 * `canManage` adds nothing but the chainless-request fallback: a request with no
 * workflow has no named approver, and without this it could never be actioned.
 *
 * `canReviewAll` is the one thing that does lift the scope, and it is a
 * permission of its own rather than a side effect of managing: seeing every
 * request in the company is a different job from approving the ones sent to
 * you, and it was deliberately taken away from manage_requests. Whoever holds
 * it reads everything; the per-request action gates are untouched, so they
 * still cannot approve anything that was not routed to them.
 */
/**
 * نوعُ الطلب: يفرّق الصفحتين لا المسارَين.
 *
 * **ولم يبقَ للسلاسل غرض**: كان لكلِّ نوعٍ بركةُ سلاسلَ تُفعَّل وتُعطَّل
 * وحدَها (`WorkflowChain.purpose`)، ثم صار المسارُ بالخدمة: فالطلبُ المالي
 * يسلك سلسلةَ «المالية» كما يسلكها طلبُ اعتمادٍ عامٌّ في القسم نفسه، فلا
 * معتمِدَ مالٍ ثانٍ يُصان في مكانٍ ثانٍ. والعمودُ باقٍ في الصفوف القديمة
 * ولا يُقرأ.
 */
export type RequestKind = "GENERAL" | "FINANCIAL";

export function visibleRequestFilter(
  employeeId: string,
  { kind, canReviewAll = false }: { kind: RequestKind; canReviewAll?: boolean }
): Prisma.RequestWhereInput {
  // النوع إلزاميٌّ بلا قيمةٍ افتراضية.
  //
  // الطلبات المالية والعامة في جدولٍ واحد — محرّكُ الاعتماد مشترك — وصفحتاهما
  // منفصلتان. فنسيانُ الشرط يُظهر طلباً مالياً في صفحة الاعتمادات أو العكس.
  // وبجعله وسيطاً مطلوباً صار النسيانُ خطأَ ترجمةٍ لا عيباً يُكتشف بالعين.
  const ofKind = { kind } satisfies Prisma.RequestWhereInput;

  // An empty filter is every row of this kind — which is exactly what this
  // permission means, and cheaper than an OR that would match them all anyway.
  if (canReviewAll) return ofKind;

  return {
    ...ofKind,
    OR: [
      { createdById: employeeId },
      { status: "PENDING", currentReviewerId: employeeId },
      { status: "DELEGATED", delegatedToId: employeeId },
      { logs: { some: { actorId: employeeId, action: { in: DECIDED_ACTIONS } } } },
      // وما مرّره أو حوّله ولم يُبتّ فيه بعد — ليسحبه صاحبُه إن لم يفعل من
      // بعده شيئاً (`withdrawableBy`). في الاعتمادات العامة وحدَها: السحبُ لا
      // يُعرض في صفحة الطلبات المالية.
      ...(kind === "GENERAL"
        ? ([
            { status: "PENDING", logs: { some: { actorId: employeeId, action: { in: ["FORWARDED", "FORWARDED_DOWN"] } } } },
            { status: "DELEGATED", logs: { some: { actorId: employeeId, action: "DELEGATED" } } },
          ] satisfies Prisma.RequestWhereInput[])
        : []),
    ],
  };
}

const PRIORITY_ORDER: Record<string, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

/** Pending first, then by priority, then oldest first. Everything else newest first. */
export function sortRequests<T extends { status: string; priority: string; createdAt: Date | string }>(
  requests: T[]
): T[] {
  return requests.sort((a, b) => {
    if (a.status === "PENDING" && b.status !== "PENDING") return -1;
    if (b.status === "PENDING" && a.status !== "PENDING") return 1;
    if (a.status === "PENDING" && b.status === "PENDING") {
      const pa = PRIORITY_ORDER[a.priority] ?? 3;
      const pb = PRIORITY_ORDER[b.priority] ?? 3;
      if (pa !== pb) return pa - pb;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}
