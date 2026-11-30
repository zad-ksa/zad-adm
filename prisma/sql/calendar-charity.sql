-- التقويم: مناسباتٌ خاصّةٌ بالجمعية، وإخفاءُ مناسبات زادٍ عن جمعيةٍ بعينها.
--
-- إضافيٌّ بالكامل: عمودٌ يقبل الفراغ وجدولٌ جديد، فما في القاعدة يبقى كما هو
-- (مناسباتُ زادٍ كلُّها `charityId` فارغ = مشتركة). ويعيد التشغيلَ بلا تغيير.

-- مالكُ المناسبة: فارغٌ لمناسبات زاد المشتركة، ومعرّفُ جمعيةٍ لما أضافته لنفسها.
ALTER TABLE "CalendarEvent" ADD COLUMN IF NOT EXISTS "charityId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CalendarEvent_charityId_fkey') THEN
    ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_charityId_fkey"
      FOREIGN KEY ("charityId") REFERENCES "Charity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS "CalendarEvent_charityId_idx" ON "CalendarEvent"("charityId");

-- مناسبةٌ من زادٍ أخفتها جمعيةٌ عن نفسها — لا تُحذف عند غيرها.
CREATE TABLE IF NOT EXISTS "CalendarEventHidden" (
  "id"           TEXT NOT NULL,
  "eventId"      TEXT NOT NULL,
  "charityId"    TEXT NOT NULL,
  "hiddenByName" TEXT,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CalendarEventHidden_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CalendarEventHidden_eventId_charityId_key"
  ON "CalendarEventHidden"("eventId", "charityId");
CREATE INDEX IF NOT EXISTS "CalendarEventHidden_charityId_idx" ON "CalendarEventHidden"("charityId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CalendarEventHidden_eventId_fkey') THEN
    ALTER TABLE "CalendarEventHidden" ADD CONSTRAINT "CalendarEventHidden_eventId_fkey"
      FOREIGN KEY ("eventId") REFERENCES "CalendarEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CalendarEventHidden_charityId_fkey') THEN
    ALTER TABLE "CalendarEventHidden" ADD CONSTRAINT "CalendarEventHidden_charityId_fkey"
      FOREIGN KEY ("charityId") REFERENCES "Charity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;
