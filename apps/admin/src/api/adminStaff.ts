// Admin Staff Roles client — services/api `/admin/staff*` (Build Plan
// Section 4.8, built by feat/admin-role-management). Wires
// SettingsRolesPage.tsx / RoleFormPages.tsx's EditRolePage to it — see
// that PR's README (services/api/src/modules/admin-staff-roles/README.md)
// for the full guard/schema reasoning; response shapes mirror
// admin-staff-roles.service.ts's `AdminStaffListItem` exactly, including
// the childSafetyVetted/vettedAt/vettedByAdminId fields that module's own
// GET /admin/staff select was widened to carry (see that README's own
// "Response shape" section) — there is no separate GET for vetting
// status, only api/adminStaffVetting.ts's write-and-read-back PATCH.
//
// Every call goes through adminFetch (isolated admin auth path,
// ADMIN_JWT_SECRET, transparent 401→refresh — adminClient.ts /
// Decision Log #54). Every route here names `superadmin` — an
// `editor`, `moderator` OR `tournament_coordinator` token gets a real 403 (AdminRolesGuard); the `admin` role passes the
// gate (roleMeetsGate) but the staff service refuses it on an admin or superadmin account (403 `superadmin_only`, TRN-4A2). A
// stricter split than api/adminUsers.ts's own ('moderator', 'superadmin')
// precedent — see admin-staff-roles.controller.ts's own header comment
// for why.
import { adminFetch, AdminApiError } from "./adminClient";
import { ADMIN_PASSWORD_MIN } from "./adminPassword";
import { SUPERADMIN_ONLY_MESSAGE, mayActOnStaffRole, mayAssignStaffRole } from "../auth/adminRoles";

// Mirrors services/api admin-staff-roles.constants.ts exactly (the order of ADMIN_USER_ROLES). apps/admin can't import from
// services/api — this codebase's usual per-side copy; adminStaffRoles.test.ts reads the backend file and fails if the two drift.
// TRN-4D: `tournament_coordinator` (TRN-4A) and `admin` (TRN-4A follow-up) joined the three established roles.
export const ADMIN_STAFF_ROLES = ["editor", "moderator", "superadmin", "tournament_coordinator", "admin"] as const;
export type AdminStaffRole = (typeof ADMIN_STAFF_ROLES)[number];

/** The order a role picker lists the roles in: by rank, lowest first (TRN-4C2 frames 19c to 19f). */
export const ADMIN_STAFF_ROLE_PICKER_ORDER: readonly AdminStaffRole[] = [
  "editor",
  "moderator",
  "tournament_coordinator",
  "admin",
  "superadmin",
];

/**
 * The words for each role: `label` is the API's label from ADMIN_ROLE_EMAIL_DETAILS (admin-staff-roles.constants.ts) with a
 * capital letter, and `sentence` is the API's own sentence, verbatim. The pickers show both. Where the API changes either, the
 * parity test (adminStaffRoles.test.ts) fails until this copy is updated.
 */
export const ADMIN_ROLE_DETAILS: Record<AdminStaffRole, { label: string; sentence: string }> = {
  editor: {
    label: "Editor",
    sentence: "As an editor you can write, edit and publish articles and categories, and upload media to the library.",
  },
  moderator: {
    label: "Moderator",
    sentence:
      "As a moderator you can review reports and appeals, manage platform user accounts, review uploaded pictures and videos, and read Contact Us enquiries.",
  },
  superadmin: {
    label: "Super admin",
    sentence:
      "As a super admin you can do everything an editor and a moderator can, and also manage staff accounts and roles, including admins and other super admins.",
  },
  tournament_coordinator: {
    label: "Tournament coordinator",
    sentence: "As a tournament coordinator you can enter and correct match results and manage fixtures for tournaments.",
  },
  admin: {
    label: "Admin",
    sentence:
      "As an admin you can do everything an editor and a moderator can, run tournaments (including results, fixtures and a player\u2019s emergency contact on match day), and manage editor, moderator and tournament coordinator accounts.",
  },
};

/** "Super admin" for superadmin, and so on. An unknown role (a value this build does not know) is shown as it came. */
export function roleLabel(role: string): string {
  return (ADMIN_ROLE_DETAILS as Record<string, { label: string }>)[role]?.label ?? role;
}

/**
 * What the staff list says the CALLER may do to one row (TRN-4A2, Decision Log #803). A hint only: the server enforces every
 * rule again, and also the state guards the hint does not model (the last active superadmin, resetting an account with no
 * two-factor). Optional here so an answer that lacks it (an older server) falls back to the role rule in auth/adminRoles.ts.
 */
export interface StaffActionsAllowed {
  changeRole: boolean;
  assignableRoles: AdminStaffRole[];
  deactivate: boolean;
  resetTwoFactor: boolean;
  /** TRN-4O1. May the caller send this row a "set a new password" link. Optional: an older server does not send it, and the action is then not offered. */
  sendPasswordReset?: boolean;
}

// The real AdminUser row, list/write-shaped — services/api's own
// ADMIN_STAFF_SELECT (admin-staff-roles.service.ts).
export interface AdminStaffListItem {
  id: string;
  email: string;
  fullName: string;
  role: AdminStaffRole;
  accountStatus: string; // "active" | "deactivated"
  createdAt: string;
  childSafetyVetted: boolean;
  vettedAt: string | null;
  vettedByAdminId: string | null;
  // backend/two-factor-api-codes: whether this admin has an authenticator app set up. Derived server-side from
  // totpEnabledAt; no secret, no backup-code count. Present on every item the staff routes return.
  twoFactorEnabled: boolean;
  /** TRN-4A2. Present on every row of GET /admin/staff; not on the create, role and status answers. */
  actionsAllowed?: StaffActionsAllowed;
  /** Decision Log #864. Present on GET /admin/staff rows: why Remove account would be refused on a state basis. */
  removeBlockedReason?: "self" | "last_superadmin" | null;
}

export interface AdminStaffListPage {
  items: AdminStaffListItem[];
  nextCursor: string | null;
}

// GET /admin/staff — keyset-paginated, one optional exact-match `role`
// filter.
export function listStaff(
  query: { role?: AdminStaffRole; cursor?: string; limit?: number } = {},
): Promise<AdminStaffListPage> {
  const params = new URLSearchParams();
  if (query.role) params.set("role", query.role);
  if (query.cursor) params.set("cursor", query.cursor);
  if (query.limit) params.set("limit", String(query.limit));
  const qs = params.toString();
  return adminFetch<AdminStaffListPage>(`/admin/staff${qs ? `?${qs}` : ""}`);
}

// POST /admin/staff (feat/admin-staff-create, PR #340, Decision Log #191) — superadmin-only. Mirrors
// services/api CreateAdminStaffDto: email (valid, <= 254), fullName (1-120), role, and an OPTIONAL
// temporaryPassword (12-128). Omitted -> the server generates one and returns it ONCE as `temporaryPassword`;
// supplied -> it is never returned. An "account created" email is sent to the new person (best effort) but never contains the password. 409 = an account with that email exists.
export const ADMIN_STAFF_EMAIL_MAX = 254;
export const ADMIN_STAFF_NAME_MAX = 120;
export const ADMIN_STAFF_PASSWORD_MIN = ADMIN_PASSWORD_MIN;
export const ADMIN_STAFF_PASSWORD_MAX = 128;

export interface CreateAdminStaffInput {
  email: string;
  fullName: string;
  role: AdminStaffRole;
  temporaryPassword?: string;
}

export type CreatedAdminStaff = AdminStaffListItem & { temporaryPassword?: string };

export function createStaff(input: CreateAdminStaffInput): Promise<CreatedAdminStaff> {
  return adminFetch<CreatedAdminStaff>("/admin/staff", { method: "POST", body: input });
}

// PATCH /admin/staff/:id/role — reassigns ONLY AdminUser.role. A 409
// means the target is the last active superadmin (see that module's
// README); surfaced verbatim by the caller via AdminApiError.message.
export function updateAdminRole(id: string, role: AdminStaffRole): Promise<AdminStaffListItem> {
  return adminFetch<AdminStaffListItem>(`/admin/staff/${id}/role`, { method: "PATCH", body: { role } });
}

// AdminUser.accountStatus's real value set — a narrower two-value set
// than platform User's own ("active" | "suspended" | "deleted",
// api/adminUsers.ts) since there is no admin-side pending_deletion/hard-
// delete concept, only "can this admin currently log in."
export const ADMIN_STAFF_ACCOUNT_STATUSES = ["active", "deactivated"] as const;
export type AdminStaffAccountStatus = (typeof ADMIN_STAFF_ACCOUNT_STATUSES)[number];

// PATCH /admin/staff/:id/status (feat/admin-staff-status, Decision Log
// #193) — sets ONLY AdminUser.accountStatus. Deactivating revokes every
// existing session for the TARGET admin server-side; a 409 means the
// target is the last active superadmin, same shape as updateAdminRole's
// own 409 — surfaced verbatim via AdminApiError.message.
export function updateAdminStatus(id: string, status: AdminStaffAccountStatus): Promise<AdminStaffListItem> {
  return adminFetch<AdminStaffListItem>(`/admin/staff/${id}/status`, { method: "PATCH", body: { status } });
}

// DELETE /admin/staff/:id (sprint-6/admin-remove-staff-account, Decision Log #864) — removes the staff account and keeps its
// history. A 409 (yourself, already removed, the last active super admin) carries a plain message, shown verbatim.
export function removeStaffAccount(id: string): Promise<{ id: string; removed: true }> {
  return adminFetch<{ id: string; removed: true }>(`/admin/staff/${id}`, { method: "DELETE" });
}

// POST /admin/staff/:id/password-reset (TRN-4O1, Decision Log #871). Emails the staff member a one-time "set a new password"
// link at their own address. The answer is `{ sent: true }` and nothing else: the link, the token and any password never
// reach this page. Refusals: 403 superadmin_only, 409 cannot_reset_own_password, 404, 409 staff_account_not_active, 429,
// 503 staff_reset_email_failed (the mail was not accepted; a new request may be made).
export function sendStaffPasswordReset(id: string): Promise<{ sent: true }> {
  return adminFetch<{ sent: true }>(`/admin/staff/${id}/password-reset`, { method: "POST" });
}

/** The API's own code on an error body (`staff_account_not_active`, `staff_reset_email_failed`, ...), else null. */
export function staffErrorCode(err: unknown): string | null {
  if (!(err instanceof AdminApiError) || typeof err.body !== "object" || err.body === null) return null;
  const code = (err.body as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}

// GET /admin/staff/:id — one staff member's display name and nothing else, however many staff there are.
export function getStaffDisplayName(id: string): Promise<{ id: string; displayName: string }> {
  return adminFetch<{ id: string; displayName: string }>(`/admin/staff/${id}`);
}

// GET /admin/staff/:id answers a name only, not a whole row —
// EditRolePage is reached from SettingsRolesPage's own row "Edit" link,
// which passes the row's already-fetched AdminStaffListItem via router
// `state` (see ReportDetailPage.tsx / api/moderation.ts's own identical
// precedent, Decision Log candidate #4 in that module). `findStaffById`
// below is the fallback for a DIRECT visit or a page refresh (no router
// state): it re-lists (unfiltered, so any role is found regardless of
// which role bucket a caller last filtered by) and searches client-side
// for the matching id, bounded to a few pages so a very large staff
// roster can't turn a refresh into an unbounded crawl. If the admin isn't
// found within that bound, the page shows an honest "open it from the
// Roles list instead" state rather than fabricating one.
//
// A by-id read of the whole row would remove this workaround entirely; recorded as a Decision Log
// candidate in admin-staff-roles/README.md's own "Not built" section.
const FIND_BY_ID_MAX_PAGES = 5;

export async function findStaffById(id: string): Promise<AdminStaffListItem | null> {
  let cursor: string | undefined;
  for (let page = 0; page < FIND_BY_ID_MAX_PAGES; page += 1) {
    const result = await listStaff({ cursor, limit: 50 });
    const found = result.items.find((a) => a.id === id);
    if (found) return found;
    if (!result.nextCursor) return null;
    cursor = result.nextCursor;
  }
  return null;
}


// ---- What a viewer may do to one row (TRN-4D). The API's `actionsAllowed` hint wins; without it the one rule in auth/adminRoles.ts
// decides (only a superadmin acts on an admin or superadmin account). A display rule: the API answers 403 `superadmin_only` anyway.

export type StaffRowAction = "changeRole" | "deactivate" | "resetTwoFactor";

export function staffRowAllows(viewerRole: string | undefined | null, row: Pick<AdminStaffListItem, "role" | "actionsAllowed">, action: StaffRowAction): boolean {
  const hint = row.actionsAllowed?.[action];
  if (typeof hint === "boolean") return hint;
  // Before the viewer's profile has loaded nothing is known: offer the control and let the server decide.
  if (viewerRole === undefined || viewerRole === null) return true;
  return mayActOnStaffRole(viewerRole, row.role);
}

/** The roles a viewer may give: the API's hint for a row, else every role the viewer may assign (an admin gets neither admin nor superadmin). */
export function assignableRolesFor(viewerRole: string | undefined | null, row?: Pick<AdminStaffListItem, "actionsAllowed">): AdminStaffRole[] {
  const hint = row?.actionsAllowed?.assignableRoles;
  const list = Array.isArray(hint) ? ADMIN_STAFF_ROLE_PICKER_ORDER.filter((r) => hint.includes(r)) : ADMIN_STAFF_ROLE_PICKER_ORDER.filter((r) => viewerRole === undefined || viewerRole === null || mayAssignStaffRole(viewerRole, r));
  return [...list];
}

/** True for the coded 403 an admin gets for an admin or superadmin account. */
export const isSuperadminOnlyError = (err: unknown): boolean =>
  err instanceof AdminApiError && err.status === 403 && typeof err.body === "object" && err.body !== null && (err.body as { code?: unknown }).code === "superadmin_only";

/** The words for a staff-route refusal: the Console's own sentence for `superadmin_only`, else the API's message, else `fallback`. */
export function staffErrorMessage(err: unknown, fallback: string): string {
  if (isSuperadminOnlyError(err)) return SUPERADMIN_ONLY_MESSAGE;
  if (err instanceof AdminApiError && err.status === 404) return "This account was already removed or can't be found.";
  return err instanceof AdminApiError ? err.message : fallback;
}
