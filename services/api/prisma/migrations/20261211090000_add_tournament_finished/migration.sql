-- TRN-4F1 finish tournament. Additive only: two NULLABLE columns on "Tournament", no enum, no backfill, no existing row,
-- column or index is changed. Both stay null until an admin or superadmin finishes a running tournament
-- (POST admin/tournaments/:id/finish). "finishedByAdminId" is RESTRICT, like the other admin keys on this table (an admin
-- account is deactivated, never deleted).
-- Rollback: ALTER TABLE "Tournament" DROP CONSTRAINT "Tournament_finishedByAdminId_fkey";
--           ALTER TABLE "Tournament" DROP COLUMN "finishedAt", DROP COLUMN "finishedByAdminId";

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "finishedAt" TIMESTAMP(3),
ADD COLUMN     "finishedByAdminId" TEXT;

-- AddForeignKey
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_finishedByAdminId_fkey" FOREIGN KEY ("finishedByAdminId") REFERENCES "AdminUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
