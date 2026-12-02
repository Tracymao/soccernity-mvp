import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { SkipGlobalWriteLimit } from '../../../rate-limit/global-rate-limit.decorators';
import { CheckReinstatementDto } from './dto/check-reinstatement.dto';
import { RequestReinstatementDto } from './dto/request-reinstatement.dto';
import { GuardianReinstatementService, ReinstatementLinkState } from './guardian-reinstatement.service';
import { GuardianWithdrawalRateLimit } from './guardian-withdrawal-throttle';

export const REINSTATEMENT_REQUEST_MESSAGE =
  'If that account can be reinstated, a link has been sent to the guardian.';

// CH-H34. No guard: the guardian has no account. Same throttle as the withdrawal routes (5 per 15 minutes per
// IP, counted per route).
@Controller('auth')
export class GuardianReinstatementController {
  constructor(private readonly reinstatement: GuardianReinstatementService) {}

  @SkipGlobalWriteLimit()
  @GuardianWithdrawalRateLimit()
  @Post('guardian-consent/reinstate/request')
  @HttpCode(HttpStatus.OK)
  async request(@Body() dto: RequestReinstatementDto): Promise<{ message: string }> {
    await this.reinstatement.requestLink(dto.email);
    return { message: REINSTATEMENT_REQUEST_MESSAGE };
  }

  @SkipGlobalWriteLimit()
  @GuardianWithdrawalRateLimit()
  @Post('guardian-consent/reinstate/check')
  @HttpCode(HttpStatus.OK)
  check(@Body() dto: CheckReinstatementDto): Promise<{ state: ReinstatementLinkState }> {
    return this.reinstatement.checkLink(dto.reinstatementToken);
  }
}
