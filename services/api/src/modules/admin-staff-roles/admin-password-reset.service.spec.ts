import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { InMemoryResetRedisFake } from '../auth/password-reset/test-support/in-memory-reset-redis.fake';
import { AdminPasswordResetService, STAFF_RESET_EMAIL_FAILED_MESSAGE, STAFF_RESET_LINK_UNUSABLE_MESSAGE } from './admin-password-reset.service';
import { AdminResetTokenStore } from './admin-reset-token.store';
import { ResetTokenStore } from '../auth/password-reset/reset-token.store';
import { AuthLimitExceeded } from '../auth/rate-limit/auth-limits/auth-limits.service';

// TRN-4O1. The staff set-a-new-password link: token life cycle, email failure, the one bad-token answer, session revocation,
// two-factor untouched, and that nothing secret reaches a response, a log or the action log.

const BASE = 'https://admin.soccernity.test';
const TARGET = { id: 'staff-1', email: 'ada@club.test', fullName: 'Ada Lovelace' };

function build(opts: { sendResult?: boolean | Error; accountStatus?: string | null; base?: string | null } = {}) {
  const redis = new InMemoryResetRedisFake();
  const store = new AdminResetTokenStore(redis as never);
  const sent: Array<{ to: string; firstName: string; link: string | null }> = [];
  const emails = {
    sendStaffPasswordResetEmail: jest.fn(async (to: string, firstName: string, link: string | null) => {
      sent.push({ to, firstName, link });
      if (opts.sendResult instanceof Error) throw opts.sendResult;
      return opts.sendResult ?? true;
    }),
  };
  const prisma = {
    adminUser: {
      findUnique: jest.fn().mockResolvedValue(opts.accountStatus === null ? null : { id: TARGET.id, accountStatus: opts.accountStatus ?? 'active' }),
      update: jest.fn().mockResolvedValue({}),
    },
    $transaction: jest.fn(),
  };
  // The new password and its audit row run in one interactive transaction; the stand-in hands its own client to the callback.
  prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(prisma));
  const passwords = { hash: jest.fn(async (p: string) => `hashed:${p.length}`) };
  const tokens = { revokeAllSessionsForAdmin: jest.fn().mockResolvedValue(undefined) };
  const limits = { enforceStaffPasswordResetRequest: jest.fn().mockResolvedValue(undefined) };
  const actionLog = { record: jest.fn().mockResolvedValue(undefined) };
  const config = {
    get: (k: string) => (k === 'ADMIN_APP_BASE_URL' ? (opts.base === undefined ? BASE : (opts.base ?? undefined)) : undefined),
  };
  const service = new AdminPasswordResetService(
    prisma as never,
    store,
    passwords as never,
    tokens as never,
    emails as never,
    limits as never,
    actionLog as never,
    config as never,
  );
  const tokenFromLink = (link: string | null) => new URLSearchParams(new URL(link as string).hash.slice(1)).get('token') as string;
  return { service, store, redis, sent, emails, prisma, passwords, tokens, limits, actionLog, tokenFromLink };
}

const UNUSABLE = { response: { statusCode: 401, message: STAFF_RESET_LINK_UNUSABLE_MESSAGE, code: 'reset_link_unusable' } };

describe('AdminPasswordResetService.sendLink', () => {
  it('emails a link to the staff member\'s own address, with their first name, at /reset-password#token=...', async () => {
    const { service, sent, tokenFromLink } = build();
    await service.sendLink('super-1', TARGET);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('ada@club.test');
    expect(sent[0].firstName).toBe('Ada');
    const url = new URL(sent[0].link as string);
    expect(url.origin + url.pathname).toBe(`${BASE}/reset-password`);
    expect(url.search).toBe('');
    expect(tokenFromLink(sent[0].link)).toMatch(/^[0-9a-f-]{36}\./);
  });

  it('returns nothing (no token, no link) and writes no audit row itself (the caller writes it inside its transaction)', async () => {
    const { service, actionLog } = build();
    const result = await service.sendLink('super-1', TARGET);
    expect(result).toBeUndefined();
    expect(actionLog.record).not.toHaveBeenCalled();
  });

  it('stores only a hash: the raw secret appears nowhere in the Redis store', async () => {
    const { service, redis, sent, tokenFromLink } = build();
    await service.sendLink('super-1', TARGET);
    const token = tokenFromLink(sent[0].link);
    const secret = token.slice(token.indexOf('.') + 1);
    expect(JSON.stringify([...(redis as unknown as { store: Map<string, unknown> }).store.entries()])).not.toContain(secret);
  });

  it('a new request replaces the old link: only the newest token works', async () => {
    const { service, sent, tokenFromLink } = build();
    await service.sendLink('super-1', TARGET);
    await service.sendLink('super-1', TARGET);
    await expect(service.completeReset(tokenFromLink(sent[0].link), 'new-password-1')).rejects.toMatchObject(UNUSABLE);
    await expect(service.completeReset(tokenFromLink(sent[1].link), 'new-password-1')).resolves.toBeUndefined();
  });

  it.each([
    ['the provider says it was not sent (missing or failed)', false],
    ['the email service throws', new Error('boom ada@club.test')],
  ])('%s: answers the plain error, and the token is not left usable', async (_label, sendResult) => {
    const { service, sent, tokenFromLink, actionLog, store } = build({ sendResult });
    const attempt = service.sendLink('super-1', TARGET);
    await expect(attempt).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(attempt).rejects.toMatchObject({ response: { message: STAFF_RESET_EMAIL_FAILED_MESSAGE } });
    // The link that was handed to the (failed) email cannot be used...
    await expect(store.verifyAndConsume(tokenFromLink(sent[0].link))).rejects.toThrow();
    // ...and this service wrote no audit row.
    expect(actionLog.record).not.toHaveBeenCalled();
  });

  it('a failed send also withdraws an EARLIER link only because the new request replaced it (one active token per account)', async () => {
    const good = build();
    await good.service.sendLink('super-1', TARGET);
    const first = good.tokenFromLink(good.sent[0].link);
    (good.emails.sendStaffPasswordResetEmail as jest.Mock).mockResolvedValueOnce(false);
    await expect(good.service.sendLink('super-1', TARGET)).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(good.store.verifyAndConsume(first)).rejects.toThrow();
  });

  it('no usable ADMIN_APP_BASE_URL: the plain error, no email, no token made', async () => {
    const { service, emails, redis } = build({ base: null });
    await expect(service.sendLink('super-1', TARGET)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(emails.sendStaffPasswordResetEmail).not.toHaveBeenCalled();
    expect((redis as unknown as { store: Map<string, unknown> }).store.size).toBe(0);
  });

  it('charges the per-target and per-superadmin limits before anything is made; a spent limit stops it cold', async () => {
    const { service, limits, emails, redis } = build();
    limits.enforceStaffPasswordResetRequest.mockRejectedValueOnce(new AuthLimitExceeded(60));
    await expect(service.sendLink('super-1', TARGET)).rejects.toBeInstanceOf(AuthLimitExceeded);
    expect(limits.enforceStaffPasswordResetRequest).toHaveBeenCalledWith('super-1', 'staff-1');
    expect(emails.sendStaffPasswordResetEmail).not.toHaveBeenCalled();
    expect((redis as unknown as { store: Map<string, unknown> }).store.size).toBe(0);
  });

  it('never logs the token, the link or the address', async () => {
    const spies = (['log', 'warn', 'error', 'debug', 'verbose'] as const).map((m) => jest.spyOn(require('@nestjs/common').Logger.prototype, m).mockImplementation());
    const { service, sent, tokenFromLink } = build({ sendResult: false });
    await service.sendLink('super-1', TARGET).catch(() => undefined);
    const token = tokenFromLink(sent[0].link);
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls));
    expect(logged).not.toContain(token);
    expect(logged).not.toContain('ada@club.test');
    spies.forEach((s) => s.mockRestore());
  });
});

describe('AdminPasswordResetService.completeReset', () => {
  async function issued() {
    const ctx = build();
    await ctx.service.sendLink('super-1', TARGET);
    return { ...ctx, token: ctx.tokenFromLink(ctx.sent[0].link) };
  }

  it('sets the new password, ends every session and refresh token, and records the completion (no token, no password)', async () => {
    const { service, prisma, tokens, actionLog, passwords, token } = await issued();
    await service.completeReset(token, 'a-new-password');
    expect(passwords.hash).toHaveBeenCalledWith('a-new-password');
    expect(prisma.adminUser.update).toHaveBeenCalledWith({ where: { id: 'staff-1' }, data: { passwordHash: 'hashed:14' } });
    expect(tokens.revokeAllSessionsForAdmin).toHaveBeenCalledWith('staff-1');
    expect(actionLog.record).toHaveBeenLastCalledWith('staff-1', 'admin.staff_password_reset_completed', 'admin_user', 'staff-1', undefined, prisma);
    const logged = JSON.stringify(actionLog.record.mock.calls);
    expect(logged).not.toContain(token);
    expect(logged).not.toContain('a-new-password');
  });

  it('a failed audit write fails the reset: no new password is kept and no session is ended', async () => {
    const { service, actionLog, tokens, token } = await issued();
    actionLog.record.mockRejectedValueOnce(new Error('audit down'));
    await expect(service.completeReset(token, 'a-new-password')).rejects.toThrow('audit down');
    expect(tokens.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
  });

  it('writes the password hash and nothing else: two-factor columns are not in the update', async () => {
    const { service, prisma, token } = await issued();
    await service.completeReset(token, 'a-new-password');
    const data = (prisma.adminUser.update as jest.Mock).mock.calls[0][0].data;
    expect(Object.keys(data)).toEqual(['passwordHash']);
  });

  it('is single use: the same link a second time gets the unusable answer', async () => {
    const { service, token } = await issued();
    await service.completeReset(token, 'a-new-password');
    await expect(service.completeReset(token, 'another-password')).rejects.toMatchObject(UNUSABLE);
  });

  it('an expired token gets the unusable answer', async () => {
    const { service, token } = await issued();
    jest.useFakeTimers({ now: Date.now() + 61 * 60_000, doNotFake: ['nextTick', 'setImmediate'] });
    try {
      await expect(service.completeReset(token, 'a-new-password')).rejects.toMatchObject(UNUSABLE);
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([
    ['an unknown token', '11111111-1111-1111-1111-111111111111.abcdef'],
    ['a malformed token', 'not-a-token'],
    ['an empty-secret token', 'abc.'],
  ])('%s gets the same answer', async (_l, bad) => {
    const { service } = build();
    await expect(service.completeReset(bad, 'a-new-password')).rejects.toMatchObject(UNUSABLE);
  });

  it('a right id with a wrong secret gets the same answer, and does not burn the real link', async () => {
    const { service, token } = await issued();
    const id = token.slice(0, token.indexOf('.'));
    await expect(service.completeReset(`${id}.wrong-secret`, 'a-new-password')).rejects.toMatchObject(UNUSABLE);
    await expect(service.completeReset(token, 'a-new-password')).resolves.toBeUndefined();
  });

  it('the answer for every bad case is byte-for-byte identical (never says which)', async () => {
    const { service, token } = await issued();
    await service.completeReset(token, 'a-new-password'); // now "used"
    const answers: string[] = [];
    for (const bad of [token, 'garbage', '1111.2222']) {
      try {
        await service.completeReset(bad, 'a-new-password');
      } catch (err) {
        expect(err).toBeInstanceOf(UnauthorizedException);
        answers.push(JSON.stringify((err as UnauthorizedException).getResponse()));
      }
    }
    expect(answers).toHaveLength(3);
    expect(new Set(answers).size).toBe(1);
    expect(answers[0]).toContain("This link can't be used. It may have expired or been used already.");
  });

  it.each(['deactivated', 'removed', null])('a valid link for an account that is now %s gets the same unusable answer and changes nothing', async (status) => {
    const { service, prisma, tokens, token } = await issued();
    (prisma.adminUser.findUnique as jest.Mock).mockResolvedValue(status === null ? null : { id: 'staff-1', accountStatus: status });
    await expect(service.completeReset(token, 'a-new-password')).rejects.toMatchObject(UNUSABLE);
    expect(prisma.adminUser.update).not.toHaveBeenCalled();
    expect(tokens.revokeAllSessionsForAdmin).not.toHaveBeenCalled();
  });

  it('a USER password-reset token cannot open a staff reset, and the other way round (separate namespaces)', async () => {
    const { service, redis, token } = await issued();
    const userStore = new ResetTokenStore(redis as never);
    const userToken = (await userStore.issue('staff-1', 60)).token;
    await expect(service.completeReset(userToken, 'a-new-password')).rejects.toMatchObject(UNUSABLE);
    await expect(userStore.verifyAndConsume(token)).rejects.toThrow();
  });
});
