-- CH-H53 (Decision Log #862): a tiny key-value table for admin-editable platform settings. Additive and non-destructive:
-- one new table, nothing existing is changed. An empty table means every setting uses its environment value or built-in
-- default. Rollback: DROP TABLE "PlatformSetting"; (the points engine then falls back to the environment values).
CREATE TABLE "PlatformSetting" (
    "key" TEXT NOT NULL,
    "intValue" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedByAdminId" TEXT,

    CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("key")
);
