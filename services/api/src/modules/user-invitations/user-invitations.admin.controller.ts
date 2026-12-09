import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, UseGuards } from '@nestjs/common';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRoles } from '../admin/guards/admin-roles.decorator';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { CurrentAdmin } from '../admin/guards/current-admin.decorator';
import { AdminAccessTokenPayload } from '../admin/token/admin-token.types';
import { CreateInvitationsDto, ListInvitationsQueryDto } from './dto/create-invitations.dto';
import { UserInvitationsService } from './user-invitations.service';

// sprint-6/user-invitations (Decision Log #865). The Users page's invitations: the same roles that reach the Users page.
@Controller('admin/user-invitations')
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
@AdminRoles('moderator', 'superadmin')
export class UserInvitationsAdminController {
  constructor(private readonly invitations: UserInvitationsService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  create(@CurrentAdmin() admin: AdminAccessTokenPayload, @Body() dto: CreateInvitationsDto) {
    return this.invitations.invite(admin.sub, dto);
  }

  @Get()
  list(@Query() query: ListInvitationsQueryDto) {
    return this.invitations.list(query);
  }

  @Post(':id/resend')
  @HttpCode(HttpStatus.OK)
  resend(@Param('id') id: string, @CurrentAdmin() admin: AdminAccessTokenPayload) {
    return this.invitations.resend(id, admin.sub);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@Param('id') id: string, @CurrentAdmin() admin: AdminAccessTokenPayload) {
    return this.invitations.cancel(id, admin.sub);
  }
}
