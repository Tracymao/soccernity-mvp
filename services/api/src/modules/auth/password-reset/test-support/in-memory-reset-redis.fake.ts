import { ResetTokenRedisClient } from '../reset-token.store';

// Minimal in-memory stand-in for ResetTokenRedisClient, mirroring
// token/test-support/in-memory-redis.fake.ts's approach for the refresh-
// token store's tests — real hashing/expiry logic under test, no real
// Redis instance required in CI. Every method is one synchronous step, so
// (like Redis) each is atomic: that is what the parallel-use specs rely on.
export class InMemoryResetRedisFake implements ResetTokenRedisClient {
  private readonly store = new Map<string, { value: string; expiresAt: number }>();
  private readonly sorted = new Map<string, { members: Map<string, number>; expiresAt: number }>();

  private isExpired(key: string): boolean {
    const entry = this.store.get(key);
    if (!entry) return true;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return true;
    }
    return false;
  }

  private zset(key: string, create = false) {
    const existing = this.sorted.get(key);
    if (existing && existing.expiresAt <= Date.now()) this.sorted.delete(key);
    const live = this.sorted.get(key);
    if (live || !create) return live;
    const fresh = { members: new Map<string, number>(), expiresAt: Number.POSITIVE_INFINITY };
    this.sorted.set(key, fresh);
    return fresh;
  }

  // Test helper: every live key with its value (a sorted set shows as its members joined by a comma), so a spec can
  // assert "nothing was stored" or "no raw secret is stored" without knowing the key layout.
  get data(): Map<string, string> {
    const out = new Map<string, string>();
    for (const key of [...this.store.keys()]) if (!this.isExpired(key)) out.set(key, this.store.get(key)!.value);
    for (const key of [...this.sorted.keys()]) {
      const z = this.zset(key);
      if (z && z.members.size > 0) out.set(key, [...z.members.keys()].join(','));
    }
    return out;
  }

  // Test helper: how many entries a sorted set currently holds.
  zsetSize(key: string): number {
    return this.zset(key)?.members.size ?? 0;
  }

  async set(key: string, value: string, _mode: 'PX', ttlMs: number): Promise<unknown> {
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
    return 'OK';
  }

  async get(key: string): Promise<string | null> {
    if (this.isExpired(key)) return null;
    return this.store.get(key)?.value ?? null;
  }

  async getdel(key: string): Promise<string | null> {
    if (this.isExpired(key)) return null;
    const value = this.store.get(key)?.value ?? null;
    this.store.delete(key);
    return value;
  }

  async del(...keys: string[]): Promise<number> {
    let count = 0;
    for (const key of keys) {
      if (this.store.delete(key)) count += 1;
      if (this.sorted.delete(key)) count += 1;
    }
    return count;
  }

  async zadd(key: string, score: number, member: string): Promise<number> {
    const set = this.zset(key, true)!;
    const added = set.members.has(member) ? 0 : 1;
    set.members.set(member, score);
    return added;
  }

  async zcard(key: string): Promise<number> {
    return this.zset(key)?.members.size ?? 0;
  }

  private ordered(key: string): string[] {
    const set = this.zset(key);
    if (!set) return [];
    return [...set.members.entries()].sort((a, b) => a[1] - b[1]).map(([m]) => m);
  }

  async zrange(key: string, start: number, stop: number): Promise<string[]> {
    const all = this.ordered(key);
    const end = stop < 0 ? all.length + stop : stop;
    return all.slice(start, end + 1);
  }

  async zrem(key: string, ...members: string[]): Promise<number> {
    const set = this.zset(key);
    if (!set) return 0;
    let removed = 0;
    for (const m of members) if (set.members.delete(m)) removed += 1;
    return removed;
  }

  async zpopmin(key: string): Promise<string[]> {
    const set = this.zset(key);
    if (!set) return [];
    const out: string[] = [];
    for (const m of this.ordered(key).slice(0, 1)) {
      out.push(m, String(set.members.get(m)));
      set.members.delete(m);
    }
    return out;
  }

  async zremrangebyscore(key: string, min: number | string, max: number | string): Promise<number> {
    const set = this.zset(key);
    if (!set) return 0;
    const lo = min === '-inf' ? Number.NEGATIVE_INFINITY : Number(min);
    const hi = max === '+inf' ? Number.POSITIVE_INFINITY : Number(max);
    let removed = 0;
    for (const [m, score] of [...set.members]) {
      if (score >= lo && score <= hi) {
        set.members.delete(m);
        removed += 1;
      }
    }
    return removed;
  }

  async pexpire(key: string, ttlMs: number): Promise<number> {
    const set = this.zset(key);
    if (!set) return 0;
    set.expiresAt = Date.now() + ttlMs;
    return 1;
  }
}
