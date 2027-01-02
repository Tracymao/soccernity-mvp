// Notification Centre. Figma source: "Notification Centre — Feed (Read +
// Unread) — Desktop" (5640:7815) / mobile (5643:8003), "Notification
// Centre — Empty State — Desktop" (5642:7898) / mobile (5642:7997),
// "Soccernity-MVP" (weZWWqggy9j13eX8bhFgs6), from
// sprint-2/screen-builds-notification-centre and finalized by
// sprint-3/notification-centre-design-finalize (Decision Log #279).
// Route: /notifications.
//
// Real data only (Build Plan Section 4.7, NotificationsService):
//   - GET /notifications, cursor-paginated "Load more"     (api/notifications.ts)
//   - PATCH /notifications/:id/read, PATCH /notifications/read-all
//
// No-session handling mirrors Grassroots/Clubs/Leaderboard: a visit with
// no stored access token renders a "log in" prompt and never calls the
// API. GET /notifications is JwtAuthGuard-only, implicitly self-scoped.
//
// Row content per type, and the real, disclosed divergences from the
// Figma sample data (Decision Log #290's own denormalization decision):
//   - follow: real actor name (payloadRefId IS the follower's own id).
//   - like / comment: NO actor exists anywhere in this data — the Figma
//     frame's sample rows ("Aisha Kareem liked your post") are
//     illustrative and predate the backend's own confirmation of this
//     gap. Rendered as "Someone liked/commented on your post", the
//     established generic-fallback pattern this app already uses for
//     missing identity data (NavDrawer's "Signed in" row, the ghost
//     participant default avatar) — not invented for this page.
//   - message: the real other participant's name (a Conversation is
//     always exactly 2 people).
//   - fixture_scheduled / result_logged: the real initiating team's name
//     (+ the real score, once logged).
//   - fixture_accepted: the second team's name (the creating organiser is told it accepted).
//   - fixture_cancelled: the other organiser is told a fixture they had accepted or created was cancelled.
//   - fixture_declined: "[team] declined your fixture", the second team's name. The fixture is gone, so the row opens
//     the creating team's page. A fixture_scheduled row opens the second team's page while the fixture still waits
//     for the reader (that is where Accept and Decline are), and the fixture page otherwise.
//   - fixture_withdrawn: "[team] withdrew the fixture against your team.", the creating team's name. The fixture is gone, so
//     the row opens the reader's own (opposing) team's page.
//   - competition_opens / _results / _placed (R117, R119a): the competition's name, linking to its page.
//   - contest_win: only the cycle's title is resolvable server-side (no
//     round/position — the backend's own documented limitation), so this
//     renders "you won a round in {cycle title}", not Figma's illustrative
//     "you placed 1st this week".
//   - match_kickoff: the real match ("{home} vs {away} kicks off soon"),
//     linking to its match-centre page by externalRef. A TBD team name
//     falls back to whichever side is known. Icon disc is still the
//     generic "?" placeholder — a figma-screen-builder pass is pending.
//   - profile_image_rejected (B-217, Decision Log #414 item 3): ONE row for both the
//     picture and the cover ("Your picture/cover photo wasn't approved — see why in
//     Edit Profile"), linking to /profile?edit=1. No reason text is in the notification;
//     it is read from the owner's own profile. Untagged functional wording (#412 item 5).
//   - username_review_decided (B-139 part (c), Decision Log #467): "Your username review was approved. ..." or
//     "... was decided. The username stays removed." (Figma 6956:46618 / 6956:47034). The frame also names the
//     handle ("@adab is back"); the notification carries only the outcome, so the handle is left out. Links
//     to /create-profile, which moves a reinstated user on. The admin's reason never reaches the user.
//   - moderation_decision (report outcomes, Decision Log #997): worded from the reader's side (reporter or
//     reported person) and the outcome, nothing else (moderationDecisionCopy.ts, DRAFT until safeguarding
//     review). The reported person's action rows (content removed, warning, suspension, room deactivated) open
//     /contact. No other row is a link: there is no report or appeal screen, so tapping it marks it read. A removed
//     report (`data: null`) says "There was an update about a report."
//   - an unknown type: a generic "You have a new notification" row, not a link.
//   - `data: null` (a stale/orphaned payloadRefId — Decision Log #290) is
//     rendered as a generic "This notification is no longer available."
//
// The "Unread" tab is a CLIENT-SIDE filter over already-loaded items —
// GET /notifications has no server-side unread-only query param
// (NotificationsQueryDto only takes cursor/limit). Flagged, not resolved
// here (a backend change is out of this PR's scope) — same discipline as
// ClubsPage's client-side name filter over loaded pages.
//
// Row click marks the notification read (if unread) and navigates to a
// real destination where one exists — /messages/:conversationId,
// /grassroots/fixtures/:fixtureId, /contest — and just marks read
// otherwise (follow/like/comment have no single-post or other-profile
// view built in this app yet).
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NotificationsApiError,
  isContestEventType,
  isCompetitionEventType,
  type CompetitionEventType,
  type Notification,
} from "../api/notifications";
import { getStoredAccessToken } from "../lib/session";
import messagesIcon from "../assets/icons/messages.svg";
import messagesIconDark from "../assets/icons/dark/messages.svg";
import ThemedImg from "../components/ThemedImg/ThemedImg";
import navGrassroots from "../assets/icons/nav-grassroots.svg";
import notifWhistle from "../assets/icons/notif-whistle.svg";
import notifTrophy from "../assets/icons/notif-trophy.svg";
import notifBell from "../assets/icons/notif-bell.svg";
import notifImageAdd from "../assets/icons/notif-image-add.svg";
import notifUsernameReview from "../assets/icons/notif-username-review.svg";
import { USERNAME_REVIEW_APPROVED_REST, USERNAME_REVIEW_DECLINED_REST } from "./notifications/usernameReviewCopy";
import { COMPETITION_NOTIFICATION_ROWS } from "./competitions/competitionCopy";
import { MODERATION_FALLBACK_COPY, MODERATION_ROW_COPY } from "./notifications/moderationDecisionCopy";
import "./notifications/NotificationCentrePage.css";
import LoadingState from "../components/loading/LoadingState";
import DefaultAvatar from "../components/DefaultAvatar/DefaultAvatar";
import FollowRequestActions from "./followRequests/FollowRequestActions";

type LoadState = "loading" | "loaded" | "error" | "no-session";
type Tab = "all" | "unread";

// Absolute date/time, matching MessagesPage.tsx / ConversationPage.tsx's
// own established convention — not the Figma sample's illustrative
// relative-time copy ("2 hours ago"), which this app has no existing
// utility for and isn't introducing one for here.
function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

const ROSTER_ROWS: Record<string, string> = {
  roster_invited: " invited you to join the team",
  roster_request_received: " has a new request to join",
  roster_request_approved: ": a request to join was approved",
  roster_request_declined: ": a request to join was not approved",
  roster_removed: ": you are no longer on the player list",
};

// TRN-3C tournament player notices (frames "Notification Centre / Tournament player notices", 7825:173886 / 7825:174103).
// Every one can be read by a child, so every string carries the pending-legal-review tag and has a row in
// docs/pending-copy-manifest.md. All four open My tournaments, where the next step is.
const TOURNAMENT_ROWS = ["tournament_player_added", "tournament_age_proof_approved", "tournament_age_proof_rejected", "tournament_consent_withdrawn"] as const;
const isTournamentRow = (type: string) => (TOURNAMENT_ROWS as readonly string[]).includes(type);

function linkFor(n: Notification): string | null {
  if (!n.data) return null;
  if (isTournamentRow(n.type) && "tournamentPlayer" in n.data) return "/grassroots/my-tournaments";
  if (n.type === "message" && "conversationId" in n.data) return `/messages/${n.data.conversationId}`;
  // A scheduled fixture still waiting for the reader opens the second team's page, where Accept and Decline are. Once
  // it is accepted (or nothing waits) it opens the fixture, as before.
  if (n.type === "fixture_scheduled" && "fixture" in n.data && n.data.fixture.waitingTeamId) {
    return `/grassroots/${encodeURIComponent(n.data.fixture.waitingTeamId)}`;
  }
  if ((n.type === "fixture_scheduled" || n.type === "fixture_accepted" || n.type === "fixture_cancelled" || n.type === "result_logged") && "fixture" in n.data) {
    return `/grassroots/fixtures/${n.data.fixture.id}`;
  }
  // The fixture is gone, so a declined fixture opens the creating team's page.
  if (n.type === "fixture_declined" && "fixtureDeclined" in n.data) {
    return `/grassroots/${encodeURIComponent(n.data.fixtureDeclined.creatingTeam.id)}`;
  }
  // The fixture is gone, so a withdrawn fixture opens the opposing team's page (the reader's own team).
  if (n.type === "fixture_withdrawn" && "fixtureWithdrawn" in n.data) {
    return `/grassroots/${encodeURIComponent(n.data.fixtureWithdrawn.opposingTeam.id)}`;
  }
  if (n.type === "contest_win") return "/contest";
  // A follow request opens the list of requests; the person who said yes opens their profile.
  if (n.type === "follow_request") return "/follow-requests";
  if (n.type === "follow_request_approved" && "actor" in n.data) return `/users/${n.data.actor.id}`;
  // CH-H35: every roster row opens the team page, where the answer / leave controls are.
  if (n.type.startsWith("roster_") && "team" in n.data) return `/grassroots/${encodeURIComponent(n.data.team.id)}`;
  if (isCompetitionEventType(n.type) && "competition" in n.data) {
    return `/competitions/${encodeURIComponent(n.data.competition.id)}`;
  }
  if (n.type === "talents_feature_ask" && "postId" in n.data) return `/feature-on-home/${n.data.postId}`;
  // The scheduled Contest events (B-123). Destinations are the ones drawn in Figma pass J2 and
  // fixed by Decision Log #405 item 2; NO Contest notification opens a profile.
  switch (n.type) {
    case "contest_week_opens":
      return "/contest";
    case "contest_votes_closing":
      return "/contest/voting";
    case "contest_week_result":
    case "contest_final_result":
      return "/leaderboard?tab=contest";
    case "contest_finalist":
    case "contest_upload_reminder":
      return "/community?compose=contest";
    case "contest_reveal":
      // "The final is live" opens the Final week carousel at the top of the Community feed.
      return "/community";
  }
  // The image-decision row (B-217): the reason lives on the owner's own record, shown in Edit Profile,
  // so the row opens the profile with the edit form already open.
  if (n.type === "profile_image_rejected" && "image" in n.data) return "/profile?edit=1";
  // The file-decision rows (FC10, B-240): the author's post is on their Community feed, where the post card
  // shows the file's status and, for a rejected file, the reason.
  if (n.type === "post_media_rejected" && "media" in n.data) return "/community";
  // The username-review outcome (B-139): the create-profile screen shows the result; a reinstated user is
  // routed on from there by the server's own onboarding state.
  if (n.type === "username_review_decided" && "usernameReview" in n.data) return "/create-profile";
  if (n.type === "match_kickoff" && "match" in n.data) return `/sports-hub/matches/${n.data.match.externalRef}`;
  if (n.type === "moderation_decision" && "moderation" in n.data) {
    return MODERATION_ROW_COPY[n.data.moderation.side]?.[n.data.moderation.outcome]?.to ?? null;
  }
  return null;
}

function bodyFor(n: Notification): { subject: string; rest: string } {
  const data = n.data;
  switch (n.type) {
    case "talents_feature_ask":
      return { subject: "Your clip", rest: " could be featured on the Soccernity homepage. Allow it?" };
    case "follow":
      return {
        subject: data && "actor" in data ? data.actor.publicName : "Someone",
        rest: " started following you",
      };
    case "follow_request":
      return {
        subject: data && "actor" in data ? data.actor.publicName : "Someone",
        rest: " asked to follow you",
      };
    case "follow_request_approved":
      return {
        subject: data && "actor" in data ? data.actor.publicName : "Someone",
        rest: " approved your follow request",
      };
    case "like":
      return { subject: "Someone", rest: " liked your post" };
    case "comment":
      return { subject: "Someone", rest: " commented on your post" };
    case "message": {
      const name = data && "otherParticipant" in data ? (data.otherParticipant?.publicName ?? null) : null;
      return { subject: name ?? "Someone", rest: " sent you a message" };
    }
    case "fixture_scheduled": {
      const fixture = data && "fixture" in data ? data.fixture : null;
      return { subject: fixture?.teamAName ?? "A team", rest: " scheduled a fixture against your team. Accept or decline it." };
    }
    case "fixture_accepted": {
      const fixture = data && "fixture" in data ? data.fixture : null;
      return { subject: fixture?.teamBName ?? "A team", rest: " accepted your fixture" };
    }
    case "fixture_cancelled": {
      const fixture = data && "fixture" in data ? data.fixture : null;
      // Either side's organiser can cancel and either side's organiser can be told, so name both teams.
      if (!fixture) return { subject: "A fixture", rest: " was cancelled" };
      return { subject: `${fixture.teamAName} v ${fixture.teamBName ?? "Opponent TBC"}`, rest: ": the fixture was cancelled" };
    }
    case "fixture_declined": {
      const declined = data && "fixtureDeclined" in data ? data.fixtureDeclined : null;
      return { subject: declined?.decliningTeam.name ?? "A team", rest: " declined your fixture" };
    }
    case "fixture_withdrawn": {
      const withdrawn = data && "fixtureWithdrawn" in data ? data.fixtureWithdrawn : null;
      return { subject: withdrawn?.creatingTeam.name ?? "A team", rest: " withdrew the fixture against your team." };
    }
    case "result_logged": {
      const fixture = data && "fixture" in data ? data.fixture : null;
      if (fixture?.result) {
        return {
          subject: fixture.teamAName,
          rest: ` ${fixture.result.scoreA}-${fixture.result.scoreB}, result logged for your fixture`,
        };
      }
      return { subject: "A result", rest: " was logged for your fixture" };
    }
    case "contest_win": {
      const cycle = data && "cycle" in data ? data.cycle : null;
      return { subject: "Contest", rest: cycle ? `, you won a round in ${cycle.title}` : ", you won a round" };
    }
    // Scheduled Contest events (B-123). Plain functional wording; the cycle title comes from the data.
    case "contest_week_opens": {
      const week = data && "week" in data ? data.week : null;
      return { subject: week ? `Week ${week}` : "A new week", rest: " of the Contest is open. Post your entry." };
    }
    case "contest_votes_closing": {
      const week = data && "week" in data ? data.week : null;
      return { subject: week ? `Week ${week}` : "This week", rest: " voting closes soon. Cast your vote." };
    }
    case "contest_week_result": {
      const week = data && "week" in data ? data.week : null;
      return { subject: week ? `Week ${week}` : "This week", rest: " result is in. See the winners." };
    }
    case "contest_finalist":
      return { subject: "You’re a finalist", rest: ". Upload your final entry during the upload window." };
    case "contest_reveal":
      return { subject: "The final", rest: " is live. See the finalists’ entries." };
    case "contest_final_result": {
      const noWinner = data && "outcome" in data && data.outcome === "no_winner";
      return noWinner
        ? { subject: "No winner", rest: " this month. See the final result." }
        : { subject: "The final result", rest: " is in. See this month’s winners." };
    }
    case "contest_upload_reminder":
      return { subject: "Reminder", rest: ": upload your final entry before the deadline at 23:59:59 on day 24." };
    case "competition_opens":
    case "competition_results":
    case "competition_placed": {
      const name = data && "competition" in data ? data.competition.name : COMPETITION_NOTIFICATION_ROWS.fallbackName;
      return { subject: name, rest: COMPETITION_NOTIFICATION_ROWS[n.type as CompetitionEventType] };
    }
    case "match_kickoff": {
      const match = data && "match" in data ? data.match : null;
      const teams = [match?.homeTeamName, match?.awayTeamName].filter((t): t is string => Boolean(t));
      const subject = teams.length === 2 ? `${teams[0]} vs ${teams[1]}` : (teams[0] ?? "A match");
      return { subject, rest: " kicks off soon" };
    }
    case "profile_image_rejected": {
      // ONE row serves both images (Decision Log #414 item 3, B-224); the wording names which.
      const noun = data && "image" in data && data.image === "cover" ? "cover photo" : "picture";
      return { subject: `Your ${noun}`, rest: " wasn’t approved. See why in Edit Profile" };
    }
    case "post_media_rejected": {
      const noun = data && "media" in data && data.media.kind === "video" ? "video" : "picture";
      return { subject: `Your ${noun}`, rest: " wasn’t approved. See why on your post" };
    }
    case "username_review_decided": {
      const approved = data && "usernameReview" in data && data.usernameReview.outcome === "reinstated";
      return approved
        ? { subject: "Your username review was approved.", rest: ` ${USERNAME_REVIEW_APPROVED_REST}` }
        : { subject: "Your username review was decided.", rest: ` ${USERNAME_REVIEW_DECLINED_REST}` };
    }
    case "roster_invited":
    case "roster_request_received":
    case "roster_request_approved":
    case "roster_request_declined":
    case "roster_removed": {
      const subject = data && "team" in data ? data.team.name : "A team";
      return { subject, rest: ROSTER_ROWS[n.type] };
    }
    case "tournament_player_added": {
      const t = data && "tournamentPlayer" in data ? data.tournamentPlayer : null;
      return {
        subject: t?.teamName ?? "A team",
        rest: ` put you forward for ${t?.tournamentName ?? "a tournament"}`,
      };
    }
    case "tournament_age_proof_approved": {
      const t = data && "tournamentPlayer" in data ? data.tournamentPlayer : null;
      return {
        subject: "Your age proof",
        rest: ` for ${t?.tournamentName ?? "a tournament"} was approved`,
      };
    }
    case "tournament_age_proof_rejected": {
      const t = data && "tournamentPlayer" in data ? data.tournamentPlayer : null;
      return {
        subject: "Your age proof",
        rest: ` for ${t?.tournamentName ?? "a tournament"} wasn’t accepted${t?.reason ? `. ${t.reason.sentence}` : ""}`,
      };
    }
    case "tournament_consent_withdrawn": {
      // The API sends this one type to the player and to the team's organiser, and the row cannot tell which of the two
      // is reading, so the line names the player and does not say "your".
      const t = data && "tournamentPlayer" in data ? data.tournamentPlayer : null;
      return {
        subject: t?.publicName ?? "A player",
        rest: `’s consent to play in ${t?.tournamentName ?? "a tournament"} was withdrawn`,
      };
    }
    case "moderation_decision": {
      const notice = data && "moderation" in data ? data.moderation : null;
      return (notice && MODERATION_ROW_COPY[notice.side]?.[notice.outcome]) || MODERATION_FALLBACK_COPY;
    }
    case "age_milestone":
      // Plain, non-alarming, no age threshold in the copy (PR #277's
      // under-16 UI tone). Any milestone key gets the same message: the
      // only one the backend emits today is 'under_16_lifted'.
      return { subject: "Your account", rest: " now has access to more of Soccernity." };
    default:
      // A type this page does not know yet (a newer server): a generic row, never a blank or broken one.
      return { subject: "You have a new notification", rest: "" };
  }
}

// Types this page has copy for. Any other type (a newer server) renders the generic row.
const KNOWN_TYPES = new Set([
  "follow",
  "follow_request",
  "follow_request_approved",
  "like",
  "comment",
  "message",
  "fixture_scheduled",
  "fixture_accepted",
  "fixture_cancelled",
  "fixture_declined",
  "fixture_withdrawn",
  "result_logged",
  "contest_win",
  "match_kickoff",
  "age_milestone",
  "profile_image_rejected",
  "post_media_rejected",
  "username_review_decided",
  "moderation_decision",
  "roster_invited",
  "roster_request_received",
  "roster_request_approved",
  "roster_request_declined",
  "roster_removed",
  ...TOURNAMENT_ROWS,
]);

// "Passing checks are silent" (CH-H13): an approved-media notification is never shown, even if a stale
// server still sends one. It is dropped here so it cannot fall through to the generic row.
function isShownType(n: Notification): boolean {
  return (n.type as string) !== "post_media_approved";
}

function isKnownType(type: string): boolean {
  return KNOWN_TYPES.has(type) || isContestEventType(type) || isCompetitionEventType(type);
}

function RowAvatar({ notification }: { notification: Notification }) {
  const { type, read } = notification;
  const usesIconDisc =
    type === "message" ||
    type === "fixture_scheduled" ||
    type === "fixture_accepted" ||
    type === "fixture_cancelled" ||
    type === "fixture_declined" ||
    type === "fixture_withdrawn" ||
    type === "result_logged" ||
    type === "contest_win" ||
    type.startsWith("roster_") ||
    isTournamentRow(type) ||
    isContestEventType(type) ||
    isCompetitionEventType(type) ||
    type === "age_milestone" ||
    type === "profile_image_rejected" ||
    type === "post_media_rejected" ||
    type === "username_review_decided" ||
    type === "moderation_decision";
  const className = usesIconDisc
    ? "notif-row__avatar notif-row__avatar--icon"
    : `notif-row__avatar ${read ? "notif-row__avatar--read" : "notif-row__avatar--unread"}`;

  // follow / like / comment: a person, so the default avatar (Decision Log #932), whether or not the
  // notification names them (like / comment never do).
  if (type === "follow" || type === "follow_request" || type === "follow_request_approved" || type === "like" || type === "comment") {
    return (
      <span className={className}>
        <DefaultAvatar />
      </span>
    );
  }
  if (type === "message") {
    return (
      <span className={className}>
        <ThemedImg src={messagesIcon} darkSrc={messagesIconDark} alt="" width={22} height={20} />
      </span>
    );
  }
  if (type === "fixture_scheduled" || type === "fixture_accepted" || type === "fixture_declined" || type === "fixture_withdrawn" || type === "fixture_cancelled" || type.startsWith("roster_") || isTournamentRow(type)) {
    return (
      <span className={className}>
        <img className="sn-ink-icon" src={navGrassroots} alt="" width={20} height={20} />
      </span>
    );
  }
  if (type === "result_logged" || type === "moderation_decision") {
    return (
      <span className={className}>
        <img className="sn-ink-icon" src={notifWhistle} alt="" width={20} height={20} />
      </span>
    );
  }
  if (type === "contest_win" || isContestEventType(type) || isCompetitionEventType(type)) {
    return (
      <span className={className}>
        <img className="sn-ink-icon" src={notifTrophy} alt="" width={20} height={20} />
      </span>
    );
  }
  if (type === "profile_image_rejected" || type === "post_media_rejected") {
    return (
      <span className={className}>
        <img className="sn-ink-icon" src={notifImageAdd} alt="" width={24} height={24} />
      </span>
    );
  }
  if (type === "username_review_decided") {
    return (
      <span className={className}>
        <img className="sn-ink-icon" src={notifUsernameReview} alt="" width={22} height={22} />
      </span>
    );
  }
  if (type === "age_milestone") {
    return (
      <span className={className} aria-hidden="true">
        ✓
      </span>
    );
  }
  return <span className={className}>?</span>;
}

interface RowProps {
  notification: Notification;
  onOpen: (n: Notification) => void;
  accessToken?: string | null;
}

function NotificationRow({ notification, onOpen, accessToken }: RowProps) {
  const to = linkFor(notification);
  const { subject, rest } = bodyFor(notification);

  const content = (
    <>
      <RowAvatar notification={notification} />
      <span className="notif-row__body">
        {/* A moderation row has its own wording for a removed report, so it never reads "no longer available". */}
        {notification.data || !isKnownType(notification.type) || notification.type === "moderation_decision" ? (
          <span className="notif-row__text">
            <strong>{subject}</strong>
            {rest}
          </span>
        ) : (
          <span className="notif-row__text notif-row__text--gone">This notification is no longer available.</span>
        )}
        <span className="notif-row__timestamp">{formatTimestamp(notification.createdAt)}</span>
      </span>
      {!notification.read && <span className="notif-row__dot" aria-hidden="true" />}
    </>
  );

  const rowClassName = `notif-row ${notification.read ? "notif-row--read" : "notif-row--unread"}`;

  // A waiting follow request carries its own Approve and Decline buttons, so the row is not itself a link (a button
  // inside a link is not valid): the text opens the list, the buttons answer.
  const request = notification.data && "request" in notification.data ? notification.data.request : null;
  if (notification.type === "follow_request" && request && request.status === "pending" && accessToken) {
    const actor = notification.data && "actor" in notification.data ? notification.data.actor.publicName : "Someone";
    return (
      <div className={`${rowClassName} notif-row--with-actions`}>
        <Link to="/follow-requests" className="notif-row__main" onClick={() => onOpen(notification)}>
          {content}
        </Link>
        <FollowRequestActions accessToken={accessToken} requestId={request.id} requesterName={actor} />
      </div>
    );
  }

  if (to) {
    return (
      <Link to={to} className={rowClassName} onClick={() => onOpen(notification)}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" className={rowClassName} onClick={() => onOpen(notification)}>
      {content}
    </button>
  );
}

export default function NotificationCentrePage() {
  const token = getStoredAccessToken();
  const navigate = useNavigate();

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [items, setItems] = useState<Notification[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [tab, setTab] = useState<Tab>("all");
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async () => {
    if (!token) {
      setLoadState("no-session");
      return;
    }
    setLoadState("loading");
    try {
      const page = await listNotifications(token);
      setItems(page.items.filter(isShownType));
      setCursor(page.nextCursor);
      setUnreadCount(page.unreadCount);
      setLoadState("loaded");
    } catch {
      setLoadState("error");
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function loadMore() {
    if (!token || !cursor || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await listNotifications(token, cursor);
      setItems((prev) => [...prev, ...page.items.filter(isShownType)]);
      setCursor(page.nextCursor);
      setUnreadCount(page.unreadCount);
    } catch (err) {
      setLoadMoreError(err instanceof NotificationsApiError ? err.message : "Couldn't load more notifications.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleOpen(notification: Notification) {
    if (!token || notification.read) return;
    // Optimistic — the row moves to "read" immediately; a failure just
    // means it'll still show unread next load, no error surfaced for a
    // background housekeeping call.
    setItems((prev) => prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n)));
    setUnreadCount((prev) => Math.max(0, prev - 1));
    try {
      await markNotificationRead(token, notification.id);
    } catch {
      // Swallowed — see above.
    }
  }

  async function handleMarkAllRead() {
    if (!token || unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(token);
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // Best-effort — the button stays clickable, nothing rendered breaks.
    } finally {
      setMarkingAll(false);
    }
  }

  if (loadState === "no-session") {
    return (
      <div className="notif-status" role="status">
        Log in to see your notifications. <Link to="/login">Log in</Link>
      </div>
    );
  }

  const visible = tab === "unread" ? items.filter((n) => !n.read) : items;
  const unreadGroup = tab === "all" ? visible.filter((n) => !n.read) : visible;
  const readGroup = tab === "all" ? visible.filter((n) => n.read) : [];

  return (
    <div className="notif-page">
      <header className="notif-page__header">
        <div className="notif-page__titles">
          <h1 className="notif-page__title">Notifications</h1>
          {/* DRAFT COPY (R121): "competitions" added for the maintenance session to confirm. */}
          <p className="notif-page__subtitle">
            Follows, likes, comments, messages, fixtures, results, Contest wins and competitions.
          </p>
        </div>
        <button
          type="button"
          className="notif-mark-all"
          onClick={handleMarkAllRead}
          disabled={unreadCount === 0 || markingAll}
        >
          Mark all as read
        </button>
      </header>

      <div className="notif-tabs">
        <button
          type="button"
          className={`notif-tab ${tab === "all" ? "notif-tab--active" : ""}`}
          onClick={() => setTab("all")}
        >
          All
        </button>
        <button
          type="button"
          className={`notif-tab ${tab === "unread" ? "notif-tab--active" : ""}`}
          onClick={() => setTab("unread")}
        >
          Unread
          {unreadCount > 0 && <span className="notif-tab__badge">{unreadCount}</span>}
        </button>
      </div>

      {loadState === "loading" && (
        <LoadingState variant="section" className="notif-status" label="Loading notifications…" />
      )}

      {loadState === "error" && (
        <p className="notif-status notif-status--error" role="alert">
          Couldn&rsquo;t load your notifications. Please try again shortly.
        </p>
      )}

      {loadState === "loaded" && items.length === 0 && (
        <div className="notif-empty">
          <span className="notif-empty__icon" aria-hidden="true">
            <img className="sn-ink-icon" src={notifBell} alt="" width={40} height={40} />
          </span>
          <p className="notif-empty__title">No notifications yet</p>
          <p className="notif-empty__body">
            When someone follows you, likes or comments on your post, sends you a message, schedules or logs a
            fixture result, or you win a Contest round, you&rsquo;ll see it here.
          </p>
          <p className="notif-empty__soon">
            More notification types, such as mentions and deeper Bants and Contest activity, are on the way.
          </p>
          <button type="button" className="notif-empty__cta" onClick={() => navigate("/community")}>
            Go to your feed
          </button>
        </div>
      )}

      {loadState === "loaded" && visible.length === 0 && items.length > 0 && (
        <p className="notif-status">No unread notifications.</p>
      )}

      {loadState === "loaded" && unreadGroup.length > 0 && (
        <>
          {tab === "all" && <p className="notif-group-label">NEW</p>}
          <div className="notif-list">
            {unreadGroup.map((n) => (
              <NotificationRow key={n.id} notification={n} onOpen={handleOpen} accessToken={token} />
            ))}
          </div>
        </>
      )}

      {readGroup.length > 0 && (
        <>
          <p className="notif-group-label">EARLIER</p>
          <div className="notif-list">
            {readGroup.map((n) => (
              <NotificationRow key={n.id} notification={n} onOpen={handleOpen} accessToken={token} />
            ))}
          </div>
        </>
      )}

      {cursor && loadState === "loaded" && (
        <button type="button" className="notif-load-more" onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}

      {loadMoreError && (
        <p className="notif-status notif-status--error" role="alert">
          {loadMoreError}
        </p>
      )}
    </div>
  );
}
