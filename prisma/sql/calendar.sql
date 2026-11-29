-- التقويم: مناسباتٌ مشتركةٌ يضعها زاد، وتُظهَر لمن يختار من الجمعيات.
--
-- إضافيٌّ بالكامل: جدولان جديدان وأعمدةٌ بقيمٍ افتراضيّة، فتشغيلُه قبل الرفع
-- بلا خطر. ويعيد التشغيلَ بلا تغيير.

CREATE TABLE IF NOT EXISTS "CalendarEvent" (
  "id"            TEXT NOT NULL,
  "title"         TEXT NOT NULL,
  "description"   TEXT,
  "startsOn"      DATE NOT NULL,
  "endsOn"        DATE,
  "category"      TEXT NOT NULL DEFAULT 'OTHER',
  "approximate"   BOOLEAN NOT NULL DEFAULT FALSE,
  "createdById"   TEXT,
  "createdByName" TEXT,
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CalendarEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CalendarEvent_startsOn_idx" ON "CalendarEvent"("startsOn");
CREATE INDEX IF NOT EXISTS "CalendarEvent_createdAt_idx" ON "CalendarEvent"("createdAt");

-- علامةُ «مرتبطة بالجمعية»: واحدةٌ لكلِّ (مناسبة × جمعية)، يضعها أيُّ الطرفين.
CREATE TABLE IF NOT EXISTS "CalendarEventCharity" (
  "id"           TEXT NOT NULL,
  "eventId"      TEXT NOT NULL,
  "charityId"    TEXT NOT NULL,
  "markedSide"   TEXT NOT NULL,
  "markedByName" TEXT,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CalendarEventCharity_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CalendarEventCharity_eventId_charityId_key"
  ON "CalendarEventCharity"("eventId", "charityId");
CREATE INDEX IF NOT EXISTS "CalendarEventCharity_charityId_idx" ON "CalendarEventCharity"("charityId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CalendarEventCharity_eventId_fkey') THEN
    ALTER TABLE "CalendarEventCharity" ADD CONSTRAINT "CalendarEventCharity_eventId_fkey"
      FOREIGN KEY ("eventId") REFERENCES "CalendarEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CalendarEventCharity_charityId_fkey') THEN
    ALTER TABLE "CalendarEventCharity" ADD CONSTRAINT "CalendarEventCharity_charityId_fkey"
      FOREIGN KEY ("charityId") REFERENCES "Charity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;

-- مفتاحُ ظهور التبويب للجمعية، ومتى أُشعل: ما سبق الإشعالَ لا يُعدّ «جديداً».
ALTER TABLE "Charity" ADD COLUMN IF NOT EXISTS "calendarEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Charity" ADD COLUMN IF NOT EXISTS "calendarEnabledAt" TIMESTAMP(3);

-- آخرُ فتحٍ لصفحة التقويم لكلِّ عضوٍ في كلِّ جمعية — منه شارةُ «جديد».
ALTER TABLE "CharityUserCharity" ADD COLUMN IF NOT EXISTS "calendarSeenAt" TIMESTAMP(3);
