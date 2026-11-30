-- CreateTable
CREATE TABLE "Competition" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "mechanism" TEXT NOT NULL,
    "customScoringText" TEXT,
    "entryBrief" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "opensAt" TIMESTAMP(3) NOT NULL,
    "closesAt" TIMESTAMP(3) NOT NULL,
    "votingClosesAt" TIMESTAMP(3),
    "maxEntriesPerUser" INTEGER NOT NULL DEFAULT 1,
    "leaderboardVisible" BOOLEAN NOT NULL DEFAULT true,
    "openedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "resultsReadyAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdByAdminId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Competition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitionFixture" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "matchExternalRef" TEXT NOT NULL,
    "voidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompetitionFixture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitionEntry" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "postId" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "score" INTEGER,
    "rank" INTEGER,

    CONSTRAINT "CompetitionEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitionPrediction" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "fixtureId" TEXT NOT NULL,
    "predictedHomeGoals" INTEGER NOT NULL,
    "predictedAwayGoals" INTEGER NOT NULL,
    "points" INTEGER,
    "outcomeCorrect" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompetitionPrediction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitionVote" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "voterId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompetitionVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitionVoteEvent" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "voterId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompetitionVoteEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Competition_status_idx" ON "Competition"("status");

-- CreateIndex
CREATE INDEX "Competition_type_idx" ON "Competition"("type");

-- CreateIndex
CREATE INDEX "Competition_createdAt_id_idx" ON "Competition"("createdAt", "id");

-- CreateIndex
CREATE INDEX "CompetitionFixture_matchExternalRef_idx" ON "CompetitionFixture"("matchExternalRef");

-- CreateIndex
CREATE UNIQUE INDEX "CompetitionFixture_competitionId_matchExternalRef_key" ON "CompetitionFixture"("competitionId", "matchExternalRef");

-- CreateIndex
CREATE UNIQUE INDEX "CompetitionEntry_postId_key" ON "CompetitionEntry"("postId");

-- CreateIndex
CREATE INDEX "CompetitionEntry_userId_idx" ON "CompetitionEntry"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CompetitionEntry_competitionId_userId_sequence_key" ON "CompetitionEntry"("competitionId", "userId", "sequence");

-- CreateIndex
CREATE INDEX "CompetitionPrediction_fixtureId_idx" ON "CompetitionPrediction"("fixtureId");

-- CreateIndex
CREATE UNIQUE INDEX "CompetitionPrediction_entryId_fixtureId_key" ON "CompetitionPrediction"("entryId", "fixtureId");

-- CreateIndex
CREATE INDEX "CompetitionVote_entryId_idx" ON "CompetitionVote"("entryId");

-- CreateIndex
CREATE INDEX "CompetitionVote_voterId_idx" ON "CompetitionVote"("voterId");

-- CreateIndex
CREATE UNIQUE INDEX "CompetitionVote_competitionId_voterId_key" ON "CompetitionVote"("competitionId", "voterId");

-- CreateIndex
CREATE INDEX "CompetitionVoteEvent_competitionId_voterId_occurredAt_idx" ON "CompetitionVoteEvent"("competitionId", "voterId", "occurredAt");

-- AddForeignKey
ALTER TABLE "Competition" ADD CONSTRAINT "Competition_createdByAdminId_fkey" FOREIGN KEY ("createdByAdminId") REFERENCES "AdminUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionFixture" ADD CONSTRAINT "CompetitionFixture_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionFixture" ADD CONSTRAINT "CompetitionFixture_matchExternalRef_fkey" FOREIGN KEY ("matchExternalRef") REFERENCES "MatchData"("externalRef") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionEntry" ADD CONSTRAINT "CompetitionEntry_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionEntry" ADD CONSTRAINT "CompetitionEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionEntry" ADD CONSTRAINT "CompetitionEntry_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionPrediction" ADD CONSTRAINT "CompetitionPrediction_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "CompetitionEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionPrediction" ADD CONSTRAINT "CompetitionPrediction_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "CompetitionFixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionVote" ADD CONSTRAINT "CompetitionVote_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionVote" ADD CONSTRAINT "CompetitionVote_voterId_fkey" FOREIGN KEY ("voterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionVote" ADD CONSTRAINT "CompetitionVote_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "CompetitionEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

