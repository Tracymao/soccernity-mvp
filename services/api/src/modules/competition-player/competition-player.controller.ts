import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { EmailVerifiedGuard } from '../auth/guards/email-verified.guard';
import { GuardianConsentGuard } from '../auth/guards/guardian-consent.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ProfileCompleteGuard } from '../auth/guards/profile-complete.guard';
import { AccessTokenPayload } from '../auth/token/token.types';
import { FeedQueryDto } from '../feed/dto/feed-query.dto';
import { CompetitionPlayerService } from './competition-player.service';
import { CompetitionVotingService } from './competition-voting.service';
import { CastCompetitionVoteDto } from './dto/cast-competition-vote.dto';
import { CreateCompetitionEntryDto } from './dto/create-competition-entry.dto';
import { ListCompetitionsQueryDto } from './dto/list-competitions-query.dto';
import { SetPredictionDto } from './dto/set-prediction.dto';

// R116 (B-100 / B-052; #661): the player API. Not in Build Plan Section 4; the authority is #661.
//
// Guards are the Contest controller's, route type for route type: reads JwtAuthGuard only; entering
// (a prediction too) the consent, verified-email and complete-profile guards; voting consent and
// verified email; removing a vote consent only. write-route-guards.spec.ts pins the table.
// Rate limits: as the Contest, no route-level limit; the global per-user and write limits apply.
@Controller('competitions')
export class CompetitionPlayerController {
  constructor(
    private readonly competitions: CompetitionPlayerService,
    private readonly voting: CompetitionVotingService,
  ) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  list(@CurrentUser() user: AccessTokenPayload, @Query() query: ListCompetitionsQueryDto) {
    return this.competitions.list(user.sub, query);
  }

  // R120: declared before ':id'. Guards as the Contest entry routes (POST /contest/entries).
  @Get('my-posts')
  @UseGuards(JwtAuthGuard, GuardianConsentGuard, EmailVerifiedGuard, ProfileCompleteGuard)
  myPosts(@CurrentUser() user: AccessTokenPayload, @Query() query: FeedQueryDto) {
    return this.competitions.listOwnPosts(user.sub, query);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  detail(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return this.competitions.detail(user.sub, id);
  }

  @Get(':id/entries')
  @UseGuards(JwtAuthGuard)
  entries(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string, @Query() query: FeedQueryDto) {
    return this.competitions.listEntries(user.sub, id, query);
  }

  @Post(':id/entries')
  @HttpCode(201)
  @UseGuards(JwtAuthGuard, GuardianConsentGuard, EmailVerifiedGuard, ProfileCompleteGuard)
  createEntry(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string, @Body() dto: CreateCompetitionEntryDto) {
    return this.competitions.createEntry(user.sub, id, dto.postId);
  }

  @Put(':id/entries/:entryId/predictions/:matchId')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, GuardianConsentGuard, EmailVerifiedGuard, ProfileCompleteGuard)
  setPrediction(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Param('entryId') entryId: string,
    @Param('matchId') matchId: string,
    @Body() dto: SetPredictionDto,
  ) {
    return this.competitions.setPrediction(user.sub, id, entryId, matchId, dto);
  }

  @Post(':id/votes')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, GuardianConsentGuard, EmailVerifiedGuard)
  vote(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string, @Body() dto: CastCompetitionVoteDto) {
    return this.voting.castVote(user.sub, id, dto.entryId);
  }

  @Delete(':id/votes/:entryId')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, GuardianConsentGuard)
  unvote(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string, @Param('entryId') entryId: string) {
    return this.voting.retractVote(user.sub, id, entryId);
  }
}
