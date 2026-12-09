-- A17-C (Decision Log #866): images placed inside an article's text. Additive and non-destructive: one new table, nothing existing
-- is changed. Rollback: DROP TABLE "ArticleImage"; (articles keep their text; any [[image:N]] lines then show as plain text lines).
CREATE TABLE "ArticleImage" (
    "id" TEXT NOT NULL,
    "articleId" TEXT NOT NULL,
    "mediaAssetId" TEXT NOT NULL,
    "alt" TEXT NOT NULL,
    "caption" TEXT,
    "position" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArticleImage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ArticleImage_articleId_position_key" ON "ArticleImage"("articleId", "position");
CREATE INDEX "ArticleImage_mediaAssetId_idx" ON "ArticleImage"("mediaAssetId");

ALTER TABLE "ArticleImage" ADD CONSTRAINT "ArticleImage_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ArticleImage" ADD CONSTRAINT "ArticleImage_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
