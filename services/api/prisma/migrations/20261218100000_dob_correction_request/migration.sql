-- Date-of-birth corrections that move an account across an age line need a second approver. Additive only: one new
-- table "DobCorrectionRequest"; no existing table or column is changed.
-- "status" is one of pending, applied, declined, expired. "newDateOfBirth" is encrypted like "User"."dateOfBirth".
-- All three foreign keys are RESTRICT; the anonymiser deletes the rows with the account.
-- Rollback: DROP TABLE "DobCorrectionRequest";
CREATE TABLE "DobCorrectionRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requestedByAdminId" TEXT NOT NULL,
    "newDateOfBirth" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "guardianDetails" JSONB,
    "ageTierBefore" TEXT NOT NULL,
    "ageTierAfter" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "decidedByAdminId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DobCorrectionRequest_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DobCorrectionRequest_status_check" CHECK ("status" IN ('pending', 'applied', 'declined', 'expired')),
    CONSTRAINT "DobCorrectionRequest_decided_together_check" CHECK (("decidedByAdminId" IS NULL) = ("decidedAt" IS NULL))
);

CREATE INDEX "DobCorrectionRequest_userId_status_idx" ON "DobCorrectionRequest"("userId", "status");
CREATE INDEX "DobCorrectionRequest_status_createdAt_idx" ON "DobCorrectionRequest"("status", "createdAt");
CREATE INDEX "DobCorrectionRequest_requestedByAdminId_idx" ON "DobCorrectionRequest"("requestedByAdminId");
CREATE INDEX "DobCorrectionRequest_decidedByAdminId_idx" ON "DobCorrectionRequest"("decidedByAdminId");

ALTER TABLE "DobCorrectionRequest" ADD CONSTRAINT "DobCorrectionRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DobCorrectionRequest" ADD CONSTRAINT "DobCorrectionRequest_requestedByAdminId_fkey" FOREIGN KEY ("requestedByAdminId") REFERENCES "AdminUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DobCorrectionRequest" ADD CONSTRAINT "DobCorrectionRequest_decidedByAdminId_fkey" FOREIGN KEY ("decidedByAdminId") REFERENCES "AdminUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
