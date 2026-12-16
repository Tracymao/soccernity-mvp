import * as fs from 'node:fs';
import * as path from 'node:path';
import 'reflect-metadata';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { roleMeetsGate, SUPERADMIN_ONLY_KEY } from '../admin/guards/admin-role-access';
import { ADMIN_ROLES_KEY } from '../admin/guards/admin-roles.decorator';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { assertAdminChildSafetyVetted } from '../moderation/child-safety-vetting.util';
import { ADMIN_ROLE, ADMIN_USER_ROLES, TOURNAMENT_COORDINATOR_ROLE } from './admin-staff-roles.constants';

// The tournament coordinator does tournament match work and nothing else. The `admin` role (founder-decided 2026-12-06) ranks next to
// the superadmin: it passes every gate a superadmin passes except the routes marked @SuperadminOnly().
const TOURNAMENT_WORK_ROLES = [TOURNAMENT_COORDINATOR_ROLE] as const;

// TRN-4A (Decision Log #798): THE ROLE MATRIX. Access is deny by default for the tournament coordinator: AdminRolesGuard
// lets a route that names NO role through to any admin, so this spec walks every controller in the API, reads the real
// guard and role metadata off every admin route, and fails if the coordinator can reach any route that is not on the
// two lists below. A new admin route with no role, or a role list that gains the coordinator by accident, fails here.

interface AdminRoute {
  key: string; // "GET admin/tournaments/:id/matches"
  controller: string;
  handlerName: string;
  roles: string[] | undefined; // effective: the handler's, else the class's
  superadminOnly: boolean; // marked @SuperadminOnly(): the admin role does not inherit it
  handler: (...args: never[]) => unknown;
  cls: new (...args: never[]) => unknown;
}

const VERBS: Record<number, string> = {
  [RequestMethod.GET]: 'GET',
  [RequestMethod.POST]: 'POST',
  [RequestMethod.PUT]: 'PUT',
  [RequestMethod.PATCH]: 'PATCH',
  [RequestMethod.DELETE]: 'DELETE',
};

function controllerFiles(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) controllerFiles(p, out);
    else if (/\.controller\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}

const join = (...parts: string[]) => parts.map((p) => String(p ?? '').replace(/^\/+|\/+$/g, '')).filter(Boolean).join('/');

function discover(): { admin: AdminRoute[]; unguardedAdminPaths: string[] } {
  const admin: AdminRoute[] = [];
  const unguardedAdminPaths: string[] = [];
  for (const file of controllerFiles(path.join(__dirname, '..'))) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require(file) as Record<string, unknown>;
    for (const cls of Object.values(mod)) {
      if (typeof cls !== 'function') continue;
      const base = Reflect.getMetadata(PATH_METADATA, cls) as string | string[] | undefined;
      if (base === undefined) continue;
      const classGuards = (Reflect.getMetadata(GUARDS_METADATA, cls) ?? []) as unknown[];
      for (const name of Object.getOwnPropertyNames(cls.prototype)) {
        const handler = cls.prototype[name];
        if (typeof handler !== 'function') continue;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as number | undefined;
        if (method === undefined) continue;
        const sub = Reflect.getMetadata(PATH_METADATA, handler) as string | string[];
        const full = join(Array.isArray(base) ? base[0] : base, Array.isArray(sub) ? sub[0] : sub);
        const guards = [...classGuards, ...((Reflect.getMetadata(GUARDS_METADATA, handler) ?? []) as unknown[])];
        const key = `${VERBS[method] ?? method} ${full}`;
        if (guards.includes(AdminJwtAuthGuard)) {
          const roles = (Reflect.getMetadata(ADMIN_ROLES_KEY, handler) ?? Reflect.getMetadata(ADMIN_ROLES_KEY, cls)) as string[] | undefined;
          const superadminOnly = (Reflect.getMetadata(SUPERADMIN_ONLY_KEY, handler) ?? Reflect.getMetadata(SUPERADMIN_ONLY_KEY, cls)) === true;
          admin.push({ key, controller: cls.name, handlerName: name, roles, superadminOnly, handler, cls: cls as AdminRoute['cls'] });
        } else if (full.startsWith('admin')) {
          unguardedAdminPaths.push(key);
        }
      }
    }
  }
  return { admin, unguardedAdminPaths };
}

const { admin: ROUTES, unguardedAdminPaths } = discover();
const named = (r: AdminRoute) => (r.roles ?? []).length > 0;
const allows = (r: AdminRoute, role: string) => roleMeetsGate(role, r.roles, r.superadminOnly);

// The self-service routes every admin needs whatever the role: their own password, their own profile, their own
// two-factor. The rules are the same for every admin (a coordinator gets no weaker path).
const SELF_SERVICE = [
  'POST admin/auth/change-password',
  'GET admin/profile',
  'PATCH admin/profile',
  'GET admin/auth/two-factor/status',
  'POST admin/auth/two-factor/enrol/start',
  'POST admin/auth/two-factor/enrol/confirm',
  'POST admin/auth/two-factor/backup-codes/regenerate',
  'POST admin/auth/two-factor/disable',
];

// The routes TRN-4A names for the coordinator: every route of the matches controller except reopen (superadmin only),
// and the three read-only routes on the existing tournaments controller.
const TOURNAMENT_READS = ['GET admin/tournaments', 'GET admin/tournaments/:id', 'GET admin/tournaments/:id/entries'];
const MATCH_ROUTES = [
  'POST admin/tournaments/:id/matches',
  'GET admin/tournaments/:id/matches',
  'POST admin/tournaments/:id/matches/publish',
  'GET admin/tournaments/:id/matches/:matchId',
  'PATCH admin/tournaments/:id/matches/:matchId',
  'POST admin/tournaments/:id/matches/:matchId/postpone',
  'POST admin/tournaments/:id/matches/:matchId/cancel',
  'POST admin/tournaments/:id/matches/:matchId/reschedule',
  'POST admin/tournaments/:id/matches/:matchId/result',
  'POST admin/tournaments/:id/matches/:matchId/confirm',
  'POST admin/tournaments/:id/matches/:matchId/resolve-dispute',
  'POST admin/tournaments/:id/matches/:matchId/publish',
  'POST admin/tournaments/:id/matches/:matchId/unpublish',
  'PUT admin/tournaments/:id/matches/:matchId/team-sheet/:entryId',
  // The one deliberate, logged exception to "no contact detail": a match-day injury (founder-decided 2026-12-06).
  'POST admin/tournaments/:id/matches/:matchId/players/:playerId/emergency-contact',
];
// TRN-4B: fixtures, scheduling, standings and progression. The same three roles as the matches controller (an editor and a moderator are
// refused). The stage SETTINGS are not here: they are set on PATCH .../stages/:stageId, which the coordinator still cannot reach.
const FIXTURE_ROUTES = [
  'POST admin/tournaments/:id/stages/:stageId/generate',
  'POST admin/tournaments/:id/stages/:stageId/generate-all',
  'POST admin/tournaments/:id/matches/schedule',
  'GET admin/tournaments/:id/stages/:stageId/standings',
  'PUT admin/tournaments/:id/stages/:stageId/standings-order',
  'POST admin/tournaments/:id/stages/:stageId/progression',
];
// R131 (founder-decided 2026-12-08): the coordinator may VIEW the club catalogue and nothing more. POST and PATCH are not here.
const CLUB_READS = ['GET admin/clubs', 'GET admin/clubs/filters'];
const SUPERADMIN_ONLY_MATCH_ROUTE = 'POST admin/tournaments/:id/matches/:matchId/reopen';
export const COORDINATOR_ROUTES = [...SELF_SERVICE, ...TOURNAMENT_READS, ...CLUB_READS, ...MATCH_ROUTES, ...FIXTURE_ROUTES].sort();

// The roles guard reads `request.admin.role`. On a real request AdminJwtAuthGuard puts the account's CURRENT role from the database
// there (not the role the token was signed with), so the roles in this matrix are the stored roles. guards/admin-fresh-role.guard.spec.ts
// runs the two guards together over a changing account table.
function guardFor(route: AdminRoute) {
  const guard = new AdminRolesGuard(new Reflector());
  const context = (role: string) =>
    ({
      getHandler: () => route.handler,
      getClass: () => route.cls,
      switchToHttp: () => ({ getRequest: () => ({ admin: { sub: 'a1', role } }) }),
    }) as unknown as ExecutionContext;
  return (role: string) => guard.canActivate(context(role));
}

describe('the admin role matrix', () => {
  it('finds a believable number of admin routes (so a broken walker cannot pass by finding none)', () => {
    expect(ROUTES.length).toBeGreaterThan(100);
    expect(new Set(ROUTES.map((r) => r.key)).size).toBe(ROUTES.length);
  });

  it('every admin route is behind AdminJwtAuthGuard, except the sign-in routes that cannot be', () => {
    // Anything under admin/ that is NOT behind the admin guard must be a pre-sign-in route, listed here by name.
    expect([...unguardedAdminPaths].sort()).toEqual([
      'POST admin/auth/login',
      'POST admin/auth/login/two-factor',
      'POST admin/auth/login/two-factor/enrol/confirm',
      'POST admin/auth/login/two-factor/enrol/start',
      'POST admin/auth/logout',
      'POST admin/auth/refresh',
      // TRN-4O1: the staff set-a-new-password link is used by someone locked out, so it has no session. The token is the credential.
      'POST admin/auth/reset-password',
    ]);
    expect(unguardedAdminPaths.every((p) => p.includes('admin/auth/'))).toBe(true);
  });

  it.each(TOURNAMENT_WORK_ROLES)('the %s role can reach EXACTLY the routes TRN-4A names, and no other (default deny)', (role) => {
    const reachable = ROUTES.filter((r) => allows(r, role)).map((r) => r.key).sort();
    expect(reachable).toEqual(COORDINATOR_ROUTES);
  });

  it('the only routes that name no role at all are the self-service ones (so a coordinator is not let in by omission)', () => {
    expect(ROUTES.filter((r) => !named(r)).map((r) => r.key).sort()).toEqual([...SELF_SERVICE].sort());
  });

  it('a superadmin passes every gate (the "superadmin passes every editor and moderator gate" rule), reopen included', () => {
    const blocked = ROUTES.filter((r) => !allows(r, 'superadmin')).map((r) => r.key);
    expect(blocked).toEqual([]);
    expect(ROUTES.find((r) => r.key === SUPERADMIN_ONLY_MATCH_ROUTE)?.roles).toEqual(['superadmin']);
  });

  it('the admin role (next to the superadmin) passes every gate a superadmin passes, except the routes marked @SuperadminOnly()', () => {
    const refused = ROUTES.filter((r) => !allows(r, ADMIN_ROLE)).map((r) => r.key);
    const marked = ROUTES.filter((r) => r.superadminOnly).map((r) => r.key);
    expect(refused).toEqual(marked);
    // The only such route is recording child-safety vetting.
    expect(marked).toEqual(['PATCH admin/users/:id/child-safety-vetting']);
    // And the real guard agrees: through everywhere else (staff, tournaments, users, age proofs, media review), refused on that one.
    for (const route of ROUTES) {
      if (marked.includes(route.key)) expect(() => guardFor(route)(ADMIN_ROLE)).toThrow(ForbiddenException);
      else expect(guardFor(route)(ADMIN_ROLE)).toBe(true);
    }
    for (const must of ['POST admin/staff', 'PATCH admin/staff/:id/role', 'PATCH admin/tournaments/:id', 'POST admin/tournaments/:id/start', 'POST admin/tournaments/:id/matches/:matchId/reopen', 'GET admin/users', 'GET admin/tournaments/age-proofs', 'GET admin/media-review']) {
      const route = ROUTES.find((r) => r.key.startsWith(must.split(' ')[0] + ' ') && r.key === must || r.key === must);
      expect({ must, found: Boolean(route), allowed: route ? allows(route, ADMIN_ROLE) : false }).toEqual({ must, found: true, allowed: true });
    }
  });

  it('every route of the matches controller names the coordinator and the superadmin, and never an editor or a moderator', () => {
    for (const key of [...MATCH_ROUTES, ...FIXTURE_ROUTES]) {
      const route = ROUTES.find((r) => r.key === key);
      expect(route?.roles).toEqual([TOURNAMENT_COORDINATOR_ROLE, ADMIN_ROLE, 'superadmin']);
    }
  });

  it('an editor and a moderator are refused on every route of the matches controller, the real guard says so', () => {
    for (const key of [...MATCH_ROUTES, ...FIXTURE_ROUTES, SUPERADMIN_ONLY_MATCH_ROUTE]) {
      const route = ROUTES.find((r) => r.key === key) as AdminRoute;
      for (const role of ['editor', 'moderator']) expect(() => guardFor(route)(role)).toThrow(ForbiddenException);
    }
  });

  it('the coordinator is refused on reopen and on every route that is not on its list, by the real guard', () => {
    const refused = ROUTES.filter((r) => !COORDINATOR_ROUTES.includes(r.key));
    expect(refused.length).toBeGreaterThan(80);
    for (const route of refused) {
      for (const role of TOURNAMENT_WORK_ROLES) expect(() => guardFor(route)(role)).toThrow(ForbiddenException);
    }
    expect(refused.map((r) => r.key)).toContain(SUPERADMIN_ONLY_MATCH_ROUTE);
  });

  // TRN-4F1 (Decision Log #808, founder-decided 2026-12-07): only an admin and a superadmin may press "Finish tournament".
  describe('the finish routes', () => {
    const FINISH_ROUTES = ['GET admin/tournaments/:id/finish-check', 'POST admin/tournaments/:id/finish'];
    const routeOf = (key: string) => ROUTES.find((r) => r.key === key) as AdminRoute;

    it('exist, and name the admin and the superadmin and nobody else', () => {
      for (const key of FINISH_ROUTES) expect(routeOf(key)?.roles).toEqual([ADMIN_ROLE, 'superadmin']);
    });

    it.each(['admin', 'superadmin'])('lets %s through, by the real guard', (role) => {
      for (const key of FINISH_ROUTES) expect(guardFor(routeOf(key))(role)).toBe(true);
    });

    it.each(['editor', 'moderator', TOURNAMENT_COORDINATOR_ROLE])('refuses %s with the role 403, by the real guard', (role) => {
      for (const key of FINISH_ROUTES) {
        expect(allows(routeOf(key), role)).toBe(false);
        expect(() => guardFor(routeOf(key))(role)).toThrow(ForbiddenException);
      }
    });

    it('are not marked @SuperadminOnly() (an admin may press the button) and are not on the coordinator list', () => {
      for (const key of FINISH_ROUTES) {
        expect(routeOf(key).superadminOnly).toBe(false);
        expect(COORDINATOR_ROUTES).not.toContain(key);
      }
    });

    it('the match reopen, the one match write that still works on a finished tournament, is still admin and superadmin only', () => {
      const reopen = routeOf(SUPERADMIN_ONLY_MATCH_ROUTE);
      expect(reopen.roles).toEqual(['superadmin']);
      expect(guardFor(reopen)('admin')).toBe(true);
      expect(guardFor(reopen)('superadmin')).toBe(true);
      for (const role of ['editor', 'moderator', TOURNAMENT_COORDINATOR_ROLE]) expect(() => guardFor(reopen)(role)).toThrow(ForbiddenException);
    });
  });

  // R131: the club catalogue.
  describe('the club routes', () => {
    const routeOf = (key: string) => ROUTES.find((r) => r.key === key) as AdminRoute;

    it('exist: list, create, edit, disable, enable (CH-H57), and no delete', () => {
      expect(ROUTES.filter((r) => r.key.includes('admin/clubs')).map((r) => r.key).sort()).toEqual([
        'GET admin/clubs',
        'GET admin/clubs/filters',
        'PATCH admin/clubs/:id',
        'PATCH admin/clubs/:id/disable',
        'PATCH admin/clubs/:id/enable',
        'POST admin/clubs',
      ]);
    });

    it.each(['GET admin/clubs', 'GET admin/clubs/filters'])('%s names every role explicitly, the coordinator included', (key) => {
      expect(routeOf(key).roles).toEqual(['editor', 'moderator', 'superadmin', TOURNAMENT_COORDINATOR_ROLE]);
      for (const role of ADMIN_USER_ROLES) expect(guardFor(routeOf(key))(role)).toBe(true);
    });

    it.each(['POST admin/clubs', 'PATCH admin/clubs/:id', 'PATCH admin/clubs/:id/disable', 'PATCH admin/clubs/:id/enable'])('%s: editor, admin and superadmin pass; moderator and coordinator get 403; nothing is @SuperadminOnly()', (key) => {
      const route = routeOf(key);
      expect(route.roles).toEqual(['editor', 'superadmin']);
      expect(route.superadminOnly).toBe(false);
      for (const role of ['editor', ADMIN_ROLE, 'superadmin']) expect(guardFor(route)(role)).toBe(true);
      for (const role of ['moderator', TOURNAMENT_COORDINATOR_ROLE]) expect(() => guardFor(route)(role)).toThrow(ForbiddenException);
      expect(COORDINATOR_ROUTES).not.toContain(key);
    });

    it('only the two reads are on the coordinator list', () => {
      expect(COORDINATOR_ROUTES).toContain('GET admin/clubs');
      expect(COORDINATOR_ROUTES).toContain('GET admin/clubs/filters');
    });
  });

  it('the staff routes name superadmin only (the admin inherits it; the coordinator is refused)', () => {
    for (const r of ROUTES.filter((x) => x.controller === 'AdminStaffRolesController')) {
      expect(r.roles).toEqual(['superadmin']);
      expect(allows(r, TOURNAMENT_COORDINATOR_ROLE)).toBe(false);
      expect(allows(r, ADMIN_ROLE)).toBe(true);
    }
  });

  it('knows every role there is: the matrix is rebuilt when a role is added', () => {
    expect([...ADMIN_USER_ROLES].sort()).toEqual(['admin', 'editor', 'moderator', 'superadmin', 'tournament_coordinator']);
  });
});

describe('the coordinator never reaches child-safety data or anyone else’s personal data', () => {
  // Routes about age proofs, a player's contact or date of birth, guardians, users, media review and reports.
  const SENSITIVE = /age-proofs|\/users|guardian|media-review|moderation|suspected-illegal|contact-enquiries|username-reviews|dob|banter-rooms|talents|search|contest|action-log|dashboard/;

  it('is refused on every age-proof, player-contact, date-of-birth, media-review, report, guardian and user route', () => {
    const sensitive = ROUTES.filter((r) => SENSITIVE.test(r.key));
    expect(sensitive.length).toBeGreaterThan(40);
    for (const route of sensitive) {
      for (const role of TOURNAMENT_WORK_ROLES) {
        expect({ route: route.key, role, allowed: allows(route, role) }).toEqual({ route: route.key, role, allowed: false });
        expect(() => guardFor(route)(role)).toThrow(ForbiddenException);
      }
    }
  });

  it('gets the same 403 as an unvetted moderator on the age-proof routes (which a coordinator is refused before the vetting check)', async () => {
    const ageProofRoutes = ROUTES.filter((r) => /admin\/tournaments\/age-proofs/.test(r.key));
    expect(ageProofRoutes.length).toBe(6);
    const unvettedModeratorStatus = await assertAdminChildSafetyVetted(
      { adminUser: { findUnique: async () => ({ childSafetyVetted: false }) } } as never,
      'a-moderator',
    ).then(
      () => null,
      (e: ForbiddenException) => e.getStatus(),
    );
    expect(unvettedModeratorStatus).toBe(403);
    for (const route of ageProofRoutes) {
      // The role list is the moderator's and the superadmin's: a moderator passes it and then meets the vetting check
      // (403); the coordinator does not pass it (403). Same status, and neither reaches the data.
      expect(route.roles).toEqual(['moderator', 'superadmin']);
      for (const role of TOURNAMENT_WORK_ROLES) {
        let status: number | null = null;
        try {
          guardFor(route)(role);
        } catch (e) {
          status = (e as ForbiddenException).getStatus();
        }
        expect(status).toBe(403);
      }
    }
  });

  it('the admin role passes the age-proof role gate like a superadmin, and then meets the SAME child-safety vetting check (role never replaces vetting)', async () => {
    const ageProofRoutes = ROUTES.filter((r) => /admin\/tournaments\/age-proofs/.test(r.key));
    for (const route of ageProofRoutes) expect(guardFor(route)(ADMIN_ROLE)).toBe(true);
    await expect(
      assertAdminChildSafetyVetted({ adminUser: { findUnique: async () => ({ childSafetyVetted: false }) } } as never, 'an-unvetted-admin'),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('the coordinator does not need to be child-safety vetted, and is not asked to be: the matches routes call no vetting check', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'admin-tournaments', 'admin-tournament-matches.service.ts'), 'utf8');
    expect(source).not.toMatch(/assertAdminChildSafetyVetted|isAdminChildSafetyVetted|dateOfBirth|ageProof|emergency|guardianPhone|displayName/);
  });

  it('only the contact reveal file reads a contact field, and it reads the emergency contact and nothing else (no guardian phone, date of birth, age proof, email)', () => {
    const dir = path.join(__dirname, '..', 'admin-tournaments');
    const source = fs.readFileSync(path.join(dir, 'admin-tournament-match-contact.service.ts'), 'utf8');
    const code = source.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
    expect(code).toMatch(/emergencyName/);
    expect(code).not.toMatch(/guardianPhone|dateOfBirth|ageProofKey|ageProofRejectReason|\bemail\b|passwordHash|consentTokenHash/);
    // And no other match file touches an emergency field.
    for (const f of ['admin-tournament-matches.service.ts', 'admin-tournament-matches.controller.ts']) {
      expect(fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')).not.toMatch(/emergencyName|emergencyPhone|emergencyRelationship/);
    }
  });
});
