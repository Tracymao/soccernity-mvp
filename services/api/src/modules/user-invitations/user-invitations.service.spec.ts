import { BadRequestException, ConflictException, HttpException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { hashInvitationToken, signOptOutToken, verifyOptOutToken } from './invitation-token.util';
import { readInvitationConfig } from './user-invitations.config';
import { UserInvitationsService } from './user-invitations.service';
import { UserInvitationAcceptanceService } from './user-invitation-acceptance.service';
import { UserInvitationsRetentionService } from './user-invitations-retention.service';

// sprint-6/user-invitations (Decision Log #865): mocked Prisma, mocked Postmark-side email service.
const NOW = new Date('2026-12-14T10:00:00.000Z');
const ENV: Record<string, string> = { WEB_APP_BASE_URL: 'https://app.soccernity.com', JWT_SECRET: 'test-secret' };

function build(over: { users?: string[]; pending?: string[]; optOuts?: string[]; recent?: number; env?: Record<string, string> } = {}) {
  const created: { tokenHash: string; email: string; expiresAt?: Date }[] = [];
  const prisma = {
    userInvitation: {
      count: jest.fn().mockResolvedValue(over.recent ?? 0),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      findMany: jest.fn(async (args: { where?: { batchId?: string; email?: unknown; status?: unknown } }) => {
        if (args.where?.batchId) return created.map((c, i) => ({ id: `inv-${i}`, tokenHash: c.tokenHash }));
        return (over.pending ?? []).map((email) => ({ email }));
      }),
      createMany: jest.fn(async ({ data }: { data: { tokenHash: string; email: string; expiresAt?: Date }[] }) => {
        created.push(...data);
        return { count: data.length };
      }),
      update: jest.fn(async ({ where, data }) => ({ id: where.id, email: 'x@y.com', status: 'pending', createdAt: NOW, lastSentAt: NOW, expiresAt: NOW, sendError: null, ...data })),
      findUnique: jest.fn(),
    },
    user: { findMany: jest.fn().mockResolvedValue((over.users ?? []).map((email) => ({ email }))), findFirst: jest.fn().mockResolvedValue(null) },
    invitationOptOut: {
      findMany: jest.fn().mockResolvedValue((over.optOuts ?? []).map((email) => ({ email }))),
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn().mockReturnValue('upsert'),
    },
    // The batch form (an opt-out) resolves to nothing; the callback form hands its own client to the callback.
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation(async (arg: unknown) => (typeof arg === 'function' ? (arg as (t: unknown) => unknown)(prisma) : []));
  const email = {
    sendInvitationBatch: jest.fn(async (items: { to: string; link?: string }[]): Promise<{ to: string; ok: boolean; errorCode: string | null }[]> =>
      items.map((i) => ({ to: i.to, ok: true, errorCode: null })),
    ),
  };
  const log = { record: jest.fn().mockResolvedValue(undefined) };
  const config = { get: (k: string) => ({ ...ENV, ...(over.env ?? {}) })[k] };
  const service = new UserInvitationsService(prisma as unknown as PrismaService, log as never, email as never, config as never);
  return { service, prisma, email, log, created };
}
const addrs = (n: number) => Array.from({ length: n }, (_, i) => `person${i}@example.com`);

describe('UserInvitationsService.invite', () => {
  it('a batch of 500 is ONE email batch call, and the audit entry holds counts and the batch id, never an address', async () => {
    const { service, email, log } = build();
    const res = await service.invite('admin-1', { emails: addrs(500), attested: true }, NOW);
    expect(email.sendInvitationBatch).toHaveBeenCalledTimes(1);
    expect(email.sendInvitationBatch.mock.calls[0][0]).toHaveLength(500);
    expect(res.counts.sent).toBe(500);
    const [adminId, action, targetType, targetId, notes] = log.record.mock.calls[0];
    expect([adminId, action, targetType, targetId]).toEqual(['admin-1', 'user_invitations.sent', 'user_invitation_batch', res.batchId]);
    expect(notes).toBe('count=500 sent=500 attested=true');
    expect(notes).not.toMatch(/@/);
  });

  it('501 is refused with the plain message and NOTHING is read, written or sent', async () => {
    const { service, email, prisma } = build();
    await expect(service.invite('admin-1', { emails: addrs(501), attested: true }, NOW)).rejects.toThrow(
      "That's more than 500 addresses. Split it into files of up to 500.",
    );
    expect(email.sendInvitationBatch).not.toHaveBeenCalled();
    expect(prisma.userInvitation.createMany).not.toHaveBeenCalled();
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('requires the attestation', async () => {
    const { service, email } = build();
    await expect(service.invite('admin-1', { emails: ['a@b.com'], attested: false }, NOW)).rejects.toBeInstanceOf(BadRequestException);
    expect(email.sendInvitationBatch).not.toHaveBeenCalled();
  });

  it('normalises, de-duplicates inside the submission, and reports invalid addresses', async () => {
    const { service, email } = build();
    const res = await service.invite('admin-1', { emails: ['  Ada@Example.COM ', 'ada@example.com', 'not-an-email', ''], attested: true }, NOW);
    expect(res.duplicatesRemoved).toBe(1);
    expect(res.counts).toMatchObject({ sent: 1, invalid: 2 });
    expect(email.sendInvitationBatch.mock.calls[0][0].map((i: { to: string }) => i.to)).toEqual(['ada@example.com']);
  });

  it('skips an existing account, a pending invitation and an opted-out address, and sends only the rest', async () => {
    const { service, email } = build({ users: ['has@account.com'], pending: ['already@invited.com'], optOuts: ['no@thanks.com'] });
    const res = await service.invite('admin-1', { emails: ['has@account.com', 'already@invited.com', 'no@thanks.com', 'new@person.com'], attested: true }, NOW);
    const by = Object.fromEntries(res.results.map((r) => [r.email, r.result]));
    expect(by).toEqual({
      'has@account.com': 'skipped_existing_user',
      'already@invited.com': 'skipped_already_invited',
      'no@thanks.com': 'skipped_opted_out',
      'new@person.com': 'sent',
    });
    expect(email.sendInvitationBatch.mock.calls[0][0]).toHaveLength(1);
  });

  it('records each per-message failure as failed with its code, and the rest as sent', async () => {
    const { service, email, prisma } = build();
    email.sendInvitationBatch.mockImplementation(async (items: { to: string }[]) =>
      items.map((i) => (i.to === 'bad@example.com' ? { to: i.to, ok: false, errorCode: 'postmark_300' } : { to: i.to, ok: true, errorCode: null })),
    );
    const res = await service.invite('admin-1', { emails: ['good@example.com', 'bad@example.com'], attested: true }, NOW);
    expect(res.results.find((r) => r.email === 'bad@example.com')).toMatchObject({ result: 'failed', error: 'postmark_300' });
    expect(res.results.find((r) => r.email === 'good@example.com')?.result).toBe('sent');
    expect(prisma.userInvitation.update).toHaveBeenCalledWith({ where: { id: 'inv-1' }, data: { status: 'failed', sendError: 'postmark_300' } });
  });

  it('stores only a hash of the token; the raw token appears only in the emailed link', async () => {
    const { service, email, created } = build();
    await service.invite('admin-1', { emails: ['a@b.com'], attested: true }, NOW);
    const link = email.sendInvitationBatch.mock.calls[0][0][0].link as string;
    const token = new URLSearchParams(new URL(link).hash.slice(1)).get('invite')!;
    expect(token.length).toBeGreaterThanOrEqual(43); // 32 bytes, base64url
    expect(created[0].tokenHash).toBe(hashInvitationToken(token));
    expect(created[0].tokenHash).not.toContain(token);
    expect(link.startsWith('https://app.soccernity.com/signup#invite=')).toBe(true);
  });

  it('the invitation expires in 7 days', async () => {
    const { service, prisma } = build();
    await service.invite('admin-1', { emails: ['a@b.com'], attested: true }, NOW);
    const row = prisma.userInvitation.createMany.mock.calls[0][0].data[0];
    expect(row.expiresAt!.getTime() - NOW.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it('refuses when the admin would pass the daily cap', async () => {
    const { service, email } = build({ recent: 999, env: { INVITATIONS_PER_ADMIN_PER_DAY: '1000' } });
    await expect(service.invite('admin-1', { emails: ['a@b.com', 'c@d.com'], attested: true }, NOW)).rejects.toMatchObject({ status: 429 });
    expect(email.sendInvitationBatch).not.toHaveBeenCalled();
  });

  it('a pending invitation past its time is expired first, so it does not block a new one', async () => {
    const { service, prisma } = build();
    await service.invite('admin-1', { emails: ['a@b.com'], attested: true }, NOW);
    expect(prisma.userInvitation.updateMany).toHaveBeenCalledWith({ where: { email: { in: ['a@b.com'] }, status: 'pending', expiresAt: { lte: NOW } }, data: { status: 'expired' } });
  });
});

describe('batch limit config', () => {
  it('defaults to 500 and never goes above 500', () => {
    expect(readInvitationConfig(() => undefined).batchMax).toBe(500);
    expect(readInvitationConfig((k) => (k === 'INVITATION_BATCH_MAX' ? '900' : undefined)).batchMax).toBe(500);
    expect(readInvitationConfig((k) => (k === 'INVITATION_BATCH_MAX' ? '100' : undefined)).batchMax).toBe(100);
    expect(readInvitationConfig((k) => (k === 'INVITATION_BATCH_MAX' ? 'junk' : undefined)).batchMax).toBe(500);
    expect(readInvitationConfig(() => undefined).perAdminPerDay).toBe(1000);
  });
});

describe('resend and cancel', () => {
  const row = (over: object = {}) => ({ id: 'inv-1', email: 'a@b.com', status: 'pending', createdAt: NOW, lastSentAt: new Date(NOW.getTime() - 25 * 3600 * 1000), expiresAt: new Date(NOW.getTime() + 3600 * 1000), sendError: null, ...over });

  it('resend issues a new token and a new 7 days after the 24-hour cooldown', async () => {
    const { service, prisma, email } = build();
    prisma.userInvitation.findUnique.mockResolvedValue(row());
    await service.resend('inv-1', 'admin-1', NOW);
    const data = prisma.userInvitation.update.mock.calls[0][0].data;
    expect(data.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(data.expiresAt.getTime() - NOW.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
    expect(email.sendInvitationBatch).toHaveBeenCalledTimes(1);
  });

  it('both links carry their code after #, and the opt-out link sent before a resend still works after it', async () => {
    const { service, prisma, email } = build();
    prisma.userInvitation.findUnique.mockResolvedValue(row());
    await service.resend('inv-1', 'admin-1', NOW);
    await service.resend('inv-1', 'admin-1', NOW);
    const links = email.sendInvitationBatch.mock.calls.map((c) => c[0][0] as unknown as { link: string; optOutLink: string });
    for (const { link, optOutLink } of links) {
      expect(link).toMatch(/^https:\/\/app\.soccernity\.com\/signup#invite=/);
      expect(optOutLink).toMatch(/^https:\/\/app\.soccernity\.com\/invitations\/opt-out#token=/);
    }
    const optOutCode = (l: string) => new URLSearchParams(new URL(l).hash.slice(1)).get('token')!;
    expect(optOutCode(links[0].optOutLink)).toBe(optOutCode(links[1].optOutLink));
    expect(service.checkOptOut(optOutCode(links[0].optOutLink))).toEqual({ valid: true });
  });

  it('resend inside 24 hours is refused (429) and sends nothing', async () => {
    const { service, prisma, email } = build();
    prisma.userInvitation.findUnique.mockResolvedValue(row({ lastSentAt: new Date(NOW.getTime() - 3600 * 1000) }));
    await expect(service.resend('inv-1', 'admin-1', NOW)).rejects.toBeInstanceOf(HttpException);
    expect(email.sendInvitationBatch).not.toHaveBeenCalled();
  });

  it('resend is refused for an accepted or cancelled invitation, an opted-out address and an existing account', async () => {
    const { service, prisma } = build();
    prisma.userInvitation.findUnique.mockResolvedValue(row({ status: 'accepted' }));
    await expect(service.resend('inv-1', 'a', NOW)).rejects.toBeInstanceOf(ConflictException);
    prisma.userInvitation.findUnique.mockResolvedValue(row({ status: 'cancelled' }));
    await expect(service.resend('inv-1', 'a', NOW)).rejects.toBeInstanceOf(ConflictException);
    prisma.userInvitation.findUnique.mockResolvedValue(row());
    prisma.invitationOptOut.findUnique.mockResolvedValue({ email: 'a@b.com' });
    await expect(service.resend('inv-1', 'a', NOW)).rejects.toThrow(/asked not to be invited/);
    prisma.invitationOptOut.findUnique.mockResolvedValue(null);
    prisma.user.findFirst.mockResolvedValue({ id: 'u1' });
    await expect(service.resend('inv-1', 'a', NOW)).rejects.toThrow(/already has an account/);
  });

  it('cancel works on a pending invitation, is audited, and is refused otherwise', async () => {
    const { service, prisma, log } = build();
    prisma.userInvitation.findUnique.mockResolvedValue(row());
    prisma.userInvitation.updateMany.mockResolvedValue({ count: 1 });
    await expect(service.cancel('inv-1', 'admin-1', NOW)).resolves.toMatchObject({ status: 'cancelled' });
    expect(log.record).toHaveBeenCalledWith('admin-1', 'user_invitation.cancelled', 'user_invitation', 'inv-1', undefined, prisma);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    prisma.userInvitation.findUnique.mockResolvedValue(row({ status: 'accepted' }));
    await expect(service.cancel('inv-1', 'admin-1', NOW)).rejects.toBeInstanceOf(ConflictException);
  });

  it('a cancel that lost a race writes no audit row, and a failed audit write fails the cancel', async () => {
    const { service, prisma, log } = build();
    prisma.userInvitation.findUnique.mockResolvedValue(row());
    prisma.userInvitation.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.cancel('inv-1', 'admin-1', NOW)).rejects.toBeInstanceOf(ConflictException);
    expect(log.record).not.toHaveBeenCalled();
    prisma.userInvitation.updateMany.mockResolvedValue({ count: 1 });
    log.record.mockRejectedValueOnce(new Error('audit down'));
    await expect(service.cancel('inv-1', 'admin-1', NOW)).rejects.toThrow('audit down');
  });

  it('the list reads a pending row past its time as expired', async () => {
    const { service, prisma } = build();
    prisma.userInvitation.findMany.mockResolvedValue([row({ expiresAt: new Date(NOW.getTime() - 1000) })]);
    const page = await service.list({}, NOW);
    expect(page.items[0]).toMatchObject({ status: 'expired', canCancel: false, canResend: true });
  });
});

describe('public endpoints: one answer for every failure', () => {
  it('preview returns the email for a valid pending token, and the same 404 for unknown, used, cancelled and expired ones', async () => {
    const { service, prisma } = build();
    const future = new Date(NOW.getTime() + 1000);
    prisma.userInvitation.findUnique.mockResolvedValueOnce({ email: 'a@b.com', status: 'pending', expiresAt: future });
    await expect(service.preview('tok', NOW)).resolves.toEqual({ email: 'a@b.com' });
    expect(prisma.userInvitation.findUnique).toHaveBeenLastCalledWith(expect.objectContaining({ where: { tokenHash: hashInvitationToken('tok') } }));
    const messages = new Set<string>();
    for (const found of [null, { email: 'a@b.com', status: 'accepted', expiresAt: future }, { email: 'a@b.com', status: 'cancelled', expiresAt: future }, { email: 'a@b.com', status: 'pending', expiresAt: new Date(NOW.getTime() - 1) }]) {
      prisma.userInvitation.findUnique.mockResolvedValueOnce(found);
      const err = await service.preview('tok', NOW).catch((e) => e);
      expect(err).toBeInstanceOf(NotFoundException);
      messages.add(err.message);
    }
    expect(messages.size).toBe(1);
    prisma.userInvitation.findUnique.mockClear();
    await expect(service.preview(undefined, NOW)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.userInvitation.findUnique).toHaveBeenCalledTimes(1); // same single read even with no token
  });

  it('opt-out: GET only checks the link; POST adds the address and cancels its pending invitations', async () => {
    const { service, prisma } = build();
    const token = signOptOutToken('a@b.com', 'test-secret');
    expect(service.checkOptOut(token)).toEqual({ valid: true });
    expect(prisma.invitationOptOut.upsert).not.toHaveBeenCalled();
    await expect(service.confirmOptOut(token)).resolves.toEqual({ optedOut: true });
    expect(prisma.invitationOptOut.upsert).toHaveBeenCalledWith({ where: { email: 'a@b.com' }, create: { email: 'a@b.com' }, update: {} });
    expect(prisma.userInvitation.updateMany).toHaveBeenCalledWith({ where: { email: 'a@b.com', status: 'pending' }, data: { status: 'cancelled' } });
  });

  it('opt-out refuses a forged or tampered token with the one generic 404', async () => {
    const { service } = build();
    expect(() => service.checkOptOut('garbage')).toThrow(NotFoundException);
    expect(() => service.checkOptOut(signOptOutToken('a@b.com', 'other-secret'))).toThrow(NotFoundException);
    await expect(service.confirmOptOut(undefined)).rejects.toBeInstanceOf(NotFoundException);
    expect(verifyOptOutToken(signOptOutToken('a@b.com', 's'), 's')).toBe('a@b.com');
    expect(verifyOptOutToken(signOptOutToken('a@b.com', 's').replace('.', 'x.'), 's')).toBeNull();
  });
});

// W1-B: the opt-out link has its OWN secret. The fallback to JWT_SECRET survives for local development only.
describe('opt-out secret', () => {
  it('uses INVITATION_OPT_OUT_SECRET when it is set, never JWT_SECRET', () => {
    const { service } = build({ env: { INVITATION_OPT_OUT_SECRET: 'dedicated-secret' } });
    expect(service.checkOptOut(signOptOutToken('a@b.com', 'dedicated-secret'))).toEqual({ valid: true });
    expect(() => service.checkOptOut(signOptOutToken('a@b.com', 'test-secret'))).toThrow(NotFoundException);
  });

  it('outside production it still falls back to JWT_SECRET (local development)', () => {
    const { service } = build();
    expect(service.checkOptOut(signOptOutToken('a@b.com', 'test-secret'))).toEqual({ valid: true });
  });

  it('in production there is NO fallback: without its own secret it refuses to sign or verify', async () => {
    const { service } = build({ env: { NODE_ENV: 'production' } });
    expect(() => service.checkOptOut(signOptOutToken('a@b.com', 'test-secret'))).toThrow(/INVITATION_OPT_OUT_SECRET is not set/);
    await expect(service.confirmOptOut(signOptOutToken('a@b.com', 'test-secret'))).rejects.toThrow(/INVITATION_OPT_OUT_SECRET is not set/);
  });

  it('in production it works with the dedicated secret', () => {
    const { service } = build({ env: { NODE_ENV: 'production', INVITATION_OPT_OUT_SECRET: 'dedicated-secret' } });
    expect(service.checkOptOut(signOptOutToken('a@b.com', 'dedicated-secret'))).toEqual({ valid: true });
  });
});

describe('acceptance on verified sign-up', () => {
  it('marks a pending, unexpired invitation for the same address accepted', async () => {
    const prisma = { user: { findUnique: jest.fn().mockResolvedValue({ email: 'Ada@Example.com' }) }, userInvitation: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) } };
    const svc = new UserInvitationAcceptanceService(prisma as unknown as PrismaService);
    await expect(svc.markAcceptedForVerifiedUser('u1', NOW)).resolves.toBe(1);
    expect(prisma.userInvitation.updateMany).toHaveBeenCalledWith({
      where: { email: 'ada@example.com', status: 'pending', expiresAt: { gt: NOW } },
      data: { status: 'accepted', acceptedAt: NOW, acceptedUserId: 'u1' },
    });
  });
  it('does nothing for an unknown user', async () => {
    const prisma = { user: { findUnique: jest.fn().mockResolvedValue(null) }, userInvitation: { updateMany: jest.fn() } };
    await expect(new UserInvitationAcceptanceService(prisma as unknown as PrismaService).markAcceptedForVerifiedUser('u1', NOW)).resolves.toBe(0);
    expect(prisma.userInvitation.updateMany).not.toHaveBeenCalled();
  });
});

describe('retention', () => {
  it('expires overdue pending rows and deletes pending, expired, cancelled and failed rows 90 days after expiry, never accepted ones', async () => {
    const prisma = {
      userInvitation: {
        updateMany: jest.fn().mockResolvedValue({ count: 3 }),
        findMany: jest.fn().mockResolvedValue([{ id: 'a' }, { id: 'b' }]),
        deleteMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
    };
    const r = await new UserInvitationsRetentionService(prisma as unknown as PrismaService).purgeExpired(NOW);
    expect(r).toEqual({ markedExpired: 3, deleted: 2, capped: false });
    const cutoff = new Date(NOW.getTime() - 90 * 24 * 3600 * 1000);
    expect(prisma.userInvitation.findMany.mock.calls[0][0].where).toEqual({ status: { in: ['pending', 'expired', 'cancelled', 'failed'] }, expiresAt: { lt: cutoff } });
    expect(JSON.stringify(prisma.userInvitation.deleteMany.mock.calls[0][0])).not.toContain('accepted');
  });
});
