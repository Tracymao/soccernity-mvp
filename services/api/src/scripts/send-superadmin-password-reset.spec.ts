import { PassThrough, Writable } from 'stream';
import { AdminResetTokenStore } from '../modules/admin-staff-roles/admin-reset-token.store';
import { InvalidResetTokenError } from '../modules/auth/password-reset/reset-token.errors';
import { CliIo } from './create-first-superadmin';
import {
  NOTES_EMAILED,
  NOTES_PRINTED,
  ResetDeps,
  ResetServices,
  ResetTarget,
  refusalFor,
  runCli,
} from './send-superadmin-password-reset';

const DB_URL = 'postgresql://app_user:secret-db-pass@db.example.internal:5432/soccernity_prod?sslmode=require';
const BASE = 'https://admin.soccernity.test';

class MemoryRedis {
  data = new Map<string, string>();
  async set(key: string, value: string) {
    this.data.set(key, value);
    return 'OK';
  }
  async get(key: string) {
    return this.data.get(key) ?? null;
  }
  async del(...keys: string[]) {
    let n = 0;
    for (const k of keys) if (this.data.delete(k)) n++;
    return n;
  }
}

const sa = (over: Partial<ResetTarget> = {}): ResetTarget => ({
  id: 'sa-1',
  email: 'founder@example.com',
  fullName: 'Founder Name',
  role: 'superadmin',
  accountStatus: 'active',
  ...over,
});

function setup(accounts: ResetTarget[], opts: { sendResult?: boolean | 'throw'; auditFails?: boolean; baseUrl?: string | undefined } = {}) {
  const redis = new MemoryRedis();
  const tokens = new AdminResetTokenStore(redis);
  const audit: { adminId: string; notes: string }[] = [];
  const sent: { to: string; link: string | null }[] = [];
  const services: ResetServices = {
    store: {
      findByEmail: async (email) => accounts.find((a) => a.email === email) ?? null,
      recordUse: async (adminId, notes) => {
        if (opts.auditFails) throw new Error('db down');
        audit.push({ adminId, notes });
      },
    },
    tokens,
    mailer: {
      sendStaffPasswordResetEmail: async (to, _first, link) => {
        sent.push({ to, link });
        if (opts.sendResult === 'throw') throw new Error(`provider said no to ${to} ${link}`);
        return opts.sendResult ?? true;
      },
    },
    adminAppBaseUrl: 'baseUrl' in opts ? opts.baseUrl : BASE,
    ttlMinutes: 60,
    close: async () => undefined,
  };
  const deps: ResetDeps = { createServices: () => services };
  return { redis, tokens, audit, sent, deps };
}

function makeIo(argv: string[], over: Partial<CliIo> = {}) {
  const outChunks: string[] = [];
  const errChunks: string[] = [];
  const io: CliIo = {
    argv,
    env: { DATABASE_URL: DB_URL, REDIS_URL: 'redis://r:6379' },
    stdin: new PassThrough(),
    stdout: new Writable({ write: (c, _e, cb) => (outChunks.push(String(c)), cb()) }),
    stderr: new Writable({ write: (c, _e, cb) => (errChunks.push(String(c)), cb()) }),
    interactive: false,
    ...over,
  };
  return { io, stdout: () => outChunks.join(''), stderr: () => errChunks.join('') };
}

const tokenFrom = (link: string) => new URL(link).searchParams.get('token') as string;
const baseArgs = ['--email', 'founder@example.com', '--yes'];

describe('refusalFor', () => {
  it.each([
    [null, 'unknown_account'],
    [sa({ role: 'coordinator' }), 'not_superadmin'],
    [sa({ accountStatus: 'removed' }), 'removed'],
    [sa({ role: 'coordinator', accountStatus: 'removed' }), 'removed'],
    [sa({ accountStatus: 'suspended' }), 'deactivated'],
    [sa(), null],
  ])('%j -> %s', (account, expected) => {
    expect(refusalFor(account as ResetTarget | null)).toBe(expected);
  });
});

describe('send-superadmin-password-reset: refusals', () => {
  it.each([
    ['a non-superadmin', [sa({ role: 'coordinator' })], 'Admin, Settings, Roles'],
    ['an unknown address', [], 'No admin account'],
    ['a removed account', [sa({ accountStatus: 'removed' })], 'removed'],
    ['a deactivated account', [sa({ accountStatus: 'suspended' })], 'deactivated'],
  ])('refuses %s: no token, no email, no audit row', async (_n, accounts, text) => {
    const s = setup(accounts as ResetTarget[]);
    const { io, stderr, stdout } = makeIo(baseArgs);
    expect(await runCli(io, s.deps)).toBe(1);
    expect(stderr()).toContain(text);
    expect(stdout()).not.toContain('http');
    expect(s.redis.data.size).toBe(0);
    expect(s.sent).toHaveLength(0);
    expect(s.audit).toHaveLength(0);
  });

  it('refuses without DATABASE_URL, without REDIS_URL, and without a usable ADMIN_APP_BASE_URL', async () => {
    const s = setup([sa()]);
    expect(await runCli(makeIo(baseArgs, { env: { REDIS_URL: 'redis://r' } }).io, s.deps)).toBe(1);
    expect(await runCli(makeIo(baseArgs, { env: { DATABASE_URL: DB_URL } }).io, s.deps)).toBe(1);
    const noBase = setup([sa()], { baseUrl: undefined });
    expect(await runCli(makeIo(baseArgs).io, noBase.deps)).toBe(1);
    expect(noBase.redis.data.size).toBe(0);
    expect(noBase.sent).toHaveLength(0);
  });

  it('refuses a password argument, an unknown argument and a bad address', async () => {
    const s = setup([sa()]);
    expect(await runCli(makeIo([...baseArgs, '--password', 'x']).io, s.deps)).toBe(1);
    expect(await runCli(makeIo([...baseArgs, '--role', 'superadmin']).io, s.deps)).toBe(1);
    expect(await runCli(makeIo(['--email', 'not-an-address', '--yes']).io, s.deps)).toBe(1);
    expect(s.redis.data.size).toBe(0);
  });

  it('without a terminal and without --yes, does nothing', async () => {
    const s = setup([sa()]);
    const { io, stderr } = makeIo(['--email', 'founder@example.com']);
    expect(await runCli(io, s.deps)).toBe(1);
    expect(stderr()).toContain('--yes');
    expect(s.redis.data.size).toBe(0);
  });

  it('--dry-run checks and makes nothing', async () => {
    const s = setup([sa()]);
    const { io, stdout } = makeIo([...baseArgs, '--dry-run']);
    expect(await runCli(io, s.deps)).toBe(0);
    expect(stdout()).toContain('Dry run');
    expect(s.redis.data.size).toBe(0);
    expect(s.sent).toHaveLength(0);
    expect(s.audit).toHaveLength(0);
  });
});

describe('send-superadmin-password-reset: emailed link', () => {
  it('emails a token the public reset route accepts exactly once, prints no link, and records one audit row', async () => {
    const s = setup([sa()]);
    const { io, stdout, stderr } = makeIo(['--email', ' Founder@Example.com ', '--yes']);
    expect(await runCli(io, s.deps)).toBe(0);

    expect(s.sent).toHaveLength(1);
    expect(s.sent[0].to).toBe('founder@example.com');
    const link = s.sent[0].link as string;
    expect(link.startsWith(`${BASE}/reset-password?token=`)).toBe(true);
    const token = tokenFrom(link);

    // Nothing printed carries the link or the token.
    for (const text of [stdout(), stderr()]) {
      expect(text).not.toContain(token);
      expect(text).not.toContain('reset-password');
    }

    // The route's own call (verifyAndConsume) accepts it once.
    expect((await s.tokens.verifyAndConsume(token)).userId).toBe('sa-1');
    await expect(s.tokens.verifyAndConsume(token)).rejects.toBeInstanceOf(InvalidResetTokenError);

    // One audit row: the superadmin as actor and target, a note that names no address, link or token.
    expect(s.audit).toEqual([{ adminId: 'sa-1', notes: NOTES_EMAILED }]);
    expect(JSON.stringify(s.audit)).not.toContain(token);
    expect(JSON.stringify(s.audit)).not.toContain('@');
  });

  it('replaces an earlier unused token for the same account', async () => {
    const s = setup([sa()]);
    expect(await runCli(makeIo(baseArgs).io, s.deps)).toBe(0);
    expect(await runCli(makeIo(baseArgs).io, s.deps)).toBe(0);
    const [first, second] = s.sent.map((m) => tokenFrom(m.link as string));
    await expect(s.tokens.verifyAndConsume(first)).rejects.toBeInstanceOf(InvalidResetTokenError);
    expect((await s.tokens.verifyAndConsume(second)).userId).toBe('sa-1');
  });

  it.each([[false], ['throw' as const]])('email failure (%s): plain message, no usable token, no audit row, no link shown', async (sendResult) => {
    const s = setup([sa()], { sendResult });
    const { io, stdout, stderr } = makeIo(baseArgs);
    expect(await runCli(io, s.deps)).toBe(1);
    expect(stderr()).toContain('could not be sent');
    expect(stderr()).toContain('--print-link');
    const token = tokenFrom(s.sent[0].link as string);
    await expect(s.tokens.verifyAndConsume(token)).rejects.toBeInstanceOf(InvalidResetTokenError);
    expect(s.redis.data.size).toBe(0);
    expect(s.audit).toHaveLength(0);
    for (const text of [stdout(), stderr()]) {
      expect(text).not.toContain(token);
      expect(text).not.toContain('provider said no');
    }
  });

  it('if the audit row cannot be written, the emailed link is withdrawn and the run fails', async () => {
    const s = setup([sa()], { auditFails: true });
    const { io, stderr } = makeIo(baseArgs);
    expect(await runCli(io, s.deps)).toBe(1);
    expect(stderr()).toContain('action log');
    await expect(s.tokens.verifyAndConsume(tokenFrom(s.sent[0].link as string))).rejects.toBeInstanceOf(InvalidResetTokenError);
  });
});

describe('send-superadmin-password-reset: --print-link', () => {
  it('prints exactly one link, sends no email, and the only record is the audit row (no token in it)', async () => {
    const s = setup([sa()]);
    const consoleSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => jest.spyOn(console, m).mockImplementation(() => undefined));
    const { io, stdout, stderr } = makeIo([...baseArgs, '--print-link']);
    expect(await runCli(io, s.deps)).toBe(0);

    const links = (stdout().match(/https?:\/\/\S+/g) ?? []) as string[];
    expect(links).toHaveLength(1);
    expect((links[0] as string).startsWith(`${BASE}/reset-password?token=`)).toBe(true);
    expect(stderr()).toBe('');
    expect(s.sent).toHaveLength(0);
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    consoleSpies.forEach((spy) => spy.mockRestore());

    const token = tokenFrom((links[0] as string));
    expect(s.audit).toEqual([{ adminId: 'sa-1', notes: NOTES_PRINTED }]);
    expect(JSON.stringify(s.audit)).not.toContain(token);
    // The token exists only as a hash in the store.
    expect([...s.redis.data.values()].join('')).not.toContain(token.split('.')[1]);

    expect((await s.tokens.verifyAndConsume(token)).userId).toBe('sa-1');
    await expect(s.tokens.verifyAndConsume(token)).rejects.toBeInstanceOf(InvalidResetTokenError);
  });

  it('the help text says plainly what --print-link does', async () => {
    const { io, stdout } = makeIo(['--help']);
    expect(await runCli(io, {})).toBe(0);
    for (const phrase of ['DO NOT EMAIL', 'once', 'never saved to a log file or the action log', 'without this flag it is never printed']) {
      expect(stdout()).toContain(phrase);
    }
  });

  it('the audit failure path never prints the link', async () => {
    const s = setup([sa()], { auditFails: true });
    const { io, stdout } = makeIo([...baseArgs, '--print-link']);
    expect(await runCli(io, s.deps)).toBe(1);
    expect(stdout()).not.toContain('http');
    expect(s.redis.data.size).toBe(0);
  });
});
