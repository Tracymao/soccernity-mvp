-- sprint-6/muted-accounts-list: the per-account mute list. Additive only: one new table "Mute", its indexes and
-- foreign keys. No existing column or table is altered. Rollback: DROP TABLE "Mute";
CREATE TABLE "Mute" (
    "id" TEXT NOT NULL,
    "sequence" SERIAL NOT NULL,
    "muterId" TEXT NOT NULL,
    "mutedId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Mute_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Mute_sequence_key" ON "Mute"("sequence");
CREATE INDEX "Mute_mutedId_idx" ON "Mute"("mutedId");
CREATE UNIQUE INDEX "Mute_muterId_mutedId_key" ON "Mute"("muterId", "mutedId");

ALTER TABLE "Mute" ADD CONSTRAINT "Mute_muterId_fkey" FOREIGN KEY ("muterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Mute" ADD CONSTRAINT "Mute_mutedId_fkey" FOREIGN KEY ("mutedId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
