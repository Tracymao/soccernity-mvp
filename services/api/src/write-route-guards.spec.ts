import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { EmailVerifiedGuard } from './modules/auth/guards/email-verified.guard';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard';
import { GuardianConsentGuard } from './modules/auth/guards/guardian-consent.guard';
import { ProfileCompleteGuard } from './modules/auth/guards/profile-complete.guard';
import { Under16RestrictionGuard } from './modules/auth/guards/under-16-restriction.guard';
import { Under16RoomPostGuard } from './modules/feed/under-16-room-post.guard';
import { BanterController } from './modules/banter/banter.controller';
import { BlockController } from './modules/block/block.controller';
import { MuteController } from './modules/mute/mute.controller';
import { ClubsController } from './modules/clubs/clubs.controller';
import { CommunityGroupsController } from './modules/community-groups/community-groups.controller';
import { CompetitionPlayerController } from './modules/competition-player/competition-player.controller';
import { ContestController } from './modules/contest/contest.controller';
import { FeedController } from './modules/feed/feed.controller';
import { GrassrootsFixturesController } from './modules/grassroots/grassroots-fixtures.controller';
import { GrassrootsTeamsController } from './modules/grassroots/grassroots-teams.controller';
import { GuardianRosterController, MyTeamsController, RosterController } from './modules/grassroots/roster.controller';
import { FeatureOnHomeController, GuardianFeatureController } from './modules/public-talents/talents-consent.controller';
import { PublicTournamentMatchesController } from './modules/tournaments/public-tournament-matches.controller';
import { PublicTournamentStandingsController } from './modules/tournaments/public-tournament-standings.controller';
import { PublicTournamentsController } from './modules/tournaments/public-tournaments.controller';
import { TournamentMatchesController } from './modules/tournaments/tournament-matches.controller';
import {
  MyTournamentEntriesController,
  TeamTournamentEntriesController,
} from './modules/tournaments/tournament-entries.controller';
import { MyTournamentPlayersController } from './modules/tournaments/my-tournament-players.controller';
import { PublicTournamentConsentController } from './modules/tournaments/public-tournament-consent.controller';
import { TournamentPlayersController } from './modules/tournaments/tournament-players.controller';
import { ContactController } from './modules/contact/contact.controller';
import { ConversationsController } from './modules/messaging/conversations.controller';
import { PublicReportsController } from './modules/moderation/public-reports.controller';
import { ReportsController } from './modules/moderation/reports.controller';
import { TwoFactorRecoveryController } from './modules/two-factor/recovery/two-factor-recovery.controller';
import { PostMediaController } from './modules/post-media/post-media.controller';
import { PostMediaReportController } from './modules/post-media/post-media-report.controller';
import { NotificationSettingsController } from './modules/notifications/notification-settings.controller';
import { PushSettingsController } from './modules/push/push-settings.controller';
import { NotificationsController } from './modules/notifications/notifications.controller';
import { SportsMatchesController } from './modules/sports/sports-matches.controller';
import { UserAvatarController } from './modules/users/user-avatar.controller';
import { UserCoverController } from './modules/users/user-cover.controller';
import { EmailChangeController } from './modules/email-change/email-change.controller';
import { UsernameReviewController } from './modules/username-review/username-review.controller';
import { DataExportController } from './modules/data-export/data-export.controller';
import { UserInvitationsPublicController } from './modules/user-invitations/user-invitations.public.controller';
import { UsersController } from './modules/users/users.controller';
import { ViewQualificationController } from './modules/view-qualification/view-qualification.controller';

// B-026 / B-118 / B-027 (Decision Log #370, #403 item 15, #369): the route
// inventory, pinned. Three rules are enforced at the guard level:
//
//   C  GuardianConsentGuard   a restricted-pending user cannot perform ANY
//                             social or profile write (#370) -- including the
//                             undo forms (unlike, unfollow, delete own post):
//                             a restricted-pending account has nothing to undo,
//                             and a uniform rule is the one that cannot drift.
//   E  EmailVerifiedGuard     an unverified-email user cannot perform a social
//                             write (#403 item 15). Applied to the CREATING
//                             forms only; removing or undoing your own content
//                             stays open to an unverified user.
//   P  ProfileCompleteGuard   no username yet -> cannot post (#369). Applied to
//                             routes that publish content or send a message
//                             under the user's identity.
//   U  under-16 restriction   an account under 16 is refused: Under16RestrictionGuard (every Banter Room route, direct
//                             messaging, creating a Community Group) or Under16RoomPostGuard (the posts routes, when
//                             the post is in a Banter Room or the new post names one).
//
// This spec is a DRIFT TRAP. A new write route with no entry below, or an entry
// whose guards no longer match, fails the build -- which is the point: "needs a
// build PR that re-checks every JwtAuthGuard-only write route" (#370) should not
// have to be repeated by hand next time.

type Flags = '' | 'C' | 'CE' | 'CEP' | 'CU' | 'CEU' | 'CEPU';

// Routes the decisions deliberately leave OPEN, each with the reason.
const OPEN_ROUTES: Record<string, string> = {
  // backend/b060-data-export (B-060; Decision Log #472 (g)): 'Download my data' is the person's OWN data (the right of
  // access), so it stays open to every signed-in account: a minor, a restricted-pending or unverified account, an
  // incomplete profile. JwtAuthGuard plus the password re-entry in the service.
  'POST /users/me/data-export': 'own data access; open to every signed-in account by design (B-060)',
  'POST /reports': 'report/appeal stay open to a restricted-pending user (#370)',
  'POST /reports/:id/appeal': 'report/appeal stay open to a restricted-pending user (#370)',
  'POST /reports/public': 'unauthenticated public report',
  // sprint-6/user-invitations (#865): the opt-out link in an invitation email. The signed token in the link is the credential, so there is
  // no sign-in guard by design; it can only add the token's own address to the do-not-invite list.
  'POST /auth/invitations/opt-out': 'unauthenticated by design: the signed token in the emailed link is the credential',
  // backend/w7-contact-us-enquiry (B-046): everyone must be able to write to support, a restricted-pending or
  // unverified account included; OptionalJwtAuthGuard only links the enquiry to the account when signed in.
  'POST /contact': 'public Contact Us form; open to every caller by design',
  'PATCH /notifications/read-all': 'own inbox read-state; not a social or profile write',
  'PATCH /notifications/:id/read': 'own inbox read-state; not a social or profile write',
  'PATCH /notification-settings':
    'only reduces what the person is notified of about other people (B-062), so a restricted-pending or unverified account may still change it',
  'POST /notification-settings/push/subscription':
    "turns on a notification channel for the person's OWN browser (B-285): no content, nobody else told; a restricted-pending or unverified account may use it",
  'DELETE /notification-settings/push/subscription': "turns the person's own browser push off (B-285)",
  'PATCH /conversations/:id/read': 'own read-state; touches no one else',
  'PUT /sports/matches/:id/subscription': 'private kickoff-alert preference; founder-confirmed JwtAuthGuard-only (sprint-4/match-kickoff-alerts)',
  'DELETE /sports/matches/:id/subscription': 'private kickoff-alert preference',
  'POST /posts/:id/view': 'anonymous aggregate view tally; OptionalJwtAuthGuard by design',
  'POST /posts/:id/view-heartbeat':
    'looking at a post is not a social write (B-093): a restricted or unverified account may keep reading and simply earns nothing',
  'POST /public/grassroots/membership-approval':
    'unauthenticated by design (CH-H35): a guardian has no account; the single-use link token emailed to them is the credential',
  'DELETE /teams/:id': 'admin-only (AdminJwtAuthGuard), a different auth domain',
  // Talents (Decision Log #649): the author's opt-in to feature one clip on the homepage. Turning it ON is the creating
  // form (CE, in EXPECTED below); turning it OFF needs only a sign-in, so it can always be withdrawn.
  'POST /posts/:postId/feature-on-home/withdraw':
    'withdrawing the author own opt-in is an undo that touches no one else; it must always be possible, so a restricted-pending or unverified account may still do it (JwtAuthGuard stays)',
  // The guardian of a featured clip has no account; the single-purpose link emailed to them is the credential. Limited per client IP.
  'POST /public/talents/guardian-feature':
    'unauthenticated by design: a guardian has no account; the single-use link token emailed to them is the credential',
  // TRN-3A: the guardian of a tournament player has no account; the single-use link emailed to them is the credential
  // (the withdraw link is a separate persistent token). Limited to 20 per minute per client IP.
  'POST /public/tournament-consent/approve':
    'unauthenticated by design: a guardian has no account; the single-use link token emailed to them is the credential',
  'POST /public/tournament-consent/decline':
    'unauthenticated by design: a guardian has no account; the single-use link token emailed to them is the credential',
  'POST /public/tournament-consent/withdraw':
    'unauthenticated by design: a guardian has no account; the separate persistent withdraw token emailed to them is the credential',
  // Asks for the withdraw link to be sent again: no credential (the guardian may have lost the email), so the answer is the
  // same for every registration and the limits are per client IP (5 per 15 minutes) and per registration (3 per 24 hours).
  'POST /public/tournament-consent/withdraw-link':
    'unauthenticated by design: a guardian has no account and may have lost the email; the answer is identical for every registration, the link goes only to the address on file, and the route is limited per client IP and per registration',
  // backend/b276-two-factor-recovery (B-276; Decision Log #455): USER two-factor recovery for someone who lost the
  // device AND the backup codes. Nobody here is signed in (the person cannot sign in; a guardian has no account), so
  // there is no JwtAuthGuard and no consent / verified-email / profile guard to apply: each route's credential is
  // what it carries.
  'POST /auth/two-factor/recovery/request':
    'unauthenticated by design: email + password is the credential; the same 202 for every failure; limited per IP, per account and by the login limiter',
  'POST /auth/two-factor/recovery/link':
    'unauthenticated by design: reads a link\'s state, changes nothing; the token is in the body (never a URL) and is the credential (W1-B)',
  'POST /auth/two-factor/recovery/confirm': 'unauthenticated by design: the single-use link token emailed to the account is the credential',
  'POST /auth/two-factor/recovery/cancel': 'unauthenticated by design: the single-use cancel token emailed to the account is the credential',
  'POST /auth/two-factor/recovery/guardian/approve':
    'unauthenticated by design: a guardian has no account; the single-use link token emailed to them is the credential',
  'POST /auth/two-factor/recovery/guardian/decline':
    'unauthenticated by design: a guardian has no account; the single-use link token emailed to them is the credential',
  // backend/w14-post-media-pipeline: removing your OWN upload is an undo that touches no one else, so an
  // account that was restricted after uploading can still delete what it holds (JwtAuthGuard stays).
  'DELETE /media/uploads/:id': 'removing your own upload is an undo; a restricted account may still delete its own files',
  // B-197 (Decision Log #411 item 5): a safety action needs authentication only (JwtAuthGuard stays, pinned below).
  // backend/b139-username-review (B-139 part (c), Decision Log #467): a revoked user asks for a review of the
  // removal. The person has NO username, so ProfileCompleteGuard would refuse them by design, and like report /
  // appeal it must stay open to a restricted-pending or unverified account (#370). JwtAuthGuard stays.
  'POST /users/me/username-review':
    'the asker has no username (ProfileCompleteGuard would refuse them) and, like report / appeal, must stay open to a restricted-pending or unverified account (#370)',
  // backend/email-change (B-059, Decision Log #472 default (f)): the emailed single-use secret is the credential, so
  // there is no sign-in guard by design; the link is opened from a mailbox, possibly on another device. The request
  // route is pinned in EXPECTED below.
  'POST /auth/email-change/confirm':
    'unauthenticated by design: the single-use secret in the emailed link is the credential; it completes a change that was already authorised with a password (and a second factor) when it was requested',
  // backend/b061-dm-permission-media-sensitive (B-061, Decision Log #472 (d) and (i)): both settings only
  // tighten who can start a DM or blur the author's own media, so a restricted-pending or unverified account
  // may still change them. JwtAuthGuard stays (class level).
  'PATCH /users/me/settings':
    'both settings only tighten who can start a DM or blur the author own media, so a restricted-pending or unverified account may still change them',
  'POST /users/:id/block': 'a restricted-pending or unverified account must still be able to block (#411 item 5)',
  'POST /users/:id/mute': 'muting only reduces what the caller is shown; open like block',
  'DELETE /users/:id/mute': 'unmuting is open like unblock',
  'DELETE /users/:id/block': 'a restricted-pending or unverified account must still be able to unblock (#411 item 5)',
};

const EXPECTED: Record<string, Flags> = {
  // users
  'PATCH /users/:id': 'CE',
  // backend/email-change (B-059): C only. The consent guard IS the "restricted-pending minors may not change their
  // email" rule. Deliberately NOT E: an unverified user may fix a mistyped address, the purpose of the feature.
  'POST /users/me/email-change': 'C',
  'PATCH /users/:id/represented-club': 'CE',
  'POST /users/:id/follow': 'CE',
  'DELETE /users/:id/follow': 'C',
  // W2-B: the account under 18 answers a follow request (approving creates a follow).
  'POST /users/me/follow-requests/:id/approve': 'C',
  'POST /users/me/follow-requests/:id/decline': 'C',
  // B-035 (avatar): a profile write. Deliberately NOT P: the avatar is chosen at Create Profile, before the username exists.
  'POST /users/:id/avatar': 'CE',
  'DELETE /users/:id/avatar': 'C',
  // B-196 (cover photo): the avatar's rule exactly -- a profile write, so C on both forms and E on the creating
  // form; deliberately NOT P (the cover is optional at Create Profile, before the username exists).
  'POST /users/:id/cover': 'CE',
  'DELETE /users/:id/cover': 'C',
  // posts
  'POST /posts': 'CEPU',
  'POST /posts/:id/like': 'CEU',
  'DELETE /posts/:id/like': 'CU',
  'POST /posts/:id/comments': 'CEPU',
  'DELETE /posts/:id': 'CU',
  'PATCH /posts/:id/comment-settings': 'CU',
  'PATCH /posts/:id/comments/:commentId/hide': 'CU',
  'PATCH /posts/:id/comments/:commentId/unhide': 'CU',
  'DELETE /posts/:id/comments/:commentId': 'CU',
  'POST /posts/:id/save': 'CEU',
  'DELETE /posts/:id/save': 'CU',
  // clubs
  'POST /clubs/:id/join': 'CE',
  'DELETE /clubs/:id/join': 'C',
  // banter rooms
  'POST /banter-rooms': 'CEPU',
  'POST /banter-rooms/:id/join': 'CEU',
  'DELETE /banter-rooms/:id/join': 'CU',
  'POST /banter-rooms/:id/posts': 'CEPU',
  'PATCH /banter-rooms/:id/status': 'CU',
  'POST /banter-rooms/:id/topics': 'CEU',
  'DELETE /banter-rooms/:id/topics/:topicId': 'CEU',
  // community groups
  'POST /community-groups': 'CEPU',
  'POST /community-groups/:id/join': 'CE',
  'DELETE /community-groups/:id/join': 'C',
  // messaging
  'POST /conversations': 'CEPU',
  'POST /conversations/:id/messages': 'CEPU',
  // B-067: edit publishes text under the user's identity (the full stack); deleting is an undo form (C only).
  'PATCH /conversations/:id/messages/:messageId': 'CEPU',
  'DELETE /conversations/:id/messages/:messageId': 'CU',
  'DELETE /conversations/:id': 'CU',
  // competitions (R116, B-100): the Contest's guards, route type for route type
  'POST /competitions/:id/entries': 'CEP',
  'PUT /competitions/:id/entries/:entryId/predictions/:matchId': 'CEP',
  'POST /competitions/:id/votes': 'CE',
  'DELETE /competitions/:id/votes/:entryId': 'C',
  // contest (backend/w7-contest, B-091)
  'POST /contest/entries': 'CEP',
  // A finalist's final upload creates a post under the user's identity: the full CEP stack.
  'POST /contest/final-entry': 'CEP',
  // Voting (#370 uniform write block, #393 accounts with restrictions cannot vote): a vote is a
  // CREATING form, so C + E; NOT P (voting publishes nothing under the user's identity). Un-voting is
  // an undo, so C only (the like / unlike precedent).
  'PUT /contest/entries/:entryId/vote': 'CE',
  'DELETE /contest/entries/:entryId/vote': 'C',
  // B-092: the carousel's qualifying-impression event. Writes no content under the user's identity
  // and is not a social write, so C only (a restricted account is not the audience, spec 10b); NOT E
  // (an unverified viewer is still a viewer) and NOT P.
  'POST /contest/entries/:entryId/impression': 'C',
  // post media (Decision Log #419 item 8): a restricted-pending account cannot upload. B-259 (Decision Log
  // #430 item 4) gave both upload routes the SAME guards as POST /posts (consent, verified email, profile
  // complete): the file exists to be posted, and an account that may not post may not fill the bucket.
  'POST /media/uploads': 'CEP',
  'POST /media/uploads/:id/confirm': 'CEP',
  // backend/w15-media-review-queue (B-037): reporting a file is a write that touches another user's content.
  'POST /media/:id/report': 'C',
  // grassroots
  'POST /teams': 'CE',
  'POST /fixtures': 'CE',
  'POST /fixtures/:id/accept': 'CE',
  'POST /fixtures/:id/cancel': 'CE',
  'POST /fixtures/:id/decline': 'CE',
  'POST /fixtures/:id/withdraw': 'CE',
  'POST /fixtures/:id/result': 'CE',
  'PATCH /fixtures/:id/status': 'CE',
  // CH-H35 rosters: creating forms CE, removing forms C (the join / leave precedent).
  'POST /teams/:id/join-requests': 'CE',
  'POST /teams/:id/join-requests/guardian-link': 'CE',
  'POST /teams/:id/invitations': 'CE',
  'POST /teams/:id/invitations/:invitationId/accept': 'CE',
  'POST /teams/:id/invitations/:invitationId/decline': 'C',
  'POST /teams/:id/members/:userId/approve': 'CE',
  'POST /teams/:id/members/:userId/decline': 'C',
  'PATCH /teams/:id/members/me': 'CE',
  'DELETE /teams/:id/members/:userId': 'C',
  // TRN-2A tournament entries (the organiser's routes): the creating form CE, the withdrawal C (the same rule).
  'POST /teams/:teamId/tournament-entries': 'CE',
  'DELETE /teams/:teamId/tournament-entries/:entryId': 'C',
  // Talents: the author's opt-in is a creating form (a restricted-pending account cannot put its clip forward, and the
  // account must be verified). NOT P: it publishes nothing new under the user's identity beyond the post that exists.
  'PUT /posts/:postId/feature-on-home': 'CE',
  // TRN-3A tournament players: adding, asking the guardian again, an adult's own consent and the age-proof upload are
  // creating forms (CE); removing a player and withdrawing consent are undoing forms (C only), the same rule.
  'POST /teams/:teamId/tournament-entries/:entryId/players': 'CE',
  'DELETE /teams/:teamId/tournament-entries/:entryId/players/:playerId': 'C',
  'POST /teams/:teamId/tournament-entries/:entryId/players/:playerId/resend-consent': 'CE',
  // TRN-4A: the manager's team sheet and dispute. GuardianConsentGuard only: no new account is created, nothing is posted.
  'PUT /teams/:teamId/tournament-entries/:entryId/matches/:matchId/team-sheet': 'C',
  'POST /teams/:teamId/tournament-entries/:entryId/matches/:matchId/dispute': 'C',
  'POST /users/me/tournament-players/:playerId/consent': 'CE',
  'POST /users/me/tournament-players/:playerId/withdraw-consent': 'C',
  'POST /users/me/tournament-players/:playerId/age-proof': 'CE',
};

// Every non-admin, non-auth controller that has write routes. Admin
// controllers are a separate auth domain (AdminJwtAuthGuard); the auth
// controllers are the open set by design (login, password, deactivate/delete,
// guardian-consent token routes, change-guardian-email, logout).
const CONTROLLERS = [
  UsersController,
  BlockController,
  MuteController,
  UserAvatarController,
  UserCoverController,
  UsernameReviewController,
  DataExportController,
  EmailChangeController,
  FeedController,
  ClubsController,
  BanterController,
  CommunityGroupsController,
  ConversationsController,
  ContestController,
  CompetitionPlayerController,
  GrassrootsTeamsController,
  GrassrootsFixturesController,
  RosterController,
  MyTeamsController,
  GuardianRosterController,
  TeamTournamentEntriesController,
  MyTournamentEntriesController,
  TournamentPlayersController,
  MyTournamentPlayersController,
  PublicTournamentConsentController,
  // Talents: the author's opt-in (PUT, withdraw) and the guardian's decision (POST). The same module's public reads and
  // admin controller are in NOT_INSPECTED_DIRS and the admin rule below.
  FeatureOnHomeController,
  GuardianFeatureController,
  // TRN-4A: the manager's team-sheet save and dispute routes carry GuardianConsentGuard like the player routes.
  TournamentMatchesController,
  // Public and GET-only; listed so a write route added to it later fails the inventory.
  PublicTournamentsController,
  PublicTournamentMatchesController,
  // TRN-4B: the public table and bracket, GET only.
  PublicTournamentStandingsController,
  ReportsController,
  PublicReportsController,
  ContactController,
  NotificationsController,
  NotificationSettingsController,
  PushSettingsController,
  SportsMatchesController,
  ViewQualificationController,
  PostMediaController,
  PostMediaReportController,
  TwoFactorRecoveryController,
  UserInvitationsPublicController,
];

// Controller files deliberately NOT in CONTROLLERS, with the reason. A new
// *.controller.ts that is in neither list fails the build.
const NOT_INSPECTED_DIRS = [
  'admin', // every admin-* module: AdminJwtAuthGuard domain
  // backend/suspected-illegal-imagery-path (B-206): set-aside and filing records, every route AdminJwtAuthGuard +
  // AdminRolesGuard (moderator, superadmin) and a child-safety-vetted admin. The admin domain, like the entry above.
  'suspected-illegal-media',
  'auth', // the open set by design
  // backend/b086-two-factor (B-086): the signed-in user's two-factor SETTINGS (enrol, backup codes, turn off). An
  // authentication setting, not a social or profile write, and JwtAuthGuard only by decision (#446): a restricted-
  // pending minor may protect their own account. The same open set as /auth/*. (The recovery controller in
  // two-factor/recovery/ is ALSO listed in CONTROLLERS above, so its write routes are pinned individually.)
  'two-factor',
  'blog', // read-only
  'leaderboard', // read-only
  'search', // read-only
  'public-talents', // the public reads are read-only, unauthenticated by design (Decision Log #644); its consent controllers are inspected above, its admin controller is skipped by name
  'sports', // sports-standings.controller is read-only (matches controller is inspected)
  'health',
  'feed', // saved-posts.controller is read-only (feed.controller is inspected)
];

const METHOD_NAMES: Record<number, string> = {
  [RequestMethod.GET]: 'GET',
  [RequestMethod.POST]: 'POST',
  [RequestMethod.PUT]: 'PUT',
  [RequestMethod.DELETE]: 'DELETE',
  [RequestMethod.PATCH]: 'PATCH',
};

function guardsOf(target: object): unknown[] {
  return (Reflect.getMetadata(GUARDS_METADATA, target) as unknown[] | undefined) ?? [];
}

function flagsFor(ctrl: new (...a: never[]) => unknown, handler: object): string {
  const all = [...guardsOf(ctrl), ...guardsOf(handler)];
  return (
    (all.includes(GuardianConsentGuard) ? 'C' : '') +
    (all.includes(EmailVerifiedGuard) ? 'E' : '') +
    (all.includes(ProfileCompleteGuard) ? 'P' : '') +
    (all.includes(Under16RestrictionGuard) || all.includes(Under16RoomPostGuard) ? 'U' : '')
  );
}

function joinPath(base: string, route: string): string {
  const parts = [base, route].map((p) => p.replace(/^\/+|\/+$/g, '')).filter(Boolean);
  return `/${parts.join('/')}`;
}

interface Route {
  key: string;
  flags: string;
}

function writeRoutes(): Route[] {
  const routes: Route[] = [];
  for (const ctrl of CONTROLLERS) {
    const base = (Reflect.getMetadata(PATH_METADATA, ctrl) as string) ?? '';
    for (const name of Object.getOwnPropertyNames(ctrl.prototype)) {
      const handler = (ctrl.prototype as unknown as Record<string, unknown>)[name];
      if (typeof handler !== 'function' || name === 'constructor') continue;
      const method = Reflect.getMetadata(METHOD_METADATA, handler) as number | undefined;
      if (method === undefined || method === RequestMethod.GET) continue;
      const route = (Reflect.getMetadata(PATH_METADATA, handler) as string) ?? '/';
      routes.push({
        key: `${METHOD_NAMES[method] ?? String(method)} ${joinPath(base, route)}`,
        flags: flagsFor(ctrl as never, handler),
      });
    }
  }
  return routes;
}

describe('write-route guard inventory (B-026 / B-118 / B-027)', () => {
  const routes = writeRoutes();

  it('discovers a plausible number of write routes (the scan itself works)', () => {
    expect(routes.length).toBeGreaterThanOrEqual(Object.keys(EXPECTED).length + Object.keys(OPEN_ROUTES).length - 1);
  });

  it('every write route is either in the expected table or deliberately open, with no strays', () => {
    const known = new Set([...Object.keys(EXPECTED), ...Object.keys(OPEN_ROUTES)]);
    const unknown = routes.map((r) => r.key).filter((k) => !known.has(k));
    expect(unknown).toEqual([]);
  });

  it('every table entry still corresponds to a real route (no stale rows)', () => {
    const real = new Set(routes.map((r) => r.key));
    const stale = [...Object.keys(EXPECTED), ...Object.keys(OPEN_ROUTES)].filter((k) => !real.has(k));
    // DELETE /teams/:id lives on a controller we do inspect; every key must exist.
    expect(stale).toEqual([]);
  });

  it.each(Object.entries(EXPECTED))('%s carries exactly the guards "%s"', (key, expected) => {
    const route = routes.find((r) => r.key === key);
    expect(route?.flags).toBe(expected);
  });

  it('every route the decisions leave open really does NOT carry the consent / email / profile guards', () => {
    for (const key of Object.keys(OPEN_ROUTES)) {
      const route = routes.find((r) => r.key === key);
      // The under-16 flag (class-level on the messaging and Banter controllers) is not one of the three write guards.
      expect(route?.flags.replace('U', '')).toBe('');
    }
  });

  it('every Banter Room route and every post route that can touch a room post carries the under-16 restriction', () => {
    const mustHaveU = routes.filter(
      (r) =>
        r.key.startsWith('POST /banter-rooms') ||
        r.key.startsWith('DELETE /banter-rooms') ||
        r.key.startsWith('PATCH /banter-rooms') ||
        /^(POST|DELETE|PATCH) \/posts(\/:id(\/like|\/comments|\/save|\/comment-settings|\/comments\/:commentId(\/hide|\/unhide)?)?)?$/.test(r.key),
    );
    expect(mustHaveU.length).toBe(18);
    expect(mustHaveU.filter((r) => !r.flags.includes('U')).map((r) => r.key)).toEqual([]);
  });

  // B-197: exempt from the consent and email guards, but NOT unauthenticated.
  it('Block, unblock and the blocked list keep JwtAuthGuard and carry no consent / email guard anywhere', () => {
    expect(guardsOf(BlockController)).toContain(JwtAuthGuard);
    for (const name of ['block', 'unblock', 'list']) {
      const handler = (BlockController.prototype as unknown as Record<string, object>)[name];
      expect(handler).toBeDefined();
      expect(flagsFor(BlockController as never, handler)).toBe('');
    }
  });

  it('Mute, unmute and the muted list keep JwtAuthGuard and carry no consent / email guard anywhere', () => {
    expect(guardsOf(MuteController)).toContain(JwtAuthGuard);
    for (const name of ['mute', 'unmute', 'list']) {
      const handler = (MuteController.prototype as unknown as Record<string, object>)[name];
      expect(handler).toBeDefined();
      expect(flagsFor(MuteController as never, handler)).toBe('');
    }
  });

  it('every open route has a stated reason', () => {
    for (const reason of Object.values(OPEN_ROUTES)) expect(reason.length).toBeGreaterThan(10);
  });

  it('no controller file exists that this inventory neither inspects nor deliberately skips', () => {
    const modulesDir = path.join(__dirname, 'modules');
    const inspectedFiles = new Set(CONTROLLERS.map((c) => c.name));
    const unaccounted: string[] = [];
    for (const dir of fs.readdirSync(modulesDir)) {
      const full = path.join(modulesDir, dir);
      if (!fs.statSync(full).isDirectory()) continue;
      const walk = (d: string): string[] =>
        fs.readdirSync(d).flatMap((f) => {
          const p = path.join(d, f);
          return fs.statSync(p).isDirectory() ? walk(p) : [p];
        });
      for (const file of walk(full)) {
        if (!file.endsWith('.controller.ts')) continue;
        const text = fs.readFileSync(file, 'utf8');
        const cls = /export class (\w+Controller)\b/.exec(text)?.[1];
        const skipped = path.basename(file).includes('admin') || NOT_INSPECTED_DIRS.some((d) => dir === d || dir.startsWith(`${d}-`));
        if (cls && !inspectedFiles.has(cls) && !skipped) unaccounted.push(`${dir}/${path.basename(file)}`);
      }
    }
    expect(unaccounted).toEqual([]);
  });

  it('read-only skipped directories really have no write routes outside the inspected controllers', () => {
    // sports-standings.controller, saved-posts.controller, blog/leaderboard/search
    // controllers: grep for any non-GET route decorator.
    const files = [
      'modules/sports/sports-standings.controller.ts',
      'modules/feed/saved-posts.controller.ts',
      'modules/blog/articles.controller.ts',
      'modules/blog/categories.controller.ts',
      'modules/leaderboard/leaderboard.controller.ts',
      'modules/search/search.controller.ts',
      'modules/search/trending.controller.ts',
      'modules/public-talents/public-talents.controller.ts',
    ];
    for (const f of files) {
      const text = fs.readFileSync(path.join(__dirname, f), 'utf8');
      expect(/^\s*@(Post|Put|Patch|Delete)\(/m.test(text)).toBe(false);
    }
  });
});
