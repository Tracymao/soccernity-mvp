// Audit log client -- services/api `GET /admin/action-log` (backend/admin-action-log-read, PR #607; Decision Log #464,
// option B). EVERY admin role may call it. What comes back is decided entirely on the server: a superadmin reads
// every row, any other admin only the rows of their own actions, and rows about a minor or a guardian notice only
// reach a child-safety-vetted admin (left out of the query, so a page has no gap and nothing hints they exist).
// The client enforces no rule of its own.
//
// Shapes mirror admin-action-log-read.service.ts (dates are ISO strings over HTTP). Notes are returned exactly as
// stored.
import { adminFetch } from "./adminClient";

export interface ActionLogItem {
  id: string;
  createdAt: string;
  actor: { id: string; displayName: string };
  action: string;
  targetType: string;
  targetId: string;
  notes: string | null;
}

export interface ActionLogPage {
  items: ActionLogItem[];
  nextCursor: string | null;
}

export interface ActionLogQuery {
  cursor?: string;
  limit?: number;
  /** One of ACTION_KINDS. */
  action?: string;
  /** YYYY-MM-DD, inclusive. */
  from?: string;
  /** YYYY-MM-DD, inclusive (the server covers that whole UTC day). */
  to?: string;
  /** Superadmin only: another admin's id. For any other role the server answers 400 admin_action_log_admin_filter_not_allowed. */
  adminId?: string;
}

// GET /admin/action-log -- newest first, keyset cursor.
export function listActionLog(query: ActionLogQuery = {}): Promise<ActionLogPage> {
  const params = new URLSearchParams();
  if (query.cursor) params.set("cursor", query.cursor);
  if (query.limit) params.set("limit", String(query.limit));
  if (query.action) params.set("action", query.action);
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.adminId) params.set("adminId", query.adminId);
  const qs = params.toString();
  return adminFetch<ActionLogPage>(`/admin/action-log${qs ? `?${qs}` : ""}`);
}

// The server's stable 400 codes (admin-action-log-read.constants.ts), read from the body, never the message.
export const ACTION_LOG_DATE_INVALID_CODE = "admin_action_log_date_invalid";
export const ACTION_LOG_RANGE_INVALID_CODE = "admin_action_log_range_invalid";

/** The `code` the server put on a 400 body, if any. */
export function actionLogErrorCode(body: unknown): string | null {
  if (body && typeof body === "object" && "code" in body) {
    const code = (body as { code?: unknown }).code;
    return typeof code === "string" ? code : null;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// The action kinds the Action filter offers. There is no endpoint that lists them, so this is a copy of
// services/api ADMIN_ACTION_LOG_ACTIONS (the same per-side copy every api/*.ts file in this app keeps). An
// unknown action coming back from the server is shown as its raw key. The labels are this app's wording (Figma
// "Audit log" frames use "Report actioned", "Two-factor reset", ...).
// ---------------------------------------------------------------------------------------------------------------

export const ACTION_KINDS: { value: string; label: string }[] = [
  { value: "platform_setting.points_caps_updated", label: "Daily point caps changed" },
  { value: "report.actioned", label: "Report actioned" },
  { value: "report.appeal_decided", label: "Appeal decided" },
  { value: "report.appeal_recorded", label: "Appeal recorded" },
  { value: "report.escalated", label: "Report escalated" },
  { value: "admin_user.child_safety_vetting_updated", label: "Child-safety vetting changed" },
  { value: "user.status_updated", label: "User status changed" },
  { value: "guardian.incorrect_details_resolved", label: "Incorrect-details report resolved" },
  { value: "user.dob_viewed", label: "Date of birth viewed" },
  { value: "user.dob_corrected", label: "Date of birth corrected" },
  { value: "user.dob_correction_requested", label: "Date of birth correction requested" },
  { value: "user.dob_correction_declined", label: "Date of birth correction declined" },
  { value: "user.username_revoked", label: "Username revoked" },
  { value: "user.username_review_decided", label: "Username review decided" },
  { value: "user.guardian_notices_withheld", label: "Guardian notices withheld" },
  { value: "user.guardian_notices_cleared", label: "Guardian notices restored" },
  { value: "user.guardian_notices_reviewed", label: "Guardian notices reviewed" },
  { value: "account_hold.bad_faith_placed", label: "Bad-faith hold placed" },
  { value: "account_hold.legal_hold_placed", label: "Legal hold placed" },
  { value: "account_hold.lifted", label: "Hold lifted" },
  { value: "contact_enquiry.handled", label: "Enquiry marked handled" },
  { value: "contact_enquiry.reopened", label: "Enquiry reopened" },
  { value: "contact_enquiry.escalated", label: "Enquiry escalated" },
  { value: "admin_user.role_changed", label: "Staff role changed" },
  { value: "admin_user.created", label: "Staff account created" },
  { value: "admin_user.status_updated", label: "Staff account status changed" },
  { value: "admin_user.two_factor_reset", label: "Two-factor reset" },
  { value: "admin_user.staff_removed", label: "Staff account removed" },
  { value: "admin.staff_password_reset_requested", label: "Staff password reset link sent" },
  { value: "admin.staff_password_reset_completed", label: "Staff password reset completed" },
  { value: "admin.superadmin_password_reset_command", label: "Superadmin password reset (server command)" },
  { value: "user_invitations.sent", label: "Invitations sent" },
  { value: "user_invitation.cancelled", label: "Invitation cancelled" },
  { value: "contest_cycle.created", label: "Contest created" },
  { value: "contest_cycle.updated", label: "Contest edited" },
  { value: "competition.created", label: "Competition created" },
  { value: "competition.updated", label: "Competition edited" },
  { value: "competition.closing_extended", label: "Competition closing date extended" },
  { value: "competition.fixtures_attached", label: "Competition fixtures attached" },
  { value: "competition.fixture_detached", label: "Competition fixture detached" },
  { value: "competition.opened", label: "Competition opened" },
  { value: "competition.closed", label: "Competition closed" },
  { value: "competition.cancelled", label: "Competition cancelled" },
  { value: "competition.scores_set", label: "Competition scores entered" },
  { value: "competition.marked_ready", label: "Competition results marked ready" },
  { value: "competition.published", label: "Competition results published" },
  { value: "media.approved", label: "Media approved" },
  { value: "media.rejected", label: "Media rejected" },
  { value: "media.suspected_illegal_set_aside", label: "File set aside as suspected illegal" },
  { value: "media.suspected_illegal_filed", label: "Suspected illegal file: filing recorded" },
  { value: "media.suspected_illegal_not_filed", label: "Suspected illegal file: not filed" },
  { value: "media.suspected_illegal_evidence_viewed", label: "Suspected illegal evidence opened" },
  { value: "media.minor_media_viewed", label: "Child's picture or video opened" },
  { value: "guardian.details_viewed", label: "Guardian details opened" },
  { value: "admin.search_performed", label: "Search performed" },
  { value: "banter_room.reactivated", label: "Bants room reactivated" },
  { value: "talents.week_source_set", label: "Talents week source changed" },
  { value: "talents.clip_added", label: "Talents clip added" },
  { value: "talents.clip_edited", label: "Talents clip edited" },
  { value: "talents.clip_moved", label: "Talents clip moved" },
  { value: "talents.clip_removed", label: "Talents clip removed" },
  { value: "talents.clip_pulled", label: "Talents clip pulled" },
  { value: "talents.week_published", label: "Talents week published" },
  { value: "talents.week_ended", label: "Talents week ended" },
  { value: "talents.week_discarded", label: "Talents draft discarded" },
  { value: "talents.permission_asked", label: "Talents entrants asked" },
  { value: "tournament.created", label: "Tournament created" },
  { value: "tournament.updated", label: "Tournament edited" },
  { value: "tournament.areas_added", label: "Tournament areas added" },
  { value: "tournament.area_updated", label: "Tournament area edited" },
  { value: "tournament.area_deleted", label: "Tournament area deleted" },
  { value: "tournament.stage_added", label: "Tournament stage added" },
  { value: "tournament.stage_updated", label: "Tournament stage edited" },
  { value: "tournament.stage_deleted", label: "Tournament stage deleted" },
  { value: "tournament.opened", label: "Tournament opened" },
  { value: "tournament.started", label: "Tournament started" },
  { value: "tournament.finished", label: "Tournament finished" },
  { value: "tournament.registration_closed", label: "Tournament registration closed" },
  { value: "tournament.registration_reopened", label: "Tournament registration reopened" },
  { value: "tournament.cancelled", label: "Tournament cancelled" },
  { value: "tournament.entry_approved", label: "Tournament entry approved" },
  { value: "tournament.entry_rejected", label: "Tournament entry rejected" },
  { value: "tournament.age_proof_viewed", label: "Tournament age proof opened" },
  { value: "tournament.age_proof_file_viewed", label: "Tournament age proof document viewed" },
  { value: "tournament.age_proof_approved", label: "Tournament age proof approved" },
  { value: "tournament.age_proof_rejected", label: "Tournament age proof rejected" },
  { value: "tournament.player_names_set", label: "Tournament player names switched" },
  { value: "tournament.match_created", label: "Tournament match created" },
  { value: "tournament.match_updated", label: "Tournament match edited" },
  { value: "tournament.match_postponed", label: "Tournament match postponed" },
  { value: "tournament.match_cancelled", label: "Tournament match cancelled" },
  { value: "tournament.match_result_entered", label: "Tournament match result entered" },
  { value: "tournament.match_result_corrected", label: "Tournament match result corrected" },
  { value: "tournament.match_confirmed", label: "Tournament match result confirmed" },
  { value: "tournament.match_dispute_resolved", label: "Tournament match dispute resolved" },
  { value: "tournament.match_published", label: "Tournament match published" },
  { value: "tournament.match_reopened", label: "Tournament match reopened" },
  { value: "tournament.match_team_sheet_set", label: "Tournament match team sheet set" },
  { value: "tournament.match_contact_revealed", label: "Tournament player emergency contact shown" },
  { value: "tournament.match_contact_refused", label: "Tournament player emergency contact not shown" },
  { value: "tournament.fixtures_generated", label: "Tournament fixtures generated" },
  { value: "tournament.fixtures_scheduled", label: "Tournament fixtures scheduled" },
  { value: "tournament.standings_order_set", label: "Tournament standings order set" },
  { value: "tournament.progression_applied", label: "Tournament progression applied" },
  { value: "club.created", label: "Club created" },
  { value: "club.updated", label: "Club updated" },
  { value: "club.disabled", label: "Club disabled" },
  { value: "club.enabled", label: "Club enabled" },
  { value: "grassroots_team.deleted", label: "Team deleted" },
];

// The actions the server never returns to an admin who is not child-safety vetted (guardian notices, date of
// birth, incorrect-details resolution, and since TRN-3D1 the five age-proof actions). Used ONLY to leave them out of
// the Action dropdown for such an admin, so the list does not offer a kind that can never have rows. It filters
// nothing the server returns: an unvetted admin's log simply has no such rows, and nothing here assumes they are there
// (a row, a label or a filter for one is optional, and the empty state does not mention them).
export const CHILD_SAFETY_ACTION_KINDS: readonly string[] = [
  "media.suspected_illegal_set_aside",
  "media.suspected_illegal_filed",
  "media.suspected_illegal_not_filed",
  "user.guardian_notices_withheld",
  "user.guardian_notices_cleared",
  "user.guardian_notices_reviewed",
  "user.dob_viewed",
  "user.dob_corrected",
  "user.dob_correction_requested",
  "user.dob_correction_declined",
  "guardian.incorrect_details_resolved",
  // TRN-3D1: age-proof review is child-safety work; these rows are hidden from an admin who is not vetted.
  "tournament.age_proof_viewed",
  "tournament.age_proof_file_viewed",
  "tournament.age_proof_approved",
  "tournament.age_proof_rejected",
  "tournament.player_names_set",
  // The read rows: opening suspected-illegal evidence, a child's media, a guardian's details.
  "media.suspected_illegal_evidence_viewed",
  "media.minor_media_viewed",
  "guardian.details_viewed",
];

export function actionLabel(action: string): string {
  return ACTION_KINDS.find((kind) => kind.value === action)?.label ?? action;
}

export const TARGET_TYPE_LABELS: Record<string, string> = {
  user_invitation: "Invitation",
  user_invitation_batch: "Invitations",
  report: "Report",
  admin_user: "Staff",
  user: "User",
  contest_cycle: "Contest",
  platform_setting: "Setting",
  competition: "Competition",
  post_media: "Media",
  profile_image: "Profile picture",
  contact_enquiry: "Contact enquiry",
  search: "Search",
  banter_room: "Bants room",
  talent_week: "Talents week",
  // TRN-3D3: the tournament actions' targets. Without these a row said the raw key ("tournament_player"). The age-proof
  // actions' target is the registration (the player's row), not a person, so the label says so.
  tournament: "Tournament",
  tournament_player: "Tournament player",
  // TRN-4D: the match actions' target (TRN-4A). Without it a row said the raw key.
  tournament_match: "Tournament match",
  club: "Club",
  grassroots_team: "Team",
};

export function targetTypeLabel(targetType: string): string {
  return TARGET_TYPE_LABELS[targetType] ?? targetType;
}

// A profile-picture decision (B-037) is stored as media.approved / media.rejected on target type "profile_image"
// with the PERSON's user id as the target and the kind in the notes: "avatar" or "cover" when approved,
// "avatar: <reason>" or "cover: <reason>" when rejected. These helpers only make that readable; they hide no row
// (the server decides which rows an admin gets).
export interface ProfileImageRowText {
  /** "Profile picture" or "Cover photo". */
  typeLabel: string;
  /** "Profile picture approved" / "Cover photo rejected". */
  actionText: string;
  /** The rejection reason, or null when there is none (an approval). */
  reason: string | null;
}

export function profileImageRowText(item: Pick<ActionLogItem, "action" | "notes">): ProfileImageRowText {
  const notes = item.notes ?? "";
  const kind = notes.startsWith("cover") ? "cover" : "avatar";
  const typeLabel = kind === "cover" ? "Cover photo" : "Profile picture";
  const colon = notes.indexOf(":");
  const reason = colon >= 0 && notes.slice(colon + 1).trim() ? notes.slice(colon + 1).trim() : null;
  const verb = item.action === "media.rejected" ? "rejected" : item.action === "media.approved" ? "approved" : null;
  return { typeLabel, actionText: verb ? `${typeLabel} ${verb}` : actionLabel(item.action), reason };
}

// A refused emergency-contact reveal says why, in the Action column and at the start of the Notes. Its stored notes are
// "player=<id> refused=<code> reason=<typed>"; the code stays in the stored row and is never printed. It is read from the
// start of the note only, so nothing typed as the reason can change the wording.
const CONTACT_REFUSED_NOTES = /^player=(\S*) refused=([a-z_]+) reason=([\s\S]*)$/;
const CONTACT_REFUSED_WHY: Record<string, string> = {
  tournament_match_player_not_found: "player not on the team sheet",
  tournament_match_player_not_cleared: "player not cleared",
  tournament_match_not_found: "match not found or cancelled",
  tournament_not_found: "tournament not found",
  tournament_matches_closed: "tournament not open or running",
  tournament_match_contact_not_held: "no contact held",
};

export function rowActionText(item: Pick<ActionLogItem, "action" | "notes">): string {
  if (item.action !== "tournament.match_contact_refused") return actionLabel(item.action);
  const why = CONTACT_REFUSED_WHY[CONTACT_REFUSED_NOTES.exec(item.notes ?? "")?.[2] ?? ""];
  return why ? `Emergency contact not shown (${why})` : "Emergency contact not shown";
}

// "Player not on the team sheet. Player: <id>. Reason given: <typed>". A code with no phrase here, or a note in another
// shape, still prints no code.
function refusedContactNotes(notes: string): string {
  const match = CONTACT_REFUSED_NOTES.exec(notes);
  if (!match) return "Emergency contact not shown.";
  const [, playerId, code, typed] = match;
  const why = CONTACT_REFUSED_WHY[code];
  const lead = why ? `${why[0].toUpperCase()}${why.slice(1)}.` : "Emergency contact not shown.";
  const player = playerId ? ` Player: ${playerId}.` : "";
  return `${lead}${player} Reason given: ${typed}`;
}

// A shown emergency contact is stored as "player=<id> reason=<typed>" and read out the way the refused row reads. The
// note never holds the contact itself. A note in another shape is shown as stored.
const CONTACT_SHOWN_NOTES = /^player=(\S+) reason=([\s\S]*)$/;

function shownContactNotes(notes: string): string {
  const match = CONTACT_SHOWN_NOTES.exec(notes);
  if (!match) return notes;
  const [, playerId, typed] = match;
  return `Player: ${playerId}. Reason given: ${typed}`;
}

// A dismissal or a content removal with a reason stores "dismissed; reason=<free text>" or
// "content_removed; reason=<free text>"; without one, just the key. Every other decision stores its own key
// ("warning_issued", "upheld"). They are all read out as sentences.
const ACTION_REASON_NOTES = /^(dismissed|content_removed); reason=([\s\S]*)$/;
const ACTION_REASON_LEADS: Record<string, string> = { dismissed: "Dismissed.", content_removed: "Content removed." };
const REPORT_ACTION_NOTES: Record<string, string> = {
  dismissed: "Dismissed.",
  content_removed: "Content removed.",
  warning_issued: "Warning issued.",
  user_suspended: "Account suspended.",
  room_deactivated: "Room deactivated.",
};
const APPEAL_DECISION_NOTES: Record<string, string> = {
  upheld: "Appeal upheld.",
  overturned: "Appeal overturned.",
};
// report.escalated: "escalatedToAuthority=<true|false>: <free text>".
const ESCALATION_NOTES = /^escalatedToAuthority=(true|false): ([\s\S]*)$/;

// Only a note that IS one of the keys is replaced: "constructor" and the like are not keys of the maps above.
function phraseFor(map: Record<string, string>, notes: string): string {
  return Object.prototype.hasOwnProperty.call(map, notes) ? map[notes] : notes;
}

// B-308 (Decision Log #502 (b)): some kinds of row store their notes as a machine string. These helpers only make
// that readable; they add nothing the note does not already say, and a note that does not parse is shown as stored.
//  * user.username_review_decided: "decision=<reinstate|decline>; username=<handle>; reason=<free text>".
//  * report.appeal_recorded: "pending".
//  * report.actioned, report.appeal_decided, report.escalated, tournament.match_contact_revealed and
//    tournament.match_contact_refused: see above.
// The reason is the admin's own free text and may contain "; " or "=", so it is everything after "reason=".
const USERNAME_REVIEW_NOTES = /^decision=(reinstate|decline); username=([^;]*); reason=([\s\S]*)$/;

export function readableNotes(item: Pick<ActionLogItem, "action" | "notes">): string | null {
  const notes = item.notes;
  if (notes === null || notes === undefined) return null;
  if (item.action === "user.username_review_decided") {
    const match = USERNAME_REVIEW_NOTES.exec(notes);
    if (!match) return notes;
    const [, decision, username, reason] = match;
    const lead =
      decision === "reinstate"
        ? `Reinstated the username “${username}”.`
        : `Declined the request to restore the username “${username}”.`;
    const why = reason.trim();
    return why ? `${lead} Reason: ${why}` : lead;
  }
  if (item.action === "report.appeal_recorded" && notes === "pending") return "Appeal recorded, decision pending";
  if (item.action === "report.actioned") {
    const [, key, why] = ACTION_REASON_NOTES.exec(notes) ?? [];
    if (why) return `${ACTION_REASON_LEADS[key]} Reason: ${why}`;
    return phraseFor(REPORT_ACTION_NOTES, notes);
  }
  if (item.action === "report.appeal_decided") return phraseFor(APPEAL_DECISION_NOTES, notes);
  if (item.action === "report.escalated") {
    const match = ESCALATION_NOTES.exec(notes);
    if (!match) return notes;
    const lead = match[1] === "true" ? "An external authority was contacted." : "Not yet reported to an external authority.";
    return `${lead} Notes: ${match[2]}`;
  }
  if (item.action === "tournament.match_contact_revealed") return shownContactNotes(notes);
  if (item.action === "tournament.match_contact_refused") return refusedContactNotes(notes);
  return notes;
}

// Where a row's TARGET opens: the existing detail screen for it. A search row has no target to open, and an
// unknown target type is plain text.
export function targetPath(targetType: string, targetId: string): string | null {
  switch (targetType) {
    case "report":
      return `/moderation/reports/${targetId}`;
    case "admin_user":
      return `/settings/roles/edit/${targetId}`;
    case "contact_enquiry":
      return `/moderation/contact-enquiries/${targetId}`;
    case "post_media":
      return `/moderation/media/${targetId}`;
    case "user":
      return `/users/${targetId}`;
    case "profile_image":
      // B-037: a profile-picture decision is about a person; its targetId is their user id.
      return `/users/${targetId}`;
    case "contest_cycle":
      return `/contest/cycles/${targetId}`;
    default:
      return null;
  }
}
