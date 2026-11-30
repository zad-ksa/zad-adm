import test from "node:test";
import assert from "node:assert/strict";
import { withdrawableBy } from "./requestDecisions.ts";

const log = (action: string, actorId: string, t: string) => ({ action, actorId, createdAt: t });

test("يسحب قرارَه ما دام آخرَ ما في السجلّ", () => {
  const r = { status: "PENDING", logs: [log("SUBMITTED", "a", "2026-01-01"), log("FORWARDED", "b", "2026-01-02")] };
  assert.equal(withdrawableBy(r, "b"), true);
  assert.equal(withdrawableBy(r, "a"), false);
});

test("لا سحب بعد أن يفعل التالي شيئاً", () => {
  const r = {
    status: "PENDING",
    logs: [log("FORWARDED", "b", "2026-01-02"), log("FORWARDED", "c", "2026-01-03")],
  };
  assert.equal(withdrawableBy(r, "b"), false);
  const resubmitted = {
    status: "PENDING",
    logs: [log("RETURNED", "b", "2026-01-02"), log("RESUBMITTED", "a", "2026-01-03")],
  };
  assert.equal(withdrawableBy(resubmitted, "b"), false);
});

test("الاعتمادُ والرفضُ والإرجاعُ والتحويلُ تُسحب كذلك", () => {
  for (const [action, status] of [
    ["APPROVED_FINAL", "APPROVED"],
    ["REJECTED", "REJECTED"],
    ["RETURNED", "RETURNED"],
    ["DELEGATED", "DELEGATED"],
  ]) {
    assert.equal(withdrawableBy({ status, logs: [log(action, "b", "2026-01-02")] }, "b"), true, action);
  }
});

test("الحالةُ يجب أن تطابق ما تركه القرار", () => {
  assert.equal(withdrawableBy({ status: "PENDING", logs: [log("APPROVED_FINAL", "b", "2026-01-02")] }, "b"), false);
  assert.equal(withdrawableBy({ status: "PENDING", logs: [] }, "b"), false);
  assert.equal(withdrawableBy({ status: "PENDING", logs: [log("WITHDRAWN", "b", "2026-01-02")] }, "b"), false);
});

test("يقرأ الفاعلَ من actor كما يصل إلى الشاشة", () => {
  const r = { status: "PENDING", logs: [{ action: "FORWARDED", actor: { id: "b" }, createdAt: "2026-01-02" }] };
  assert.equal(withdrawableBy(r, "b"), true);
});
