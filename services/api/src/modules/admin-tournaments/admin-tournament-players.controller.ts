import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { SetPlayerNamesDto } from '../tournaments/dto/tournament-player.dto';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRoles } from '../admin/guards/admin-roles.decorator';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { CurrentAdmin } from '../admin/guards/current-admin.decorator';
import { AdminAccessTokenPayload } from '../admin/token/admin-token.types';
import { AdminTournamentPlayersService } from './admin-tournament-players.service';

// TRN-3A, stage 7. A team's players for staff (public name, username, clearance, counts) and the superadmin's switch for
// showing player names on the public pages (off by default). Every route names its roles.
@Controller('admin/tournaments/:id')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
export class AdminTournamentPlayersController {
  constructor(private readonly service: AdminTournamentPlayersService) {}

  @Get('entries/:entryId/players')
  @AdminRoles('editor', 'moderator', 'superadmin')
  list(@Param('id') id: string, @Param('entryId') entryId: string) {
    return this.service.listEntryPlayers(id, entryId);
  }

  @Post('player-names')
  @HttpCode(200)
  @AdminRoles('superadmin')
  setPlayerNames(@CurrentAdmin() admin: AdminAccessTokenPayload, @Param('id') id: string, @Body() dto: SetPlayerNamesDto) {
    return this.service.setPlayerNames(admin.sub, id, dto.enabled);
  }
}
