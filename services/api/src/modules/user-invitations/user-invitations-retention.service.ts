import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { INVITATION_RETENTION_DAYS_AFTER_EXPIRY, INVITATION_RETENTION_MAX_PER_RUN } from './user-invitations.constants';

// sprint-6/user-invitations (Decision Log #865). Daily: pending invitations past their time become expired, then pending,
// expired, cancelled and failed rows are deleted 90 days after they expired. Accepted rows stay (they record who joined
// through an invitation); the opt-out list is never touched. Counts only in the log, never an address.
// 03:55, after the 03:45 contact-enquiry retention. Cron discipline copied from ContactEnquiryRetentionService.
@Injectable()
export class UserInvitationsRetentionService {
  private readonly logger = new Logger(UserInvitationsRetentionService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron('0 55 3 * * *')
  async runDaily(): Promise<void> {
    try {
      const r = await this.purgeExpired();
      this.logger.log(`Invitation retention complete: expired=${r.markedExpired} deleted=${r.deleted} capped=${r.capped}`);
    } catch (err) {
      this.logger.error(`Invitation retention failed (${err instanceof Error ? err.message : String(err)}); it will run again tomorrow.`);
    }
  }

  async purgeExpired(now: Date = new Date()): Promise<{ markedExpired: number; deleted: number; capped: boolean }> {
    const marked = await this.prisma.userInvitation.updateMany({
      where: { status: 'pending', expiresAt: { lte: now } },
      data: { status: 'expired' },
    });
    const cutoff = new Date(now.getTime() - INVITATION_RETENTION_DAYS_AFTER_EXPIRY * 24 * 60 * 60 * 1000);
    const due = await this.prisma.userInvitation.findMany({
      where: { status: { in: ['pending', 'expired', 'cancelled', 'failed'] }, expiresAt: { lt: cutoff } },
      select: { id: true },
      orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
      take: INVITATION_RETENTION_MAX_PER_RUN + 1,
    });
    const capped = due.length > INVITATION_RETENTION_MAX_PER_RUN;
    const ids = due.slice(0, INVITATION_RETENTION_MAX_PER_RUN).map((d) => d.id);
    if (ids.length === 0) return { markedExpired: marked.count, deleted: 0, capped };
    const deleted = await this.prisma.userInvitation.deleteMany({
      where: { id: { in: ids }, status: { in: ['pending', 'expired', 'cancelled', 'failed'] }, expiresAt: { lt: cutoff } },
    });
    return { markedExpired: marked.count, deleted: deleted.count, capped };
  }
}
