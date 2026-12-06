import test from "node:test";
import assert from "node:assert/strict";
import {
  categoryOf,
  cleanEventInput,
  coversDay,
  eventsByDay,
  isNewFor,
  newSince,
  overlaps,
  toCategory,
} from "./calendarEvents.ts";

const d = (s: string) => new Date(s);

test("«جديد»: ما أُضيف بعد آخر فتح", () => {
  assert.equal(isNewFor(d("2027-01-02"), d("2027-01-01"), d("2026-12-01")), true);
  assert.equal(isNewFor(d("2026-12-31"), d("2027-01-01"), d("2026-12-01")), false);
});

test("«جديد»: من لم يفتح قطّ يُحسب له من إشعال التبويب — والتعبئةُ قبله ليست جديدة", () => {
  assert.equal(isNewFor(d("2026-11-29"), null, d("2026-12-05")), false);
  assert.equal(isNewFor(d("2026-12-06"), null, d("2026-12-05")), true);
  assert.equal(isNewFor(d("2026-12-06"), null, null), false);
  assert.equal(newSince(null, d("2026-12-05"))?.toISOString(), d("2026-12-05").toISOString());
});

test("الفترةُ تُكتب في كلِّ أيامها، وتُقصّ على المدى", () => {
  const map = eventsByDay(
    [
      { title: "إجازة", startsOn: "2027-01-08", endsOn: "2027-01-10" },
      { title: "يوم", startsOn: "2027-01-09", endsOn: null },
      { title: "قديمة", startsOn: "2026-12-30", endsOn: "2027-01-02" },
    ],
    "2027-01-01",
    "2027-01-31"
  );
  assert.deepEqual(map.get("2027-01-09")?.map((e) => e.title), ["يوم", "إجازة"]);
  assert.equal(map.get("2027-01-10")?.length, 1);
  assert.equal(map.get("2027-01-11"), undefined);
  assert.equal(map.get("2027-01-01")?.[0].title, "قديمة");
  assert.equal(map.get("2026-12-31"), undefined);
});

test("coversDay و overlaps", () => {
  const e = { startsOn: "2027-03-01", endsOn: "2027-03-05" };
  assert.ok(coversDay(e, "2027-03-03"));
  assert.ok(!coversDay(e, "2027-03-06"));
  assert.ok(overlaps(e, "2027-02-01", "2027-03-01"));
  assert.ok(!overlaps(e, "2027-03-06", "2027-03-31"));
  assert.ok(coversDay({ startsOn: "2027-03-01", endsOn: null }, "2027-03-01"));
});

test("التصنيفُ المجهولُ «أخرى»", () => {
  assert.equal(toCategory("SCHOOL"), "SCHOOL");
  assert.equal(toCategory("x"), "OTHER");
  assert.equal(categoryOf(null).label, "أخرى");
});

test("تنظيفُ المُدخَل", () => {
  assert.deepEqual(cleanEventInput({ title: " ", startsOn: "2027-01-01" }), { error: "اكتب اسم المناسبة" });
  assert.deepEqual(cleanEventInput({ title: "أ", startsOn: "" }), { error: "اختر تاريخ المناسبة" });
  assert.deepEqual(cleanEventInput({ title: "أ", startsOn: "2027-01-05", endsOn: "2027-01-01" }), {
    error: "تاريخ النهاية قبل تاريخ البداية",
  });
  const ok = cleanEventInput({ title: "  يوم   التأسيس ", startsOn: "2027-02-22", endsOn: "2027-02-22", category: "NATIONAL", approximate: true });
  assert.ok("value" in ok);
  if ("value" in ok) {
    assert.equal(ok.value.title, "يوم التأسيس");
    assert.equal(ok.value.endsOn, null);
    assert.equal(ok.value.category, "NATIONAL");
    assert.equal(ok.value.approximate, true);
  }
});
