import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { AdminActionLogModule } from '../admin-action-log/admin-action-log.module';
import { AdminAuthFoundationModule } from '../admin/admin-auth-foundation.module';
import { RedisModule } from '../../redis/redis.module';
import { AuthLimitsModule } from '../auth/rate-limit/auth-limits/auth-limits.module';
import { TwoFactorModule } from '../two-factor/two-factor.module';
import { AdminPasswordResetController } from './admin-password-reset.controller';
import { AdminPasswordResetService } from './admin-password-reset.service';
import { AdminResetTokenStore } from './admin-reset-token.store';
import { AdminStaffRolesController } from './admin-staff-roles.controller';
import { AdminStaffRolesService } from './admin-staff-roles.service';

// feat/admin-role-management — Build Plan Section 4.8 (Admin Service),
// the AdminUser role-management slice `admin_user.role_changed`
// (admin-action-log.constants.ts) was reserved for but never wired to a
// real call site (see modules/admin-action-log/README.md's own
// "Admin-user 'block' vs. 'role-change'" section — confirmed by grep and
// by checking for a remote branch/PR at the time that entry was written;
// neither turned anything up). This module is that endpoint.
//
// A dedicated top-level module, deliberately NOT folded into AdminModule
// (Decision Log #54 scopes that to Admin Console account/auth/profile
// only), AdminUsersModule (a different resource — platform User
// management), or AdminStaffVettingModule (same resource, AdminUser, but
// a distinct concern — vetting vs. role assignment — kept as separate
// modules the same way this codebase already keeps
// Moderation/AdminContent/AdminUsers as three separate Section 4.8
// surfaces despite all three being admin-console modules). Only needs
// AdminAuthFoundationModule for AdminJwtAuthGuard/AdminRolesGuard (and,
// as of feat/admin-staff-status, AdminTokenService -- already exported
// by this same module, so updateAdminStatus's session-revocation-on-
// deactivate call needed no new module wiring), and AdminActionLogModule
// so updateAdminRole/updateAdminStatus can record an audit-log row after
// each write (modules/admin-action-log/README.md).
@Module({
  // TRN-4O1: RedisModule for the staff reset token, AuthLimitsModule for the rate limits (and the interceptor on the public route).
  imports: [PrismaModule, RedisModule, AuthLimitsModule, AdminAuthFoundationModule, AdminActionLogModule, TwoFactorModule],
  controllers: [AdminStaffRolesController, AdminPasswordResetController],
  // B-069: RegistrationEmailService is provided directly (the way every module outside auth/registration does
  // it) for the "account created" email.
  providers: [AdminStaffRolesService, AdminPasswordResetService, AdminResetTokenStore, RegistrationEmailService],
})
export class AdminStaffRolesModule {}
