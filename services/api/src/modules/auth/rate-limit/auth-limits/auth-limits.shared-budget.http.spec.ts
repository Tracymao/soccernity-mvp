import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { PrismaService } from '../../../../prisma/prisma.service';
import { RedisService } from '../../../../redis/redis.service';
import { GuardianSecurityNoticeService } from '../../../guardian-security-notice/guardian-security-notice.service';
import { AuthController } from '../../auth.controller';
import { AuthService } from '../../auth.service';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { ResetTokenStore } from '../../password-reset/reset-token.store';
import { RegistrationEmailService } from '../../registration/email/registration-email.service';
import { AuthThrottlerGuard } from '../auth-throttler.guard';
import { AuthLimitsModule } from './auth-limits.module';

// W1-D item 2. The REAL AuthController behind the REAL AuthLimitsModule (in-memory Redis stand-in): POST /auth/login,
// POST /auth/reactivate-account and POST /auth/delete-inactive-account all check a password, so they spend ONE
// failed-attempt budget per account and IP pair (and one account-wide ceiling), lock the same way, and give the same
// generic answer. AuthService is a fake that answers "Invalid credentials" for a wrong password, like the real one.
class FakeRedis {
  readonly counts = new Map<string, number>();
  readonly ttls = new Map<string, number>();
  async get(k: string) {
    const n = this.counts.get(k);
    return n === undefined ? null : String(n);
  }
  async incr(k: string) {
    const n = (this.counts.get(k) ?? 0) + 1;
    this.counts.set(k, n);
    return n;
  }
  async decr(k: string) {
    const n = (this.counts.get(k) ?? 0) - 1;
    this.counts.set(k, n);
    return n;
  }
  async expire(k: string, s: number) {
    this.ttls.set(k, s);
    return 1;
  }
  async ttl(k: string) {
    return this.ttls.get(k) ?? -1;
  }
  async del(k: string) {
    this.counts.delete(k);
    this.ttls.delete(k);
    return 1;
  }
  async set(k: string, _v: string, _mode: 'EX', seconds: number, _flag: 'NX'): Promise<'OK' | null> {
    if (this.counts.has(k)) return null;
    this.counts.set(k, 1);
    this.ttls.set(k, seconds);
    return 'OK';
  }
}

const GENERIC = 'Invalid credentials';

describe('login, reactivate-account and delete-inactive-account share one failed-attempt budget (W1-D)', () => {
  let app: INestApplication;
  const authService = {
    login: jest.fn(),
    reactivateAccount: jest.fn(),
    deleteInactiveAccount: jest.fn(),
  };
  const wrongPassword = () => {
    throw new UnauthorizedException(GENERIC);
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    authService.login.mockImplementation(async (_e: string, p: string) => (p === 'right' ? { ok: true } : wrongPassword()));
    authService.reactivateAccount.mockImplementation(async (_e: string, p: string) => (p === 'right' ? { ok: true } : wrongPassword()));
    authService.deleteInactiveAccount.mockImplementation(async (_e: string, p: string) => (p === 'right' ? undefined : wrongPassword()));
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [() => ({})] }), AuthLimitsModule],
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: GuardianSecurityNoticeService, useValue: { notify: jest.fn(), notifyInBackground: jest.fn() } },
      ],
    })
      .overrideProvider(RedisService)
      .useValue(new FakeRedis())
      .overrideProvider(PrismaService)
      .useValue({ user: { findUnique: jest.fn(async () => null) } })
      .overrideProvider(RegistrationEmailService)
      .useValue({ sendLoginLockoutNoticeEmail: jest.fn(async () => true) })
      .overrideProvider(ResetTokenStore)
      .useValue({ issueLockoutLink: jest.fn(), revokeLockoutLink: jest.fn() })
      .overrideProvider(GuardianSecurityNoticeService)
      .useValue({ notify: jest.fn(), notifyInBackground: jest.fn() })
      .overrideGuard(AuthThrottlerGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    (app.getHttpAdapter().getInstance() as { set(k: string, v: unknown): void }).set('trust proxy', true);
    await app.init();
    await app.listen(0);
  });
  afterEach(async () => {
    await app?.close();
  });

  const call = (path: string, ip: string, body: object) =>
    request(app.getHttpServer()).post(`/auth/${path}`).set('X-Forwarded-For', ip).send(body);
  const body = (password: string) => ({ email: 'Owner@x.com', password });

  it('five wrong passwords spread over the three routes lock the pair on ALL of them (same counters)', async () => {
    await call('login', '10.70.0.1', body('wrong')).expect(401);
    await call('reactivate-account', '10.70.0.1', body('wrong')).expect(401);
    await call('delete-inactive-account', '10.70.0.1', body('wrong')).expect(401);
    await call('reactivate-account', '10.70.0.1', body('wrong')).expect(401);
    await call('delete-inactive-account', '10.70.0.1', body('wrong')).expect(401);

    // The sixth attempt, on any of the three, is refused: 429 with Retry-After, even with the right password.
    for (const route of ['login', 'reactivate-account', 'delete-inactive-account']) {
      const res = await call(route, '10.70.0.1', body('right')).expect(429);
      expect(res.body).toEqual({ statusCode: 429, message: 'ThrottlerException: Too Many Requests' });
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    }
    expect(authService.reactivateAccount).toHaveBeenCalledTimes(2);
    expect(authService.deleteInactiveAccount).toHaveBeenCalledTimes(2);

    // Another address (the owner) is not locked, on any route: the budget is per account AND IP.
    await call('reactivate-account', '10.70.0.2', body('right')).expect(200);
    await call('delete-inactive-account', '10.70.0.2', body('right')).expect(200);
  });

  it('is no longer the shared 5-per-minute-per-IP limit: another account from the same IP is not refused', async () => {
    for (let i = 0; i < 5; i++) await call('reactivate-account', '10.71.0.1', { email: `a${i}@x.com`, password: 'wrong' }).expect(401);
    await call('reactivate-account', '10.71.0.1', { email: 'fresh@x.com', password: 'right' }).expect(200);
    await call('delete-inactive-account', '10.71.0.1', { email: 'fresh2@x.com', password: 'right' }).expect(200);
  });

  it('the account-wide ceiling of 20 failures counts all three routes, from any IPs', async () => {
    const routes = ['login', 'reactivate-account', 'delete-inactive-account'];
    for (let i = 1; i <= 20; i++) await call(routes[i % 3], `10.72.0.${i}`, body('wrong')).expect(401);
    for (const route of routes) await call(route, '10.72.0.200', body('right')).expect(429);
  });

  it('a success on any route gives its slot back (only FAILED attempts spend the budget)', async () => {
    for (let i = 0; i < 4; i++) await call('delete-inactive-account', '10.73.0.1', body('wrong')).expect(401);
    for (let i = 0; i < 10; i++) await call('reactivate-account', '10.73.0.1', body('right')).expect(200);
    await call('login', '10.73.0.1', body('wrong')).expect(401);
    await call('login', '10.73.0.1', body('right')).expect(429);
  });

  it('answers a two-factor challenge on reactivate-account as a success too (the slot is given back)', async () => {
    authService.reactivateAccount.mockImplementation(async (_e: string, p: string) =>
      p === 'right' ? { twoFactorRequired: true, challengeToken: 'id.secret', challengeExpiresInSeconds: 300 } : wrongPassword(),
    );
    for (let i = 0; i < 4; i++) await call('reactivate-account', '10.74.0.1', body('wrong')).expect(401);
    for (let i = 0; i < 3; i++) await call('reactivate-account', '10.74.0.1', body('right')).expect(200);
    await call('reactivate-account', '10.74.0.1', body('wrong')).expect(401);
  });

  it('the answer for an unknown and a known address is the same on the two routes (the generic 401, then the 429)', async () => {
    const run = async (route: string, email: string, ip: string) => {
      const out: number[] = [];
      for (let i = 0; i < 6; i++) out.push((await call(route, ip, { email, password: 'wrong' })).status);
      return out;
    };
    for (const route of ['reactivate-account', 'delete-inactive-account']) {
      expect(await run(route, 'known@x.com', `10.75.${route.length}.1`)).toEqual([401, 401, 401, 401, 401, 429]);
      expect(await run(route, 'unknown@x.com', `10.75.${route.length}.2`)).toEqual([401, 401, 401, 401, 401, 429]);
    }
  });
});
