import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { InvitationEmailItem, RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { buildWebAppLink } from '../auth/registration/email/web-app-link.util';
import { decodeInvitationCursor, encodeInvitationCursor } from './cursor.util';
import { CreateInvitationsDto, ListInvitationsQueryDto } from './dto/create-invitations.dto';
import { hashInvitationToken, newInvitationToken, signOptOutToken, verifyOptOutToken } from './invitation-token.util';
import { InvitationConfig, readInvitationConfig } from './user-invitations.config';
import { isSafeEmailAddress } from '../../email-address/safe-email';
import {
  INVITATION_EMAIL_MAX,
  INVITATION_NOT_VALID_MESSAGE,
  INVITATION_RESEND_COOLDOWN_MS,
  INVITATION_TOO_MANY_MESSAGE,
  INVITATION_TTL_MS,
  InvitationStatus,
  InviteResult,
} from './user-invitations.constants';


export interface InviteRowResult {
  email: string;
  result: InviteResult;
  invitationId?: string;
  /** For `failed`: a short code (postmark_<n>, email_not_configured, send_error, no_web_link). */
  error?: string;
}

export interface InviteBatchResponse {
  batchId: string;
  results: InviteRowResult[];
  counts: Record<InviteResult, number>;
  duplicatesRemoved: number;
}

export interface InvitationListItem {
  id: string;
  email: string;
  status: InvitationStatus;
  createdAt: Date;
  lastSentAt: Date | null;
  expiresAt: Date;
  sendError: string | null;
  /** Resend is offered (not accepted or cancelled, and not inside the 24-hour cooldown). */
  canResend: boolean;
  canCancel: boolean;
}

const normalise = (raw: string): string => raw.trim().toLowerCase();

@Injectable()
export class UserInvitationsService {
  private readonly logger = new Logger(UserInvitationsService.name);
  private readonly cfg: InvitationConfig;

  constructor(
    private readonly prisma: PrismaService,
    private readonly adminActionLog: AdminActionLogService,
    private readonly email: RegistrationEmailService,
    private readonly config: ConfigService,
  ) {
    this.cfg = readInvitationConfig((k) => this.config.get<string>(k));
  }

  // -------------------------------------------------------------------------------------------------------------------
  // POST /admin/user-invitations
  // -------------------------------------------------------------------------------------------------------------------
  async invite(adminId: string, dto: CreateInvitationsDto, now: Date = new Date()): Promise<InviteBatchResponse> {
    if (dto.attested !== true) {
      throw new BadRequestException('Please confirm that these people have asked to hear from Soccernity or are expecting this invitation.');
    }
    // Refused before anything is read or sent. Never silently cut.
    if (dto.emails.length > this.cfg.batchMax) {
      throw new BadRequestException(INVITATION_TOO_MANY_MESSAGE(this.cfg.batchMax));
    }

    const batchId = randomUUID();
    const results: InviteRowResult[] = [];
    const seen = new Set<string>();
    const candidates: string[] = [];
    let duplicatesRemoved = 0;
    for (const raw of dto.emails) {
      const email = normalise(raw);
      if (email.length === 0 || email.length > INVITATION_EMAIL_MAX || !isSafeEmailAddress(email)) {
        results.push({ email: raw.trim().slice(0, INVITATION_EMAIL_MAX), result: 'invalid' });
        continue;
      }
      if (seen.has(email)) {
        duplicatesRemoved += 1;
        continue;
      }
      seen.add(email);
      candidates.push(email);
    }

    // The per-admin daily cap counts rows this admin created in the last 24 hours plus what this batch would add.
    if (candidates.length > 0) {
      const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const already = await this.prisma.userInvitation.count({ where: { invitedByAdminId: adminId, createdAt: { gte: since } } });
      if (already + candidates.length > this.cfg.perAdminPerDay) {
        throw new HttpException(
          `You can send up to ${this.cfg.perAdminPerDay} invitations in 24 hours. Try again later, or ask another admin to send these.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    // A pending invitation whose time has passed is expired first, so it no longer blocks a new one.
    if (candidates.length > 0) {
      await this.prisma.userInvitation.updateMany({
        where: { email: { in: candidates }, status: 'pending', expiresAt: { lte: now } },
        data: { status: 'expired' },
      });
    }

    const [users, pending, optOuts] = candidates.length
      ? await Promise.all([
          this.prisma.user.findMany({ where: { email: { in: candidates } }, select: { email: true } }),
          this.prisma.userInvitation.findMany({ where: { email: { in: candidates }, status: 'pending' }, select: { email: true } }),
          this.prisma.invitationOptOut.findMany({ where: { email: { in: candidates } }, select: { email: true } }),
        ])
      : [[], [], []];
    const hasUser = new Set(users.map((u) => u.email.toLowerCase()));
    const hasPending = new Set(pending.map((p) => p.email));
    const optedOut = new Set(optOuts.map((o) => o.email));

    const toSend: { email: string; token: string; tokenHash: string }[] = [];
    for (const email of candidates) {
      if (hasUser.has(email)) results.push({ email, result: 'skipped_existing_user' });
      else if (optedOut.has(email)) results.push({ email, result: 'skipped_opted_out' });
      else if (hasPending.has(email)) results.push({ email, result: 'skipped_already_invited' });
      else toSend.push({ email, ...newInvitationToken() });
    }

    if (toSend.length > 0) {
      const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
      // skipDuplicates: the partial unique index (one pending per email) makes a concurrent duplicate a no-op, not an error.
      await this.prisma.userInvitation.createMany({
        data: toSend.map((t) => ({ email: t.email, tokenHash: t.tokenHash, invitedByAdminId: adminId, batchId, status: 'pending', createdAt: now, expiresAt })),
        skipDuplicates: true,
      });
      const created = await this.prisma.userInvitation.findMany({
        where: { batchId, tokenHash: { in: toSend.map((t) => t.tokenHash) } },
        select: { id: true, tokenHash: true },
      });
      const idByHash = new Map(created.map((c) => [c.tokenHash, c.id]));
      const sendable = toSend.filter((t) => {
        if (idByHash.has(t.tokenHash)) return true;
        results.push({ email: t.email, result: 'skipped_already_invited' });
        return false;
      });

      const outcome = await this.sendRows(sendable);
      const failedIds: { id: string; code: string }[] = [];
      sendable.forEach((t, i) => {
        const id = idByHash.get(t.tokenHash)!;
        const o = outcome[i];
        if (o.ok) results.push({ email: t.email, result: 'sent', invitationId: id });
        else {
          results.push({ email: t.email, result: 'failed', invitationId: id, error: o.errorCode ?? 'send_error' });
          failedIds.push({ id, code: o.errorCode ?? 'send_error' });
        }
      });
      const okIds = sendable.filter((_, i) => outcome[i].ok).map((t) => idByHash.get(t.tokenHash)!);
      if (okIds.length > 0) await this.prisma.userInvitation.updateMany({ where: { id: { in: okIds } }, data: { lastSentAt: now } });
      for (const f of failedIds) {
        await this.prisma.userInvitation.update({ where: { id: f.id }, data: { status: 'failed', sendError: f.code } });
      }
    }

    const counts = Object.fromEntries(
      ['sent', 'skipped_existing_user', 'skipped_already_invited', 'skipped_opted_out', 'invalid', 'failed'].map((k) => [k, 0]),
    ) as Record<InviteResult, number>;
    for (const r of results) counts[r.result] += 1;

    // One audit entry per batch: counts and the batch id, never an address. NOT in a transaction with the batch: the
    // batch is made of emails sent through an outside service, which a database transaction cannot hold.
    await this.adminActionLog.record(
      adminId,
      ADMIN_ACTION_LOG_ACTIONS.USER_INVITATIONS_SENT,
      ADMIN_ACTION_LOG_TARGET_TYPES.USER_INVITATION_BATCH,
      batchId,
      `count=${dto.emails.length} sent=${counts.sent} attested=true`,
    );
    return { batchId, results, counts, duplicatesRemoved };
  }

  // One batch call for every row; a row whose link cannot be built (WEB_APP_BASE_URL unusable) is failed without a call.
  private async sendRows(rows: { email: string; token: string }[]): Promise<{ ok: boolean; errorCode: string | null }[]> {
    if (rows.length === 0) return [];
    const base = this.config.get<string>('WEB_APP_BASE_URL');
    const items: InvitationEmailItem[] = [];
    const slots: number[] = [];
    const out: { ok: boolean; errorCode: string | null }[] = rows.map(() => ({ ok: false, errorCode: 'no_web_link' }));
    rows.forEach((r, i) => {
      // Both links carry their code after the #, as the guardian links do.
      const link = buildWebAppLink(base, '/signup', {}, { invite: r.token });
      const optOutLink = buildWebAppLink(base, '/invitations/opt-out', {}, { token: this.optOutToken(r.email) });
      if (!link || !optOutLink) return;
      items.push({ to: r.email, link, optOutLink });
      slots.push(i);
    });
    if (items.length === 0) return out;
    const sent = await this.email.sendInvitationBatch(items);
    slots.forEach((slot, k) => {
      out[slot] = { ok: sent[k]?.ok ?? false, errorCode: sent[k]?.errorCode ?? 'send_error' };
    });
    return out;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // GET /admin/user-invitations
  // -------------------------------------------------------------------------------------------------------------------
  async list(query: ListInvitationsQueryDto, now: Date = new Date()): Promise<{ items: InvitationListItem[]; nextCursor: string | null }> {
    const limit = query.limit ?? 50;
    const and: Prisma.UserInvitationWhereInput[] = [];
    // A pending row past its time reads as expired, whether or not the sweep has run yet.
    if (query.status === 'pending') and.push({ status: 'pending', expiresAt: { gt: now } });
    else if (query.status === 'expired') and.push({ OR: [{ status: 'expired' }, { status: 'pending', expiresAt: { lte: now } }] });
    else if (query.status) and.push({ status: query.status });
    if (query.cursor) {
      const c = decodeInvitationCursor(query.cursor);
      and.push({ OR: [{ createdAt: { lt: c.createdAt } }, { createdAt: c.createdAt, id: { lt: c.id } }] });
    }
    const rows = await this.prisma.userInvitation.findMany({
      where: and.length ? { AND: and } : {},
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: { id: true, email: true, status: true, createdAt: true, lastSentAt: true, expiresAt: true, sendError: true },
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const items = page.map((r): InvitationListItem => {
      const status = (r.status === 'pending' && r.expiresAt <= now ? 'expired' : r.status) as InvitationStatus;
      const cooling = r.lastSentAt !== null && now.getTime() - r.lastSentAt.getTime() < INVITATION_RESEND_COOLDOWN_MS;
      return {
        ...r,
        status,
        canResend: (status === 'pending' || status === 'expired' || status === 'failed') && !cooling,
        canCancel: status === 'pending',
      };
    });
    const last = items[items.length - 1];
    return { items, nextCursor: hasMore && last ? encodeInvitationCursor({ createdAt: last.createdAt, id: last.id }) : null };
  }

  // -------------------------------------------------------------------------------------------------------------------
  // POST /admin/user-invitations/:id/resend: new token, new 7 days, at most once per 24 hours per invitation.
  // -------------------------------------------------------------------------------------------------------------------
  async resend(id: string, adminId: string, now: Date = new Date()): Promise<InvitationListItem> {
    const row = await this.prisma.userInvitation.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Invitation not found');
    if (row.status === 'accepted' || row.status === 'cancelled') {
      throw new ConflictException(row.status === 'accepted' ? 'This person has already joined.' : 'This invitation was cancelled. Send a new one instead.');
    }
    if (row.lastSentAt && now.getTime() - row.lastSentAt.getTime() < INVITATION_RESEND_COOLDOWN_MS) {
      throw new HttpException('This invitation was sent less than 24 hours ago. You can resend it tomorrow.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const [user, optOut] = await Promise.all([
      this.prisma.user.findFirst({ where: { email: row.email }, select: { id: true } }),
      this.prisma.invitationOptOut.findUnique({ where: { email: row.email } }),
    ]);
    if (user) throw new ConflictException('This person already has an account.');
    if (optOut) throw new ConflictException('This person asked not to be invited.');

    const { token, tokenHash } = newInvitationToken();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
    try {
      await this.prisma.userInvitation.update({
        where: { id },
        data: { tokenHash, expiresAt, status: 'pending', sendError: null, invitedByAdminId: adminId },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('This address already has a pending invitation.');
      }
      throw err;
    }
    const [outcome] = await this.sendRows([{ email: row.email, token }]);
    const updated = outcome.ok
      ? await this.prisma.userInvitation.update({ where: { id }, data: { lastSentAt: now } })
      : await this.prisma.userInvitation.update({ where: { id }, data: { status: 'failed', sendError: outcome.errorCode ?? 'send_error' } });
    return this.toItem(updated, now);
  }

  // -------------------------------------------------------------------------------------------------------------------
  // POST /admin/user-invitations/:id/cancel
  // -------------------------------------------------------------------------------------------------------------------
  async cancel(id: string, adminId: string, now: Date = new Date()): Promise<InvitationListItem> {
    const row = await this.prisma.userInvitation.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Invitation not found');
    if (row.status !== 'pending') throw new ConflictException('Only a pending invitation can be cancelled.');
    // The audit row is written in the same transaction as the change.
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.userInvitation.updateMany({ where: { id, status: 'pending' }, data: { status: 'cancelled' } });
      if (result.count === 0) throw new ConflictException('This invitation changed just now. Reload and try again.');
      await this.adminActionLog.record(
        adminId,
        ADMIN_ACTION_LOG_ACTIONS.USER_INVITATION_CANCELLED,
        ADMIN_ACTION_LOG_TARGET_TYPES.USER_INVITATION,
        id,
        undefined,
        tx,
      );
    });
    return this.toItem({ ...row, status: 'cancelled' }, now);
  }

  private toItem(r: { id: string; email: string; status: string; createdAt: Date; lastSentAt: Date | null; expiresAt: Date; sendError: string | null }, now: Date): InvitationListItem {
    const status = (r.status === 'pending' && r.expiresAt <= now ? 'expired' : r.status) as InvitationStatus;
    const cooling = r.lastSentAt !== null && now.getTime() - r.lastSentAt.getTime() < INVITATION_RESEND_COOLDOWN_MS;
    return {
      id: r.id,
      email: r.email,
      status,
      createdAt: r.createdAt,
      lastSentAt: r.lastSentAt,
      expiresAt: r.expiresAt,
      sendError: r.sendError,
      canResend: (status === 'pending' || status === 'expired' || status === 'failed') && !cooling,
      canCancel: status === 'pending',
    };
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Public: GET /auth/invitations/preview, GET and POST /auth/invitations/opt-out. One answer for every failure.
  // -------------------------------------------------------------------------------------------------------------------
  async preview(token: string | undefined, now: Date = new Date()): Promise<{ email: string }> {
    // Exactly one indexed read for every input, so a valid token and a made-up one cost the same.
    const row = await this.prisma.userInvitation.findUnique({
      where: { tokenHash: hashInvitationToken(typeof token === 'string' ? token : '') },
      select: { email: true, status: true, expiresAt: true },
    });
    if (!row || row.status !== 'pending' || row.expiresAt <= now) throw new NotFoundException(INVITATION_NOT_VALID_MESSAGE);
    return { email: row.email };
  }

  /** GET opt-out: only says whether the link is valid. It changes nothing (a mail scanner opening the link must not opt anyone out). */
  checkOptOut(token: string | undefined): { valid: true } {
    if (!verifyOptOutToken(token, this.optOutSecret())) throw new NotFoundException(INVITATION_NOT_VALID_MESSAGE);
    return { valid: true };
  }

  /** POST opt-out: add the address to the list and cancel its pending invitations. Idempotent. */
  async confirmOptOut(token: string | undefined): Promise<{ optedOut: true }> {
    const email = verifyOptOutToken(token, this.optOutSecret());
    if (!email) throw new NotFoundException(INVITATION_NOT_VALID_MESSAGE);
    await this.prisma.$transaction([
      this.prisma.invitationOptOut.upsert({ where: { email }, create: { email }, update: {} }),
      this.prisma.userInvitation.updateMany({ where: { email, status: 'pending' }, data: { status: 'cancelled' } }),
    ]);
    return { optedOut: true };
  }

  private optOutSecret(): string {
    // W1-B. The opt-out link is signed with its OWN secret. In production there is no fallback: assertProductionEnv
    // (validate-runtime-env.ts) refuses to start without it, and this refuses to sign or verify if it somehow is not there,
    // rather than quietly signing with the user access-token secret. Outside production (local development, tests) the old
    // fallback chain is kept so a developer does not need a third secret.
    const dedicated = this.config.get<string>('INVITATION_OPT_OUT_SECRET')?.trim();
    if (dedicated) return dedicated;
    if (this.config.get<string>('NODE_ENV') === 'production') {
      throw new Error('INVITATION_OPT_OUT_SECRET is not set (it has no fallback in production).');
    }
    return this.config.get<string>('JWT_SECRET') || 'dev-invitation-opt-out-secret';
  }

  private optOutToken(email: string): string {
    return signOptOutToken(email, this.optOutSecret());
  }
}
