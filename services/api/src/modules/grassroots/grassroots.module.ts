import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminAuthFoundationModule } from '../admin/admin-auth-foundation.module';
import { AuthFoundationModule } from '../auth/auth-foundation.module';
import { GrassrootsFixturesController } from './grassroots-fixtures.controller';
import { GrassrootsTeamsController } from './grassroots-teams.controller';
import { GrassrootsService } from './grassroots.service';
import { ConfigModule } from '@nestjs/config';
import { RedisModule } from '../../redis/redis.module';
import { StorageModule } from '../../storage/storage.module';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { AuthRateLimitModule } from '../auth/rate-limit/rate-limit.module';
import { GuardianRequestBudget } from '../guardian-consent-history/guardian-request-budget.service';
import { RosterInviteLimiter } from './roster-invite.limiter';
import { GuardianRosterController, MyTeamsController, RosterController } from './roster.controller';
import { RosterService } from './roster.service';

// Sprint 5 — Section 4.5 (Grassroots Records Service). All 7 Section 4.5
// endpoints plus PATCH /fixtures/:id/status (Decision Log #254). Imports
// AuthFoundationModule so JwtAuthGuard and GuardianConsentGuard resolve
// via DI — same pattern FeedModule / ClubsModule / UsersModule use.
//
// CH-H35 added rosters (roster.*.ts, GrassrootsTeamMember). The note below is about the original routes only.
// Zero schema.prisma diff: the GrassrootsTeam / Fixture / Result models
// (Section 3) already carry everything this module needs. The permission
// model is enforced by joining through teamA/teamB.createdById; the status
// machine uses the existing Fixture.status string. No migration.
//
// See grassroots/README.md for the endpoint list, permission matrix, the
// status machine, and the "first write is final" result-race policy.
@Module({
  // AdminAuthFoundationModule supplies AdminJwtAuthGuard/AdminRolesGuard for
  // the admin-only DELETE /teams/:id (Decision Log #343).
  imports: [PrismaModule, ConfigModule, RedisModule, StorageModule, AuthRateLimitModule, AuthFoundationModule, AdminAuthFoundationModule],
  controllers: [
    GrassrootsTeamsController,
    GrassrootsFixturesController,
    RosterController,
    MyTeamsController,
    GuardianRosterController,
  ],
  providers: [GrassrootsService, RosterService, RosterInviteLimiter, GuardianRequestBudget, RegistrationEmailService],
})
export class GrassrootsModule {}
