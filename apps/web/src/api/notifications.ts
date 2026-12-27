// Notifications client -- Build Plan Section 4.7 (the Notifications
// slice). Backs NotificationCentrePage.tsx and Header.tsx's unread badge.
// The full NotificationsModule is merged in services/api
// (sprint-3/notifications-read-api; Decision Log #290) -- every function
// here hits a real endpoint, there is no dummy-data phase.
//
// Follows the api/*.ts convention (api/clubs.ts, api/messaging.ts,
// api/banter.ts, api/grassroots.ts): a shared authedFetch wrapper, a
// typed NotificationsApiError carrying `.status`, API_BASE_URL from
// VITE_API_BASE_URL, a Bearer access-token header on every call,
// cursor-based pagination.
//
// Response shapes mirror services/api/src/modules/notifications/
// notifications.service.ts's NotificationView / NotificationPage exactly
// -- including that `data` is nullable (a stale/orphaned payloadRefId, or
// one of the four types with no stored actor -- see that module's own
// README for the full per-type table) and is structured data, not
// pre-rendered copy (Decision Log #290's own denormalization decision --
// copy stays this app's concern, per the finalized Notification Centre
// design, Decision Log #279).
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:3000";

export interface NotificationActor {
  id: string;
  publicName: string;
}

// like / comment -- payloadRefId is the Post, not an actor. There is
// genuinely no liker/commenter identity anywhere in this data (see
// notifications/README.md's disclosed Decision Log candidate) -- the UI
// can say WHAT was liked/commented on, never WHO did it.
export interface NotificationPost {
  id: string;
  contentText: string;
  authorId: string;
}

export interface NotificationOtherParticipant {
  id: string;
  publicName: string | null;
}

export interface NotificationFixture {
  id: string;
  teamAName: string;
  teamBName: string | null;
  scheduledAt: string;
  status: string;
  result: { scoreA: number; scoreB: number } | null;
  // The second team's id while this fixture still waits for the reader (that team's organiser) to accept it, else
  // null: the team page is where the waiting list is. Absent from an older server.
  waitingTeamId?: string | null;
}

// fixture_declined: the fixture is gone, so the row carries the two teams. Names the declining team and opens the
// creating team's page.
export interface NotificationFixtureDeclined {
  decliningTeam: { id: string; name: string };
  creatingTeam: { id: string; name: string };
}

// fixture_withdrawn: the creating team's organiser took back a fixture that still waited for the reader's team. The fixture is
// gone, so the row carries the two teams. Names the creating team and opens the opposing team's page (the reader's own).
export interface NotificationFixtureWithdrawn {
  creatingTeam: { id: string; name: string };
  opposingTeam: { id: string; name: string };
}

export interface NotificationContestCycle {
  id: string;
  title: string;
}

// match_kickoff: externalRef is the match-centre route param. Team names
// are null while still TBD.
export interface NotificationMatch {
  externalRef: string;
  competition: string;
  homeTeamName: string | null;
  awayTeamName: string | null;
  kickoffTime: string;
  status: string;
}

export type ContestNotificationOutcome = "winners" | "no_winner";

// The three Competition events (R117, services/api competition-notification.copy.ts).
export const COMPETITION_EVENT_TYPES = ["competition_opens", "competition_results", "competition_placed"] as const;
export type CompetitionEventType = (typeof COMPETITION_EVENT_TYPES)[number];

export function isCompetitionEventType(type: string): type is CompetitionEventType {
  return (COMPETITION_EVENT_TYPES as readonly string[]).includes(type);
}

// The seven scheduled Contest event types (services/api contest-notifications, B-122). No push and no
// email: these are in-app rows only.
export const CONTEST_EVENT_TYPES = [
  "contest_week_opens",
  "contest_votes_closing",
  "contest_week_result",
  "contest_finalist",
  "contest_reveal",
  "contest_final_result",
  "contest_upload_reminder",
] as const;
export type ContestEventType = (typeof CONTEST_EVENT_TYPES)[number];

export function isContestEventType(type: string): type is ContestEventType {
  return (CONTEST_EVENT_TYPES as readonly string[]).includes(type);
}

export type NotificationData =
  | { actor: NotificationActor }
  // follow_request: the person who asked, and the request the Approve and Decline buttons act on (null if it is gone).
  | { actor: NotificationActor; request: { id: string; status: string } | null }
  // CH-H35 roster rows (roster_*): the team they are about.
  | { team: { id: string; name: string } }
  // tournament_* (TRN-3A, TRN-3C): the tournament and team names, the player's PUBLIC username, and for a rejected age
  // proof the plain sentence for the reason code. Never a date of birth, an age, a contact detail or the staff note.
  | { tournamentPlayer: { tournamentName: string; teamName: string; publicName: string | null; reason?: { code: string; sentence: string } } }
  // R117. The server also sends `message` and `link`; this app words the row and builds the link itself.
  | { competition: { id: string; name: string } }
  | { match: NotificationMatch }
  | { postId: string }
  | { post: NotificationPost }
  | { conversationId: string; otherParticipant: NotificationOtherParticipant | null }
  | { fixture: NotificationFixture }
  | { fixtureDeclined: NotificationFixtureDeclined }
  | { fixtureWithdrawn: NotificationFixtureWithdrawn }
  // contest_win resolves to just the cycle. The seven scheduled Contest events (B-122, B-123;
  // Decision Log #404 item 16) add `week` (null for the cycle-level events) and, for
  // contest_final_result only, `outcome`.
  | { cycle: NotificationContestCycle; week?: number | null; outcome?: ContestNotificationOutcome }
  // age_milestone: only the milestone key (e.g. 'under_16_lifted') is
  // resolved server-side; copy is this app's concern.
  | { milestone: string }
  // profile_image_rejected (B-214, W8): which image was not approved. The moderator's
  // reason is NOT here; it is on the owner's own GET /users/:id (avatar/cover
  // `rejectionReason`), which is where the row sends them.
  | { image: "avatar" | "cover" }
  // post_media_rejected (B-037, W15; FC10): which file was decided, by media id and
  // kind. The moderator's reason is NOT here; it is on the uploader's own GET /media/uploads/:id, which is
  // where the rejected row sends them (the author's post card shows it).
  | { media: { id: string; kind: "image" | "video" | string } }
  // username_review_decided (B-139 part (c), Decision Log #467): only the outcome. The admin's reason
  // is internal and never reaches the user, and no handle is sent.
  | { usernameReview: { outcome: UsernameReviewOutcome } }
  // moderation_decision (report outcomes, Decision Log #997): which side of the report the reader is on and the
  // outcome, and nothing else. Never the reason, a note, or anything about the other party.
  | { moderation: { side: ModerationNoticeSide; outcome: ModerationNoticeOutcome } };

export type UsernameReviewOutcome = "reinstated" | "declined";

export type ModerationNoticeSide = "reporter" | "reported";
export type ModerationNoticeOutcome =
  | "content_removed"
  | "warning_issued"
  | "user_suspended"
  | "room_deactivated"
  | "dismissed"
  | "appeal_upheld"
  | "appeal_overturned"
  // The report was reopened and has no new decision yet.
  | "under_review";

export interface Notification {
  id: string;
  type: string;
  read: boolean;
  createdAt: string;
  payloadRefId: string | null;
  data: NotificationData | null;
}

export interface NotificationPage {
  items: Notification[];
  nextCursor: string | null;
  unreadCount: number;
}

export interface MarkAllReadResult {
  markedRead: number;
}

export class NotificationsApiError extends Error {
  readonly status?: number;

  constructor(message: string, options?: { status?: number }) {
    super(message);
    this.name = "NotificationsApiError";
    this.status = options?.status;
  }
}

interface AuthedFetchInit {
  method?: string;
  body?: string;
}

async function authedFetch(path: string, accessToken: string, init?: AuthedFetchInit): Promise<Response> {
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      method: init?.method,
      body: init?.body,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
      },
    });
  } catch {
    throw new NotificationsApiError("Couldn't reach the Soccernity server.");
  }
}

// GET /notifications -- the caller's inbox, keyset-paginated
// newest-first. Also returns `unreadCount` (see notifications.service.ts's
// own comment on why this is computed alongside every page, not just via
// the dedicated endpoint below).
export async function listNotifications(accessToken: string, cursor?: string): Promise<NotificationPage> {
  const url = new URL(`${API_BASE_URL}/notifications`);
  if (cursor) url.searchParams.set("cursor", cursor);

  const response = await authedFetch(url.pathname + url.search, accessToken);
  if (!response.ok) {
    throw new NotificationsApiError(`Couldn't load your notifications (${response.status}).`, {
      status: response.status,
    });
  }
  return (await response.json()) as NotificationPage;
}

// GET /notifications/unread-count -- a single COUNT query, cheap enough
// to call on every page load for the Navbar avatar's "Has Unread" dot and
// the account dropdown / drawer's numeric badge.
export async function getUnreadCount(accessToken: string): Promise<number> {
  const response = await authedFetch("/notifications/unread-count", accessToken);
  if (!response.ok) {
    throw new NotificationsApiError(`Couldn't load your unread count (${response.status}).`, {
      status: response.status,
    });
  }
  const body = (await response.json()) as { unreadCount: number };
  return body.unreadCount;
}

// PATCH /notifications/:id/read -- marks one notification read.
// Idempotent; returns the resolved item so the caller can update its own
// list from the response with no refetch.
export async function markNotificationRead(accessToken: string, notificationId: string): Promise<Notification> {
  const response = await authedFetch(`/notifications/${notificationId}/read`, accessToken, { method: "PATCH" });
  if (!response.ok) {
    throw new NotificationsApiError(`Couldn't mark that notification read (${response.status}).`, {
      status: response.status,
    });
  }
  return (await response.json()) as Notification;
}

// PATCH /notifications/read-all -- marks every unread row read for the
// caller.
export async function markAllNotificationsRead(accessToken: string): Promise<MarkAllReadResult> {
  const response = await authedFetch("/notifications/read-all", accessToken, { method: "PATCH" });
  if (!response.ok) {
    throw new NotificationsApiError(`Couldn't mark your notifications read (${response.status}).`, {
      status: response.status,
    });
  }
  return (await response.json()) as MarkAllReadResult;
}
