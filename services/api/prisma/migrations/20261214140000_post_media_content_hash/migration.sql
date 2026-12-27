-- sprint-6/media-upload-fixes (Decision Log #914): a nullable SHA-256 content hash on "PostMedia" and an index on
-- (uploaderId, contentHash), used only to refuse a repeat upload by the SAME uploader of one of their own files that is
-- under review or was not approved. Additive only: no existing column or row is changed. Rollback:
-- DROP INDEX "PostMedia_uploaderId_contentHash_idx"; ALTER TABLE "PostMedia" DROP COLUMN "contentHash";
ALTER TABLE "PostMedia" ADD COLUMN "contentHash" TEXT;

CREATE INDEX "PostMedia_uploaderId_contentHash_idx" ON "PostMedia"("uploaderId", "contentHash");
