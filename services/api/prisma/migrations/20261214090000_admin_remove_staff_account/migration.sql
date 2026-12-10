-- sprint-6/admin-remove-staff-account (Decision Log #864): a removed staff account keeps its row (history stays) and gets
-- two plain columns recording when and by whom. Additive and nullable; "removed" is a new accountStatus string value, so no
-- type change. Rollback: ALTER TABLE "AdminUser" DROP COLUMN "removedAt", DROP COLUMN "removedByAdminId";
ALTER TABLE "AdminUser" ADD COLUMN "removedAt" TIMESTAMP(3),
ADD COLUMN "removedByAdminId" TEXT;
