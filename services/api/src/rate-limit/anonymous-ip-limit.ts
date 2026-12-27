import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, Logger, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as Sentry from '@sentry/nestjs';
import { RedisService } from '../redis/redis.service';
import { clientIpKey } from './client-ip-key.util';

// A per-client-IP limit for routes that a signed-out visitor can reach and that cost something (a search query, a paid
// upstream call). It counts only requests with no signed-in caller; a request carrying a valid token is never counted.
// Put it AFTER OptionalJwtAuthGuard, which sets request.user:
//
//   @UseGuards(OptionalJwtAuthGuard, AnonymousIpLimitGuard)
//   @AnonymousIpLimit({ scope: 'search', max: 20, windowSeconds: 60 })
//
// The count lives in Redis (one key per scope, address and window), so every API instance shares it. An IPv6 address
// counts as its /64 (client-ip-key.util.ts). If Redis cannot be reached the request is let through and the failure is
// reported: this limit is a brake, and the global limits and the sports daily budget still stand behind it.

export interface AnonymousIpLimitOptions {
  scope: string;
  max: number;
  windowSeconds: number;
}

export const ANONYMOUS_IP_LIMIT_KEY = 'anonymousIpLimit';
export const AnonymousIpLimit = (options: AnonymousIpLimitOptions) => SetMetadata(ANONYMOUS_IP_LIMIT_KEY, options);

export const TOO_MANY_REQUESTS_MESSAGE = 'Too many requests. Try again a little later.';

const COUNT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {n, redis.call('TTL', KEYS[1])}
`;

interface EvalRedis {
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
}

@Injectable()
export class AnonymousIpLimitGuard implements CanActivate {
  private readonly logger = new Logger(AnonymousIpLimitGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.getAllAndOverride<AnonymousIpLimitOptions | undefined>(ANONYMOUS_IP_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!options) return true;
    const http = context.switchToHttp();
    const req = http.getRequest<{ user?: unknown; ip?: string }>();
    if (req.user) return true;

    const key = `anon-ip-limit:${options.scope}:${clientIpKey(req.ip)}`;
    let count: number;
    let ttl: number;
    try {
      const result = (await (this.redis as unknown as EvalRedis).eval(COUNT, 1, key, options.windowSeconds)) as [number, number];
      count = Number(result[0]);
      ttl = Number(result[1]);
    } catch (err) {
      this.logger.error(`Anonymous IP limit (${options.scope}) could not count: ${(err as Error)?.message ?? String(err)}`);
      Sentry.captureException(err, { tags: { anonymous_ip_limit: options.scope } });
      return true;
    }
    if (count > options.max) {
      http.getResponse<{ header?: (name: string, value: string) => void }>().header?.(
        'Retry-After',
        String(Math.max(1, ttl > 0 ? ttl : options.windowSeconds)),
      );
      throw new HttpException({ statusCode: HttpStatus.TOO_MANY_REQUESTS, message: TOO_MANY_REQUESTS_MESSAGE }, HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
