-- R117 (B-100). Additive only: four nullable columns, no backfill.
-- Rollback: ALTER TABLE "Competition" DROP COLUMN "opensNotifiedAt", DROP COLUMN "resultsNotifiedAt";
--           ALTER TABLE "CompetitionEntry" DROP COLUMN "accuracy", DROP COLUMN "tieReachedAt";

-- AlterTable
ALTER TABLE "Competition" ADD COLUMN     "opensNotifiedAt" TIMESTAMP(3),
ADD COLUMN     "resultsNotifiedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "CompetitionEntry" ADD COLUMN     "accuracy" INTEGER,
ADD COLUMN     "tieReachedAt" TIMESTAMP(3);
