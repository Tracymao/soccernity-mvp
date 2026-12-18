-- Guardian consent history: an append-only record of each consent event (request, answer, withdrawal, cancellation)
-- for tournament players, grassroots rosters and featured clips. Additive only: one new table "GuardianConsentEvent";
-- no existing table or column is changed. It holds no name, email address, IP address or user agent and has no
-- foreign key, so it stays when an account is erased.
-- Rollback: DROP TABLE "GuardianConsentEvent";
CREATE TABLE "GuardianConsentEvent" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "wordingVersion" TEXT NOT NULL,
    "tokenHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GuardianConsentEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "GuardianConsentEvent_kind_subjectId_createdAt_idx" ON "GuardianConsentEvent"("kind", "subjectId", "createdAt");
