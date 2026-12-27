import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { AdminTokenService } from '../token/admin-token.service';
import { AdminAccessTokenPayload } from '../token/admin-token.types';

// ---------------------------------------------------------------------
// THE "must have a valid admin access token" guard — the Admin Console
// equivalent of services/api/src/modules/auth/guards/jwt-auth.guard.ts's
// JwtAuthGuard, and deliberately a separate class, not a parameterized
// reuse of it. See AdminTokenService's header comment for the full
// isolation reasoning; the short version here: this guard only ever
// delegates to AdminTokenService.verifyAccessToken(), which can only
// ever succeed for a token signed with ADMIN_JWT_SECRET carrying the
// `aud: "admin-console"` claim — a User access token (signed with the
// separate JWT_SECRET) fails at signature verification before this
// guard's own logic even runs.
//
// USAGE PATTERN — identical shape to JwtAuthGuard's, on purpose, so
// admin-facing controllers read the same way User-facing ones do:
//
//   import { AdminJwtAuthGuard } from '<path>/modules/admin/guards/admin-jwt-auth.guard';
//   import { CurrentAdmin } from '<path>/modules/admin/guards/current-admin.decorator';
//
//   @UseGuards(AdminJwtAuthGuard)
//   @Get('some-protected-admin-route')
//   handler(@CurrentAdmin() admin: AdminAccessTokenPayload) {
//     // admin is exactly { sub, role, aud } — see admin-token.types.ts.
//   }
//
// THE ROLE IS READ FRESH ON EVERY REQUEST. AdminTokenService.verifyActiveAccessToken (which this guard calls) looks the
// admin up in Postgres by id, one indexed query, and refuses a missing, deactivated or removed admin with the same 401 as
// an invalid token. The `role` it hands back is the database's current value, NOT the claim inside the token, and that is
// what lands on `request.admin.role`. So AdminRolesGuard, every `admin.role` a controller passes to a service, and every
// role list in the API see the role the admin has right now: a demotion or deactivation takes effect on the very next
// request, not at the next sign-in and not after the access token expires. A database error is a failed request (fail
// closed), never an allowed one.
//
// WHAT IT DELIBERATELY DOES NOT DO: it does not attach accountStatus (or any other safety/state-sensitive AdminUser
// field) to the request: a request that reaches a handler has, by construction, an `active` account. A handler that
// needs any other AdminUser field re-queries Prisma itself, the same discipline JwtAuthGuard's own doc comment
// establishes for isMinor/consentStatus.
// ---------------------------------------------------------------------
@Injectable()
export class AdminJwtAuthGuard implements CanActivate {
  constructor(private readonly adminTokenService: AdminTokenService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { admin?: AdminAccessTokenPayload }>();

    const token = this.extractBearerToken(request);
    if (!token) {
      throw new UnauthorizedException('Missing bearer token');
    }

    request.admin = await this.adminTokenService.verifyActiveAccessToken(token);
    return true;
  }

  private extractBearerToken(request: Request): string | undefined {
    const header = request.headers.authorization;
    if (!header) return undefined;

    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) return undefined;

    return token;
  }
}
