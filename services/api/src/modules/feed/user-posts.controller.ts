import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AccessTokenPayload } from '../auth/token/token.types';
import { FeedQueryDto } from './dto/feed-query.dto';
import { FeedService } from './feed.service';

// GET /users/:id/posts and GET /users/:id/media (CH-H33): the profile's Posts and Media tabs. Any
// signed-in viewer; who sees what is decided in FeedService.getUserPosts. JwtAuthGuard only, like the
// saved-posts read (no GuardianConsentGuard on reads). Lives in the feed module for the same reason
// saved-posts.controller.ts does.
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UserPostsController {
  constructor(private readonly feedService: FeedService) {}

  @Get(':id/posts')
  async getPosts(@Param('id') id: string, @CurrentUser() user: AccessTokenPayload, @Query() query: FeedQueryDto) {
    return this.feedService.getUserPosts(id, user.sub, query);
  }

  @Get(':id/media')
  async getMedia(@Param('id') id: string, @CurrentUser() user: AccessTokenPayload, @Query() query: FeedQueryDto) {
    return this.feedService.getUserPosts(id, user.sub, query, { mediaOnly: true });
  }
}
