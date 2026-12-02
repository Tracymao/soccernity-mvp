-- CH-H35 grassroots rosters. Additive only: one new table, no change to existing rows.
-- Rollback: DROP TABLE "GrassrootsTeamMember";

-- CreateTable
CREATE TABLE "GrassrootsTeamMember" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "position" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "joinedAt" TIMESTAMP(3),
    "guardianTokenHash" TEXT,
    "guardianTokenExpiresAt" TIMESTAMP(3),
    "guardianApprovedAt" TIMESTAMP(3),

    CONSTRAINT "GrassrootsTeamMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GrassrootsTeamMember_guardianTokenHash_key" ON "GrassrootsTeamMember"("guardianTokenHash");

-- CreateIndex
CREATE INDEX "GrassrootsTeamMember_teamId_status_idx" ON "GrassrootsTeamMember"("teamId", "status");

-- CreateIndex
CREATE INDEX "GrassrootsTeamMember_userId_status_idx" ON "GrassrootsTeamMember"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "GrassrootsTeamMember_teamId_userId_key" ON "GrassrootsTeamMember"("teamId", "userId");

-- AddForeignKey
ALTER TABLE "GrassrootsTeamMember" ADD CONSTRAINT "GrassrootsTeamMember_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "GrassrootsTeam"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GrassrootsTeamMember" ADD CONSTRAINT "GrassrootsTeamMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
