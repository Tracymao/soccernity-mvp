-- sprint-6/user-invitations (Decision Log #865): invitations by email and the opt-out list. Two new tables, nothing existing is
-- changed. The partial unique index keeps ONE pending invitation per email while allowing any number of old ones.
-- Rollback: DROP TABLE "InvitationOptOut"; DROP TABLE "UserInvitation";
CREATE TABLE "UserInvitation" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "invitedByAdminId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "sendError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSentAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "acceptedUserId" TEXT,

    CONSTRAINT "UserInvitation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserInvitation_tokenHash_key" ON "UserInvitation"("tokenHash");
CREATE INDEX "UserInvitation_email_status_idx" ON "UserInvitation"("email", "status");
CREATE INDEX "UserInvitation_invitedByAdminId_createdAt_idx" ON "UserInvitation"("invitedByAdminId", "createdAt");
CREATE INDEX "UserInvitation_status_expiresAt_idx" ON "UserInvitation"("status", "expiresAt");
CREATE INDEX "UserInvitation_createdAt_id_idx" ON "UserInvitation"("createdAt", "id");
CREATE UNIQUE INDEX "UserInvitation_one_pending_per_email" ON "UserInvitation"("email") WHERE "status" = 'pending';

CREATE TABLE "InvitationOptOut" (
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvitationOptOut_pkey" PRIMARY KEY ("email")
);
