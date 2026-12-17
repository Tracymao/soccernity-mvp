import { ServiceUnavailableException } from '@nestjs/common';
import { MediaUploadLimiter } from './media-upload-limiter.service';

// An in-memory stand-in for the three Lua scripts of the limiter (sorted sets of member -> score), recognised by
// their text. It mirrors what each script does, so the rules (rolling window, leased slot, release) are exercised
// without a Redis server; the scripts themselves are the same few lines as follow-pacing.service.ts runs.
function fakeRedis() {
  const sets = new Map<string, Map<string, number>>();
  const set = (key: string) => {
    if (!sets.has(key)) sets.set(key, new Map());
    return sets.get(key) as Map<string, number>;
  };
  const eval_ = jest.fn(async (script: string, _n: number, key: string, ...argv: Array<string | number>) => {
    const s = set(key);
    if (script.includes("now - tonumber(ARGV[2])")) {
      const [now, windowMs, max, member] = argv.map((a) => (typeof a === 'string' && /^\d+$/.test(a) ? Number(a) : a)) as [number, number, number, string];
      for (const [m, score] of s) if (score <= now - windowMs) s.delete(m);
      if (s.size >= max) return 0;
      s.set(member, now);
      return 1;
    }
    if (script.includes("'-inf', now)")) {
      const [now, leaseMs, max, member] = argv as [number, number, number, string];
      for (const [m, score] of s) if (score <= now) s.delete(m);
      if (s.size >= max) return 0;
      s.set(member, now + leaseMs);
      return 1;
    }
    s.delete(argv[0] as string);
    return 1;
  });
  return { redis: { eval: eval_ } as never, sets, eval: eval_ };
}

const T0 = new Date('2026-12-01T10:00:00Z');
const at = (ms: number) => new Date(T0.getTime() + ms);

describe('MediaUploadLimiter', () => {
  describe('upload attempts (rolling window, counted when the link is asked for)', () => {
    it('allows up to the maximum, then refuses until the window moves on', async () => {
      const { redis } = fakeRedis();
      const limiter = new MediaUploadLimiter(redis);
      expect(await limiter.reserveAttempt('u1', at(0), 2, 3600)).not.toBeNull();
      expect(await limiter.reserveAttempt('u1', at(1000), 2, 3600)).not.toBeNull();
      expect(await limiter.reserveAttempt('u1', at(2000), 2, 3600)).toBeNull();
      expect(await limiter.reserveAttempt('u1', at(3600 * 1000 + 1), 2, 3600)).not.toBeNull(); // the first one has left the window
    });

    it('is per account', async () => {
      const { redis } = fakeRedis();
      const limiter = new MediaUploadLimiter(redis);
      await limiter.reserveAttempt('u1', at(0), 1, 3600);
      expect(await limiter.reserveAttempt('u1', at(1), 1, 3600)).toBeNull();
      expect(await limiter.reserveAttempt('u2', at(1), 1, 3600)).not.toBeNull();
    });

    it('nothing but release() gives an attempt back (there is no other way to undo it)', async () => {
      const { redis } = fakeRedis();
      const limiter = new MediaUploadLimiter(redis);
      const t = await limiter.reserveAttempt('u1', at(0), 1, 3600);
      expect(await limiter.reserveAttempt('u1', at(1), 1, 3600)).toBeNull();
      await limiter.releaseAttempt('u1', t!);
      expect(await limiter.reserveAttempt('u1', at(2), 1, 3600)).not.toBeNull();
    });
  });

  describe('confirms running at the same time', () => {
    it('one at a time by default configuration: the second is refused until the first is released', async () => {
      const { redis } = fakeRedis();
      const limiter = new MediaUploadLimiter(redis);
      const first = await limiter.reserveConfirm('u1', at(0), 1, 600_000);
      expect(first).not.toBeNull();
      expect(await limiter.reserveConfirm('u1', at(10), 1, 600_000)).toBeNull();
      expect(await limiter.reserveConfirm('u2', at(10), 1, 600_000)).not.toBeNull(); // another account is unaffected
      await limiter.releaseConfirm('u1', first!);
      expect(await limiter.reserveConfirm('u1', at(20), 1, 600_000)).not.toBeNull();
    });

    it('a slot that was never released (the process died) frees itself when its lease ends', async () => {
      const { redis } = fakeRedis();
      const limiter = new MediaUploadLimiter(redis);
      await limiter.reserveConfirm('u1', at(0), 1, 600_000);
      expect(await limiter.reserveConfirm('u1', at(599_000), 1, 600_000)).toBeNull();
      expect(await limiter.reserveConfirm('u1', at(600_001), 1, 600_000)).not.toBeNull();
    });

    it('allows N at once when configured', async () => {
      const { redis } = fakeRedis();
      const limiter = new MediaUploadLimiter(redis);
      expect(await limiter.reserveConfirm('u1', at(0), 2, 600_000)).not.toBeNull();
      expect(await limiter.reserveConfirm('u1', at(1), 2, 600_000)).not.toBeNull();
      expect(await limiter.reserveConfirm('u1', at(2), 2, 600_000)).toBeNull();
    });
  });

  describe('videos per hour', () => {
    it('three per rolling hour by default configuration, the fourth refused, and it is never given back', async () => {
      const { redis } = fakeRedis();
      const limiter = new MediaUploadLimiter(redis);
      for (let i = 0; i < 3; i += 1) expect(await limiter.reserveVideo('u1', at(i * 1000), 3)).toBe(true);
      expect(await limiter.reserveVideo('u1', at(5000), 3)).toBe(false);
      expect(await limiter.reserveVideo('u1', at(3600 * 1000 + 1), 3)).toBe(true); // the first has left the hour
    });
  });

  it('Redis unreachable: a generic 503 (nothing is started), never an unlimited pass', async () => {
    const redis = { eval: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) } as never;
    const limiter = new MediaUploadLimiter(redis);
    await expect(limiter.reserveAttempt('u1', T0, 1, 60)).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(limiter.reserveConfirm('u1', T0, 1, 60)).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(limiter.reserveVideo('u1', T0, 1)).rejects.toBeInstanceOf(ServiceUnavailableException);
    // a failed release is only logged
    await expect(limiter.releaseConfirm('u1', { member: 'x' })).resolves.toBeUndefined();
    await expect(limiter.releaseAttempt('u1', { member: 'x' })).resolves.toBeUndefined();
  });
});
