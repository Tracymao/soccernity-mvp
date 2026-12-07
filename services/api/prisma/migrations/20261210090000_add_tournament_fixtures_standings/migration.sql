-- TRN-4B tournament fixtures, standings and progression. Additive only: no existing row, column or index is changed and no
-- data is backfilled. All new "TournamentStage" columns are NULLABLE: null means "the default in tournament-stage.constants.ts",
-- so a default lives in one place. No Postgres enums (seedingMode and the tie-break codes are plain strings checked in the
-- service). "Tournament"."excludeWithdrawnFromTables" is a boolean with default false. "TournamentMatch"."tieNumber" and "leg"
-- mark a knockout match and which leg of its tie it is (both null for group and round-robin matches). Two small derived tables,
-- "TournamentStandingOrder" and "TournamentStageAdvance", hold no personal data and CASCADE with their stage, area and entry,
-- so they never block a delete.
-- Rollback: DROP TABLE "TournamentStageAdvance"; DROP TABLE "TournamentStandingOrder";
--           ALTER TABLE "TournamentMatch" DROP COLUMN "tieNumber", DROP COLUMN "leg";
--           ALTER TABLE "TournamentStage" DROP COLUMN "groupCount", DROP COLUMN "groupSize", DROP COLUMN "qualifiersPerGroup",
--             DROP COLUMN "bestRunnersUp", DROP COLUMN "qualifiersPerArea", DROP COLUMN "legs", DROP COLUMN "pointsWin",
--             DROP COLUMN "pointsDraw", DROP COLUMN "pointsLoss", DROP COLUMN "tieBreakers", DROP COLUMN "walkoverScore",
--             DROP COLUMN "matchLengthMinutes", DROP COLUMN "seedingMode";
--           ALTER TABLE "Tournament" DROP COLUMN "excludeWithdrawnFromTables";

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "excludeWithdrawnFromTables" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "TournamentStage" ADD COLUMN     "bestRunnersUp" INTEGER,
ADD COLUMN     "groupCount" INTEGER,
ADD COLUMN     "groupSize" INTEGER,
ADD COLUMN     "legs" INTEGER,
ADD COLUMN     "matchLengthMinutes" INTEGER,
ADD COLUMN     "pointsDraw" INTEGER,
ADD COLUMN     "pointsLoss" INTEGER,
ADD COLUMN     "pointsWin" INTEGER,
ADD COLUMN     "qualifiersPerArea" INTEGER,
ADD COLUMN     "qualifiersPerGroup" INTEGER,
ADD COLUMN     "seedingMode" TEXT,
ADD COLUMN     "tieBreakers" JSONB,
ADD COLUMN     "walkoverScore" INTEGER;

-- AlterTable
ALTER TABLE "TournamentMatch" ADD COLUMN     "leg" INTEGER,
ADD COLUMN     "tieNumber" INTEGER;

-- CreateTable
CREATE TABLE "TournamentStandingOrder" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "areaId" TEXT,
    "groupLabel" TEXT,
    "position" INTEGER NOT NULL,
    "entryId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TournamentStandingOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentStageAdvance" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "areaId" TEXT,
    "entryId" TEXT NOT NULL,
    "fromPosition" INTEGER NOT NULL,
    "groupLabel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TournamentStageAdvance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TournamentStandingOrder_stageId_areaId_idx" ON "TournamentStandingOrder"("stageId", "areaId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentStandingOrder_stageId_entryId_key" ON "TournamentStandingOrder"("stageId", "entryId");

-- CreateIndex
CREATE INDEX "TournamentStageAdvance_stageId_areaId_idx" ON "TournamentStageAdvance"("stageId", "areaId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentStageAdvance_stageId_entryId_key" ON "TournamentStageAdvance"("stageId", "entryId");

-- CreateIndex
CREATE INDEX "TournamentMatch_stageId_areaId_tieNumber_idx" ON "TournamentMatch"("stageId", "areaId", "tieNumber");

-- AddForeignKey
ALTER TABLE "TournamentStandingOrder" ADD CONSTRAINT "TournamentStandingOrder_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentStandingOrder" ADD CONSTRAINT "TournamentStandingOrder_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "TournamentArea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentStandingOrder" ADD CONSTRAINT "TournamentStandingOrder_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "TournamentEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentStageAdvance" ADD CONSTRAINT "TournamentStageAdvance_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentStageAdvance" ADD CONSTRAINT "TournamentStageAdvance_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "TournamentArea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentStageAdvance" ADD CONSTRAINT "TournamentStageAdvance_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "TournamentEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

