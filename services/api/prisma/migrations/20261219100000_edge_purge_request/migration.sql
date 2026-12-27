-- A queue of public media addresses whose edge-cache copy is to be purged after the file was deleted. Additive only: one new table.
-- Rows are removed when sent, or unsent after 24 hours.
-- Rollback: DROP TABLE "EdgePurgeRequest";
CREATE TABLE "EdgePurgeRequest" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EdgePurgeRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EdgePurgeRequest_url_key" ON "EdgePurgeRequest"("url");

CREATE INDEX "EdgePurgeRequest_nextAttemptAt_idx" ON "EdgePurgeRequest"("nextAttemptAt");

