import { GuardianRequestBudget } from '../guardian-request-budget.service';
import { RedisService } from '../../../redis/redis.service';

// Test support: a stand-in for the Redis EVAL the guardian request budget uses, with the same counting rules as its two
// Lua scripts (a reserve counts every key or counts none; a release takes one off each key that is above zero). The
// scripts themselves are checked against a real Redis in guardian-request-budget.service.spec.ts when REDIS_URL is set.
export class FakeRequestRedis {
  readonly counters = new Map<string, number>();

  eval = async (_script: string, numKeys: number, ...args: Array<string | number>): Promise<number> => {
    const keys = args.slice(0, numKeys) as string[];
    const rest = args.slice(numKeys) as number[];
    // A reserve carries the window and one maximum per key after the keys; a release carries nothing after them.
    if (rest.length === 0) {
      for (const key of keys) if ((this.counters.get(key) ?? 0) > 0) this.counters.set(key, (this.counters.get(key) ?? 0) - 1);
      return 1;
    }
    const maxima = rest.slice(1);
    if (keys.some((key, i) => (this.counters.get(key) ?? 0) >= maxima[i])) return 0;
    for (const key of keys) this.counters.set(key, (this.counters.get(key) ?? 0) + 1);
    return 1;
  };

  /** A real GuardianRequestBudget on this fake. */
  budget(): GuardianRequestBudget {
    return new GuardianRequestBudget(this as unknown as RedisService);
  }
}
