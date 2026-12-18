import * as Sentry from '@sentry/nestjs';
import { RedisService } from '../../redis/redis.service';
import {
  GUARDIAN_REQUEST_WINDOW_SECONDS,
  GUARDIAN_REQUESTS_PER_ADDRESS_PER_DAY,
  GUARDIAN_RESENDS_PER_REGISTRATION_PER_DAY,
  GUARDIAN_WITHDRAW_LINK_RESENDS_PER_REGISTRATION_PER_DAY,
} from './guardian-consent-history.constants';
import { GuardianRequestBudget } from './guardian-request-budget.service';
import { FakeRequestRedis } from './test-support/fake-request-redis';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }));

describe('GuardianRequestBudget: the numbers and the failure mode', () => {
  const build = (evalImpl: jest.Mock) => new GuardianRequestBudget({ eval: evalImpl } as unknown as RedisService);
  beforeEach(() => jest.clearAllMocks());

  it('states the defaults: 5 new requests per address and 3 resends per registration per 24 hours', () => {
    expect(GUARDIAN_REQUESTS_PER_ADDRESS_PER_DAY).toBe(5);
    expect(GUARDIAN_RESENDS_PER_REGISTRATION_PER_DAY).toBe(3);
    expect(GUARDIAN_REQUEST_WINDOW_SECONDS).toBe(24 * 60 * 60);
  });

  it('keys the address by a hash, case-insensitively, and never puts the address in the script or the key', async () => {
    const ev = jest.fn().mockResolvedValue(1);
    const budget = build(ev);
    await budget.reserveNew('  Guardian@Example.COM ');
    await budget.reserveNew('guardian@example.com');
    const [script, numKeys, address, window, max] = ev.mock.calls[0];
    expect(numKeys).toBe(1);
    expect(script).not.toContain('example.com');
    expect(address).toMatch(/^guardian-request:address:[0-9a-f]{64}$/);
    expect(window).toBe(86400);
    expect(max).toBe(5);
    expect(ev.mock.calls[1][2]).toBe(address);
  });

  it('a resend checks the registration and the address together, with their own maxima', async () => {
    const ev = jest.fn().mockResolvedValue(1);
    await build(ev).reserveResend('reg-1', 'g@example.com');
    const [, numKeys, registration, address, window, maxRegistration, maxAddress] = ev.mock.calls[0];
    expect(numKeys).toBe(2);
    expect(registration).toBe('guardian-request:registration:reg-1');
    expect(address).toMatch(/^guardian-request:address:[0-9a-f]{64}$/);
    expect([window, maxRegistration, maxAddress]).toEqual([86400, 3, 5]);
  });

  it('a new withdraw link is counted on its own key, 3 per registration per 24 hours, and can be given back', async () => {
    expect(GUARDIAN_WITHDRAW_LINK_RESENDS_PER_REGISTRATION_PER_DAY).toBe(3);
    const ev = jest.fn().mockResolvedValue(1);
    const budget = build(ev);
    await expect(budget.reserveWithdrawLink('reg-1')).resolves.toBe(true);
    expect(ev.mock.calls[0].slice(1)).toEqual([1, 'guardian-request:withdraw-link:reg-1', 86400, 3]);
    await budget.releaseWithdrawLink('reg-1');
    expect(ev.mock.calls[1].slice(1)).toEqual([1, 'guardian-request:withdraw-link:reg-1']);
  });

  it('the withdraw-link counter does not touch the consent resend counters', async () => {
    const redis = new FakeRequestRedis();
    const budget = redis.budget();
    for (let i = 0; i < 3; i++) await expect(budget.reserveWithdrawLink('reg-1')).resolves.toBe(true);
    await expect(budget.reserveWithdrawLink('reg-1')).resolves.toBe(false);
    await expect(budget.reserveResend('reg-1', 'g@example.com')).resolves.not.toBeNull();
    await budget.releaseWithdrawLink('reg-1');
    await expect(budget.reserveWithdrawLink('reg-1')).resolves.toBe(true);
  });

  it('fails CLOSED when Redis is down: nothing reserved, reported to Sentry, never thrown', async () => {
    const down = new Error('ECONNREFUSED');
    const budget = build(jest.fn().mockRejectedValue(down));
    await expect(budget.reserveNew('g@example.com')).resolves.toBeNull();
    expect(Sentry.captureException).toHaveBeenCalledWith(down, { tags: { guardian_request_budget: 'reserve' } });
    await expect(budget.reserveWithdrawLink('reg-1')).resolves.toBe(false);
    await expect(budget.release({ registrationId: null, guardianEmail: 'g@example.com' })).resolves.toBeUndefined();
  });

  it('releasing nothing does nothing', async () => {
    const ev = jest.fn();
    await build(ev).release(null);
    expect(ev).not.toHaveBeenCalled();
  });
});

describe('GuardianRequestBudget on the counting stand-in', () => {
  it('lets the first five through per address, refuses the sixth, and a refusal records nothing', async () => {
    const redis = new FakeRequestRedis();
    const budget = redis.budget();
    for (let i = 0; i < 5; i++) expect(await budget.reserveNew('a@example.com')).not.toBeNull();
    expect(await budget.reserveNew('A@example.com')).toBeNull();
    expect(await budget.reserveNew('b@example.com')).not.toBeNull();
    expect([...redis.counters.values()].sort()).toEqual([1, 5]);
  });

  it('a resend refused for one counter does not count the other', async () => {
    const redis = new FakeRequestRedis();
    const budget = redis.budget();
    for (let i = 0; i < 3; i++) expect(await budget.reserveResend('r1', 'a@example.com')).not.toBeNull();
    expect(await budget.reserveResend('r1', 'a@example.com')).toBeNull();
    // The address counter stayed at 3 (the refused one did not count), so two more registrations fit.
    expect(await budget.reserveResend('r2', 'a@example.com')).not.toBeNull();
    expect(await budget.reserveResend('r3', 'a@example.com')).not.toBeNull();
    expect(await budget.reserveResend('r4', 'a@example.com')).toBeNull();
  });

  it('release gives one back', async () => {
    const redis = new FakeRequestRedis();
    const budget = redis.budget();
    const held = await budget.reserveResend('r1', 'a@example.com');
    await budget.release(held);
    expect([...redis.counters.values()]).toEqual([0, 0]);
  });
});

// The Lua scripts are the real enforcement, so they also run against a real Redis when one is configured (CI sets
// REDIS_URL). Every key uses a fresh random id, so nothing else in Redis is touched.
const REDIS_URL = process.env.REDIS_URL;
(REDIS_URL ? describe : describe.skip)('GuardianRequestBudget against a real Redis', () => {
  let redis: RedisService;
  let budget: GuardianRequestBudget;
  const id = () => `t-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const addr = () => `${id()}@example.com`;

  beforeAll(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { RedisService: Real } = require('../../redis/redis.service') as typeof import('../../redis/redis.service');
    redis = new Real(REDIS_URL as string);
    budget = new GuardianRequestBudget(redis);
  });
  afterAll(async () => {
    await redis.quit();
  });

  it('counts to the address limit, refuses past it, and a release gives one back', async () => {
    const a = addr();
    const held = [];
    for (let i = 0; i < 5; i++) held.push(await budget.reserveNew(a));
    expect(held.every((h) => h !== null)).toBe(true);
    expect(await budget.reserveNew(a)).toBeNull();
    await budget.release(held[0]);
    expect(await budget.reserveNew(a)).not.toBeNull();
  });

  it('a resend counts the registration and the address together, and sets a 24 hour expiry', async () => {
    const a = addr();
    const r = id();
    for (let i = 0; i < 3; i++) expect(await budget.reserveResend(r, a)).not.toBeNull();
    expect(await budget.reserveResend(r, a)).toBeNull();
    const ttl = await redis.ttl(`guardian-request:registration:${r}`);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(24 * 60 * 60);
  });
});
