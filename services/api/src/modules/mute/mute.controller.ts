import { Controller, Delete, ForbiddenException, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AccessTokenPayload } from '../auth/token/token.types';
import { FeedQueryDto } from '../feed/dto/feed-query.dto';
import { MuteService } from './mute.service';

// sprint-6/muted-accounts-list. Mounted under /users like the block routes: POST/DELETE /users/:id/mute act on the
// TARGET :id, GET /users/:id/mutes is the caller's OWN list (:id must be the caller).
//
// Guards: AUTHENTICATION ONLY, like block and unblock. Muting only reduces what the caller is shown, so a
// restricted-pending or unverified account may still use it. write-route-guards.spec.ts pins it (OPEN_ROUTES).
@Controller('users')
@UseGuards(JwtAuthGuard)
export class MuteController {
  constructor(private readonly muteService: MuteService) {}

  @Post(':id/mute')
  @HttpCode(200)
  async mute(@Param('id') id: string, @CurrentUser() user: AccessTokenPayload) {
    return this.muteService.muteUser(user.sub, id);
  }

  @Delete(':id/mute')
  async unmute(@Param('id') id: string, @CurrentUser() user: AccessTokenPayload) {
    return this.muteService.unmuteUser(user.sub, id);
  }

  @Get(':id/mutes')
  async list(@Param('id') id: string, @CurrentUser() user: AccessTokenPayload, @Query() query: FeedQueryDto) {
    if (id !== user.sub) {
      throw new ForbiddenException('You may only view your own muted accounts');
    }
    return this.muteService.listMuted(user.sub, query);
  }
}
