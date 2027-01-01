import { Logger, UnauthorizedException } from '@nestjs/common';
import { buildTestDobEncryption } from '../../crypto/test-dob-encryption';
import { ACCOUNT_CLOSED_CODE, AuthService } from './auth.service';

// Decision Log #1064: what a proven password is told about an account that signing in cannot bring back.
const CLOSED = 'This account is closed.';

// Signing in with the correct password while the account is waiting to be deleted cancels the wait (login() and the
// two-factor code step). PasswordService, TokenService, TwoFactorService and Prisma are small stateful fakes: what is
// under test is which rows are cancelled, what is written, and what answer every other case gets.

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-18T12:00:00.000Z');
const CHALLENGE = { twoFactorRequired: true, challengeToken: 'id.secret', challengeExpiresInSeconds: 300 };

type Row = {
  id: string;
  email: string;
  phone: null;
  passwordHash: string;
  displayName: string;
  username: string;
  dateOfBirth: null;
  isMinor: boolean;
  role: string;
  verificationStatus: string;
  createdAt: Date;
  accountStatus: string;
  pendingDeletionAt: Date | null;
  totpEnabledAt: Date | null;
};
type GuardianRow = { consentStatus: string; refusalDeletionAt: Date | null } | null;

const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);

function userRow(overrides: Partial<Row> = {}): Row {
  return {
    id: 'user-1',
    email: 'ada@example.com',
    phone: null,
    passwordHash: 'hash:correct-password',
    displayName: 'Ada',
    username: 'ada',
    dateOfBirth: null,
    isMinor: false,
    role: 'fan',
    verificationStatus: 'verified',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    accountStatus: 'pending_deletion',
    pendingDeletionAt: daysAgo(5),
    totpEnabledAt: null,
    ...overrides,
  };
}

type Where = Record<string, unknown>;
function matches(row: Record<string, unknown>, where: Where): boolean {
  return Object.entries(where).every(([key, want]) => {
    if (key === 'AND') return (want as Where[]).every((w) => matches(row, w));
    const have = row[key];
    if (want instanceof Date) return have instanceof Date && have.getTime() === want.getTime();
    if (want !== null && typeof want === 'object') {
      const cond = want as { gt?: Date; lte?: Date };
      if (!(have instanceof Date)) return false;
      if (cond.gt && !(have.getTime() > cond.gt.getTime())) return false;
      if (cond.lte && !(have.getTime() <= cond.lte.getTime())) return false;
      return true;
    }
    return have === want;
  });
}

function build(initial: Row | null, guardian: GuardianRow = null) {
  const world = { row: initial ? { ...initial } : null, guardian, beforeWrite: undefined as undefined | (() => void) };
  const prisma = {
    user: {
      findUnique: jest.fn(async ({ where }: { where: { email?: string; id?: string } }) => {
        const row = world.row;
        if (!row) return null;
        if (where.email !== undefined) return row.email === where.email ? { ...row } : null;
        return row.id === where.id ? { ...row } : null;
      }),
      updateMany: jest.fn(async ({ where, data }: { where: Where; data: Partial<Row> }) => {
        world.beforeWrite?.();
        if (!world.row || !matches(world.row as unknown as Record<string, unknown>, where)) return { count: 0 };
        Object.assign(world.row, data);
        return { count: 1 };
      }),
      update: jest.fn(),
    },
    guardian: { findUnique: jest.fn(async () => (world.guardian ? { ...world.guardian } : null)) },
    $transaction: jest.fn(),
  };
  // A transaction that puts the state back when its callback throws, as a real one does.
  prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
    const before = { row: world.row ? { ...world.row } : null, guardian: world.guardian };
    try {
      return await fn(prisma);
    } catch (err) {
      world.row = before.row;
      world.guardian = before.guardian;
      throw err;
    }
  });
  const passwords = {
    hash: jest.fn(async (p: string) => `hash:${p}`),
    verify: jest.fn(async (h: string, p: string) => h === `hash:${p}`),
  };
  const tokens = {
    revokeAllSessionsForUser: jest.fn(async () => undefined),
    issueTokenPair: jest.fn(async (_id: string, _role: string, persistent = false) => ({
      accessToken: { token: 'access', expiresIn: 900 },
      refreshToken: { token: 'refresh', expiresAt: new Date('2027-01-01T00:00:00.000Z') },
      persistent,
    })),
  };
  const twoFactor = { issueChallenge: jest.fn(async () => CHALLENGE), completeChallenge: jest.fn() };
  const recovery = {
    findWaiting: jest.fn(async () => null),
    cancelWaitingOnSignIn: jest.fn(async () => undefined),
  };
  const accountEmails = { deletionRequestedInBackground: jest.fn(), deletionCancelledInBackground: jest.fn() };
  const statusGate = { forget: jest.fn(async () => undefined) };
  const service = new AuthService(
    prisma as never,
    passwords as never,
    tokens as never,
    buildTestDobEncryption(),
    twoFactor as never,
    recovery as never,
    accountEmails as never,
    statusGate as never,
  );
  return { service, prisma, passwords, tokens, twoFactor, recovery, accountEmails, statusGate, world };
}

const login = (s: AuthService, password = 'correct-password') => s.login('Ada@Example.com', password);

beforeEach(() => {
  // Only Date is faked, so the deadline arithmetic is exact and everything async behaves normally.
  jest.useFakeTimers({
    now: NOW,
    doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'clearImmediate', 'queueMicrotask', 'hrtime', 'performance'],
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('AuthService.login: signing in cancels the deletion wait', () => {
  it('an adult who signs in with the correct password is cancelled and signed in', async () => {
    const h = build(userRow());
    await h.service.onModuleInit();

    const result = await login(h.service, 'correct-password');

    expect(result).toMatchObject({ accessToken: 'access', refreshToken: 'refresh', user: { id: 'user-1' }, deletionCancelled: true });
    expect(h.world.row).toMatchObject({ accountStatus: 'active', pendingDeletionAt: null });
    expect(h.tokens.issueTokenPair).toHaveBeenCalledWith('user-1', 'fan', false);
    expect(h.statusGate.forget).toHaveBeenCalledWith('user-1');
  });

  it('the cancel is ONE guarded write that re-states the row, the status, the date that was read and the grace period', async () => {
    const waitingSince = daysAgo(5);
    const h = build(userRow({ pendingDeletionAt: waitingSince }));
    await h.service.onModuleInit();

    await login(h.service);

    expect(h.prisma.user.updateMany).toHaveBeenCalledTimes(1);
    expect(h.prisma.user.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'user-1',
        accountStatus: 'pending_deletion',
        AND: [{ pendingDeletionAt: waitingSince }, { pendingDeletionAt: { gt: daysAgo(30) } }],
      },
      data: { accountStatus: 'active', pendingDeletionAt: null },
    });
    expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('sends no deletion-requested email and no notification, and logs one line without personal data', async () => {
    const logs: string[] = [];
    jest.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      logs.push(String(message));
    });
    const h = build(userRow());
    await h.service.onModuleInit();

    await login(h.service);

    expect(h.accountEmails.deletionRequestedInBackground).not.toHaveBeenCalled();
    expect(logs).toHaveLength(1);
    expect(logs[0]).not.toMatch(/user-1|ada|example\.com/i);
  });

  it('A33-A: the cancel sends the "deletion cancelled" email once, by user id only, after the row has changed', async () => {
    const h = build(userRow());
    await h.service.onModuleInit();
    let rowWhenSent: string | undefined;
    h.accountEmails.deletionCancelledInBackground.mockImplementation(() => {
      rowWhenSent = h.world.row?.accountStatus;
    });

    await login(h.service);

    expect(h.accountEmails.deletionCancelledInBackground).toHaveBeenCalledTimes(1);
    expect(h.accountEmails.deletionCancelledInBackground).toHaveBeenCalledWith('user-1');
    // Sent only once the write had happened. That a failing send cannot fail the sign-in is checked on the real
    // AccountEmailService (account-emails.send-points.spec.ts), whose methods never throw.
    expect(rowWhenSent).toBe('active');
  });

  it('A33-A: every case that is refused sends no "deletion cancelled" email and carries no flag', async () => {
    const cases = [
      { h: build(userRow({ pendingDeletionAt: daysAgo(40) })), answer: CLOSED },
      { h: build(userRow({ accountStatus: 'suspended' })), answer: 'Invalid credentials' },
      { h: build(userRow({ isMinor: true }), { consentStatus: 'declined', refusalDeletionAt: null }), answer: CLOSED },
    ];
    for (const { h, answer } of cases) {
      await h.service.onModuleInit();
      await expect(login(h.service)).rejects.toThrow(answer);
      expect(h.accountEmails.deletionCancelledInBackground).not.toHaveBeenCalled();
    }
    // A wrong password too.
    const wrong = build(userRow());
    await wrong.service.onModuleInit();
    await expect(login(wrong.service, 'nope')).rejects.toThrow('Invalid credentials');
    expect(wrong.accountEmails.deletionCancelledInBackground).not.toHaveBeenCalled();
  });

  it('A33-A: when the sweep wins the race the cancel sends no email', async () => {
    const h = build(userRow());
    await h.service.onModuleInit();
    h.world.beforeWrite = () => {
      h.world.row!.accountStatus = 'deleted';
    };
    await expect(login(h.service)).rejects.toThrow('Invalid credentials');
    expect(h.accountEmails.deletionCancelledInBackground).not.toHaveBeenCalled();
  });

  it('A33-A: an ordinary sign-in answers without the flag and sends no "deletion cancelled" email', async () => {
    const h = build(userRow({ accountStatus: 'active', pendingDeletionAt: null }));
    await h.service.onModuleInit();

    const result = await login(h.service);

    expect(result).toMatchObject({ accessToken: 'access' });
    expect(result).not.toHaveProperty('deletionCancelled');
    expect(h.accountEmails.deletionCancelledInBackground).not.toHaveBeenCalled();
  });

  it('"Stay signed in" is kept', async () => {
    const h = build(userRow());
    await h.service.onModuleInit();
    await h.service.login('ada@example.com', 'correct-password', true);
    expect(h.tokens.issueTokenPair).toHaveBeenCalledWith('user-1', 'fan', true);
  });

  describe('every other case is refused with the same work, and only a proven password learns that the account is closed', () => {
    const generic = async (service: AuthService, email: string, password: string) =>
      service.login(email, password).catch((e: UnauthorizedException) => e);

    it('a wrong password and an unknown email give the identical generic 401, a refused case its coded one (#1064), with one password check each and nothing written', async () => {
      const wrong = build(userRow());
      await wrong.service.onModuleInit();
      const unknown = build(null);
      await unknown.service.onModuleInit();
      const refused = build(userRow({ pendingDeletionAt: daysAgo(40) }));
      await refused.service.onModuleInit();

      const a = await generic(wrong.service, 'ada@example.com', 'nope');
      const b = await generic(unknown.service, 'ghost@example.com', 'nope');
      const c = await generic(refused.service, 'ada@example.com', 'correct-password');

      for (const err of [a, b]) {
        expect(err).toBeInstanceOf(UnauthorizedException);
        expect((err as UnauthorizedException).getStatus()).toBe(401);
        expect((err as UnauthorizedException).getResponse()).toEqual((a as UnauthorizedException).getResponse());
        expect((err as UnauthorizedException).message).toBe('Invalid credentials');
      }
      // It says closed, and nothing about why.
      expect((c as UnauthorizedException).getResponse()).toEqual({
        statusCode: 401,
        error: 'Unauthorized',
        code: ACCOUNT_CLOSED_CODE,
        message: CLOSED,
      });
      for (const h of [wrong, unknown, refused]) {
        // The fixed-cost comparison: exactly one password check per attempt, against the real hash or the dummy one.
        expect(h.passwords.verify).toHaveBeenCalledTimes(1);
        expect(h.prisma.user.updateMany).not.toHaveBeenCalled();
        expect(h.tokens.issueTokenPair).not.toHaveBeenCalled();
      }
      expect(wrong.world.row).toMatchObject({ accountStatus: 'pending_deletion' });
    });

    it('a wrong password does not touch a waiting account and does not look at the guardian', async () => {
      const h = build(userRow({ isMinor: true }), { consentStatus: 'confirmed', refusalDeletionAt: null });
      await h.service.onModuleInit();
      await expect(login(h.service, 'nope')).rejects.toThrow('Invalid credentials');
      expect(h.prisma.guardian.findUnique).not.toHaveBeenCalled();
      expect(h.prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it.each([
      ['more than 30 days ago', daysAgo(31)],
      ['exactly 30 days ago (the deadline is not "before")', daysAgo(30)],
      ['no date at all', null],
    ])('a deletion that began %s is refused and nothing is written', async (_label, pendingDeletionAt) => {
      const h = build(userRow({ pendingDeletionAt }));
      await h.service.onModuleInit();
      await expect(login(h.service)).rejects.toThrow(CLOSED);
      expect(h.prisma.user.updateMany).not.toHaveBeenCalled();
      expect(h.prisma.$transaction).not.toHaveBeenCalled();
      expect(h.tokens.issueTokenPair).not.toHaveBeenCalled();
      expect(h.world.row).toMatchObject({ accountStatus: 'pending_deletion', pendingDeletionAt });
    });

    it('a deletion that began 30 days less one millisecond ago can still be cancelled', async () => {
      const h = build(userRow({ pendingDeletionAt: new Date(daysAgo(30).getTime() + 1) }));
      await h.service.onModuleInit();
      await expect(login(h.service)).resolves.toMatchObject({ accessToken: 'access' });
    });

    it('a suspended account still gets the generic 401, untouched (this does not touch suspension)', async () => {
      const h = build(userRow({ accountStatus: 'suspended', pendingDeletionAt: daysAgo(5) }));
      await h.service.onModuleInit();
      await expect(login(h.service)).rejects.toThrow('Invalid credentials');
      expect(h.prisma.user.updateMany).not.toHaveBeenCalled();
      expect(h.world.row).toMatchObject({ accountStatus: 'suspended' });
    });

    it('a refused attempt never restarts the 30 days', async () => {
      const waitingSince = daysAgo(29);
      const h = build(userRow({ isMinor: true, pendingDeletionAt: waitingSince }), { consentStatus: 'declined', refusalDeletionAt: waitingSince });
      await h.service.onModuleInit();
      for (let i = 0; i < 3; i += 1) await expect(login(h.service)).rejects.toThrow(CLOSED);
      expect(h.world.row!.pendingDeletionAt).toBe(waitingSince);
      expect(h.prisma.user.updateMany).not.toHaveBeenCalled();
      expect(h.prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('a child', () => {
    it('who asked for deletion themselves, with the guardian consent given, can cancel', async () => {
      const h = build(userRow({ isMinor: true }), { consentStatus: 'confirmed', refusalDeletionAt: null });
      await h.service.onModuleInit();
      await expect(login(h.service)).resolves.toMatchObject({ accessToken: 'access' });
      expect(h.world.row).toMatchObject({ accountStatus: 'active', pendingDeletionAt: null });
    });

    it('whose guardian refused (or did not answer) cannot: the guardian\'s link is the only way back', async () => {
      const waitingSince = daysAgo(5);
      const h = build(userRow({ isMinor: true, pendingDeletionAt: waitingSince }), { consentStatus: 'declined', refusalDeletionAt: waitingSince });
      await h.service.onModuleInit();
      await expect(login(h.service)).rejects.toThrow(CLOSED);
      expect(h.world.row).toMatchObject({ accountStatus: 'pending_deletion', pendingDeletionAt: waitingSince });
      expect(h.prisma.user.updateMany).not.toHaveBeenCalled();
      expect(h.tokens.issueTokenPair).not.toHaveBeenCalled();
    });

    it('is refused when the deletion clock running is the one a refusal started, even if the consent column reads confirmed (the shared comparison)', async () => {
      const waitingSince = daysAgo(5);
      const h = build(userRow({ isMinor: true, pendingDeletionAt: waitingSince }), { consentStatus: 'confirmed', refusalDeletionAt: new Date(waitingSince.getTime()) });
      await h.service.onModuleInit();
      await expect(login(h.service)).rejects.toThrow(CLOSED);
      expect(h.world.row!.accountStatus).toBe('pending_deletion');
    });

    it('is not refused by an older refusal date: only the clock the refusal started counts', async () => {
      const h = build(userRow({ isMinor: true, pendingDeletionAt: daysAgo(5) }), { consentStatus: 'confirmed', refusalDeletionAt: daysAgo(60) });
      await h.service.onModuleInit();
      await expect(login(h.service)).resolves.toMatchObject({ accessToken: 'access' });
    });

    it.each([
      ['consent is still pending', { consentStatus: 'pending', refusalDeletionAt: null }],
      ['the guardian withdrew after the child asked (declined, no refusal date)', { consentStatus: 'declined', refusalDeletionAt: null }],
      ['there is no guardian row', null],
    ])('is refused when %s', async (_label, guardian) => {
      const h = build(userRow({ isMinor: true }), guardian as GuardianRow);
      await h.service.onModuleInit();
      await expect(login(h.service)).rejects.toThrow(CLOSED);
      expect(h.world.row!.accountStatus).toBe('pending_deletion');
      expect(h.prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('is rolled back, with nothing written, when the guardian consent stops being given between the first check and the write', async () => {
      const h = build(userRow({ isMinor: true }), { consentStatus: 'confirmed', refusalDeletionAt: null });
      await h.service.onModuleInit();
      // The first guardian read (before the write) sees consent given; the one inside the transaction sees it withdrawn.
      h.prisma.guardian.findUnique.mockResolvedValueOnce({ consentStatus: 'confirmed', refusalDeletionAt: null } as never);
      h.prisma.guardian.findUnique.mockResolvedValueOnce({ consentStatus: 'declined', refusalDeletionAt: null } as never);

      await expect(login(h.service)).rejects.toThrow('Invalid credentials');

      expect(h.world.row).toMatchObject({ accountStatus: 'pending_deletion' });
      expect(h.world.row!.pendingDeletionAt).not.toBeNull();
      expect(h.tokens.issueTokenPair).not.toHaveBeenCalled();
      expect(h.statusGate.forget).not.toHaveBeenCalled();
    });
  });

  describe('the deletion sweep and a cancel at the same moment have one winner', () => {
    it('the sweep got there first: the cancel matches nothing and answers the generic 401', async () => {
      const h = build(userRow());
      await h.service.onModuleInit();
      // The sweep's claim and anonymisation commit between the password step and the cancel's write.
      h.world.beforeWrite = () => {
        h.world.row!.accountStatus = 'deleted';
      };

      await expect(login(h.service)).rejects.toThrow('Invalid credentials');

      expect(h.world.row!.accountStatus).toBe('deleted');
      expect(h.tokens.issueTokenPair).not.toHaveBeenCalled();
      expect(h.statusGate.forget).not.toHaveBeenCalled();
    });

    it('the cancel got there first: the sweep\'s own claim (still due, still pending_deletion) then matches nothing', async () => {
      const h = build(userRow({ pendingDeletionAt: daysAgo(29.9) }));
      await h.service.onModuleInit();
      await login(h.service);

      // The sweep's claim: a no-op write filtered on "pending_deletion and due".
      const claim = await h.prisma.user.updateMany({
        where: { id: 'user-1', accountStatus: 'pending_deletion', pendingDeletionAt: { lte: daysAgo(-1) } },
        data: { accountStatus: 'pending_deletion' } as never,
      });
      expect(claim).toEqual({ count: 0 });
      expect(h.world.row).toMatchObject({ accountStatus: 'active', pendingDeletionAt: null });
    });
  });
});

describe('AuthService with two-factor: cancelling the wait', () => {
  const persistentRow = () => userRow({ totpEnabledAt: new Date('2026-02-01T00:00:00.000Z') });

  it('the password step answers the same challenge as a normal sign-in, with its own purpose, and changes nothing yet', async () => {
    const h = build(persistentRow());
    await h.service.onModuleInit();

    const result = await h.service.login('ada@example.com', 'correct-password', true);

    expect(result).toEqual({ ...CHALLENGE, recoveryPending: false });
    expect(h.twoFactor.issueChallenge).toHaveBeenCalledWith('user', 'user-1', true, 'cancel-deletion');
    expect(h.prisma.user.updateMany).not.toHaveBeenCalled();
    expect(h.tokens.issueTokenPair).not.toHaveBeenCalled();
    expect(h.world.row).toMatchObject({ accountStatus: 'pending_deletion' });
  });

  it('no challenge is issued for a case that is not allowed (the 401 comes first)', async () => {
    const waitingSince = daysAgo(5);
    const cases = [
      build({ ...persistentRow(), pendingDeletionAt: daysAgo(45) }),
      build({ ...persistentRow(), isMinor: true, pendingDeletionAt: waitingSince }, { consentStatus: 'declined', refusalDeletionAt: waitingSince }),
      build({ ...persistentRow(), accountStatus: 'suspended' }),
    ];
    for (const h of cases) {
      await h.service.onModuleInit();
      await expect(h.service.login('ada@example.com', 'correct-password')).rejects.toThrow(
        h.world.row!.accountStatus === 'suspended' ? 'Invalid credentials' : CLOSED,
      );
      expect(h.twoFactor.issueChallenge).not.toHaveBeenCalled();
    }
  });

  it('a wrong or missing code leaves the account waiting', async () => {
    const h = build(persistentRow());
    h.twoFactor.completeChallenge.mockRejectedValue(new UnauthorizedException('That code did not work. Check it and try again.'));

    await expect(h.service.completeTwoFactorLogin('id.secret', '000000')).rejects.toThrow('That code did not work');

    expect(h.prisma.user.updateMany).not.toHaveBeenCalled();
    expect(h.world.row).toMatchObject({ accountStatus: 'pending_deletion' });
    expect(h.tokens.issueTokenPair).not.toHaveBeenCalled();
  });

  it('the right code cancels the wait and issues the session; the endpoint names the new purpose', async () => {
    const h = build(persistentRow());
    h.twoFactor.completeChallenge.mockResolvedValue({ subjectId: 'user-1', persistent: true, purpose: 'cancel-deletion' });

    const { response, persistent } = await h.service.completeTwoFactorLogin('id.secret', '123456');

    expect(h.twoFactor.completeChallenge).toHaveBeenCalledWith('user', 'id.secret', '123456', ['login', 'reactivate', 'cancel-deletion']);
    expect(persistent).toBe(true);
    expect(response).toMatchObject({ accessToken: 'access', user: { id: 'user-1' }, deletionCancelled: true });
    expect(h.accountEmails.deletionCancelledInBackground).toHaveBeenCalledTimes(1);
    expect(h.accountEmails.deletionCancelledInBackground).toHaveBeenCalledWith('user-1');
    expect(h.world.row).toMatchObject({ accountStatus: 'active', pendingDeletionAt: null });
    expect(h.tokens.issueTokenPair).toHaveBeenCalledWith('user-1', 'fan', true);
    expect(h.statusGate.forget).toHaveBeenCalledWith('user-1');
    expect(h.recovery.cancelWaitingOnSignIn).toHaveBeenCalledWith('user-1');
  });

  it('re-checks every rule on the full row at the code step: day 30 passed in between', async () => {
    const h = build({ ...persistentRow(), pendingDeletionAt: new Date(NOW.getTime() - 30 * DAY + 60_000) });
    h.twoFactor.completeChallenge.mockImplementation(async () => {
      jest.setSystemTime(new Date(NOW.getTime() + 2 * 60_000)); // the code was typed after the deadline
      return { subjectId: 'user-1', persistent: false, purpose: 'cancel-deletion' };
    });

    await expect(h.service.completeTwoFactorLogin('id.secret', '123456')).rejects.toThrow('Invalid credentials');

    expect(h.prisma.user.updateMany).not.toHaveBeenCalled();
    expect(h.world.row).toMatchObject({ accountStatus: 'pending_deletion' });
    expect(h.tokens.issueTokenPair).not.toHaveBeenCalled();
  });

  it('re-checks the guardian rules at the code step for a child', async () => {
    const waitingSince = daysAgo(5);
    const h = build({ ...persistentRow(), isMinor: true, pendingDeletionAt: waitingSince }, { consentStatus: 'declined', refusalDeletionAt: waitingSince });
    h.twoFactor.completeChallenge.mockResolvedValue({ subjectId: 'user-1', persistent: false, purpose: 'cancel-deletion' });

    await expect(h.service.completeTwoFactorLogin('id.secret', '123456')).rejects.toThrow('Invalid credentials');

    expect(h.world.row).toMatchObject({ accountStatus: 'pending_deletion', pendingDeletionAt: waitingSince });
    expect(h.tokens.issueTokenPair).not.toHaveBeenCalled();
    expect(h.accountEmails.deletionCancelledInBackground).not.toHaveBeenCalled();
  });

  it('a normal two-factor sign-in (purpose login) answers without the flag and sends no "deletion cancelled" email', async () => {
    const h = build(userRow({ accountStatus: 'active', pendingDeletionAt: null, totpEnabledAt: new Date('2026-02-01T00:00:00.000Z') }));
    h.twoFactor.completeChallenge.mockResolvedValue({ subjectId: 'user-1', persistent: false, purpose: 'login' });

    const { response } = await h.service.completeTwoFactorLogin('id.secret', '123456');

    expect(response).toMatchObject({ accessToken: 'access' });
    expect(response).not.toHaveProperty('deletionCancelled');
    expect(h.accountEmails.deletionCancelledInBackground).not.toHaveBeenCalled();
  });

  it('a cancel challenge for an account that is no longer waiting is the generic 401 and nothing is written', async () => {
    const h = build({ ...persistentRow(), accountStatus: 'suspended' });
    h.twoFactor.completeChallenge.mockResolvedValue({ subjectId: 'user-1', persistent: false, purpose: 'cancel-deletion' });
    await expect(h.service.completeTwoFactorLogin('id.secret', '123456')).rejects.toThrow('Invalid credentials');
    expect(h.prisma.user.updateMany).not.toHaveBeenCalled();
    expect(h.world.row!.accountStatus).toBe('suspended');
  });

  it('the sweep got there first between the code and the write: the generic 401', async () => {
    const h = build(persistentRow());
    h.twoFactor.completeChallenge.mockResolvedValue({ subjectId: 'user-1', persistent: false, purpose: 'cancel-deletion' });
    h.world.beforeWrite = () => {
      h.world.row!.accountStatus = 'deleted';
    };
    await expect(h.service.completeTwoFactorLogin('id.secret', '123456')).rejects.toThrow('Invalid credentials');
    expect(h.tokens.issueTokenPair).not.toHaveBeenCalled();
  });
});

describe('AuthService.reactivateAccount is unchanged', () => {
  it('still refuses a pending_deletion account that is inside the 30 days, with the generic 401 and nothing written', async () => {
    const h = build(userRow());
    await h.service.onModuleInit();
    await expect(h.service.reactivateAccount('ada@example.com', 'correct-password')).rejects.toThrow('Invalid credentials');
    expect(h.prisma.user.updateMany).not.toHaveBeenCalled();
    expect(h.prisma.user.update).not.toHaveBeenCalled();
    expect(h.twoFactor.issueChallenge).not.toHaveBeenCalled();
    expect(h.world.row).toMatchObject({ accountStatus: 'pending_deletion' });
  });
});

// The delete answers and the deletion email promise "sign in to cancel" by the same rule sign-in applies.
describe('AuthService: a requested deletion says whether signing in would cancel it', () => {
  const who = [
    ['an adult', false, null, true],
    ['a child whose guardian has confirmed', true, { consentStatus: 'confirmed', refusalDeletionAt: null }, true],
    ['a child awaiting a guardian', true, { consentStatus: 'pending', refusalDeletionAt: null }, false],
    ['a child whose guardian declined', true, { consentStatus: 'declined', refusalDeletionAt: null }, false],
    ['a child with no guardian row', true, null, false],
  ] as const;

  const routes = [
    ['delete-account', 'active', (s: AuthService) => s.deleteAccount('user-1', 'correct-password')],
    ['delete-inactive-account', 'deactivated', (s: AuthService) => s.deleteInactiveAccount('ada@example.com', 'correct-password')],
    ['delete-inactive-account/two-factor', 'deactivated', (s: AuthService) => s.completeInactiveDeletion('id.secret', '123456')],
  ] as const;

  async function start(isMinor: boolean, guardian: GuardianRow, accountStatus: string) {
    const h = build(userRow({ isMinor, accountStatus, pendingDeletionAt: null }), guardian);
    h.twoFactor.completeChallenge.mockResolvedValue({ subjectId: 'user-1' });
    h.prisma.user.update.mockImplementation(async ({ data }: { data: Partial<Row> }) => Object.assign(h.world.row!, data));
    await h.service.onModuleInit();
    return h;
  }

  describe.each(routes)('%s', (_route, accountStatus, remove) => {
    it.each(who)('%s: the answer, the email and a following sign-in agree', async (_who, isMinor, guardian, cancels) => {
      const h = await start(isMinor, guardian, accountStatus);

      const answer = await remove(h.service);

      expect(answer).toMatchObject({ cancelBySignIn: cancels });
      expect(h.accountEmails.deletionRequestedInBackground).toHaveBeenCalledWith('user-1', cancels);
      if (cancels) await expect(login(h.service)).resolves.toMatchObject({ deletionCancelled: true });
      else await expect(login(h.service)).rejects.toThrow(CLOSED);
    });
  });

  it('answers false, and still succeeds, when the guardian row cannot be read after the wait has started', async () => {
    const h = await start(true, { consentStatus: 'confirmed', refusalDeletionAt: null }, 'active');
    h.prisma.guardian.findUnique.mockRejectedValueOnce(new Error('database away'));

    await expect(h.service.deleteAccount('user-1', 'correct-password')).resolves.toMatchObject({ cancelBySignIn: false });
    expect(h.world.row).toMatchObject({ accountStatus: 'pending_deletion' });
    expect(h.accountEmails.deletionRequestedInBackground).toHaveBeenCalledWith('user-1', false);
  });
});
