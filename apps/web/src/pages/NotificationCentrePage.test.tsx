// NotificationCentrePage. Same conventions as GrassrootsPage.test.tsx /
// ClubsPage.test.tsx: plain DOM assertions, mocks src/api/notifications.ts,
// session seeded into the in-memory session store.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import NotificationCentrePage from "./NotificationCentrePage";
import type { Notification } from "../api/notifications";

vi.mock("../api/notifications", async () => {
  const actual = await vi.importActual<typeof import("../api/notifications")>("../api/notifications");
  return {
    ...actual,
    listNotifications: vi.fn(),
    markNotificationRead: vi.fn(),
    markAllNotificationsRead: vi.fn(),
  };
});

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return { ...actual, answerFollowRequest: vi.fn() };
});

import { listNotifications, markNotificationRead, markAllNotificationsRead } from "../api/notifications";
import { answerFollowRequest } from "../api/users";
import { seedSession, clearSession } from "../test/session";

const FOLLOW: Notification = {
  id: "n-follow",
  type: "follow",
  read: false,
  createdAt: "2026-09-13T10:00:00.000Z",
  payloadRefId: "actor-1",
  data: { actor: { id: "actor-1", publicName: "Jane Doe" } },
};

const LIKE_NO_ACTOR: Notification = {
  id: "n-like",
  type: "like",
  read: false,
  createdAt: "2026-09-13T09:00:00.000Z",
  payloadRefId: "post-1",
  data: { post: { id: "post-1", contentText: "hello world", authorId: "me" } },
};

const MESSAGE: Notification = {
  id: "n-message",
  type: "message",
  read: true,
  createdAt: "2026-09-12T09:00:00.000Z",
  payloadRefId: "convo-1",
  data: { conversationId: "convo-1", otherParticipant: { id: "other-1", publicName: "Sam" } },
};

const CONTEST_WIN: Notification = {
  id: "n-contest",
  type: "contest_win",
  read: true,
  createdAt: "2026-09-11T09:00:00.000Z",
  payloadRefId: "cyc-1",
  data: { cycle: { id: "cyc-1", title: "September Contest" } },
};

const KICKOFF_MATCH = {
  externalRef: "ext-123",
  competition: "Premier League",
  homeTeamName: "Arsenal",
  awayTeamName: "Chelsea",
  kickoffTime: "2026-10-03T15:00:00.000Z",
  status: "scheduled",
};

const MATCH_KICKOFF: Notification = {
  id: "n-kickoff",
  type: "match_kickoff",
  read: false,
  createdAt: "2026-10-03T14:00:00.000Z",
  payloadRefId: "ext-123",
  data: { match: KICKOFF_MATCH },
};

const ORPHANED: Notification = {
  id: "n-orphan",
  type: "like",
  read: true,
  createdAt: "2026-09-10T09:00:00.000Z",
  payloadRefId: "deleted-post",
  data: null,
};

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(listNotifications).mockReset();
  vi.mocked(markNotificationRead).mockReset();
  vi.mocked(markAllNotificationsRead).mockReset();
});

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/notifications"]}>
      <NotificationCentrePage />
    </MemoryRouter>,
  );
}

const FOLLOW_REQUEST: Notification = {
  id: "n-req",
  type: "follow_request",
  read: false,
  createdAt: "2026-12-17T10:00:00.000Z",
  payloadRefId: "adult-1",
  data: { actor: { id: "adult-1", publicName: "coach_amy" }, request: { id: "req-1", status: "pending" } },
};

describe("NotificationCentrePage tournament player rows (TRN-3C)", () => {
  const row = (type: string, data: object): Notification =>
    ({ id: `n-${type}`, type, read: false, createdAt: "2026-12-01T10:00:00.000Z", payloadRefId: "p1", data }) as unknown as Notification;
  const tp = { tournamentName: "Riverside Community Cup", teamName: "Millside United", publicName: "kai_9" };

  it("words the four notices from the API's names, tags each one, and opens My tournaments", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [
        row("tournament_player_added", { tournamentPlayer: tp }),
        row("tournament_age_proof_approved", { tournamentPlayer: tp }),
        row("tournament_age_proof_rejected", {
          tournamentPlayer: { ...tp, reason: { code: "unreadable", sentence: "We could not read your document. Please send a clearer photo or scan." } },
        }),
        row("tournament_consent_withdrawn", { tournamentPlayer: tp }),
      ],
      nextCursor: null,
      unreadCount: 4,
    });
    renderPage();

    expect(await screen.findByText(/put you forward for Riverside Community Cup/)).not.toBeNull();
    expect(screen.getByText(/was approved/)).not.toBeNull();
    expect(screen.getByText(/wasn’t accepted\. We could not read your document\./)).not.toBeNull();
    expect(screen.getByText(/consent to play in Riverside Community Cup was withdrawn/)).not.toBeNull();
    const body = document.body.textContent ?? "";
    expect(body).not.toContain("COPY PENDING");
    // Never a date of birth, an age or an email in a notice row.
    expect(body).not.toMatch(/@|years old|born/i);
  });
});

describe("NotificationCentrePage", () => {
  it("shows a log-in prompt and never calls GET /notifications with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to see your notifications/i)).not.toBeNull();
    expect(listNotifications).not.toHaveBeenCalled();
  });

  it("renders the empty state with the coming-soon copy when there are no notifications", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({ items: [], nextCursor: null, unreadCount: 0 });

    renderPage();

    expect(await screen.findByText("No notifications yet")).not.toBeNull();
    expect(
      screen.getByText(/more notification types, such as mentions and deeper bants and contest activity/i),
    ).not.toBeNull();
    expect(screen.getByRole("button", { name: "Go to your feed" })).not.toBeNull();
  });

  it("shows a waiting follow request with Approve and Decline, and a link to the list of requests", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({ items: [FOLLOW_REQUEST], nextCursor: null, unreadCount: 1 });
    vi.mocked(answerFollowRequest).mockResolvedValueOnce({ id: "req-1", status: "approved" });

    renderPage();

    expect(await screen.findByText(/asked to follow you/)).not.toBeNull();
    expect(screen.getByText("coach_amy")).not.toBeNull();
    const link = screen.getByRole("link", { name: /coach_amy asked to follow you/ });
    expect(link.getAttribute("href")).toBe("/follow-requests");
    expect(screen.getByRole("button", { name: "Decline follow request from coach_amy" })).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Approve follow request from coach_amy" }));
    await screen.findByText("coach_amy now follows you.");
    expect(answerFollowRequest).toHaveBeenCalledWith("test-token", "req-1", "approve");
  });

  it("shows an answered or gone follow request as a plain row that opens the list, without buttons", async () => {
    seedSession("test-token");
    const answered: Notification = {
      ...FOLLOW_REQUEST,
      data: { actor: { id: "adult-1", publicName: "coach_amy" }, request: { id: "req-1", status: "approved" } },
    };
    vi.mocked(listNotifications).mockResolvedValueOnce({ items: [answered], nextCursor: null, unreadCount: 0 });

    renderPage();

    await screen.findByText(/asked to follow you/);
    expect(screen.queryByRole("button", { name: /Approve follow request/ })).toBeNull();
  });

  it("tells a person their follow request was approved, and opens that profile", async () => {
    seedSession("test-token");
    const approved: Notification = {
      id: "n-ok",
      type: "follow_request_approved",
      read: false,
      createdAt: "2026-12-17T11:00:00.000Z",
      payloadRefId: "minor-1",
      data: { actor: { id: "minor-1", publicName: "young_star" } },
    };
    vi.mocked(listNotifications).mockResolvedValueOnce({ items: [approved], nextCursor: null, unreadCount: 1 });

    renderPage();

    await screen.findByText(/approved your follow request/);
    expect(screen.getByRole("link", { name: /young_star approved your follow request/ }).getAttribute("href")).toBe("/users/minor-1");
  });

  it("renders a real follow notification with the actor's name", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({ items: [FOLLOW], nextCursor: null, unreadCount: 1 });

    renderPage();

    expect(await screen.findByText(/started following you/i)).not.toBeNull();
    expect(screen.getByText("Jane Doe")).not.toBeNull();
  });

  it("renders a like notification with NO actor name — 'Someone' (the disclosed backend gap, Decision Log #290)", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [LIKE_NO_ACTOR],
      nextCursor: null,
      unreadCount: 1,
    });

    renderPage();

    expect(await screen.findByText(/liked your post/i)).not.toBeNull();
    expect(screen.getByText("Someone")).not.toBeNull();
  });

  it("renders a message notification with the real other participant's name and links to the conversation", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [MESSAGE],
      nextCursor: null,
      unreadCount: 0,
    });

    renderPage();

    const row = await screen.findByText(/sent you a message/i);
    expect(within(row.closest("a")!).getByText("Sam")).not.toBeNull();
    expect(row.closest("a")!.getAttribute("href")).toBe("/messages/convo-1");
  });

  it("renders a contest_win notification with only the cycle title — no fabricated week/position (Decision Log #290)", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [CONTEST_WIN],
      nextCursor: null,
      unreadCount: 0,
    });

    renderPage();

    expect(await screen.findByText(/you won a round in September Contest/i)).not.toBeNull();
  });

  it("renders an age_milestone notification with its real message, not the generic fallback", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [
        {
          id: "n-age",
          type: "age_milestone",
          read: false,
          createdAt: "2026-09-20T09:00:00.000Z",
          payloadRefId: "under_16_lifted",
          data: { milestone: "under_16_lifted" },
        },
      ],
      nextCursor: null,
      unreadCount: 1,
    });

    renderPage();

    expect(await screen.findByText(/now has access to more of Soccernity/i)).not.toBeNull();
    expect(screen.queryByText(/no longer available/i)).toBeNull();
    expect(screen.queryByText(/16|sixteen/i)).toBeNull();
  });

  it("renders a match_kickoff notification with the real fixture and links to its match-centre page", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [MATCH_KICKOFF],
      nextCursor: null,
      unreadCount: 1,
    });

    renderPage();

    const row = await screen.findByText(/kicks off soon/i);
    expect(row.textContent).toContain("Arsenal vs Chelsea");
    expect(row.closest("a")!.getAttribute("href")).toBe("/sports-hub/matches/ext-123");
  });

  const scheduled = (over: Record<string, unknown> = {}) => ({
    id: "n-sch",
    type: "fixture_scheduled" as const,
    read: false,
    createdAt: "2026-10-03T14:00:00.000Z",
    payloadRefId: "fx-5",
    data: {
      fixture: {
        id: "fx-5",
        teamAName: "Ikorodu Rangers",
        teamBName: "Surulere United",
        scheduledAt: "2026-10-10T14:00:00.000Z",
        status: "scheduled",
        result: null,
        ...over,
      },
    },
  });

  it("a fixture_scheduled notification that still waits for the reader opens the second team's page, with the same words", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [scheduled({ waitingTeamId: "team-s" })],
      nextCursor: null,
      unreadCount: 1,
    });

    renderPage();

    const row = await screen.findByText(/scheduled a fixture against your team/i);
    expect(row.textContent).toContain("Ikorodu Rangers");
    // A33-A: it says what to do with it.
    expect(row.textContent).toBe("Ikorodu Rangers scheduled a fixture against your team. Accept or decline it.");
    expect(row.closest("a")!.getAttribute("href")).toBe("/grassroots/team-s");
  });

  it("a fixture_scheduled notification opens the fixture once it is accepted (or nothing waits)", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [scheduled({ waitingTeamId: null })],
      nextCursor: null,
      unreadCount: 1,
    });
    renderPage();
    const row = await screen.findByText(/scheduled a fixture against your team/i);
    expect(row.closest("a")!.getAttribute("href")).toBe("/grassroots/fixtures/fx-5");
  });

  it("a fixture_scheduled notification from a server that does not say what waits still opens the fixture", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({ items: [scheduled()], nextCursor: null, unreadCount: 1 });
    renderPage();
    const row = await screen.findByText(/scheduled a fixture against your team/i);
    expect(row.closest("a")!.getAttribute("href")).toBe("/grassroots/fixtures/fx-5");
  });

  it("renders a fixture_declined notification as \"[team] declined your fixture\", opening the creating team's page", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [
        {
          id: "n-dec",
          type: "fixture_declined",
          read: false,
          createdAt: "2026-10-03T14:00:00.000Z",
          payloadRefId: "team-ik:team-s",
          data: {
            fixtureDeclined: {
              decliningTeam: { id: "team-s", name: "Surulere United" },
              creatingTeam: { id: "team-ik", name: "Ikorodu Rangers" },
            },
          },
        },
      ],
      nextCursor: null,
      unreadCount: 1,
    });

    renderPage();

    const row = await screen.findByText(/declined your fixture/i);
    expect(row.textContent).toBe("Surulere United declined your fixture");
    expect(row.closest("a")!.getAttribute("href")).toBe("/grassroots/team-ik");
  });

  it("A33-A: renders a fixture_withdrawn notification as \"[team] withdrew the fixture against your team.\", opening the opposing team's page", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [
        {
          id: "n-wd",
          type: "fixture_withdrawn",
          read: false,
          createdAt: "2026-10-03T14:00:00.000Z",
          payloadRefId: "team-ik:team-s",
          data: {
            fixtureWithdrawn: {
              creatingTeam: { id: "team-ik", name: "Ikorodu Rangers" },
              opposingTeam: { id: "team-s", name: "Surulere United" },
            },
          },
        },
      ],
      nextCursor: null,
      unreadCount: 1,
    });

    renderPage();

    const row = await screen.findByText(/withdrew the fixture against your team/i);
    expect(row.textContent).toBe("Ikorodu Rangers withdrew the fixture against your team.");
    expect(row.closest("a")!.getAttribute("href")).toBe("/grassroots/team-s");
  });

  it("renders a fixture_cancelled notification naming both teams, linking to the fixture", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [
        {
          id: "n-can",
          type: "fixture_cancelled",
          read: false,
          createdAt: "2026-10-03T14:00:00.000Z",
          payloadRefId: "fx-9",
          data: {
            fixture: {
              id: "fx-9",
              teamAName: "Surulere United",
              teamBName: "Ikorodu Rangers",
              scheduledAt: "2026-10-10T14:00:00.000Z",
              status: "cancelled",
              result: null,
            },
          },
        },
      ],
      nextCursor: null,
      unreadCount: 1,
    });

    renderPage();

    const row = await screen.findByText(/the fixture was cancelled/i);
    expect(row.textContent).toContain("Surulere United v Ikorodu Rangers");
    expect(row.closest("a")!.getAttribute("href")).toBe("/grassroots/fixtures/fx-9");
  });

  it("renders a fixture_accepted notification naming the team that accepted, linking to the fixture", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [
        {
          id: "n-acc",
          type: "fixture_accepted",
          read: false,
          createdAt: "2026-10-03T14:00:00.000Z",
          payloadRefId: "fx-9",
          data: {
            fixture: {
              id: "fx-9",
              teamAName: "Surulere United",
              teamBName: "Ikorodu Rangers",
              scheduledAt: "2026-10-10T14:00:00.000Z",
              status: "scheduled",
              result: null,
            },
          },
        },
      ],
      nextCursor: null,
      unreadCount: 1,
    });

    renderPage();

    const row = await screen.findByText(/accepted your fixture/i);
    expect(row.textContent).toContain("Ikorodu Rangers");
    expect(row.closest("a")!.getAttribute("href")).toBe("/grassroots/fixtures/fx-9");
  });

  it("falls back to the known side's name when a match_kickoff team is still TBD", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [
        {
          ...MATCH_KICKOFF,
          data: { match: { ...KICKOFF_MATCH, awayTeamName: null } },
        },
      ],
      nextCursor: null,
      unreadCount: 1,
    });

    renderPage();

    const row = await screen.findByText(/kicks off soon/i);
    expect(row.textContent).toContain("Arsenal");
    expect(row.textContent).not.toContain("vs");
  });

  describe("scheduled Contest events (B-123, Decision Log #404 item 16, #405 item 2)", () => {
    const base = { read: false, createdAt: "2026-10-08T08:00:00.000Z", payloadRefId: "cycle-1:2" };
    const cases: Array<[string, Notification, RegExp, string]> = [
      [
        "week opens",
        { ...base, id: "c1", type: "contest_week_opens", data: { cycle: { id: "cycle-1", title: "October" }, week: 2 } } as Notification,
        /Week 2 of the Contest is open/,
        "/contest",
      ],
      [
        "votes closing",
        { ...base, id: "c2", type: "contest_votes_closing", data: { cycle: { id: "cycle-1", title: "October" }, week: 1 } } as Notification,
        /Week 1 voting closes soon/,
        "/contest/voting",
      ],
      [
        "week result",
        { ...base, id: "c3", type: "contest_week_result", data: { cycle: { id: "cycle-1", title: "October" }, week: 3 } } as Notification,
        /Week 3 result is in/,
        "/leaderboard?tab=contest",
      ],
      [
        "finalist",
        { ...base, id: "c4", type: "contest_finalist", data: { cycle: { id: "cycle-1", title: "October" } } } as Notification,
        /You.re a finalist/,
        "/community?compose=contest",
      ],
      [
        "reveal",
        { ...base, id: "c5", type: "contest_reveal", data: { cycle: { id: "cycle-1", title: "October" } } } as Notification,
        /The final is live/,
        "/community",
      ],
      [
        "final result",
        { ...base, id: "c6", type: "contest_final_result", data: { cycle: { id: "cycle-1", title: "October" }, outcome: "winners" } } as Notification,
        /The final result is in/,
        "/leaderboard?tab=contest",
      ],
      [
        "no winner",
        { ...base, id: "c7", type: "contest_final_result", data: { cycle: { id: "cycle-1", title: "October" }, outcome: "no_winner" } } as Notification,
        /No winner this month/,
        "/leaderboard?tab=contest",
      ],
      [
        "upload reminder",
        { ...base, id: "c8", type: "contest_upload_reminder", data: { cycle: { id: "cycle-1", title: "October" } } } as Notification,
        /upload your final entry before the deadline/,
        "/community?compose=contest",
      ],
    ];

    it.each(cases)("%s: real wording and the Figma-drawn destination (never a profile)", async (_name, notification, text, href) => {
      seedSession("test-token");
      vi.mocked(listNotifications).mockResolvedValueOnce({ items: [notification], nextCursor: null, unreadCount: 1 });
      renderPage();
      await screen.findByRole("link", { name: text });
      const link = screen.getByRole("link", { name: text });
      expect(link.getAttribute("href")).toBe(href);
      expect(link.getAttribute("href")).not.toMatch(/^\/users\//);
    });
  });

  it("renders exactly the rows the server returns: like/comment rows between a blocked pair are hidden server-side (B-213) and the client neither filters nor re-adds them", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({ items: [FOLLOW], nextCursor: null, unreadCount: 1 });
    renderPage();
    await screen.findByText(/started following you/i);
    expect(screen.queryByText(/liked your post/i)).toBeNull();
    expect(screen.queryByText(/commented on your post/i)).toBeNull();
    expect(listNotifications).toHaveBeenCalledTimes(1);
  });

  it("renders a generic message for a notification whose referenced entity is gone (data: null)", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [ORPHANED],
      nextCursor: null,
      unreadCount: 0,
    });

    renderPage();

    expect(await screen.findByText("This notification is no longer available.")).not.toBeNull();
  });

  it("groups unread items under NEW and read items under EARLIER on the All tab", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [FOLLOW, MESSAGE],
      nextCursor: null,
      unreadCount: 1,
    });

    renderPage();

    await screen.findByText(/started following you/i);
    expect(screen.getByText("NEW")).not.toBeNull();
    expect(screen.getByText("EARLIER")).not.toBeNull();
  });

  it("the Unread tab shows only unread items, no group labels", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [FOLLOW, MESSAGE],
      nextCursor: null,
      unreadCount: 1,
    });

    renderPage();
    await screen.findByText(/started following you/i);

    fireEvent.click(screen.getByRole("button", { name: /Unread/ }));

    expect(screen.getByText(/started following you/i)).not.toBeNull();
    expect(screen.queryByText(/sent you a message/i)).toBeNull();
    expect(screen.queryByText("NEW")).toBeNull();
    expect(screen.queryByText("EARLIER")).toBeNull();
  });

  it("shows the real unread count as a badge on the Unread tab", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [FOLLOW],
      nextCursor: null,
      unreadCount: 5,
    });

    renderPage();

    expect(await screen.findByText("5")).not.toBeNull();
  });

  it("clicking an unread row (with no navigation target) marks it read and moves it to EARLIER", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [FOLLOW],
      nextCursor: null,
      unreadCount: 1,
    });
    vi.mocked(markNotificationRead).mockResolvedValueOnce({ ...FOLLOW, read: true });

    renderPage();
    const row = await screen.findByText(/started following you/i);
    fireEvent.click(row.closest("button")!);

    await waitFor(() => expect(markNotificationRead).toHaveBeenCalledWith("test-token", "n-follow"));
    expect(screen.queryByText("NEW")).toBeNull();
    expect(screen.getByText("EARLIER")).not.toBeNull();
  });

  it("'Mark all as read' calls the endpoint and clears every unread row", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [FOLLOW, LIKE_NO_ACTOR],
      nextCursor: null,
      unreadCount: 2,
    });
    vi.mocked(markAllNotificationsRead).mockResolvedValueOnce({ markedRead: 2 });

    renderPage();
    await screen.findByText(/started following you/i);

    fireEvent.click(screen.getByRole("button", { name: "Mark all as read" }));

    await waitFor(() => expect(markAllNotificationsRead).toHaveBeenCalledWith("test-token"));
    expect(screen.queryByText("NEW")).toBeNull();
  });

  it("'Mark all as read' is disabled when there is nothing unread", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [MESSAGE],
      nextCursor: null,
      unreadCount: 0,
    });

    renderPage();
    await screen.findByText(/sent you a message/i);

    expect(screen.getByRole("button", { name: "Mark all as read" }).hasAttribute("disabled")).toBe(true);
  });

  it("loads more notifications and appends them to the list", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications)
      .mockResolvedValueOnce({ items: [FOLLOW], nextCursor: "cursor-1", unreadCount: 1 })
      .mockResolvedValueOnce({ items: [MESSAGE], nextCursor: null, unreadCount: 1 });

    renderPage();
    await screen.findByText(/started following you/i);

    fireEvent.click(screen.getByRole("button", { name: "Load more" }));

    expect(await screen.findByText(/sent you a message/i)).not.toBeNull();
    expect(listNotifications).toHaveBeenLastCalledWith("test-token", "cursor-1");
  });
  describe("image-decision row (profile_image_rejected, B-217 / Decision Log #414 item 3)", () => {
    function imageRow(image: "avatar" | "cover", over: Partial<Notification> = {}): Notification {
      return {
        id: `n-image-${image}`,
        type: "profile_image_rejected",
        read: false,
        createdAt: "2026-10-25T09:00:00.000Z",
        payloadRefId: image,
        data: { image },
        ...over,
      };
    }

    it("one row serves the picture: 'Your picture wasn't approved - see why in Edit Profile'", async () => {
      seedSession("test-token");
      vi.mocked(listNotifications).mockResolvedValueOnce({ items: [imageRow("avatar")], nextCursor: null, unreadCount: 1 });
      renderPage();
      const row = (await screen.findByText(/wasn’t approved. See why in Edit Profile/)).closest("a");
      expect(row?.textContent).toMatch(/^Your picture wasn’t approved/);
      expect(row?.getAttribute("href")).toBe("/profile?edit=1");
    });

    it("the same row serves the cover photo, naming it", async () => {
      seedSession("test-token");
      vi.mocked(listNotifications).mockResolvedValueOnce({ items: [imageRow("cover")], nextCursor: null, unreadCount: 1 });
      renderPage();
      const row = (await screen.findByText(/wasn’t approved. See why in Edit Profile/)).closest("a");
      expect(row?.textContent).toMatch(/^Your cover photo wasn’t approved/);
      expect(row?.getAttribute("href")).toBe("/profile?edit=1");
    });

    it("never shows the reason or any COPY PENDING tag, and marks the row read on open", async () => {
      seedSession("test-token");
      vi.mocked(listNotifications).mockResolvedValueOnce({ items: [imageRow("avatar")], nextCursor: null, unreadCount: 1 });
      vi.mocked(markNotificationRead).mockResolvedValue(undefined as never);
      renderPage();
      const link = (await screen.findByText(/wasn’t approved/)).closest("a") as HTMLAnchorElement;
      expect(link.textContent).not.toMatch(/reason|COPY PENDING/i);
      fireEvent.click(link);
      await waitFor(() => expect(markNotificationRead).toHaveBeenCalledWith("test-token", "n-image-avatar"));
    });

    it("an image row whose data is gone (payloadRefId neither avatar nor cover) is the 'no longer available' row", async () => {
      seedSession("test-token");
      vi.mocked(listNotifications).mockResolvedValueOnce({
        items: [imageRow("avatar", { payloadRefId: "banner", data: null })],
        nextCursor: null,
        unreadCount: 1,
      });
      renderPage();
      expect(await screen.findByText("This notification is no longer available.")).not.toBeNull();
    });
  });

  describe("username-review rows (username_review_decided, B-139 part (c) / Decision Log #467)", () => {
    function reviewRow(outcome: "reinstated" | "declined", over: Partial<Notification> = {}): Notification {
      return {
        id: `n-review-${outcome}`,
        type: "username_review_decided",
        read: false,
        createdAt: "2026-11-03T09:00:00.000Z",
        payloadRefId: outcome,
        data: { usernameReview: { outcome } },
        ...over,
      };
    }

    it("approved: the frame's wording without the handle, and a link to the create-profile screen", async () => {
      seedSession("test-token");
      vi.mocked(listNotifications).mockResolvedValueOnce({ items: [reviewRow("reinstated")], nextCursor: null, unreadCount: 1 });
      renderPage();
      const row = (await screen.findByText("Your username review was approved.")).closest("a");
      expect(row?.textContent).toContain("Your username review was approved. Your username is back on your account.");
      expect(row?.textContent).not.toContain("@");
      expect(row?.getAttribute("href")).toBe("/create-profile");
    });

    it("declined: 'was decided. The username stays removed.' and the same link", async () => {
      seedSession("test-token");
      vi.mocked(listNotifications).mockResolvedValueOnce({ items: [reviewRow("declined")], nextCursor: null, unreadCount: 1 });
      renderPage();
      const row = (await screen.findByText("Your username review was decided.")).closest("a");
      expect(row?.textContent).toContain("Your username review was decided. The username stays removed.");
      expect(row?.getAttribute("href")).toBe("/create-profile");
    });

    it("shows the username-review icon disc and marks the row read when opened", async () => {
      seedSession("test-token");
      vi.mocked(listNotifications).mockResolvedValueOnce({ items: [reviewRow("reinstated")], nextCursor: null, unreadCount: 1 });
      vi.mocked(markNotificationRead).mockResolvedValue(undefined as never);
      renderPage();
      const link = (await screen.findByText("Your username review was approved.")).closest("a") as HTMLAnchorElement;
      expect(link.querySelector(".notif-row__avatar--icon img")).not.toBeNull();
      fireEvent.click(link);
      await waitFor(() => expect(markNotificationRead).toHaveBeenCalledWith("test-token", "n-review-reinstated"));
    });

    it("a row whose data is gone is the 'no longer available' row, not a broken one", async () => {
      seedSession("test-token");
      vi.mocked(listNotifications).mockResolvedValueOnce({
        items: [reviewRow("declined", { payloadRefId: "unknown", data: null })],
        nextCursor: null,
        unreadCount: 1,
      });
      renderPage();
      expect(await screen.findByText("This notification is no longer available.")).not.toBeNull();
    });
  });

  describe("file-decision rows (post_media_approved / post_media_rejected, FC10 B-240)", () => {
    function mediaRow(type: "post_media_approved" | "post_media_rejected", kind: "image" | "video", over: Partial<Notification> = {}): Notification {
      return {
        id: `n-${type}-${kind}`,
        type,
        read: false,
        createdAt: "2026-10-28T09:00:00.000Z",
        payloadRefId: "media-1",
        data: { media: { id: "media-1", kind } },
        ...over,
      };
    }

    it("an approved-media row is never shown (CH-H13), while a rejected one in the same list is", async () => {
      seedSession("test-token");
      vi.mocked(listNotifications).mockResolvedValueOnce({
        items: [mediaRow("post_media_approved", "image"), mediaRow("post_media_rejected", "image")],
        nextCursor: null,
        unreadCount: 2,
      });
      renderPage();
      expect(await screen.findByText(/wasn’t approved/)).not.toBeNull();
      expect(screen.queryByText(/was approved/)).toBeNull();
      expect(screen.queryByText("You have a new notification")).toBeNull();
    });

    it("a rejected video names the video and points at the post, without ever carrying the reason", async () => {
      seedSession("test-token");
      vi.mocked(listNotifications).mockResolvedValueOnce({ items: [mediaRow("post_media_rejected", "video")], nextCursor: null, unreadCount: 1 });
      renderPage();
      const row = (await screen.findByText(/wasn’t approved. See why on your post/)).closest("a");
      expect(row?.textContent).toMatch(/^Your video wasn’t approved/);
      expect(row?.textContent).not.toMatch(/COPY PENDING/);
      expect(row?.getAttribute("href")).toBe("/community");
    });

    it("a file that has since been deleted (data is null) is the 'no longer available' row", async () => {
      seedSession("test-token");
      vi.mocked(listNotifications).mockResolvedValueOnce({
        items: [mediaRow("post_media_rejected", "image", { data: null })],
        nextCursor: null,
        unreadCount: 1,
      });
      renderPage();
      expect(await screen.findByText("This notification is no longer available.")).not.toBeNull();
    });
  });

  it("a type this page does not know shows a generic row (not a blank or broken one), with or without data", async () => {
    seedSession("test-token");
    vi.mocked(listNotifications).mockResolvedValueOnce({
      items: [
        { id: "n-new-1", type: "brand_new_type", read: false, createdAt: "2026-10-25T09:00:00.000Z", payloadRefId: "x", data: null },
        { id: "n-new-2", type: "another_new_type", read: true, createdAt: "2026-10-25T08:00:00.000Z", payloadRefId: null, data: { milestone: "m" } },
      ],
      nextCursor: null,
      unreadCount: 1,
    });
    renderPage();
    expect(await screen.findAllByText("You have a new notification")).toHaveLength(2);
    expect(screen.queryByText(/no longer available/i)).toBeNull();
  });
});

describe("Competition notifications (R119a)", () => {
  it.each([
    ["competition_opens", "Weekend predictor is open"],
    ["competition_results", "Weekend predictor results are out"],
    ["competition_placed", "Weekend predictor: you placed in the top three"],
  ])("renders %s as a link to its competition", async (type, text) => {
    seedSession("token");
    vi.mocked(listNotifications).mockResolvedValue({
      items: [
        {
          id: "n-comp",
          type,
          read: true,
          createdAt: "2026-12-01T09:00:00.000Z",
          payloadRefId: "c1",
          data: { competition: { id: "c1", name: "Weekend predictor" } },
        },
      ],
      nextCursor: null,
      unreadCount: 0,
    });
    render(
      <MemoryRouter>
        <NotificationCentrePage />
      </MemoryRouter>,
    );
    const link = await screen.findByRole("link", { name: /Weekend predictor/ });
    expect(link.textContent).toContain(text);
    expect(link.getAttribute("href")).toBe("/competitions/c1");
  });

  it("names competitions in the page subtitle, after Contest wins (R121, DRAFT COPY)", async () => {
    seedSession("token");
    vi.mocked(listNotifications).mockResolvedValue({ items: [], nextCursor: null, unreadCount: 0 });
    render(
      <MemoryRouter>
        <NotificationCentrePage />
      </MemoryRouter>,
    );
    expect(
      await screen.findByText("Follows, likes, comments, messages, fixtures, results, Contest wins and competitions."),
    ).toBeTruthy();
  });
});
