import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { RedisService } from '../../redis/redis.service';
import { ENTRY_RATE_MESSAGE, ENTRY_SUBMISSIONS_PER_USER_PER_HOUR } from './tournament.constants';

// A per-USER cap on entry submissions in an hour (fixed window). Every attempt counts, refused ones too, so the route
// cannot be used to probe tournament, team or area ids. Same Redis shape as RosterInviteLimiter.
@Injectable()
export class TournamentEntryLimiter {
  constructor(private readonly redis: RedisService) {}

  async consume(userId: string): Promise<void> {
    const client = this.redis as unknown as {
      incr(key: string): Promise<number>;
      expire(key: string, seconds: number): Promise<number>;
    };
    const key = `tournament-entry:${userId}`;
    const count = await client.incr(key);
    if (count === 1) await client.expire(key, 60 * 60);
    if (count > ENTRY_SUBMISSIONS_PER_USER_PER_HOUR) {
      throw new HttpException(ENTRY_RATE_MESSAGE, HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
