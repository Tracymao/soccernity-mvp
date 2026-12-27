import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { RegistrationEmailService } from '../src/modules/auth/registration/email/registration-email.service';
import { ResetTokenStore } from '../src/modules/auth/password-reset/reset-token.store';
import { RedisService } from '../src/redis/redis.service';
import { applyRealAuthLimits, authLimitKeys, clearAuthLimitCounters } from './auth-limits';
import { waitFor } from './support/wait-for';
import { disconnectTestPrismaClient, getTestPrismaClient, resetDatabase } from './reset-database';

// B-256: auth limits that work on shared school and club networks, against the REAL app, real Postgres and
// real Redis (no mocked provider anywhere), with the real production numbers (applyRealAuthLimits). One IP is
// many by sending X-Forwarded-For with trust proxy on, the same thing a production proxy hop does.
//
// What this proves that the HTTP spec (src/modules/auth/rate-limit/auth-limits/auth-limits.http.spec.ts)
// cannot: the Redis commands themselves (INCR / EXPIRE / DECR / TTL) behave as the limiter assumes, the
// counters really expire, and the real login/register/forgot-password handlers sit behind the interceptor.
// Only the outgoing email is stubbed (a recorder that says "sent"): with no email provider the real service reports
// "not sent", and the lockout notifier then withdraws its claim and link, so nothing could be observed.

const PASSWORD = 'a-real-password-123';
const WRONG = 'definitely-not-the-password';

describe('Auth limits for shared networks (B-256) -- real Postgres + real Redis', () => {
  let app: INestApplication;
  let restoreEnv: () => void;
  let counter = 0;
  const sent: Array<{ method: string; args: unknown[] }> = [];
  // Only send* methods exist (answering every property would make it look like a thenable and Nest would hang).
  const emailRecorder = new Proxy(
    {},
    {
      get: (_t, name: string | symbol) => {
        if (typeof name !== 'string' || !name.startsWith('send')) return undefined;
        return (...args: unknown[]) => {
          sent.push({ method: name, args });
          return Promise.resolve(name === 'sendLoginLockoutNoticeEmail' ? true : undefined);
        };
      },
    },
  );
  const lockoutEmails = () => sent.filter((c) => c.method === 'sendLoginLockoutNoticeEmail');

  beforeAll(async () => {
    restoreEnv = applyRealAuthLimits();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RegistrationEmailService)
      .useValue(emailRecorder)
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    (app.getHttpAdapter().getInstance() as { set(k: string, v: unknown): void }).set('trust proxy', true);
    await app.init();
  });

  beforeEach(async () => {
    sent.length = 0;
    await resetDatabase();
    await clearAuthLimitCounters(app);
  });

  afterAll(async () => {
    await clearAuthLimitCounters(app);
    await app.close();
    restoreEnv();
    await disconnectTestPrismaClient();
  });

  const email = (tag: string) => `limits-${tag}-${Date.now()}-${++counter}@example.com`;

  const register = (ip: string, addr: string) =>
    request(app.getHttpServer())
      .post('/auth/register')
      .set('X-Forwarded-For', ip)
      .send({ countryCode: 'GB', email: addr, password: PASSWORD, displayName: 'Class Member', dateOfBirth: '2000-01-01' });

  // A signed-up, email-confirmed account: the sign-up request (from `ip`, so it counts against that address as
  // before) asks for the link, the recorded email carries it, and using it makes the account.
  const account = async (ip: string, addr: string) => {
    await register(ip, addr).expect(202);
    // The email is sent in the background, after the 202.
    const call = await waitFor(
      () => [...sent].reverse().find((c) => c.method === 'sendSignupConfirmationEmail' && c.args[0] === addr),
      (value) => value !== undefined,
    );
    if (!call) throw new Error(`no confirmation email recorded for ${addr}`);
    await request(app.getHttpServer()).post('/auth/verify-email').send({ token: call.args[1] }).expect(200);
  };

  const login = (ip: string, addr: string, password: string) =>
    request(app.getHttpServer()).post('/auth/login').set('X-Forwarded-For', ip).send({ email: addr, password });

  const forgot = (ip: string, addr: string) =>
    request(app.getHttpServer()).post('/auth/forgot-password').set('X-Forwarded-For', ip).send({ email: addr });

  it('30 distinct sign-ups from one IP inside 10 minutes all pass; the 31st is limited; another IP is not', async () => {
    for (let i = 0; i < 30; i++) {
      await register('198.51.100.10', email(`signup${i}`)).expect(202);
    }
    const res = await register('198.51.100.10', email('signup30')).expect(429);
    expect(res.body).toEqual({ statusCode: 429, message: 'ThrottlerException: Too Many Requests' });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(600);
    await register('198.51.100.11', email('signup-other')).expect(202);
  }, 120_000);

  it('five wrong passwords from IP A lock only IP A out of the account; the owner on IP B still signs in', async () => {
    const addr = email('victim');
    await account('198.51.100.20', addr);
    for (let i = 0; i < 5; i++) {
      await login('198.51.100.30', addr, WRONG).expect(401);
    }
    await login('198.51.100.30', addr, WRONG).expect(429);
    await login('198.51.100.30', addr.toUpperCase(), PASSWORD).expect(429);
    await login('198.51.100.31', addr, PASSWORD).expect(200);
  });

  it('the 21st failure for one account across many IPs is limited, for every IP, even with the right password', async () => {
    const addr = email('ceiling');
    await account('198.51.100.21', addr);
    for (let i = 1; i <= 20; i++) await login(`198.51.102.${i}`, addr, WRONG).expect(401);
    const res = await login('198.51.102.21', addr, WRONG).expect(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(86_400);
    await login('198.51.102.250', addr, PASSWORD).expect(429);
    await login('198.51.102.1', addr, PASSWORD).expect(429);
  }, 120_000);

  it('a completed password reset clears the account ceiling, so the owner can sign in again', async () => {
    const addr = email('reset');
    await account('198.51.100.22', addr);
    for (let i = 1; i <= 20; i++) await login(`198.51.103.${i}`, addr, WRONG).expect(401);
    await login('198.51.103.250', addr, PASSWORD).expect(429);

    const user = await getTestPrismaClient().user.findUniqueOrThrow({ where: { email: addr.toLowerCase() } });
    const issued = await app.get(ResetTokenStore, { strict: false }).issue(user.id, 60);
    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .set('X-Forwarded-For', '198.51.103.251')
      .send({ token: issued.token, newPassword: 'a-brand-new-password-456' })
      .expect(200);

    await login('198.51.103.252', addr, 'a-brand-new-password-456').expect(200);
  }, 120_000);

  it('records one lockout-link claim per kind of lock for a real account and never for an unknown address', async () => {
    const real = email('notice-real');
    const ghost = email('notice-ghost');
    await account('198.51.100.23', real);
    for (let i = 0; i < 5; i++) await login('198.51.104.1', real, WRONG).expect(401);
    for (let i = 0; i < 5; i++) await login('198.51.104.2', ghost, WRONG).expect(401);
    // The notifier runs in the background; give it a moment.
    await new Promise((r) => setTimeout(r, 500));
    const client = app.get(RedisService);
    const claims = await client.keys('auth-limit:lockout-link-pair:*');
    expect(claims).toHaveLength(1);
    // The claim lives as long as the link it guards: at least the pair window (15 minutes) and at least the reset-link lifetime.
    expect(await client.ttl(claims[0])).toBeGreaterThan(800);
    // A second spent pair (another IP) does not make a second claim and cannot reset it while the link is live.
    for (let i = 0; i < 5; i++) await login('198.51.104.3', real, WRONG).expect(401);
    await new Promise((r) => setTimeout(r, 300));
    expect(await client.keys('auth-limit:lockout-link-pair:*')).toHaveLength(1);
    // One email, to the real account only, and nothing for the unknown address.
    expect(lockoutEmails()).toHaveLength(1);
    expect(lockoutEmails()[0].args[0]).toBe(real.toLowerCase());
  }, 60_000);

  it('the emailed lockout link sets a new password and clears the lock for every address', async () => {
    const addr = email('recover');
    await account('198.51.100.24', addr);
    for (let i = 0; i < 5; i++) await login('198.51.105.1', addr, WRONG).expect(401);
    await login('198.51.105.1', addr, PASSWORD).expect(429);
    await new Promise((r) => setTimeout(r, 500));
    expect(lockoutEmails()).toHaveLength(1);
    const token = lockoutEmails()[0].args[1] as string;

    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .set('X-Forwarded-For', '198.51.105.9')
      .send({ token, newPassword: 'a-brand-new-password-456' })
      .expect(200);
    // The same link cannot be used twice.
    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .set('X-Forwarded-For', '198.51.105.9')
      .send({ token, newPassword: 'another-new-password-789' })
      .expect(401);

    // The locked address is let in again with the new password, and the failed-attempt counters are gone.
    await login('198.51.105.1', addr, 'a-brand-new-password-456').expect(200);
    for (let i = 0; i < 4; i++) await login('198.51.105.1', addr, WRONG).expect(401);
  }, 60_000);

  it('answers an email with no account exactly as it answers a real one (same statuses, same bodies)', async () => {
    const real = email('real');
    const ghost = email('ghost');
    await account('198.51.100.40', real);
    const run = async (addr: string) => {
      const out: Array<{ status: number; body: unknown }> = [];
      for (let i = 0; i < 7; i++) {
        const r = await login('198.51.100.41', addr, WRONG);
        out.push({ status: r.status, body: r.body });
      }
      return out;
    };
    const a = await run(real);
    const b = await run(ghost);
    expect(a.map((x) => x.status)).toEqual([401, 401, 401, 401, 401, 429, 429]);
    expect(b).toEqual(a);
  });

  it('10 different emails failing from one IP are not limited', async () => {
    for (let i = 0; i < 10; i++) {
      await login('198.51.100.50', email(`kid${i}`), WRONG).expect(401);
    }
  });

  it('a successful login does not consume the failed-attempt budget', async () => {
    const addr = email('mixed');
    await account('198.51.100.60', addr);
    for (let i = 0; i < 4; i++) await login('198.51.100.61', addr, WRONG).expect(401);
    for (let i = 0; i < 12; i++) await login('198.51.100.62', addr, PASSWORD).expect(200);
    // The pair (this email from .61) has had 4 failures: its 5th is allowed, the 6th is limited.
    await login('198.51.100.61', addr, WRONG).expect(401);
    await login('198.51.100.61', addr, WRONG).expect(429);
  });

  it('a per-IP ceiling of 60 logins stops one address spraying many accounts', async () => {
    for (let i = 0; i < 60; i++) {
      await login('198.51.100.70', email(`spray${i}`), WRONG).expect(401);
    }
    await login('198.51.100.70', email('spray60'), WRONG).expect(429);
    await login('198.51.100.71', email('spray61'), WRONG).expect(401);
  }, 120_000);

  it('forgot-password: 3 per hour per email, the same for a real and an unknown address, then 429 for both', async () => {
    const real = email('forgot-real');
    const ghost = email('forgot-ghost');
    await account('198.51.100.80', real);
    const run = async (addr: string, ip: string) => {
      const out: Array<{ status: number; body: unknown }> = [];
      for (let i = 0; i < 4; i++) {
        const r = await forgot(`${ip}${i}`, addr);
        out.push({ status: r.status, body: r.body });
      }
      return out;
    };
    const a = await run(real, '198.51.100.9');
    const b = await run(ghost, '198.51.101.9');
    expect(a.map((x) => x.status)).toEqual([200, 200, 200, 429]);
    expect(b).toEqual(a);
  });

  it('counters expire: the keys carry a TTL inside the configured window', async () => {
    await register('198.51.100.90', email('ttl')).expect(202);
    await login('198.51.100.90', email('ttl-login'), WRONG).expect(401);
    const client = app.get(RedisService);
    const keys = await authLimitKeys(app);
    expect(keys.length).toBeGreaterThanOrEqual(3);
    for (const k of keys) {
      const ttl = await client.ttl(k);
      expect(ttl).toBeGreaterThan(0);
      // The longest window is the account-wide login ceiling (24 hours); the pair counter is 15 minutes.
      expect(ttl).toBeLessThanOrEqual(k.includes('login-account') || k.includes('lockout-link') || k.includes('login-generation') ? 86_400 : 900);
    }
  });

  it('never stores a raw email or a raw IP in Redis', async () => {
    const addr = email('raw-check');
    await register('203.0.113.55', addr).expect(202);
    await login('203.0.113.55', addr, WRONG).expect(401);
    await forgot('203.0.113.55', addr).expect(200);
    const keys = await authLimitKeys(app);
    expect(keys.length).toBeGreaterThanOrEqual(5);
    for (const k of keys) {
      expect(k).not.toContain(addr.split('@')[0]);
      expect(k).not.toContain('example.com');
      expect(k).not.toContain('203.0.113.55');
    }
  });

  it('reactivate-account is on the same per-account failed-attempt budget as sign-in, with the same answers for known and unknown accounts', async () => {
    const real = email('react-real');
    const ghost = email('react-ghost');
    await account('198.51.100.94', real);
    const run = async (addr: string) => {
      const out: number[] = [];
      for (let i = 0; i < 7; i++) {
        const r = await request(app.getHttpServer())
          .post('/auth/reactivate-account')
          .set('X-Forwarded-For', '198.51.100.95')
          .send({ email: addr, password: WRONG });
        out.push(r.status);
      }
      return out;
    };
    const a = await run(real);
    const b = await run(ghost);
    // Five failures for this account and this address, then locked: the same five-then-lock shape as sign-in.
    expect(a).toEqual([401, 401, 401, 401, 401, 429, 429]);
    expect(b).toEqual(a);
    // The failures were counted against the SAME budget: sign-in from that address is now locked out too.
    await login('198.51.100.95', real, PASSWORD).expect(429);
    // Another address is not locked out.
    await login('198.51.100.96', real, PASSWORD).expect(200);
  });
});
