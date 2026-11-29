import { Controller, Get } from '@nestjs/common';
import { SkipGlobalWriteLimit } from '../../rate-limit/global-rate-limit.decorators';
import { AuthRateLimit } from '../auth/rate-limit/auth-rate-limit.decorator';
import { PublicTalentsService, WeekendClipsResponse } from './public-talents.service';

export const WEEKEND_CLIPS_RATE_LIMIT = { limit: 60, windowMs: 60_000 };

// GET /public/talents/weekend-clips: the logged-out Home page's "Clips from this
// weekend". NO auth guard: it is public to the whole internet, so every rule about
// who may appear lives in the service. Its own limit is 60 per 60 s per client IP,
// on top of the global limit.
@Controller('public/talents')
export class PublicTalentsController {
  constructor(private readonly talents: PublicTalentsService) {}

  @SkipGlobalWriteLimit()
  @AuthRateLimit(WEEKEND_CLIPS_RATE_LIMIT)
  @Get('weekend-clips')
  weekendClips(): Promise<WeekendClipsResponse> {
    return this.talents.weekendClips();
  }
}
