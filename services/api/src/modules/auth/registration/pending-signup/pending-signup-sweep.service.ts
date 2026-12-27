import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PendingSignupService } from './pending-signup.service';

// Hourly: removes sign-ups whose confirmation link has expired (24 hours after the last email), so an address nobody
// confirmed is not kept. Same shape as GuardianConsentExpirySweepService.
@Injectable()
export class PendingSignupSweepService {
  private readonly logger = new Logger(PendingSignupSweepService.name);

  constructor(private readonly pendingSignups: PendingSignupService) {}

  @Cron(CronExpression.EVERY_HOUR)
  async runHourlySweep(): Promise<void> {
    const deleted = await this.sweep();
    // Logged unconditionally, so a sweep that found nothing is not mistaken for one that never ran. A count only.
    this.logger.log(`Pending sign-up sweep: ${deleted} expired row(s) deleted.`);
  }

  async sweep(now: Date = new Date()): Promise<number> {
    return this.pendingSignups.deleteExpired(now);
  }
}
