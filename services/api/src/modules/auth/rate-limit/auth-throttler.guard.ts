import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { clientIpKey } from '../../../rate-limit/client-ip-key.util';

// Reusable guard for the /auth routes that carry @AuthRateLimit() (Build Plan Section 5.7): a per-client-address
// limit. The address is counted through clientIpKey, so an IPv6 caller shares one budget across its whole /64 prefix
// instead of getting a fresh one per address; an IPv4 caller is counted by address as before.
@Injectable()
export class AuthThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    return clientIpKey(req.ip);
  }
}
