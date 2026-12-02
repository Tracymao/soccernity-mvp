import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { RedisService } from '../../redis/redis.service';
import { INVITE_RATE_MESSAGE, INVITES_PER_ORGANISER_PER_HOUR } from './roster.constants';

// A per-ORGANISER cap on invitation ATTEMPTS in an hour (fixed window). Every attempt counts, refused ones too, so
// the invite route cannot be used to probe many usernames. Same Redis shape as GuardianEmailChangeLimiter.
@Injectable()
export class RosterInviteLimiter {
  constructor(private readonly redis: RedisService) {}

  async consume(organiserId: string): Promise<void> {
    const client = this.redis as unknown as {
      incr(key: string): Promise<number>;
      expire(key: string, seconds: number): Promise<number>;
    };
    const key = `roster-invite:${organiserId}`;
    const count = await client.incr(key);
    if (count === 1) await client.expire(key, 60 * 60);
    if (count > INVITES_PER_ORGANISER_PER_HOUR) {
      throw new HttpException(INVITE_RATE_MESSAGE, HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
