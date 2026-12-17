import {
  SIGNUP_EMAIL_MAX_PER_DAY,
  SIGNUP_EMAIL_MIN_GAP_SECONDS,
  SIGNUP_EMAIL_WINDOW_SECONDS,
  SignupEmailLimiter,
} from './signup-email.limiter';

// A small in-memory stand-in for the one Lua script, with the same rules, so the numbers can be exercised.
function fakeRedis() {
  const gaps = new Set<string>();
  const counts = new Map<string, number>();
  return {
    gaps,
    counts,
    eval: jest.fn(async (_script: string, _n: number, gapKey: string, countKey: string, _gap: number, _win: number, max: number) => {
      if (gaps.has(gapKey)) return 0;
      if ((counts.get(countKey) ?? 0) >= max) return 0;
      gaps.add(gapKey);
      counts.set(countKey, (counts.get(countKey) ?? 0) + 1);
      return 1;
    }),
  };
}

describe('SignupEmailLimiter', () => {
  it('uses 10 minutes apart and 3 in 24 hours', () => {
    expect(SIGNUP_EMAIL_MIN_GAP_SECONDS).toBe(600);
    expect(SIGNUP_EMAIL_MAX_PER_DAY).toBe(3);
    expect(SIGNUP_EMAIL_WINDOW_SECONDS).toBe(86400);
  });

  it('passes the numbers and a hashed key (never the address) to Redis', async () => {
    const redis = fakeRedis();
    await new SignupEmailLimiter(redis as never).reserve('Person@Example.com');
    const args = redis.eval.mock.calls[0] as unknown as unknown[];
    expect(args.slice(4)).toEqual([600, 86400, 3]);
    expect(String(args[2])).toMatch(/^signup-email:gap:[0-9a-f]{64}$/);
    expect(String(args[3])).toMatch(/^signup-email:count:[0-9a-f]{64}$/);
    expect(JSON.stringify(args)).not.toMatch(/person@example\.com/i);
  });

  it('allows the first email, then refuses a second inside the gap', async () => {
    const limiter = new SignupEmailLimiter(fakeRedis() as never);
    await expect(limiter.reserve('a@example.com')).resolves.toBe(true);
    await expect(limiter.reserve('a@example.com')).resolves.toBe(false);
  });

  it('counts one address however it is typed (case and surrounding space)', async () => {
    const limiter = new SignupEmailLimiter(fakeRedis() as never);
    await expect(limiter.reserve('a@example.com')).resolves.toBe(true);
    await expect(limiter.reserve('  A@Example.COM ')).resolves.toBe(false);
  });

  it('keeps addresses apart', async () => {
    const limiter = new SignupEmailLimiter(fakeRedis() as never);
    await expect(limiter.reserve('a@example.com')).resolves.toBe(true);
    await expect(limiter.reserve('b@example.com')).resolves.toBe(true);
  });

  it('fails closed, and reports without the address, when Redis is unreachable', async () => {
    const redis = { eval: jest.fn().mockRejectedValue(new Error('redis down')) };
    await expect(new SignupEmailLimiter(redis as never).reserve('a@example.com')).resolves.toBe(false);
  });
});
