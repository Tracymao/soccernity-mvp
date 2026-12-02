-- CH-H34: guardian reinstatement within the 30-day deletion window. Additive, all columns nullable.
-- Rollback: drop the unique index, then the four columns.
ALTER TABLE "Guardian" ADD COLUMN     "refusalDeletionAt" TIMESTAMP(3),
ADD COLUMN     "reinstatementToken" TEXT,
ADD COLUMN     "reinstatementTokenExpiresAt" TIMESTAMP(3),
ADD COLUMN     "reinstatedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Guardian_reinstatementToken_key" ON "Guardian"("reinstatementToken");

-- Backfill accounts refused before this column existed, only where the refusal plainly started the deletion
-- clock: the refusal writes consentDeclinedAt and then, straight after, pendingDeletionAt. Anything else
-- (a self-requested deletion that came first, or later) falls outside this window and stays NULL.
UPDATE "Guardian" g
   SET "refusalDeletionAt" = u."pendingDeletionAt"
  FROM "User" u
 WHERE u."id" = g."minorUserId"
   AND u."accountStatus" = 'pending_deletion'
   AND g."consentStatus" = 'declined'
   AND g."consentDeclineSource" IS NOT NULL
   AND g."consentDeclinedAt" IS NOT NULL
   AND u."pendingDeletionAt" >= g."consentDeclinedAt"
   AND u."pendingDeletionAt" <= g."consentDeclinedAt" + INTERVAL '1 minute';
