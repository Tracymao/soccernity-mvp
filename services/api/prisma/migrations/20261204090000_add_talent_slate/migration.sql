-- Talents weekly slate (Decision Log #649). New tables only; no existing data changes.
CREATE TABLE "TalentWeek" (
    "id" TEXT NOT NULL,
    "weekStart" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "publishedById" TEXT,
    "publishedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TalentWeek_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TalentSlateItem" (
    "id" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "headline" TEXT NOT NULL,
    "slotType" TEXT NOT NULL DEFAULT 'organic',
    "sponsorName" TEXT,
    "addedById" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pulledAt" TIMESTAMP(3),
    "pulledById" TEXT,

    CONSTRAINT "TalentSlateItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PostFeatureConsent" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL,
    "withdrawnAt" TIMESTAMP(3),
    "guardianStatus" TEXT,
    "guardianTokenHash" TEXT,
    "guardianEmailHash" TEXT,
    "guardianTokenExpiresAt" TIMESTAMP(3),
    "guardianDecidedAt" TIMESTAMP(3),

    CONSTRAINT "PostFeatureConsent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TalentWeek_weekStart_key" ON "TalentWeek"("weekStart");
CREATE UNIQUE INDEX "TalentSlateItem_weekId_postId_key" ON "TalentSlateItem"("weekId", "postId");
CREATE INDEX "TalentSlateItem_postId_idx" ON "TalentSlateItem"("postId");
CREATE UNIQUE INDEX "PostFeatureConsent_postId_key" ON "PostFeatureConsent"("postId");
CREATE UNIQUE INDEX "PostFeatureConsent_guardianTokenHash_key" ON "PostFeatureConsent"("guardianTokenHash");

ALTER TABLE "TalentSlateItem" ADD CONSTRAINT "TalentSlateItem_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "TalentWeek"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TalentSlateItem" ADD CONSTRAINT "TalentSlateItem_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PostFeatureConsent" ADD CONSTRAINT "PostFeatureConsent_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
