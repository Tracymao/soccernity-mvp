import * as Sentry from '@sentry/nestjs';
import {
  GUARDIAN_LINKS_PER_ADDRESS_PER_DAY,
  GUARDIAN_LINKS_PER_MINOR_PER_DAY,
  GUARDIAN_LINK_MIN_GAP_SECONDS,
  GUARDIAN_LINK_WINDOW_SECONDS,
  GuardianLinkBudget,
} from './guardian-link-budget.service';
import { RedisService } from '../../../redis/redis.service';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }));

describe('GuardianLinkBudget: the numbers and the failure mode (W1-C)', () => {
  const build = (evalImpl: jest.Mock) => new GuardianLinkBudget({ eval: evalImpl } as unknown as RedisService);
  beforeEach(() => jest.clearAllMocks());

  it('states the limits the brief set: 15 minutes between emails, 5 per minor and 10 per address per 24 hours', () => {
    expect(GUARDIAN_LINK_MIN_GAP_SECONDS).toBe(15 * 60);
    expect(GUARDIAN_LINKS_PER_MINOR_PER_DAY).toBe(5);
    expect(GUARDIAN_LINKS_PER_ADDRESS_PER_DAY).toBe(10);
    expect(GUARDIAN_LINK_WINDOW_SECONDS).toBe(24 * 60 * 60);
  });

  it('reads 1 as "send" and 0 as "do not send"', async () => {
    const ev = jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    const budget = build(ev);
    await expect(budget.reserve('consent', 'm1', 'g@example.com')).resolves.toBe(true);
    await expect(budget.reserve('consent', 'm1', 'g@example.com')).resolves.toBe(false);
  });

  it('keys the address by a hash, case-insensitively, and never puts the address or any script input in the script', async () => {
    const ev = jest.fn().mockResolvedValue(1);
    const budget = build(ev);
    await budget.reserve('withdrawal', 'minor-1', '  Guardian@Example.COM ');
    await budget.reserve('withdrawal', 'minor-1', 'guardian@example.com');
    const [script, numKeys, gap, minor, address, ...limits] = ev.mock.calls[0];
    expect(numKeys).toBe(3);
    expect(script).not.toContain('minor-1');
    expect(script).not.toContain('example.com');
    expect(gap).toBe('guardian-link:gap:withdrawal:minor-1');
    expect(minor).toBe('guardian-link:minor:minor-1');
    expect(address).toMatch(/^guardian-link:address:[0-9a-f]{64}$/);
    expect(address).not.toContain('example');
    expect(limits).toEqual([900, 86400, 5, 10]);
    expect(ev.mock.calls[1][4]).toBe(address);
  });

  it('counts the gap per kind but the daily limits across kinds', async () => {
    const ev = jest.fn().mockResolvedValue(1);
    const budget = build(ev);
    await budget.reserve('consent', 'm1', 'g@example.com');
    await budget.reserve('reinstatement', 'm1', 'g@example.com');
    const [a, b] = ev.mock.calls;
    expect(a[2]).not.toBe(b[2]);
    expect(a[3]).toBe(b[3]);
    expect(a[4]).toBe(b[4]);
  });

  it('fails CLOSED when Redis is down: no send, reported to Sentry, never thrown', async () => {
    const down = new Error('ECONNREFUSED');
    const budget = build(jest.fn().mockRejectedValue(down));
    await expect(budget.reserve('consent', 'm1', 'g@example.com')).resolves.toBe(false);
    expect(Sentry.captureException).toHaveBeenCalledWith(down, { tags: { guardian_link_budget: 'reserve' } });
  });

  it('release never throws', async () => {
    const budget = build(jest.fn().mockRejectedValue(new Error('down')));
    await expect(budget.release('consent', 'm1', 'g@example.com')).resolves.toBeUndefined();
    expect(Sentry.captureException).toHaveBeenCalled();
  });
});

// The Lua script is the real enforcement, so it is also run against a real Redis when one is configured (CI sets
// REDIS_URL). Every key uses a fresh random id, so nothing else in Redis is touched.
const REDIS_URL = process.env.REDIS_URL;
(REDIS_URL ? describe : describe.skip)('GuardianLinkBudget against a real Redis (W1-C)', () => {
  let redis: RedisService;
  let budget: GuardianLinkBudget;
  const id = () => `t-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const addr = () => `${id()}@example.com`;

  beforeAll(() => {
    redis = new RedisService(REDIS_URL as string);
    budget = new GuardianLinkBudget(redis);
  });
  afterAll(async () => {
    await redis.quit();
  });

  it('allows one email, then refuses another of the same kind for the same minor inside the 15 minutes', async () => {
    const minor = id();
    const address = addr();
    expect(await budget.reserve('consent', minor, address)).toBe(true);
    expect(await budget.reserve('consent', minor, address)).toBe(false);
  });

  it('a different kind for the same minor is not held back by the gap', async () => {
    const minor = id();
    const address = addr();
    expect(await budget.reserve('consent', minor, address)).toBe(true);
    expect(await budget.reserve('withdrawal', minor, address)).toBe(true);
  });

  it('refuses a refused call without recording it, and release gives a reservation back', async () => {
    const minor = id();
    const address = addr();
    expect(await budget.reserve('consent', minor, address)).toBe(true);
    await budget.release('consent', minor, address);
    expect(await budget.reserve('consent', minor, address)).toBe(true);
  });

  it('caps a minor at 5 guardian emails a day across the three kinds, counting only the allowed ones', async () => {
    const minor = id();
    let allowed = 0;
    // Clear the 15-minute gap between attempts the way time would.
    for (let i = 0; i < 8; i += 1) {
      const kind = (['consent', 'withdrawal', 'reinstatement'] as const)[i % 3];
      await redis.del(`guardian-link:gap:${kind}:${minor}`);
      if (await budget.reserve(kind, minor, addr())) allowed += 1;
    }
    expect(allowed).toBe(5);
    expect(Number(await redis.get(`guardian-link:minor:${minor}`))).toBe(5);
  });

  it('caps one guardian address at 10 a day across different minors', async () => {
    const address = addr();
    let allowed = 0;
    for (let i = 0; i < 13; i += 1) {
      if (await budget.reserve('consent', id(), address)) allowed += 1;
    }
    expect(allowed).toBe(10);
  });

  it('sets an expiry on the counters, so nothing is kept for ever', async () => {
    const minor = id();
    await budget.reserve('consent', minor, addr());
    const ttl = await redis.ttl(`guardian-link:minor:${minor}`);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(86400);
    expect(await redis.ttl(`guardian-link:gap:consent:${minor}`)).toBeLessThanOrEqual(900);
  });
});
