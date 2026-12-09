import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, UsePipes, ValidationPipe } from '@nestjs/common';
import { SkipGlobalWriteLimit } from '../../rate-limit/global-rate-limit.decorators';
import { AuthRateLimit } from '../auth/rate-limit/auth-rate-limit.decorator';
import { TokenBodyDto, TokenQueryDto } from './dto/token-query.dto';
import { UserInvitationsService } from './user-invitations.service';

// sprint-6/user-invitations (Decision Log #865). Public, per-IP rate limited. A token that is wrong, expired, used or cancelled
// gets ONE answer (404 with the same message). The opt-out GET only checks the link; the POST is what opts out.
@Controller('auth/invitations')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }))
export class UserInvitationsPublicController {
  constructor(private readonly invitations: UserInvitationsService) {}

  @Get('preview')
  @SkipGlobalWriteLimit()
  @AuthRateLimit()
  preview(@Query() q: TokenQueryDto) {
    return this.invitations.preview(q.token);
  }

  @Get('opt-out')
  @SkipGlobalWriteLimit()
  @AuthRateLimit()
  checkOptOut(@Query() q: TokenQueryDto) {
    return this.invitations.checkOptOut(q.token);
  }

  @Post('opt-out')
  @SkipGlobalWriteLimit()
  @AuthRateLimit()
  @HttpCode(HttpStatus.OK)
  confirmOptOut(@Body() body: TokenBodyDto) {
    return this.invitations.confirmOptOut(body.token);
  }
}
