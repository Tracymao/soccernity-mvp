// AdminUser.role's real value set (schema.prisma's own comment: "editor |
// moderator | superadmin | tournament_coordinator | admin"). Plain Postgres String, not a Prisma/Postgres
// enum — same extensibility choice already made for User.accountStatus,
// Report.status/.actionTaken/.appealStatus, GrassrootsTeam.leagueType,
// etc. throughout this codebase.
export const ADMIN_USER_ROLES = ['editor', 'moderator', 'superadmin', 'tournament_coordinator', 'admin'] as const;
export type AdminUserRole = (typeof ADMIN_USER_ROLES)[number];

// TRN-4A (Decision Log #798). The temporary staff who enter tournament results (API value `tournament_coordinator`).
// ACCESS IS DENY BY DEFAULT: AdminRolesGuard lets a route that names no roles through to ANY admin, so every route that
// used to name none now names this list instead, and the role matrix spec (admin-role-matrix.spec.ts) fails if a route
// is open to the coordinator that is not on its one named list. A coordinator is never child-safety vetted and never
// reads anything about a child.
export const TOURNAMENT_COORDINATOR_ROLE = 'tournament_coordinator' as const;

// TRN-4A follow-up (Decision Log #798 line 19, founder-decided 2026-12-06): a fifth role, `admin`, separate from `superadmin` and
// ranked next to it, above every other role. It passes every gate a superadmin passes (see admin/guards/admin-role-access.ts),
// including tournaments (settings, start, reopen), users, age proofs and media review. TRN-4A2 (Decision Log #803): it manages
// staff accounts for editors, moderators and tournament coordinators ONLY. An admin and a superadmin are equals, so only a
// superadmin may create, promote to, change, deactivate, reactivate or reset the two-factor of an admin or a superadmin
// account (the staff service refuses with 403 `superadmin_only`; the rule is admin-staff-roles.rules.ts). The few routes
// marked @SuperadminOnly() (recording child-safety vetting) stay with the superadmin alone. Every role named in this file is
// judged on the role the database holds at the moment of the request (the token's role claim is not what decides), and a role
// change ends the account's sessions.
export const ADMIN_ROLE = 'admin' as const;

// The three roles that existed before TRN-4A. Used where a route had NO role restriction (dashboard, search, the audit
// log read, the Contest admin) and so would have let the new role in: naming exactly these three keeps every existing
// admin's access identical and shuts the coordinator out.
export const ESTABLISHED_ADMIN_ROLES = ['editor', 'moderator', 'superadmin'] as const;

// The routes of the matches module, and the admin tournament routes a coordinator may also read, name these.
export const MATCH_STAFF_ROLES = [TOURNAMENT_COORDINATOR_ROLE, ADMIN_ROLE, 'superadmin'] as const;

// The roles that see a tournament WITHOUT its organiser, its creating admin or its decision note. Only the coordinator: the
// admin ranks next to the superadmin and sees what an editor sees.
export const TOURNAMENT_WORK_ROLES: readonly string[] = [TOURNAMENT_COORDINATOR_ROLE];

// backend/b069-transactional-emails (B-069). What the "account created" email says about each role: the label
// the email uses and ONE sentence of what that role can do, read from the role gates in the admin controllers
// (@AdminRoles(...)): editor = articles, categories, media; moderator = reports and appeals, platform user
// accounts, uploaded-media review, Contact Us enquiries; superadmin passes every editor and moderator gate and
// alone manages admin and superadmin accounts (this module). TRN-4A2: an admin manages editor, moderator and tournament
// coordinator accounts only. Wording is DEFAULT, founder-veto-able.
export const ADMIN_ROLE_EMAIL_DETAILS: Record<AdminUserRole, { label: string; sentence: string }> = {
  editor: {
    label: 'editor',
    sentence: 'As an editor you can write, edit and publish articles and categories, and upload media to the library.',
  },
  moderator: {
    label: 'moderator',
    sentence:
      'As a moderator you can review reports and appeals, manage platform user accounts, review uploaded pictures and videos, and read Contact Us enquiries.',
  },
  superadmin: {
    label: 'super admin',
    sentence: 'As a super admin you can do everything an editor and a moderator can, and also manage staff accounts and roles, including admins and other super admins.',
  },
  // TRN-4A. DEFAULT, founder-veto-able.
  tournament_coordinator: {
    label: 'tournament coordinator',
    sentence: 'As a tournament coordinator you can enter and correct match results and manage fixtures for tournaments.',
  },
  // TRN-4A follow-up. DEFAULT, founder-veto-able.
  admin: {
    label: 'admin',
    // TRN-4A2: must NOT promise management of other admins or super admins: only a super admin does that.
    sentence:
      'As an admin you can do everything an editor and a moderator can, run tournaments (including results, fixtures and a player’s emergency contact on match day), and manage editor, moderator and tournament coordinator accounts.',
  },
};

// AdminUser.accountStatus's value set as the staff status route writes it: "active" | "deactivated". (The column also holds
// "removed", which only DELETE /admin/staff/:id sets, Decision Log #864: a removed row is kept for the history that points
// at it, is anonymised, and is never offered again by the list, the role route or the status route.) A deactivated account
// cannot sign in, any session it holds stops working at its next request, and its child-safety vetting is cleared.
export const ADMIN_STAFF_ACCOUNT_STATUSES = ['active', 'deactivated'] as const;
export type AdminStaffAccountStatus = (typeof ADMIN_STAFF_ACCOUNT_STATUSES)[number];

// Section 5.5: every list endpoint is paginated. Same default 20 / max 50
// every other list endpoint in this codebase uses — the real admin
// roster is likely far smaller than 20 today, but the convention is
// followed regardless rather than special-cased away.
export const ADMIN_STAFF_ROLES_DEFAULT_PAGE_SIZE = 20;
export const ADMIN_STAFF_ROLES_MAX_PAGE_SIZE = 50;

/** The name every display shows for a removed staff account (Decision Log #864). Stored in AdminUser.fullName on removal. */
export const FORMER_STAFF_NAME = 'Former staff member';
