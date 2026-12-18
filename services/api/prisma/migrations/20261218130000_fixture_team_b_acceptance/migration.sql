-- When the organiser of the second team accepted a fixture. Additive only: one new nullable column on "Fixture".
-- Fixtures that already exist against a registered second team keep counting, so they are marked accepted now;
-- fixtures with no registered second team stay NULL (there is nobody to accept them).
-- Rollback: ALTER TABLE "Fixture" DROP COLUMN "teamBAcceptedAt";
ALTER TABLE "Fixture" ADD COLUMN "teamBAcceptedAt" TIMESTAMP(3);

UPDATE "Fixture"
SET "teamBAcceptedAt" = CURRENT_TIMESTAMP
WHERE "teamBId" IS NOT NULL;
