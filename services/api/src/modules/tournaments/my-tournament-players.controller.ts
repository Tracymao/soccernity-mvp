import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MediaUploadsEnabledGuard } from '../../media-uploads/media-uploads-enabled.guard';
import { UploadRateLimit } from '../../rate-limit/global-rate-limit.decorators';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { EmailVerifiedGuard } from '../auth/guards/email-verified.guard';
import { GuardianConsentGuard } from '../auth/guards/guardian-consent.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AccessTokenPayload } from '../auth/token/token.types';
import { EmergencyContactDto } from './dto/tournament-player.dto';
import { MyTournamentPlayersService, UploadedAgeProof } from './my-tournament-players.service';
import { TournamentConsentService } from './tournament-consent.service';
import { AGE_PROOF_UPLOAD_LIMITS } from './tournament-player.constants';

// TRN-3A. The player's own routes (signed in). A player only ever reaches their own registrations. Guards follow the
// pinned write-route rule: GuardianConsentGuard on every write, EmailVerifiedGuard on the creating forms, so a
// restricted-pending minor is blocked here too.
//
// Guards run before the FileInterceptor, so a refused caller never has a body parsed. multer's limits.fileSize aborts an
// oversize upload (a clean 413); the service re-checks the size and checks the TYPE by the file's own first bytes.
// No fileFilter is used (multer-no-filefilter.guard.spec.ts).
@Controller('users/me/tournament-players')
@UseGuards(JwtAuthGuard)
export class MyTournamentPlayersController {
  constructor(
    private readonly mine: MyTournamentPlayersService,
    private readonly consent: TournamentConsentService,
  ) {}

  @Get()
  list(@CurrentUser() user: AccessTokenPayload) {
    return this.mine.list(user.sub);
  }

  // An adult player's own consent, with their own emergency contact.
  @Post(':playerId/consent')
  @HttpCode(200)
  @UseGuards(GuardianConsentGuard, EmailVerifiedGuard)
  giveConsent(
    @CurrentUser() user: AccessTokenPayload,
    @Param('playerId') playerId: string,
    @Body() dto: EmergencyContactDto,
  ) {
    return this.consent.selfConsent(user.sub, playerId, dto);
  }

  @Post(':playerId/withdraw-consent')
  @HttpCode(200)
  @UseGuards(GuardianConsentGuard)
  withdrawConsent(@CurrentUser() user: AccessTokenPayload, @Param('playerId') playerId: string) {
    return this.consent.selfWithdraw(user.sub, playerId);
  }

  // One file part and nothing else, up to 5 MB (AGE_PROOF_UPLOAD_LIMITS), JPEG, PNG or WebP (no PDF; the type is read from the bytes). A guardian can use this on the child's own device: the child is signed
  // in there, so nothing special is needed. MediaUploadsEnabledGuard is the same kill switch the other upload routes use.
  @Post(':playerId/age-proof')
  @HttpCode(200)
  @UploadRateLimit()
  @UseGuards(MediaUploadsEnabledGuard, GuardianConsentGuard, EmailVerifiedGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { ...AGE_PROOF_UPLOAD_LIMITS } }))
  submitAgeProof(
    @CurrentUser() user: AccessTokenPayload,
    @Param('playerId') playerId: string,
    @UploadedFile() file: UploadedAgeProof | undefined,
  ) {
    return this.mine.submitAgeProof(user.sub, playerId, file);
  }
}
