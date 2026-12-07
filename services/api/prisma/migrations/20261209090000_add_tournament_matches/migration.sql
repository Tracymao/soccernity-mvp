-- TRN-4A tournament matches: three new tables (TournamentMatch, TournamentMatchPlayer, TournamentMatchGoal) and three
-- nullable columns on "Tournament". Additive only: no existing row, column or index is changed and no data is backfilled.
-- TournamentMatch is its own record and has no relation to the grassroots Fixture or to Competition*. No Postgres enums:
-- status and resultType are plain strings checked in the service (tournament-match-state.ts).
-- Two CHECK constraints are added by hand (Prisma cannot express them): the two sides of a match are different entries,
-- and a score or a penalty count is never negative. NULLs pass both (a later-round slot may have no entry yet).
-- The role "tournament_coordinator" is a plain string in "AdminUser"."role": no change to that column.
-- Rollback: DROP TABLE "TournamentMatchGoal"; DROP TABLE "TournamentMatchPlayer"; DROP TABLE "TournamentMatch";
--           ALTER TABLE "Tournament" DROP COLUMN "teamSheetMax", DROP COLUMN "teamSheetClosesMinutesBefore", DROP COLUMN "disputeWindowHours";

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "disputeWindowHours" INTEGER,
ADD COLUMN     "teamSheetClosesMinutesBefore" INTEGER,
ADD COLUMN     "teamSheetMax" INTEGER;

-- CreateTable
CREATE TABLE "TournamentMatch" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "areaId" TEXT,
    "groupLabel" TEXT,
    "round" INTEGER,
    "roundLabel" TEXT,
    "matchNumber" INTEGER,
    "homeEntryId" TEXT,
    "awayEntryId" TEXT,
    "homeSlot" TEXT,
    "awaySlot" TEXT,
    "scheduledAt" TIMESTAMP(3),
    "venueName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "publishedAt" TIMESTAMP(3),
    "mustHaveWinner" BOOLEAN NOT NULL DEFAULT false,
    "resultType" TEXT,
    "homeScore" INTEGER,
    "awayScore" INTEGER,
    "homePenalties" INTEGER,
    "awayPenalties" INTEGER,
    "winnerEntryId" TEXT,
    "walkoverWinnerEntryId" TEXT,
    "resultEnteredByAdminId" TEXT,
    "resultEnteredAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "confirmedByAdminId" TEXT,
    "disputedAt" TIMESTAMP(3),
    "disputeNote" TEXT,
    "disputeResolvedAt" TIMESTAMP(3),
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TournamentMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentMatchPlayer" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "tournamentPlayerId" TEXT NOT NULL,
    "shirtNumber" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TournamentMatchPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentMatchGoal" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "tournamentPlayerId" TEXT,
    "ownGoal" BOOLEAN NOT NULL DEFAULT false,
    "minute" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TournamentMatchGoal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TournamentMatch_tournamentId_stageId_areaId_scheduledAt_idx" ON "TournamentMatch"("tournamentId", "stageId", "areaId", "scheduledAt");

-- CreateIndex
CREATE INDEX "TournamentMatch_homeEntryId_idx" ON "TournamentMatch"("homeEntryId");

-- CreateIndex
CREATE INDEX "TournamentMatch_awayEntryId_idx" ON "TournamentMatch"("awayEntryId");

-- CreateIndex
CREATE INDEX "TournamentMatch_status_idx" ON "TournamentMatch"("status");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentMatch_stageId_matchNumber_key" ON "TournamentMatch"("stageId", "matchNumber");

-- CreateIndex
CREATE INDEX "TournamentMatchPlayer_matchId_entryId_idx" ON "TournamentMatchPlayer"("matchId", "entryId");

-- CreateIndex
CREATE INDEX "TournamentMatchPlayer_tournamentPlayerId_idx" ON "TournamentMatchPlayer"("tournamentPlayerId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentMatchPlayer_matchId_tournamentPlayerId_key" ON "TournamentMatchPlayer"("matchId", "tournamentPlayerId");

-- CreateIndex
CREATE INDEX "TournamentMatchGoal_matchId_idx" ON "TournamentMatchGoal"("matchId");

-- CreateIndex
CREATE INDEX "TournamentMatchGoal_tournamentPlayerId_idx" ON "TournamentMatchGoal"("tournamentPlayerId");

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "TournamentArea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_homeEntryId_fkey" FOREIGN KEY ("homeEntryId") REFERENCES "TournamentEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_awayEntryId_fkey" FOREIGN KEY ("awayEntryId") REFERENCES "TournamentEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_winnerEntryId_fkey" FOREIGN KEY ("winnerEntryId") REFERENCES "TournamentEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_walkoverWinnerEntryId_fkey" FOREIGN KEY ("walkoverWinnerEntryId") REFERENCES "TournamentEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_resultEnteredByAdminId_fkey" FOREIGN KEY ("resultEnteredByAdminId") REFERENCES "AdminUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_confirmedByAdminId_fkey" FOREIGN KEY ("confirmedByAdminId") REFERENCES "AdminUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatchPlayer" ADD CONSTRAINT "TournamentMatchPlayer_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "TournamentMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatchPlayer" ADD CONSTRAINT "TournamentMatchPlayer_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "TournamentEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatchPlayer" ADD CONSTRAINT "TournamentMatchPlayer_tournamentPlayerId_fkey" FOREIGN KEY ("tournamentPlayerId") REFERENCES "TournamentPlayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatchGoal" ADD CONSTRAINT "TournamentMatchGoal_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "TournamentMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatchGoal" ADD CONSTRAINT "TournamentMatchGoal_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "TournamentEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatchGoal" ADD CONSTRAINT "TournamentMatchGoal_tournamentPlayerId_fkey" FOREIGN KEY ("tournamentPlayerId") REFERENCES "TournamentPlayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- A match never has the same entry on both sides (either side may be NULL while a slot waits).
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_sides_differ_check" CHECK ("homeEntryId" IS NULL OR "awayEntryId" IS NULL OR "homeEntryId" <> "awayEntryId");

-- Scores and penalties are never negative (the upper typo guard is a service constant, not a database rule).
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_scores_check" CHECK (
  ("homeScore" IS NULL OR "homeScore" >= 0) AND ("awayScore" IS NULL OR "awayScore" >= 0)
  AND ("homePenalties" IS NULL OR "homePenalties" >= 0) AND ("awayPenalties" IS NULL OR "awayPenalties" >= 0)
);
