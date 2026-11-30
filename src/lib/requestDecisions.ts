import type { RequestAction } from "@prisma/client";

/**
 * Log actions that END a request at the person who took them: approved, sent
 * back, or refused. All three stop it where it is rather than moving it on.
 *
 * FORWARDED and DELEGATED are deliberately absent. Passing a request up the
 * chain is not deciding it — on the live data one reviewer had forwarded 53 of
 * 57 requests and decided none, and counting relays as decisions handed him
 * every request in the company.
 *
 * Lives here, in a plain module, because the same list is needed in three
 * places at once: the approvals page (a server component), getVisibleRequests
 * (a "use server" action, which may only export async functions), and the
 * client that renders the lane. Keeping three copies in step by hand is how one
 * of them silently falls behind.
 */
export const DECIDED_ACTIONS: RequestAction[] = ["APPROVED_FINAL", "RETURNED", "REJECTED"];

/** Same list as plain strings, for comparing against log rows on the client. */
export const DECIDED_ACTION_NAMES: string[] = DECIDED_ACTIONS;

/**
 * قراراتٌ يجوز لصاحبها سحبُها: كلُّ ما يُخرج الطلبَ من يده — تمريرٌ أو اعتمادٌ
 * أو إرجاعٌ أو رفضٌ أو تحويل.
 */
export const WITHDRAWABLE_ACTIONS = [
  "FORWARDED",
  "FORWARDED_DOWN",
  "APPROVED_FINAL",
  "REJECTED",
  "RETURNED",
  "DELEGATED",
] as const;

/** الحالةُ التي يتركها كلُّ قرارٍ في الطلب — ما لم تتغيّر فلم يمسّه أحدٌ بعده. */
const STATUS_AFTER: Record<(typeof WITHDRAWABLE_ACTIONS)[number], string> = {
  FORWARDED: "PENDING",
  FORWARDED_DOWN: "PENDING",
  APPROVED_FINAL: "APPROVED",
  REJECTED: "REJECTED",
  RETURNED: "RETURNED",
  DELEGATED: "DELEGATED",
};

/**
 * هل يسحب هذا الموظَّفُ قرارَه في الطلب ليختار غيره؟
 *
 * **بشرطٍ واحد: أن قرارَه آخرُ ما في السجلّ** — فمن وصله الطلبُ بعده لم يفعل
 * شيئاً بعد: لم يمرّره ولم يعتمده، ولم يُعِد صاحبُه إرسالَه. وأيُّ فعلٍ بعده
 * يُغلق السحب. والحالةُ تُطابَق مع ما تركه القرارُ احتياطاً لصفوفٍ قديمة.
 *
 * خالصةٌ تقرؤها الشاشةُ (لإظهار الزرّ) والخادمُ (حارساً) معاً.
 */
export function withdrawableBy(
  request: {
    status: string;
    logs: { action: string; createdAt: Date | string; actorId?: string; actor?: { id: string } | null }[];
  },
  employeeId: string
): boolean {
  if (!request.logs.length) return false;
  const last = [...request.logs].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  )[request.logs.length - 1];
  const actor = last.actorId ?? last.actor?.id;
  if (actor !== employeeId) return false;
  const action = last.action as (typeof WITHDRAWABLE_ACTIONS)[number];
  if (!(WITHDRAWABLE_ACTIONS as readonly string[]).includes(action)) return false;
  return request.status === STATUS_AFTER[action];
}
