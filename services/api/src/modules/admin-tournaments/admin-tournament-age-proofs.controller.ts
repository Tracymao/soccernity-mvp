import { Body, Controller, Get, HttpCode, Param, Post, Query, Res, StreamableFile, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { RejectAgeProofDto, SuspectedIllegalAgeProofDto } from '../tournaments/dto/tournament-player.dto';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRoles } from '../admin/guards/admin-roles.decorator';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { CurrentAdmin } from '../admin/guards/current-admin.decorator';
import { AdminAccessTokenPayload } from '../admin/token/admin-token.types';
import { AdminTournamentAgeProofsService } from './admin-tournament-age-proofs.service';
import { ListAgeProofsQueryDto } from './dto/tournament.dto';

// TRN-3A, stage 6. Age-proof review. Moderator and superadmin ONLY: an editor gets 403 on every route, because the
// detail shows a date of birth and the file is a personal document. Registered BEFORE AdminTournamentsController so
// "age-proofs" is never read as a tournament id.
//
// TRN-3D1: and a CHILD-SAFETY-VETTED admin on every route (coded 403 child_safety_vetting_required, read fresh from
// Postgres, a superadmin included). The check is the first line of every service method, not a guard here, so a route
// added later cannot forget it.
const REVIEWERS = ['moderator', 'superadmin'] as const;

@Controller('admin/tournaments/age-proofs')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
export class AdminTournamentAgeProofsController {
  constructor(private readonly service: AdminTournamentAgeProofsService) {}

  @Get()
  @AdminRoles(...REVIEWERS)
  list(@CurrentAdmin() admin: AdminAccessTokenPayload, @Query() query: ListAgeProofsQueryDto) {
    return this.service.list(admin.sub, query);
  }

  @Get(':playerId')
  @AdminRoles(...REVIEWERS)
  detail(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('playerId') playerId: string) {
    return this.service.detail(admin.sub, playerId);
  }

  // The document itself, through the API: never cached, shown inline, typed by what we recorded, never sniffed.
  @Get(':playerId/file')
  @AdminRoles(...REVIEWERS)
  async file(
    @CurrentAdmin() admin: AdminAccessTokenPayload,
    @Param('playerId') playerId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { stream, contentType } = await this.service.file(admin.sub, playerId);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(stream as never);
  }

  @Post(':playerId/approve')
  @HttpCode(200)
  @AdminRoles(...REVIEWERS)
  approve(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('playerId') playerId: string) {
    return this.service.approve(admin.sub, playerId);
  }

  @Post(':playerId/reject')
  @HttpCode(200)
  @AdminRoles(...REVIEWERS)
  reject(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('playerId') playerId: string, @Body() dto: RejectAgeProofDto) {
    return this.service.reject(admin.sub, playerId, dto);
  }

  // TRN-3D1 (B-206 extended). "Suspected illegal imagery": the file is set aside and HELD (kept, not deleted), the proof
  // is rejected with the generic reason, and a record is written for a human to file with a receiving body later. 201
  // like the media route. The reason is staff-only and never in an audit note.
  @Post(':playerId/suspected-illegal')
  @HttpCode(201)
  @AdminRoles(...REVIEWERS)
  suspectedIllegal(
    @CurrentAdmin() admin: AdminAccessTokenPayload,
    @Param('playerId') playerId: string,
    @Body() dto: SuspectedIllegalAgeProofDto,
  ) {
    return this.service.setAsideSuspectedIllegal(admin.sub, playerId, dto);
  }
}
