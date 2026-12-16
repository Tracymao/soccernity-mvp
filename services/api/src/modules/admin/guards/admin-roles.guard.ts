import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { roleMeetsGate, SUPERADMIN_ONLY_KEY } from './admin-role-access';
import { ADMIN_ROLES_KEY } from './admin-roles.decorator';
import { AuthenticatedAdminRequest } from './authenticated-admin-request';

// ---------------------------------------------------------------------
// The role-gating guard paired with @AdminRoles(...) — see that
// decorator's own header comment for the usage pattern and why this
// exists (sprint-5/admin-moderation-queue-backend, the first role-gated
// admin route in this codebase).
//
// MUST run after AdminJwtAuthGuard in the same @UseGuards(...) list —
// this guard reads request.admin.role, which AdminJwtAuthGuard is what
// attaches. It does NOT re-verify the token itself and does not query the
// database itself: the `role` on request.admin is ALREADY the admin's current
// role, read from Postgres for this very request by AdminJwtAuthGuard (see its
// header comment; a missing, deactivated or removed admin never reaches this
// guard, they are refused there with a 401). So a role change, a demotion or a
// deactivation applies on the admin's next request, never "at next login". The
// role claim inside the access token is never what a route is gated on.
//
// No required-roles metadata at all (the common case for every admin
// route built before this PR existed) => allow through unconditionally.
// ---------------------------------------------------------------------
@Injectable()
export class AdminRolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[] | undefined>(ADMIN_ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedAdminRequest>();
    const role = request.admin?.role;
    const superadminOnly = this.reflector.getAllAndOverride<boolean | undefined>(SUPERADMIN_ONLY_KEY, [context.getHandler(), context.getClass()]) === true;

    // TRN-4A follow-up: the `admin` role passes every gate that names `superadmin` unless the route is @SuperadminOnly().
    if (!roleMeetsGate(role, requiredRoles, superadminOnly)) {
      throw new ForbiddenException('You do not have permission to access this resource');
    }

    return true;
  }
}
