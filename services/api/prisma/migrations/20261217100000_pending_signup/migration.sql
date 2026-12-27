-- Sign-up confirms the email address before the account exists. Additive only: one new table "PendingSignup" holding a
-- requested sign-up until its confirmation link is used or 24 hours have passed (an hourly sweep deletes expired rows).
-- "tokenHash" is the SHA-256 hex of the link token; the token itself is not stored. "payload" carries the password hash,
-- the encrypted date of birth and the other fields the account is created from. No existing table or column is changed.
-- Rollback: DROP TABLE "PendingSignup";
CREATE TABLE "PendingSignup" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PendingSignup_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PendingSignup_email_key" ON "PendingSignup"("email");
CREATE UNIQUE INDEX "PendingSignup_tokenHash_key" ON "PendingSignup"("tokenHash");
CREATE INDEX "PendingSignup_expiresAt_idx" ON "PendingSignup"("expiresAt");
