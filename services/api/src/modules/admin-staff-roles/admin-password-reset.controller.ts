import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { AuthLimit } from '../auth/rate-limit/auth-limits/auth-limits.interceptor';
import { SkipGlobalWriteLimit } from '../../rate-limit/global-rate-limit.decorators';
import { AdminPasswordResetService } from './admin-password-reset.service';
import { AdminResetPasswordDto } from './dto/admin-reset-password.dto';

// POST /admin/auth/reset-password (TRN-4O1). PUBLIC on purpose: the person using it is locked out, so has no session. The
// one-time token in the body is the credential. Limited per client IP (auth-limits, kind 'admin-reset-password': 10 per 15 minutes), which
// replaces the global write limit on this route the way the user's forgot-password limit does. The user's own POST
// /auth/reset-password sits under the global write limit alone; staff accounts are a smaller, higher-value target.
@Controller('admin/auth')
export class AdminPasswordResetController {
  constructor(private readonly service: AdminPasswordResetService) {}

  @SkipGlobalWriteLimit()
  @AuthLimit('admin-reset-password')
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() dto: AdminResetPasswordDto): Promise<{ message: string }> {
    await this.service.completeReset(dto.token, dto.newPassword);
    return { message: 'Your password has been changed. Sign in with your new password.' };
  }
}
