import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import { newGuardianToken } from '../../guardian-consent/consent-token.constants';
import { RegistrationEmailService } from '../email/registration-email.service';
import { PENDING_SIGNUP_TTL_MS, PendingSignupPayload } from './pending-signup.types';
import { SignupEmailLimiter } from './signup-email.limiter';

// A requested sign-up waiting for its email address to be confirmed. Both routes that can email a sign-up address end
// here, and both run AFTER their response has been written (runInBackground), so what the caller sees and how long it
// takes never depends on the address.
@Injectable()
export class PendingSignupService {
  private readonly logger = new Logger(PendingSignupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly limiter: SignupEmailLimiter,
    private readonly emails: RegistrationEmailService,
  ) {}

  // POST /auth/register, after validation. An address with no account gets a pending row and a confirmation link; an
  // address that already has an account gets a short notice and nothing is created. Either way the same limiter decides
  // whether an email goes out (10 minutes apart, 3 a day per address). A request the limiter refuses changes nothing: the
  // row that is already waiting, and its link, stay as they are.
  async requestSignup(email: string, payload: PendingSignupPayload): Promise<void> {
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!(await this.limiter.reserve(email))) return;

    if (existing) {
      await this.emails.sendSignupExistingAccountEmail(email);
      return;
    }

    const { token, tokenHash } = newGuardianToken();
    const expiresAt = new Date(Date.now() + PENDING_SIGNUP_TTL_MS);
    const data = { tokenHash, payload: payload as unknown as Prisma.InputJsonValue, expiresAt, createdAt: new Date() };
    // One row per address: a newer request replaces the older one, so the older link stops working.
    await this.prisma.pendingSignup.upsert({ where: { email }, create: { email, ...data }, update: data });
    await this.emails.sendSignupConfirmationEmail(email, token);
  }

  // POST /auth/resend-verification-email for an address with a pending sign-up. Same limiter as requestSignup. A new link
  // replaces the old one. Returns true when the address has a live pending sign-up (whether or not an email was sent),
  // so the caller knows not to look for an account.
  async resendFor(email: string): Promise<boolean> {
    const row = await this.prisma.pendingSignup.findUnique({ where: { email }, select: { id: true, expiresAt: true } });
    if (!row || row.expiresAt.getTime() <= Date.now()) return false;
    if (!(await this.limiter.reserve(email))) return true;

    const { token, tokenHash } = newGuardianToken();
    await this.prisma.pendingSignup.update({
      where: { email },
      data: { tokenHash, expiresAt: new Date(Date.now() + PENDING_SIGNUP_TTL_MS) },
    });
    await this.emails.sendSignupConfirmationEmail(email, token);
    return true;
  }

  // Hourly: deletes every pending sign-up past its expiry. Returns how many.
  async deleteExpired(now: Date = new Date()): Promise<number> {
    const { count } = await this.prisma.pendingSignup.deleteMany({ where: { expiresAt: { lte: now } } });
    return count;
  }
}
