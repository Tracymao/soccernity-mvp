-- sprint-6/remove-keeps-hash (Decision Log #916): a nullable timestamp on "PostMedia" set when the uploader presses
-- Remove on a held or rejected file, so the row (and its content hash) is kept instead of deleted. Additive only: no
-- existing column or row is changed. Rollback: DROP INDEX "PostMedia_removedByUserAt_idx";
-- ALTER TABLE "PostMedia" DROP COLUMN "removedByUserAt";
ALTER TABLE "PostMedia" ADD COLUMN "removedByUserAt" TIMESTAMP(3);

CREATE INDEX "PostMedia_removedByUserAt_idx" ON "PostMedia"("removedByUserAt");
