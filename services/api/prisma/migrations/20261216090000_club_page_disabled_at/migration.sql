-- CH-H57 (founder decision 2026-12-16): a nullable timestamp on "ClubPage". null = enabled, a time = disabled since then.
-- Additive only: no existing column or row is changed, so every existing club stays enabled. No index: the catalogue is
-- small and already scanned for the name search. Rollback: ALTER TABLE "ClubPage" DROP COLUMN "disabledAt";
ALTER TABLE "ClubPage" ADD COLUMN "disabledAt" TIMESTAMP(3);
