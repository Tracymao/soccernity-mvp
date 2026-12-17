import { INestApplication } from '@nestjs/common';
import { RedisService } from '../../src/redis/redis.service';

// W1-C: GuardianLinkBudget keeps a 15-minute gap per (kind, minor) in Redis. A spec that deliberately sends two links
// to the same minor within one run clears it between the two, the way a clock moving on would.
export async function clearGuardianLinkBudget(app: INestApplication): Promise<void> {
  const redis = app.get(RedisService);
  const keys = await redis.keys('guardian-link:*');
  if (keys.length > 0) await redis.del(...keys);
}
