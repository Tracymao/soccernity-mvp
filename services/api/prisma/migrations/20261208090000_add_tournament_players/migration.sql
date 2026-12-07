-- TRN-3A tournament players, consent and clearance: one new column and one new table.
-- Additive only: Tournament gains "showPlayerNames" (boolean, default false, so every existing row keeps the public
-- player lists off); TournamentPlayer is a new table. No existing row, column or index is changed.
-- Rollback: DROP TABLE "TournamentPlayer"; ALTER TABLE "Tournament" DROP COLUMN "showPlayerNames";

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "showPlayerNames" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "TournamentPlayer" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "addedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "removedAt" TIMESTAMP(3),
    "guardianPhone" TEXT,
    "ageProofStatus" TEXT NOT NULL DEFAULT 'none',
    "ageProofKey" TEXT,
    "ageProofSubmittedAt" TIMESTAMP(3),
    "ageProofDecidedAt" TIMESTAMP(3),
    "ageProofDecidedByAdminId" TEXT,
    "ageProofRejectReason" TEXT,
    "consentBy" TEXT NOT NULL,
    "consentStatus" TEXT NOT NULL DEFAULT 'none',
    "consentTokenHash" TEXT,
    "consentTokenExpiresAt" TIMESTAMP(3),
    "consentGuardianKey" TEXT,
    "consentGivenAt" TIMESTAMP(3),
    "consentWithdrawnAt" TIMESTAMP(3),
    "withdrawTokenHash" TEXT,
    "emergencyName" TEXT,
    "emergencyRelationship" TEXT,
    "emergencyPhone" TEXT,

    CONSTRAINT "TournamentPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TournamentPlayer_consentTokenHash_key" ON "TournamentPlayer"("consentTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentPlayer_withdrawTokenHash_key" ON "TournamentPlayer"("withdrawTokenHash");

-- CreateIndex
CREATE INDEX "TournamentPlayer_entryId_idx" ON "TournamentPlayer"("entryId");

-- CreateIndex
CREATE INDEX "TournamentPlayer_userId_idx" ON "TournamentPlayer"("userId");

-- CreateIndex
CREATE INDEX "TournamentPlayer_ageProofStatus_ageProofSubmittedAt_id_idx" ON "TournamentPlayer"("ageProofStatus", "ageProofSubmittedAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentPlayer_tournamentId_userId_key" ON "TournamentPlayer"("tournamentId", "userId");

-- AddForeignKey
ALTER TABLE "TournamentPlayer" ADD CONSTRAINT "TournamentPlayer_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentPlayer" ADD CONSTRAINT "TournamentPlayer_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "TournamentEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentPlayer" ADD CONSTRAINT "TournamentPlayer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentPlayer" ADD CONSTRAINT "TournamentPlayer_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentPlayer" ADD CONSTRAINT "TournamentPlayer_ageProofDecidedByAdminId_fkey" FOREIGN KEY ("ageProofDecidedByAdminId") REFERENCES "AdminUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

