-- The moment an admin first opened, escalated or actioned a report. Additive only: one new nullable column on "Report".
-- Reports an admin already decided, escalated or whose appeal was decided are marked as looked at, from the dates they
-- already carry; every other existing report stays NULL (nobody has looked at it).
-- Rollback: ALTER TABLE "Report" DROP COLUMN "triagedAt";
ALTER TABLE "Report" ADD COLUMN "triagedAt" TIMESTAMP(3);

UPDATE "Report"
SET "triagedAt" = COALESCE("reviewedAt", "escalatedAt", "appealReviewedAt", "appealedAt")
WHERE "reviewedAt" IS NOT NULL OR "escalatedAt" IS NOT NULL OR "appealReviewedAt" IS NOT NULL OR "appealedAt" IS NOT NULL;
