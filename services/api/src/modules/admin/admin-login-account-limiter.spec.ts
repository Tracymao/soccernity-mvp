import { AuthLimitsRedisClient, AuthLimitsStore } from '../auth/rate-limit/auth-limits/auth-limits.store';
import { AdminLoginAccountLimiter } from './admin-login-account-limiter';
import { ADMIN_LOGIN_ACCOUNT_MAX, ADMIN_LOGIN_ACCOUNT_WINDOW_MS } from './admin-login-rate-limit';

// A Redis stand-in with real INCR / DECR / EXPIRE / TTL / DEL semantics (the store only uses these) and a window clock.
class FakeRedis implements AuthLimitsRedisClient {
  readonly counters = new Map<string, number>();
  readonly expiresAt = new Map<string, number>();
  now = 1_000_000;
  down = false;
  private live(key: string): boolean {
    const exp = this.expiresAt.get(key);
    if (exp !== undefined && exp <= this.now) {
      this.counters.delete(key);
      this.expiresAt.delete(key);
    }
    return this.counters.has(key);
  }
  private guard() {
    if (this.down) throw new Error('redis down');
  }
  async incr(key: string) {
    this.guard();
    this.live(key);
    const n = (this.counters.get(key) ?? 0) + 1;
    this.counters.set(key, n);
    return n;
  }
  async decr(key: string) {
    this.guard();
    this.live(key);
    const n = (this.counters.get(key) ?? 0) - 1;
    this.counters.set(key, n);
    return n;
  }
  async expire(key: string, seconds: number) {
    this.guard();
    this.expiresAt.set(key, this.now + seconds * 1000);
    return 1;
  }
  async ttl(key: string) {
    this.guard();
    if (!this.live(key)) return -2;
    const exp = this.expiresAt.get(key);
    return exp === undefined ? -1 : Math.ceil((exp - this.now) / 1000);
  }
  async del(key: string) {
    this.guard();
    const had = this.counters.delete(key);
    this.expiresAt.delete(key);
    return had ? 1 : 0;
  }
  async get(key: string): Promise<string | null> {
    this.guard();
    return this.live(key) ? String(this.counters.get(key)) : null;
  }
  async set(): Promise<'OK' | null> {
    this.guard();
    return 'OK';
  }
}

function build() {
  const redis = new FakeRedis();
  return { redis, limiter: new AdminLoginAccountLimiter(new AuthLimitsStore(redis)) };
}

// One wrong password, the way AdminAuthService.login uses the limiter: take a slot, and keep it (a failed attempt).
async function wrongPassword(limiter: AdminLoginAccountLimiter, email: string) {
  return limiter.begin(email);
}

describe('AdminLoginAccountLimiter: 10 wrong passwords per 15 minutes per email', () => {
  it('uses the documented numbers', () => {
    expect(ADMIN_LOGIN_ACCOUNT_MAX).toBe(10);
    expect(ADMIN_LOGIN_ACCOUNT_WINDOW_MS).toBe(15 * 60 * 1000);
  });

  it('lets 10 attempts through and refuses the 11th for the rest of the window', async () => {
    const { limiter } = build();
    for (let i = 0; i < 10; i++) expect((await wrongPassword(limiter, 'a@example.com')).locked).toBe(false);

    expect((await wrongPassword(limiter, 'a@example.com')).locked).toBe(true);
    expect((await wrongPassword(limiter, 'a@example.com')).locked).toBe(true);
  });

  it('a refused attempt does not extend the lock: the window is fixed by the first attempt', async () => {
    const { limiter, redis } = build();
    for (let i = 0; i < 10; i++) await wrongPassword(limiter, 'a@example.com');
    redis.now += 14 * 60 * 1000;
    expect((await wrongPassword(limiter, 'a@example.com')).locked).toBe(true);

    redis.now += 61 * 1000; // 15 minutes and a second since the first attempt
    expect((await wrongPassword(limiter, 'a@example.com')).locked).toBe(false);
  });

  it('keys on the trimmed, lower-cased address, so another spelling shares the budget', async () => {
    const { limiter } = build();
    for (let i = 0; i < 10; i++) await wrongPassword(limiter, 'Admin@Example.com');
    expect((await wrongPassword(limiter, ' admin@example.COM ')).locked).toBe(true);
  });

  it('another address has its own budget', async () => {
    const { limiter } = build();
    for (let i = 0; i < 11; i++) await wrongPassword(limiter, 'a@example.com');
    expect((await wrongPassword(limiter, 'b@example.com')).locked).toBe(false);
  });

  it('a correct password resets the counter', async () => {
    const { limiter } = build();
    let ticket = await wrongPassword(limiter, 'a@example.com');
    for (let i = 0; i < 8; i++) ticket = await wrongPassword(limiter, 'a@example.com'); // 9 attempts
    await limiter.reset(ticket);

    for (let i = 0; i < 10; i++) expect((await wrongPassword(limiter, 'a@example.com')).locked).toBe(false);
    expect((await wrongPassword(limiter, 'a@example.com')).locked).toBe(true);
  });

  it('never stores the address: the key is a hash', async () => {
    const { limiter, redis } = build();
    await wrongPassword(limiter, 'secret.person@example.com');
    for (const key of redis.counters.keys()) expect(key).not.toContain('secret.person');
  });

  it('Redis down: counts in memory (still limits), never throws', async () => {
    const { limiter, redis } = build();
    redis.down = true;
    for (let i = 0; i < 10; i++) expect((await wrongPassword(limiter, 'a@example.com')).locked).toBe(false);
    expect((await wrongPassword(limiter, 'a@example.com')).locked).toBe(true);
  });
});
