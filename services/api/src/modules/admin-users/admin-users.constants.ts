// Build Plan Section 4.8 (Admin Service) — platform-user management
// (`GET`/`PATCH /admin/users`, Sections 6/7 — see README.md for the full
// endpoint table and the two Decision Log candidates this module's own
// PATCH surfaces: the "suspended" schema addition, and skipping the
// self-service 30-day delete grace period for an admin-triggered
// deletion). `User.accountStatus` is a plain Postgres `String`, not a
// Prisma/Postgres enum — same extensibility choice already made for
// Report.status, GrassrootsTeam.leagueType, etc.

// User.accountStatus's real value set is now `active | deactivated |
// pending_deletion | suspended` (schema.prisma's own comment) — but this
// module's PATCH endpoint may only ever WRITE two of those four:
// `active` and `suspended`. `deactivated` is self-service only
// (reversible by the user themselves via POST /auth/reactivate-account)
// — an admin writing it here would create a confusing, USER-reversible
// "admin suspension" that defeats the entire reason `suspended` exists
// as a separate value (see README.md's Decision Log candidate #1).
// `pending_deletion` is likewise never written by this route — deleting
// a user here is immediate (see ADMIN_USER_ACTIONS' `deleted` below),
// not a request that starts the 30-day self-service grace clock.
export const ADMIN_USER_WRITE_STATUSES = ['active', 'suspended'] as const;
export type AdminUserWriteStatus = (typeof ADMIN_USER_WRITE_STATUSES)[number];

// PATCH /admin/users/:id's full action set: the two real accountStatus
// writes above, plus `deleted` — a distinct DTO value, deliberately NOT
// `pending_deletion` (see README.md's "delete" Decision Log candidate)
// since this route hard-deletes the User row immediately, reusing
// AccountDeletionSweepService.anonymizeUser directly rather than
// starting (and then having to separately fast-forward) the self-service
// grace-period flow.
export const ADMIN_USER_ACTIONS = [...ADMIN_USER_WRITE_STATUSES, 'deleted'] as const;
export type AdminUserAction = (typeof ADMIN_USER_ACTIONS)[number];

// GET /admin/users' optional `status` filter accepts every real
// accountStatus value — read visibility is intentionally broader than
// what this module may WRITE. An admin should be able to see (for
// example) self-deactivated or pending_deletion users too, not only the
// two states this module's own PATCH can move someone into.
export const ADMIN_USER_FILTER_STATUSES = ['active', 'deactivated', 'pending_deletion', 'suspended'] as const;
export type AdminUserFilterStatus = (typeof ADMIN_USER_FILTER_STATUSES)[number];

// Section 5.5: every list endpoint is paginated. Same default 20 / max 50
// every other list endpoint in this codebase uses.
export const ADMIN_USERS_DEFAULT_PAGE_SIZE = 20;
export const ADMIN_USERS_MAX_PAGE_SIZE = 50;

// B-044 (Decision Log #376): the 409 code PATCH /admin/users/:id { status: 'deleted' } returns while the user has
// an active legal_hold or bad_faith AccountHold. The response also carries `holdType`.
export const ACCOUNT_HOLD_ACTIVE_CODE = 'account_hold_active';

// PATCH /admin/users/:id { status: 'deleted' } also answers 409 with this code while the person has a suspected-illegal
// item set aside, or an open or escalated report about a child that involves them. The admin resolves those first; the
// route is simply refused until they are closed. The response carries `reasons`.
export const ACCOUNT_SAFETY_BUSINESS_OPEN_CODE = 'account_safety_business_open';

// B-291 (Decision Log #485, founder decision of 2026-11-11): PATCH /admin/users/:id with status 'suspended' now
// requires `reasonCategory`, one of REPORT_REASON_CATEGORIES. It chooses the fixed plain-words line in the
// suspension email and is recorded in the admin action log. The API refuses a suspension without it (400, first
// code). Sending it with any OTHER status is also a 400 (second code), so a stray field never looks accepted.
export const SUSPENSION_REASON_CATEGORY_REQUIRED_CODE = 'suspension_reason_category_required';
export const SUSPENSION_REASON_CATEGORY_NOT_APPLICABLE_CODE = 'suspension_reason_category_not_applicable';

// A date-of-birth correction that moves an account across an age line (under 13 / under 16 / under 18 / adult) needs a
// child-safety-vetted admin AND a second approver: a DIFFERENT admin whose role passes this gate (default: superadmin;
// the `admin` role passes a gate that names superadmin, by the project-wide rule in admin-role-access.ts). The approver
// must be child-safety vetted too. The request waits DOB_CORRECTION_REQUEST_TTL_DAYS days, then lapses.
export const DOB_CORRECTION_APPROVER_ROLES = ['superadmin'] as const;
export const DOB_CORRECTION_REQUEST_TTL_DAYS = 7;

// Stable codes of the date-of-birth correction approval flow. The vetting refusal itself is the shared
// `child_safety_vetting_required` (moderation.constants.ts).
export const DOB_CORRECTION_REQUEST_PENDING_CODE = 'dob_correction_request_pending';
export const DOB_CORRECTION_REQUEST_NOT_FOUND_CODE = 'dob_correction_request_not_found';
export const DOB_CORRECTION_REQUEST_CLOSED_CODE = 'dob_correction_request_closed';
export const DOB_CORRECTION_REQUEST_EXPIRED_CODE = 'dob_correction_request_expired';
export const DOB_CORRECTION_APPROVER_REQUIRED_CODE = 'dob_correction_approver_required';
export const DOB_CORRECTION_SECOND_APPROVER_REQUIRED_CODE = 'dob_correction_second_approver_required';
