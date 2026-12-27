import { ADMIN_USERS_DEFAULT_PAGE_SIZE, ADMIN_USERS_MAX_PAGE_SIZE } from '../admin-users/admin-users.constants';
import { ADMIN_ACTION_LOG_ACTIONS } from './admin-action-log.constants';

// GET /admin/action-log (backend/admin-action-log-read; Decision Log #464, option B, founder decision of 2026-11-02).
// Every figure below is an ADOPTED DEFAULT, veto-able, with where it comes from. None is stated by the founder.

// Page size: the Section 5.5 default and maximum every admin list endpoint here uses (GET /admin/users and its
// siblings). Reused from admin-users.constants.ts, not invented, so the two cannot drift.
export const ADMIN_ACTION_LOG_DEFAULT_PAGE_SIZE = ADMIN_USERS_DEFAULT_PAGE_SIZE;
export const ADMIN_ACTION_LOG_MAX_PAGE_SIZE = ADMIN_USERS_MAX_PAGE_SIZE;

// The role that reads EVERY row, plus (TRN-4A follow-up, founder-decided) the `admin` role, which ranks next to it (see
// hasSuperadminRank in admin/guards/admin-role-access.ts). Any other admin role (editor, moderator, or any value this code does not know)
// reads only the rows where they are the acting admin. Compared against the token's role, so an unknown value is
// scoped, never widened.
export const ADMIN_ACTION_LOG_READ_ALL_ROLE = 'superadmin';

// The values the `action` filter accepts: every action string the codebase can write.
export const ADMIN_ACTION_LOG_ACTION_VALUES: readonly string[] = Object.values(ADMIN_ACTION_LOG_ACTIONS);

// Actions that are child-safety rows WHATEVER their target: returned only to a child-safety-vetted admin and absent
// for any other reader (including the reader's own rows). Guardian-notice and date-of-birth actions are named in the
// founder's rule; the incorrect-details resolution is added because it acts on a guardian's report about a minor.
export const ADMIN_ACTION_LOG_CHILD_SAFETY_ACTIONS: readonly string[] = [
  ADMIN_ACTION_LOG_ACTIONS.USER_GUARDIAN_NOTICES_WITHHELD,
  ADMIN_ACTION_LOG_ACTIONS.USER_GUARDIAN_NOTICES_CLEARED,
  ADMIN_ACTION_LOG_ACTIONS.USER_GUARDIAN_NOTICES_REVIEWED,
  ADMIN_ACTION_LOG_ACTIONS.USER_DOB_VIEWED,
  ADMIN_ACTION_LOG_ACTIONS.USER_DOB_CORRECTED,
  ADMIN_ACTION_LOG_ACTIONS.USER_DOB_CORRECTION_REQUESTED,
  ADMIN_ACTION_LOG_ACTIONS.USER_DOB_CORRECTION_DECLINED,
  ADMIN_ACTION_LOG_ACTIONS.GUARDIAN_INCORRECT_DETAILS_RESOLVED,
  // B-206: suspected-illegal-imagery set-aside and its filing record concern a child's image whatever its uploader's age.
  ADMIN_ACTION_LOG_ACTIONS.MEDIA_SUSPECTED_ILLEGAL_SET_ASIDE,
  ADMIN_ACTION_LOG_ACTIONS.MEDIA_SUSPECTED_ILLEGAL_FILED,
  ADMIN_ACTION_LOG_ACTIONS.MEDIA_SUSPECTED_ILLEGAL_NOT_FILED,
  // The read rows: opening suspected-illegal evidence, a link to a minor's media, and opening a guardian's details.
  // Whatever their target.
  ADMIN_ACTION_LOG_ACTIONS.MEDIA_SUSPECTED_ILLEGAL_EVIDENCE_VIEWED,
  ADMIN_ACTION_LOG_ACTIONS.MEDIA_MINOR_VIEWED,
  ADMIN_ACTION_LOG_ACTIONS.GUARDIAN_DETAILS_VIEWED,
  // TRN-3D1: age-proof review is child-safety work (a person's date of birth and identity document, very often a
  // minor's). Every audit action AdminTournamentAgeProofsService writes is listed; a spec fails if one is added to
  // that service and not here. USER_DOB_VIEWED, which opening a review also writes, is already in the list above.
  ADMIN_ACTION_LOG_ACTIONS.TOURNAMENT_AGE_PROOF_VIEWED,
  ADMIN_ACTION_LOG_ACTIONS.TOURNAMENT_AGE_PROOF_FILE_VIEWED,
  ADMIN_ACTION_LOG_ACTIONS.TOURNAMENT_AGE_PROOF_APPROVED,
  ADMIN_ACTION_LOG_ACTIONS.TOURNAMENT_AGE_PROOF_REJECTED,
  // The fifth TRN-3A action (docs/trn-3a-report.md). Written by AdminTournamentPlayersService, not by the age-proof
  // service: switching player names on shows minors' public usernames on a tournament page. Listed here because the
  // founder's TRN-3D1 brief counts it with the age-proof actions. Notes carry only enabled=true|false.
  ADMIN_ACTION_LOG_ACTIONS.TOURNAMENT_PLAYER_NAMES_SET,
];

export const ADMIN_ACTION_LOG_ACTION_INVALID_CODE = 'admin_action_log_action_invalid';
export const ADMIN_ACTION_LOG_DATE_INVALID_CODE = 'admin_action_log_date_invalid';
export const ADMIN_ACTION_LOG_RANGE_INVALID_CODE = 'admin_action_log_range_invalid';
export const ADMIN_ACTION_LOG_ADMIN_ID_INVALID_CODE = 'admin_action_log_admin_id_invalid';
export const ADMIN_ACTION_LOG_ADMIN_FILTER_NOT_ALLOWED_CODE = 'admin_action_log_admin_filter_not_allowed';
export const ADMIN_ACTION_LOG_LIMIT_INVALID_CODE = 'admin_action_log_limit_invalid';
export const ADMIN_ACTION_LOG_CURSOR_INVALID_CODE = 'admin_action_log_cursor_invalid';
