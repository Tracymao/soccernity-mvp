// feat/admin-action-log — plain, dot-namespaced action strings written by
// AdminActionLogService.record(). AdminActionLog.action is a plain
// Postgres String, not a Prisma/Postgres enum (same extensibility choice
// as Report.status/.actionTaken/.appealStatus — see
// moderation.constants.ts's own header comment), so there is no
// schema-level allow-list to enforce here. Grouped in one place, not
// inlined at each call site, so the full set of admin/moderator actions
// this codebase logs is visible without hunting through every module that
// writes one.
export const ADMIN_ACTION_LOG_ACTIONS = {
  // PUT /admin/settings/points-caps (CH-H53, Decision Log #862). targetType 'platform_setting', targetId
  // 'points_daily_caps'. Notes carry the old and new values (whole points per day), never anything about a person.
  PLATFORM_POINTS_CAPS_UPDATED: 'platform_setting.points_caps_updated',
  REPORT_ACTIONED: 'report.actioned',
  REPORT_APPEAL_DECIDED: 'report.appeal_decided',
  // POST /admin/moderation/reports/:id/appeal (backend/b292-staff-recorded-appeal, B-292). An admin recorded an
  // appeal on the reported person's behalf. targetType 'report'; the recording admin is adminId; notes carry the
  // appeal status only ('pending'), never the reason text.
  REPORT_APPEAL_RECORDED: 'report.appeal_recorded',
  REPORT_ESCALATED: 'report.escalated',
  ADMIN_CHILD_SAFETY_VETTING_UPDATED: 'admin_user.child_safety_vetting_updated',
  USER_STATUS_UPDATED: 'user.status_updated',
  // POST /admin/users/:id/incorrect-details-report/resolve (B-029, Decision
  // Log #372) -- support cleared a guardian's "report incorrect details"
  // flag, releasing the hold on approval. targetType 'user' (the minor).
  GUARDIAN_INCORRECT_DETAILS_RESOLVED: 'guardian.incorrect_details_resolved',
  // GET /admin/users/:id (B-109, Decision Log #398 D4) -- an admin's response
  // contained the user's DECRYPTED date of birth. One row per such response,
  // repeat reads included. targetType 'user'. No notes: the row records THAT
  // it was read, never what was read.
  USER_DOB_VIEWED: 'user.dob_viewed',
  // POST /admin/users/:id/dob-correction (B-103, Decision Log #390) -- support
  // corrected a user's date of birth. Notes carry the reason, old and new age
  // tier and what happened to the guardian request; never a DOB value.
  USER_DOB_CORRECTED: 'user.dob_corrected',
  // POST /admin/users/:id/dob-correction when the correction moves the account across an age line: the request waiting
  // for a second approver is recorded (requested), or the approver or the requester turns it down (declined). The
  // approval itself is the USER_DOB_CORRECTED row above (adminId = the approver; the notes name the requester). targetType
  // 'user'. Notes carry the age bands, the request id and the reason; never a date of birth.
  USER_DOB_CORRECTION_REQUESTED: 'user.dob_correction_requested',
  USER_DOB_CORRECTION_DECLINED: 'user.dob_correction_declined',
  // POST /admin/users/:id/username-revoke (B-033, Decision Log #398 D3) -- an
  // admin removed a user's username. Written in the SAME transaction as the
  // change. targetType 'user'. Notes carry the revoked handle, the 30-day hold
  // end and the REASON.
  USER_USERNAME_REVOKED: 'user.username_revoked',
  // POST /admin/username-reviews/:id/decide (backend/b139-username-review, B-139 part (c), Decision Log #467) -- a
  // different admin decided a revoked user's request for a review: reinstate or decline. Written in the SAME
  // transaction as the decision. targetType 'user' (the revoked user), so a row about a MINOR is absent for an
  // admin who is not child-safety vetted (the reader's existing rule). Notes carry the decision, the handle and
  // the REASON (internal: never sent to the user or the guardian).
  USER_USERNAME_REVIEW_DECIDED: 'user.username_review_decided',
  // /admin/users/:id/guardian-notices/{withhold,clear,review} (backend/b280-withhold-guardian-notices, B-280, Decision
  // Log #458). targetType 'user' (the minor). Written in the SAME transaction as the change. Notes carry the REASON
  // (withhold, clear) or the NOTE (review), never anything about the guardian. Only child-safety-vetted admins read
  // them (no endpoint lists this log at all today; see modules/admin-users/README.md).
  USER_GUARDIAN_NOTICES_WITHHELD: 'user.guardian_notices_withheld',
  USER_GUARDIAN_NOTICES_CLEARED: 'user.guardian_notices_cleared',
  USER_GUARDIAN_NOTICES_REVIEWED: 'user.guardian_notices_reviewed',
  // HoldService (backend/w6-hold-rule-extension, B-044, Decision Log #376 / #398 D1 / #403 item 8). targetType
  // 'user' (the HELD account); one row per hold, written in the SAME transaction as the AccountHold change. Notes
  // carry the hold id, the report id and the REASON. The held user is never told.
  ACCOUNT_HOLD_BAD_FAITH_PLACED: 'account_hold.bad_faith_placed',
  ACCOUNT_HOLD_LEGAL_PLACED: 'account_hold.legal_hold_placed',
  ACCOUNT_HOLD_LIFTED: 'account_hold.lifted',
  // /admin/contact-enquiries (backend/w7-contact-enquiry-admin-escalate, B-046 part B, Decision Log #444 / #445).
  // targetType 'contact_enquiry'. Handled / reopened are written when the status actually changes; escalated is
  // written in the SAME transaction as the Report it creates, and its notes carry the report id, the severity,
  // the minor flag and the admin's REASON (never the enquirer's text).
  CONTACT_ENQUIRY_HANDLED: 'contact_enquiry.handled',
  CONTACT_ENQUIRY_REOPENED: 'contact_enquiry.reopened',
  CONTACT_ENQUIRY_ESCALATED: 'contact_enquiry.escalated',
  // Reserved, NOT yet wired to a real call site — no AdminUser
  // role-change endpoint exists anywhere in this codebase yet
  // (grep-confirmed; no branch/PR for one either, at the time this
  // constant was added). Kept here so whoever builds that endpoint has a
  // name to slot straight into AdminActionLogService.record() rather than
  // inventing an ad-hoc string at that point.
  ADMIN_ROLE_CHANGED: 'admin_user.role_changed',
  // POST /admin/staff (Decision Log #191) � a superadmin provisioned a
  // new AdminUser. Detail records role only, never the password.
  ADMIN_USER_CREATED: 'admin_user.created',
  // PATCH /admin/staff/:id/status (feat/admin-staff-status, Decision Log
  // #193) � a superadmin set the TARGET AdminUser's accountStatus
  // (active/deactivated). Mirrors USER_STATUS_UPDATED's naming for the
  // User-side equivalent.
  ADMIN_ACCOUNT_STATUS_UPDATED: 'admin_user.status_updated',
  // POST /admin/staff/:id/two-factor/reset (backend/b086-two-factor, B-270, Decision Log #446) -- a superadmin cleared
  // ANOTHER admin's authenticator-app two-factor (secret and backup codes) and ended their sessions. Written in the SAME
  // transaction as the reset. targetType 'admin_user'. Notes carry no secret, code or hash.
  ADMIN_TWO_FACTOR_RESET: 'admin_user.two_factor_reset',
  // DELETE /admin/staff/:id (sprint-6/admin-remove-staff-account, Decision Log #864) -- a superadmin removed ANOTHER staff
  // account (anonymised, history kept). Written in the SAME transaction as the removal. targetType 'admin_user'; notes are
  // 'staff_removed' only: no name, email or other personal data of the target.
  ADMIN_STAFF_REMOVED: 'admin_user.staff_removed',
  // TRN-4O1 (staff password recovery). POST /admin/staff/:id/password-reset: a superadmin sent a staff member a one-time "set a
  // new password" link. adminId is the sender, targetType 'admin_user', targetId the staff member. NO notes: never the email
  // address, the link or the token. Written only once the email was accepted for sending.
  ADMIN_STAFF_PASSWORD_RESET_REQUESTED: 'admin.staff_password_reset_requested',
  // POST /admin/auth/reset-password: the staff member used the link and set a new password. The staff member is both adminId
  // (the person who acted) and targetId. NO notes: never the token or the password.
  ADMIN_STAFF_PASSWORD_RESET_COMPLETED: 'admin.staff_password_reset_completed',
  // TRN-4P. The server-side command `send-superadmin-password-reset` issued the one-time "set a new password" link to the ONLY
  // way back in for a superadmin who lost their password (docs/superadmin-password-recovery.md). The action log needs an admin id
  // (a real foreign key), and a command run by an operator has no signed-in admin, so adminId and targetId are both the superadmin
  // whose link it was (as with the COMPLETED row above). notes is 'server_command' (emailed) or 'server_command_print_link'
  // (printed to the operator's terminal): never the email address, the link or the token. Written only once the link exists.
  ADMIN_SUPERADMIN_PASSWORD_RESET_COMMAND: 'admin.superadmin_password_reset_command',
  // sprint-6/user-invitations (Decision Log #865). POST /admin/user-invitations: one entry per BATCH (targetType 'user_invitation_batch',
  // targetId the batch id; notes carry the count and attested=true, never an address). Cancel: one entry per invitation.
  USER_INVITATIONS_SENT: 'user_invitations.sent',
  USER_INVITATION_CANCELLED: 'user_invitation.cancelled',
  // POST /admin/contest/cycles (backend/w7-contest, B-091) -- an admin created a month's Contest.
  // targetType 'contest_cycle'. Notes carry the month and the title, never the minimum tally.
  CONTEST_CYCLE_CREATED: 'contest_cycle.created',
  // PATCH /admin/contest/cycles/:id -- an admin edited a Contest within the locking rules. Notes list
  // the field NAMES that changed (the minimum tally and points are recorded as changed, not by value).
  CONTEST_CYCLE_UPDATED: 'contest_cycle.updated',
  // R115 (B-100): every admin write on a competition. targetId is the Competition id.
  COMPETITION_CREATED: 'competition.created',
  COMPETITION_UPDATED: 'competition.updated',
  COMPETITION_CLOSING_EXTENDED: 'competition.closing_extended',
  COMPETITION_FIXTURES_ATTACHED: 'competition.fixtures_attached',
  COMPETITION_FIXTURE_DETACHED: 'competition.fixture_detached',
  COMPETITION_OPENED: 'competition.opened',
  COMPETITION_CLOSED: 'competition.closed',
  COMPETITION_CANCELLED: 'competition.cancelled',
  // R117: the scheduler writes none of these; only an admin's own call does.
  COMPETITION_SCORES_SET: 'competition.scores_set',
  COMPETITION_MARKED_READY: 'competition.marked_ready',
  COMPETITION_PUBLISHED: 'competition.published',
  // POST /admin/media-review/:id/approve and /reject (backend/w15-media-review-queue, B-037). targetType
  // 'post_media', or 'profile_image' for an avatar / cover (B-037). Approving an approved-but-reported item (keeping
  // it) is logged as MEDIA_APPROVED with a note. The reject note carries the reason the uploader reads.
  MEDIA_APPROVED: 'media.approved',
  MEDIA_REJECTED: 'media.rejected',
  // backend/suspected-illegal-imagery-path (B-206, founder decision 2026-11-15). targetType 'post_media', targetId the
  // media id. A child-safety-vetted admin set a file aside as suspected illegal imagery (written in the SAME
  // transaction as the rejection and the record), then recorded that it WAS or WAS NOT filed with a receiving body.
  // Notes never carry the free-text reason, the reference number or any content: only ids, the body key and (for not
  // filed) that a reason was recorded. Child-safety rows: only a vetted admin reads them (the audit-log reader).
  MEDIA_SUSPECTED_ILLEGAL_SET_ASIDE: 'media.suspected_illegal_set_aside',
  MEDIA_SUSPECTED_ILLEGAL_FILED: 'media.suspected_illegal_filed',
  MEDIA_SUSPECTED_ILLEGAL_NOT_FILED: 'media.suspected_illegal_not_filed',
  // READ rows (no reason text, no content, no notes): a staff member opened suspected-illegal evidence or was issued a signed
  // link to it (one row per link issued, whichever screen asked), or was issued a signed link to a MINOR's picture or video, or
  // opened a guardian's details. targetType 'post_media' (targetId the media id), 'profile_image' (targetId the person's user id)
  // or, for the guardian, 'user' (the minor). All three are child-safety rows: only a vetted admin reads them in the audit reader.
  MEDIA_SUSPECTED_ILLEGAL_EVIDENCE_VIEWED: 'media.suspected_illegal_evidence_viewed',
  MEDIA_MINOR_VIEWED: 'media.minor_media_viewed',
  GUARDIAN_DETAILS_VIEWED: 'guardian.details_viewed',
  // GET /admin/search (backend/b114-admin-search, B-114, Decision Log #463) -- written ONLY for a search whose text
  // contains an '@' (a possible email address). targetType 'search', targetId the KIND of search ('email'); notes
  // are 'kind=email results=<n>'. The text typed is personal data and is NEVER recorded.
  ADMIN_SEARCH_PERFORMED: 'admin.search_performed',
  // POST /admin/banter-rooms/:id/reactivate (backend/room-staff-reactivation, Decision Log #515) -- staff set a Bants
  // room back to active that STAFF had deactivated (room_deactivated on a report). targetType 'banter_room', targetId
  // the room; notes carry the report that deactivated it and the optional note. The room's creator is never told.
  BANTER_ROOM_REACTIVATED: 'banter_room.reactivated',
  // Talents weekly slate (Decision Log #649). targetType 'talent_week'; targetId is the week's first day.
  TALENTS_WEEK_SOURCE_SET: 'talents.week_source_set',
  TALENTS_CLIP_ADDED: 'talents.clip_added',
  TALENTS_CLIP_EDITED: 'talents.clip_edited',
  TALENTS_CLIP_MOVED: 'talents.clip_moved',
  TALENTS_CLIP_REMOVED: 'talents.clip_removed',
  TALENTS_CLIP_PULLED: 'talents.clip_pulled',
  TALENTS_WEEK_PUBLISHED: 'talents.week_published',
  TALENTS_WEEK_ENDED: 'talents.week_ended',
  TALENTS_WEEK_DISCARDED: 'talents.week_discarded',
  TALENTS_PERMISSION_ASKED: 'talents.permission_asked',
  // TRN-2A grassroots tournaments (Decision Log #731 to #735). targetType 'tournament', targetId the tournament id. Every
  // admin write on a tournament, its areas, its stages and its team entries, written in the SAME transaction as the
  // change. Notes carry ids, counts and field NAMES only: never a person, and never the decision note's text.
  TOURNAMENT_CREATED: 'tournament.created',
  TOURNAMENT_UPDATED: 'tournament.updated',
  TOURNAMENT_AREAS_ADDED: 'tournament.areas_added',
  TOURNAMENT_AREA_UPDATED: 'tournament.area_updated',
  TOURNAMENT_AREA_DELETED: 'tournament.area_deleted',
  TOURNAMENT_STAGE_ADDED: 'tournament.stage_added',
  TOURNAMENT_STAGE_UPDATED: 'tournament.stage_updated',
  TOURNAMENT_STAGE_DELETED: 'tournament.stage_deleted',
  TOURNAMENT_OPENED: 'tournament.opened',
  // TRN-4A follow-up: open to running (the first match day has started).
  TOURNAMENT_STARTED: 'tournament.started',
  // TRN-4F1 (Decision Log #808): running to finished, by an admin or superadmin pressing "Finish tournament". Never automatic.
  TOURNAMENT_FINISHED: 'tournament.finished',
  TOURNAMENT_REGISTRATION_CLOSED: 'tournament.registration_closed',
  TOURNAMENT_REGISTRATION_REOPENED: 'tournament.registration_reopened',
  TOURNAMENT_CANCELLED: 'tournament.cancelled',
  TOURNAMENT_ENTRY_APPROVED: 'tournament.entry_approved',
  TOURNAMENT_ENTRY_REJECTED: 'tournament.entry_rejected',
  // TRN-3A tournament players. targetType 'tournament_player', targetId the TournamentPlayer id (never a user id, a
  // date of birth or a name). OPENING an age-proof review screen decrypts the date of birth, so it also writes
  // USER_DOB_VIEWED (targetType 'user'); opening the document writes TOURNAMENT_AGE_PROOF_FILE_VIEWED. A decision's
  // notes carry the reason CODE and, for a rejection, the reviewer's optional staff-only note (never shown to the
  // player). TOURNAMENT_PLAYER_NAMES_SET is on the tournament itself (targetType 'tournament'), notes 'enabled=true|false'.
  TOURNAMENT_AGE_PROOF_VIEWED: 'tournament.age_proof_viewed',
  TOURNAMENT_AGE_PROOF_FILE_VIEWED: 'tournament.age_proof_file_viewed',
  TOURNAMENT_AGE_PROOF_APPROVED: 'tournament.age_proof_approved',
  TOURNAMENT_AGE_PROOF_REJECTED: 'tournament.age_proof_rejected',
  TOURNAMENT_PLAYER_NAMES_SET: 'tournament.player_names_set',
  // TRN-4A tournament matches (Decision Log #798). targetType 'tournament_match', targetId the match id (the stage
  // publish writes one row per match it published). NOT child-safety rows: they carry no child data. Notes carry scores,
  // codes, field NAMES and ids only, never a username or a name, and never the text of a note a person typed. A result
  // correction records the old and the new score. Written in the SAME transaction as the change.
  TOURNAMENT_MATCH_CREATED: 'tournament.match_created',
  TOURNAMENT_MATCH_UPDATED: 'tournament.match_updated',
  TOURNAMENT_MATCH_POSTPONED: 'tournament.match_postponed',
  TOURNAMENT_MATCH_CANCELLED: 'tournament.match_cancelled',
  TOURNAMENT_MATCH_RESULT_ENTERED: 'tournament.match_result_entered',
  TOURNAMENT_MATCH_RESULT_CORRECTED: 'tournament.match_result_corrected',
  TOURNAMENT_MATCH_CONFIRMED: 'tournament.match_confirmed',
  TOURNAMENT_MATCH_DISPUTE_RESOLVED: 'tournament.match_dispute_resolved',
  TOURNAMENT_MATCH_PUBLISHED: 'tournament.match_published',
  TOURNAMENT_MATCH_REOPENED: 'tournament.match_reopened',
  // PUT /admin/tournaments/:id/matches/:matchId/team-sheet/:entryId (stage 6). Notes: the entry id and the NUMBER named.
  TOURNAMENT_MATCH_TEAM_SHEET_SET: 'tournament.match_team_sheet_set',
  // TRN-4A follow-up: a coordinator or superadmin was shown a player's emergency contact (match-day injury). Logged BEFORE it is shown.
  TOURNAMENT_MATCH_CONTACT_REVEALED: 'tournament.match_contact_revealed',
  // An attempt to see one that was refused (founder-decided 2026-12-23). Notes: the player id, the refusal code and the reason typed.
  TOURNAMENT_MATCH_CONTACT_REFUSED: 'tournament.match_contact_refused',
  // TRN-4B (Decision Log #805). targetType 'tournament', targetId the tournament id. Notes carry ids, counts, the draw's seed and
  // field NAMES only: never a team name, a person or a note's text.
  // POST /admin/tournaments/:id/stages/:stageId/generate (not a preview). Notes: stage, area, entries, matches, seed, replace.
  TOURNAMENT_FIXTURES_GENERATED: 'tournament.fixtures_generated',
  // POST /admin/tournaments/:id/matches/schedule (not a preview). Notes: stage, area, placed, unplaced.
  TOURNAMENT_FIXTURES_SCHEDULED: 'tournament.fixtures_scheduled',
  // PUT /admin/tournaments/:id/stages/:stageId/standings-order. Notes: stage, area, group, entries (a count).
  TOURNAMENT_STANDINGS_ORDER_SET: 'tournament.standings_order_set',
  // POST /admin/tournaments/:id/stages/:stageId/progression (not a preview). Notes: stage, area, advanced, slotsFilled.
  TOURNAMENT_PROGRESSION_APPLIED: 'tournament.progression_applied',
  // R131 club catalogue. targetType 'club', targetId the ClubPage id. NOT child-safety rows: a club is not about any
  // person. Notes carry the name, league and country (created) or each changed field old to new (updated).
  CLUB_CREATED: 'club.created',
  CLUB_UPDATED: 'club.updated',
  // CH-H57 (founder decision 2026-12-16). Disabled clubs are hidden from lists and pickers, never deleted. Notes: the club name.
  CLUB_DISABLED: 'club.disabled',
  CLUB_ENABLED: 'club.enabled',
  // DELETE /teams/:id (Grassroots) -- an admin removed a team. Written in the SAME transaction as the removal. targetType
  // 'grassroots_team', targetId the team id; notes carry the team's name.
  GRASSROOTS_TEAM_DELETED: 'grassroots_team.deleted',
} as const;

export type AdminActionLogAction = (typeof ADMIN_ACTION_LOG_ACTIONS)[keyof typeof ADMIN_ACTION_LOG_ACTIONS];

// targetType values used above. AdminActionLog.targetId is a bare string,
// not an FK — the same reasoning as Report.targetId: a single log entry
// needs to point at whichever of several different tables (Report,
// AdminUser, User, ...) the action concerned, and one Prisma relation
// field can't express that. No schema-level allow-list to mirror here
// either, for the same reason.
export const ADMIN_ACTION_LOG_TARGET_TYPES = {
  REPORT: 'report',
  ADMIN_USER: 'admin_user',
  USER_INVITATION: 'user_invitation',
  USER_INVITATION_BATCH: 'user_invitation_batch',
  USER: 'user',
  CONTEST_CYCLE: 'contest_cycle',
  PLATFORM_SETTING: 'platform_setting',
  COMPETITION: 'competition',
  POST_MEDIA: 'post_media',
  // backend/b037-profile-image-review (B-037): an approved / rejected avatar or cover. targetId is the PERSON'S user id
  // (so the audit log can hide a minor's rows from an unvetted admin); the notes name the kind (avatar | cover).
  PROFILE_IMAGE: 'profile_image',
  CONTACT_ENQUIRY: 'contact_enquiry',
  SEARCH: 'search',
  BANTER_ROOM: 'banter_room',
  TALENT_WEEK: 'talent_week',
  TOURNAMENT: 'tournament',
  TOURNAMENT_PLAYER: 'tournament_player',
  // TRN-4A: targetId is the TournamentMatch id.
  TOURNAMENT_MATCH: 'tournament_match',
  // R131: targetId is the ClubPage id.
  CLUB: 'club',
  // A Grassroots team (GrassrootsTeam). targetId is the team id.
  GRASSROOTS_TEAM: 'grassroots_team',
} as const;

export type AdminActionLogTargetType =
  (typeof ADMIN_ACTION_LOG_TARGET_TYPES)[keyof typeof ADMIN_ACTION_LOG_TARGET_TYPES];
