// Follows ClubsPage.test.tsx / CommunityPage.test.tsx's pattern -- plain
// DOM assertions, mocks src/api/clubs.ts rather than hitting the network,
// session seeded directly into the in-memory session store. The boards' APIs are mocked here; the
// Competition tab's own states are in leaderboard/CompetitionBoard.test.tsx.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import LeaderboardPage from "./LeaderboardPage";
import type { ClubSummary } from "../api/clubs";

vi.mock("../api/clubs", async () => {
  const actual = await vi.importActual<typeof import("../api/clubs")>("../api/clubs");
  return {
    ...actual,
    listClubs: vi.fn(),
  };
});

vi.mock("../api/leaderboard", async () => {
  const actual = await vi.importActual<typeof import("../api/leaderboard")>("../api/leaderboard");
  return {
    ...actual,
    getLeaderboard: vi.fn(),
  };
});

vi.mock("../api/competitions", async () => {
  const actual = await vi.importActual<typeof import("../api/competitions")>("../api/competitions");
  return {
    ...actual,
    listLeaderboardCompetitions: vi.fn(async () => ({ items: [], nextCursor: null })),
  };
});

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return {
    ...actual,
    getUser: vi.fn(),
  };
});

import { getUser } from "../api/users";
import type { UserProfile } from "../api/users";

function profileWithRepresented(club: { id: string; name: string } | null): UserProfile {
  return {
    id: "user-1",
    email: "fan@example.com",
    phone: null,
    displayName: "Fan",
    username: null,
    publicName: "Fan",
    dateOfBirth: "1998-07-04",
    isMinor: false,
    role: "fan",
    verificationStatus: "unverified",
    profileComplete: true,
    guardianConsentStatus: "not_applicable",
    nextStep: "none",
    createdAt: new Date().toISOString(),
    clubAffiliationId: null,
    isTeamOrganiser: false,
    representedClub: club,
    bio: null,
    preferredClub: null,
    profileCountry: null,
    avatar: null,
    cover: null,
  };
}

vi.mock("../api/contest", async () => {
  const actual = await vi.importActual<typeof import("../api/contest")>("../api/contest");
  return {
    ...actual,
    getCurrentContest: vi.fn(),
  };
});

import { listClubs } from "../api/clubs";
import { getCurrentContest } from "../api/contest";
import { getLeaderboard } from "../api/leaderboard";
import type { LeaderboardPage as LeaderboardPageData } from "../api/leaderboard";
import type { CurrentContestResponse } from "../api/contest";
import { openContest, roundSummary } from "./contest/contestFixtures";
import { seedSession, clearSession } from "../test/session";

function contestResponse(overrides: Partial<CurrentContestResponse> = {}): CurrentContestResponse {
  return openContest({
    weeklyWinners: [
      { weekNumber: 1, position: 1, userId: "u1", publicName: "Emeka John", entryId: "e1", postId: "p1" },
      { weekNumber: 1, position: 2, userId: "u2", publicName: "Chukwu James", entryId: "e2", postId: "p2" },
    ],
    ...overrides,
  });
}

const LB_PAGE: LeaderboardPageData = {
  items: [
    { userId: "u1", publicName: "Emeka John", points: 4860, rank: 1 },
    { userId: "u2", publicName: "Chukwu James", points: 4512, rank: 2 },
    { userId: "user-1", publicName: "Adeniyi Christiana", points: 3102, rank: 3 },
  ],
  nextCursor: null,
};

function base64UrlEncode(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fakeAccessToken(sub = "user-1"): string {
  return `${base64UrlEncode({ alg: "none" })}.${base64UrlEncode({ sub, role: "fan" })}.sig`;
}

const IKOYI: ClubSummary = {
  id: "club-ikoyi",
  name: "Ikoyi Rovers FC",
  league: "Lagos Sunday League",
  country: "Nigeria",
  logoUrl: null,
  memberCount: 40,
  joined: true,
};

const PORT_HARCOURT: ClubSummary = {
  id: "club-ph",
  name: "Port Harcourt Blues",
  league: null,
  country: null,
  logoUrl: null,
  memberCount: 12,
  joined: true,
};

const NOT_JOINED: ClubSummary = {
  id: "club-other",
  name: "Yaba Athletic",
  league: null,
  country: null,
  logoUrl: null,
  memberCount: 5,
  joined: false,
};

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(listClubs).mockReset();
  vi.mocked(getCurrentContest).mockReset();
  vi.mocked(getCurrentContest).mockResolvedValue(contestResponse());
  vi.mocked(getLeaderboard).mockReset();
  vi.mocked(getLeaderboard).mockResolvedValue(LB_PAGE);
  vi.mocked(getUser).mockReset();
  vi.mocked(getUser).mockResolvedValue(profileWithRepresented(null));
});

function renderPage(path = "/leaderboard") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <LeaderboardPage />
    </MemoryRouter>,
  );
}

describe("LeaderboardPage", () => {
  it("shows a log-in prompt and never calls GET /clubs with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to see the leaderboard/i)).not.toBeNull();
    expect(listClubs).not.toHaveBeenCalled();
  });

  it("shows points as whole numbers, equal for two ranks that differ on the exact total, with the note that says so (#383)", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [], nextCursor: null });
    vi.mocked(getLeaderboard).mockResolvedValue({
      items: [
        { userId: "u1", publicName: "Ada Eze", points: 3318, rank: 5 },
        { userId: "u2", publicName: "Ben Okoro", points: 3318, rank: 6 },
        // A fraction would be a server bug, but the screen must still never print one.
        { userId: "u3", publicName: "Cid Musa", points: 1204.25, rank: 7 },
      ],
      nextCursor: null,
    });

    renderPage();

    await screen.findByText("Ada Eze");
    expect(screen.getAllByText("3,318")).toHaveLength(2);
    expect(screen.getByText("1,204")).not.toBeNull();
    expect(screen.queryByText(/\.\d/)).toBeNull();
    // Both rows keep their own rank: the display rounds, the ranking does not.
    const rows = screen.getAllByRole("row");
    expect(within(rows[1]).getByText("5")).not.toBeNull();
    expect(within(rows[2]).getByText("6")).not.toBeNull();
    expect(screen.getByTestId("rounded-points-note").textContent).toMatch(
      /rounded to the nearest whole number.*Ranking uses the exact total/,
    );
  });

  it("renders the Overall board from GET /leaderboard once a session exists", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [IKOYI, PORT_HARCOURT, NOT_JOINED], nextCursor: null });

    renderPage();

    expect(await screen.findByText("Emeka John")).not.toBeNull();
    expect(screen.getByText("Adeniyi Christiana")).not.toBeNull();
    expect(screen.getByText("4,860")).not.toBeNull();
    expect(screen.getByText("You")).not.toBeNull(); // the caller's own row (sub === userId)
    expect(getLeaderboard).toHaveBeenCalled();
    // B-053: the endpoint now carries a club and a 7-day change per row, so both columns are drawn (desktop).
    expect(screen.getByRole("columnheader", { name: "Club" })).not.toBeNull();
    expect(screen.getByRole("columnheader", { name: "7-day change" })).not.toBeNull();
  });

  it("shows an empty state when the current week has no ranked players", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [], nextCursor: null });
    vi.mocked(getLeaderboard).mockResolvedValue({ items: [], nextCursor: null });

    renderPage();

    // Figma 5542:7344 empty-state card ("No ranked players here yet").
    expect(await screen.findByText(/no ranked players here yet/i)).not.toBeNull();
  });

  it("degrades to an inline message (page still renders) if GET /leaderboard fails", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [], nextCursor: null });
    vi.mocked(getLeaderboard).mockRejectedValue(new Error("boom"));

    renderPage();

    expect(await screen.findByText(/couldn.t load the leaderboard right now/i)).not.toBeNull();
    // The other boards are unaffected.
    fireEvent.click(screen.getByRole("tab", { name: "Contest" }));
    expect(await screen.findByText("Chukwu James")).not.toBeNull();
  });

  it("appends the next page on Load more, using the cursor", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [], nextCursor: null });
    vi.mocked(getLeaderboard)
      .mockResolvedValueOnce({ items: LB_PAGE.items, nextCursor: "cur-2" })
      .mockResolvedValueOnce({ items: [{ userId: "u9", publicName: "Musa Ibrahim", points: 900, rank: 4 }], nextCursor: null });

    renderPage();
    await screen.findByText("Emeka John");
    expect(screen.queryByText("Musa Ibrahim")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Musa Ibrahim")).not.toBeNull();
    expect(screen.getByText("Emeka John")).not.toBeNull(); // first page kept
    expect(getLeaderboard).toHaveBeenLastCalledWith(expect.any(String), { cursor: "cur-2" });
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull(); // no more pages
  });

  it("switches to the Contest tab and shows the real weekly winners from GET /contest/current", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [], nextCursor: null });

    renderPage();
    await screen.findByText("Adeniyi Christiana"); // an Overall-only row

    fireEvent.click(screen.getByRole("tab", { name: "Contest" }));

    // Overall-only rows gone; real weekly winners shown.
    expect(screen.queryByText("Adeniyi Christiana")).toBeNull();
    expect(screen.getByText("Chukwu James")).not.toBeNull();
    expect(screen.getAllByText(/Week 1/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/view this week.s contest/i).length).toBeGreaterThan(0);
  });

  it("deep-links straight to the Contest tab with ?tab=contest", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [], nextCursor: null });

    renderPage("/leaderboard?tab=contest");

    expect(await screen.findByText("Chukwu James")).not.toBeNull();
    expect(screen.getByRole("tab", { name: "Contest" }).getAttribute("aria-selected")).toBe("true");
  });

  it("shows the crowned monthly standings when the contest is completed", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [], nextCursor: null });
    vi.mocked(getCurrentContest).mockResolvedValue(
      contestResponse({
        phase: "crowned",
        calendarState: { kind: "completed", endedAt: "2026-10-01T00:00:00.000Z" },
        finalOutcome: "winners",
        isAcceptingEntries: false,
        monthlyStandings: [
          { position: 1, userId: "u1", publicName: "Emeka John" },
          { position: 2, userId: "u2", publicName: "Chukwu James" },
        ],
      }),
    );

    renderPage("/leaderboard?tab=contest");

    expect(await screen.findByText(/monthly winners decided/i)).not.toBeNull();
    expect(screen.getByText(/1st.*Monthly winner/)).not.toBeNull();
  });

  it("shows a vacant state when a contest is running but no round has been judged yet", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [], nextCursor: null });
    vi.mocked(getCurrentContest).mockResolvedValue(
      contestResponse({
        phase: "vacant",
        weeklyWinners: [],
        rounds: [],
        calendarState: { kind: "week_entries", weekNumber: 1, entriesCloseAt: "2026-10-05T23:00:00.000Z" },
      }),
    );

    renderPage("/leaderboard?tab=contest");

    expect(await screen.findByText(/first weekly round is running now/i)).not.toBeNull();
  });

  it("late start (CH-H54): weeks that did not run have no row; the first running week is named, and 'No weekly winners yet' reads before its result", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockResolvedValue({ items: [], nextCursor: null });
    const notRunRounds = [
      { ...roundSummary(1), notRun: true, status: "not_run" },
      { ...roundSummary(2), notRun: true, status: "not_run" },
      roundSummary(3),
    ];
    vi.mocked(getCurrentContest).mockResolvedValue(
      contestResponse({
        phase: "vacant",
        weeklyWinners: [],
        notRunWeeks: [1, 2],
        rounds: notRunRounds,
        calendarState: { kind: "upcoming", opensAt: "2026-10-15T07:00:00.000Z" },
      }),
    );
    renderPage("/leaderboard?tab=contest");
    expect(await screen.findByText("No weekly winners yet this month.")).not.toBeNull();
    expect(screen.getByText(/^Week 3 opens at 08:00 on /)).not.toBeNull();
    expect(screen.queryByText(/forfeit/i)).toBeNull();
    expect(screen.queryByRole("cell", { name: /Week [12]\b/ })).toBeNull();
    cleanup();

    // week 3 is the first week to run: it is "the first weekly round", not a later one
    vi.mocked(getCurrentContest).mockResolvedValue(
      contestResponse({
        phase: "vacant",
        weeklyWinners: [],
        notRunWeeks: [1, 2],
        rounds: notRunRounds,
        calendarState: { kind: "week_entries", weekNumber: 3, entriesCloseAt: "2026-10-19T00:00:00.000Z" },
      }),
    );
    renderPage("/leaderboard?tab=contest");
    expect(await screen.findByText(/first weekly round is running now/i)).not.toBeNull();
    expect(screen.getByText("Week 3 entries are open. The board fills as each week's votes lock.")).not.toBeNull();
    expect(screen.queryByText("No weekly winners yet this month.")).toBeNull();
  });

  it("says there are no weekly winners yet once a week has locked with none, and keeps the running text for week 1", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockResolvedValue({ items: [], nextCursor: null });
    vi.mocked(getCurrentContest).mockResolvedValue(
      contestResponse({
        phase: "vacant",
        weeklyWinners: [],
        rounds: [],
        calendarState: {
          kind: "between_weeks",
          afterWeek: 1,
          nextWeek: 2,
          nextOpensAt: "2026-10-08T07:00:00.000Z",
          result: "winners",
        },
      }),
    );
    renderPage("/leaderboard?tab=contest");
    expect(await screen.findByText("No weekly winners yet this month.")).not.toBeNull();
    expect(screen.queryByText(/first weekly round is running now/i)).toBeNull();
    cleanup();

    vi.mocked(getCurrentContest).mockResolvedValue(
      contestResponse({
        phase: "vacant",
        weeklyWinners: [],
        rounds: [],
        calendarState: { kind: "week_voting", weekNumber: 1, locksAt: "2026-10-07T19:00:00.000Z" },
      }),
    );
    renderPage("/leaderboard?tab=contest");
    expect(await screen.findByText(/first weekly round is running now/i)).not.toBeNull();
    expect(screen.queryByText("No weekly winners yet this month.")).toBeNull();
  });

  it("links to the past contests from the Contest tab (CH-H53)", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockResolvedValue({ items: [], nextCursor: null });
    renderPage("/leaderboard?tab=contest");
    const link = await screen.findByRole("link", { name: /past contests/i });
    expect(link.getAttribute("href")).toBe("/contest/past");
  });

  it("links to the competitions list from the Competition tab only", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [], nextCursor: null });

    renderPage();
    await screen.findByText("Emeka John");
    expect(screen.queryByRole("link", { name: /browse competitions/i })).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "Competition" }));
    expect(screen.getByRole("link", { name: /browse competitions/i }).getAttribute("href")).toBe("/competitions");
  });

  it("still renders the board if GET /clubs fails", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(listClubs).mockRejectedValue(new Error("network down"));

    renderPage();

    expect(await screen.findByText("Emeka John")).not.toBeNull();
  });
});

const clubField = () => screen.getByRole("combobox", { name: "CLUB" }) as HTMLInputElement;
const clubResults = (...items: ClubSummary[]) => vi.mocked(listClubs).mockResolvedValue({ items, nextCursor: null });
const typeClub = (text: string) => {
  fireEvent.focus(clubField());
  fireEvent.change(clubField(), { target: { value: text } });
};
async function pickClub(name: string) {
  fireEvent.focus(clubField());
  fireEvent.click(await screen.findByRole("option", { name }));
}
const chooseRegion = (region: string) => {
  fireEvent.click(screen.getByRole("radio", { name: "By region" }));
  fireEvent.change(screen.getByLabelText("Region"), { target: { value: region } });
};
const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));

async function renderSignedIn(path?: string, firstText = "Emeka John") {
  seedSession(fakeAccessToken());
  renderPage(path);
  await screen.findByText(firstText);
}

describe("LeaderboardPage club search (Decision Log #662)", () => {
  it("starts at All clubs, even for a viewer who supports one, and asks for no clubs until opened", async () => {
    vi.mocked(getUser).mockResolvedValue(profileWithRepresented({ id: IKOYI.id, name: IKOYI.name }));
    clubResults(IKOYI);
    await renderSignedIn();

    expect(clubField().value).toBe("All clubs");
    expect(clubField().getAttribute("aria-expanded")).toBe("false");
    expect(listClubs).not.toHaveBeenCalled();
    expect(getLeaderboard).toHaveBeenLastCalledWith(expect.any(String), {});
  });

  it("lists Your club first, then Clubs, and any club filters the board with the keyboard", async () => {
    vi.mocked(getUser).mockResolvedValue(profileWithRepresented({ id: IKOYI.id, name: IKOYI.name }));
    clubResults(IKOYI, NOT_JOINED);
    await renderSignedIn();

    fireEvent.focus(clubField());
    await screen.findByRole("option", { name: NOT_JOINED.name });
    expect(clubField().placeholder).toBe("Search clubs");
    expect(screen.getByRole("group", { name: "Your club" }).textContent).toContain(IKOYI.name);
    expect(screen.getByRole("group", { name: "Clubs" }).textContent).not.toContain(IKOYI.name);

    fireEvent.keyDown(clubField(), { key: "ArrowDown" });
    fireEvent.keyDown(clubField(), { key: "ArrowDown" });
    const second = screen.getByRole("option", { name: NOT_JOINED.name });
    expect(clubField().getAttribute("aria-activedescendant")).toBe(second.id);
    fireEvent.keyDown(clubField(), { key: "Enter" });

    expect(clubField().value).toBe(NOT_JOINED.name);
    expect(clubField().getAttribute("aria-expanded")).toBe("false");
    await waitFor(() =>
      expect(getLeaderboard).toHaveBeenLastCalledWith(expect.any(String), { clubId: NOT_JOINED.id }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Clear club" }));
    expect(clubField().value).toBe("All clubs");
    await waitFor(() => expect(getLeaderboard).toHaveBeenLastCalledWith(expect.any(String), {}));
  });

  it("closes on Escape without choosing", async () => {
    clubResults(IKOYI);
    await renderSignedIn();
    fireEvent.focus(clubField());
    await screen.findByRole("option", { name: IKOYI.name });

    fireEvent.keyDown(clubField(), { key: "Escape" });
    expect(clubField().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("option", { name: IKOYI.name })).toBeNull();
    expect(clubField().value).toBe("All clubs");
  });

  it("debounces typing into one search, and says when nothing is found", async () => {
    clubResults();
    await renderSignedIn();

    typeClub("a");
    typeClub("ar");
    typeClub("ars");
    expect(await screen.findByText("No clubs match that search.")).not.toBeNull();
    const searched = vi.mocked(listClubs).mock.calls.map((call) => call[2]?.q).filter(Boolean);
    expect(searched).toEqual(["ars"]);
  });

  it("cancels a stale request", async () => {
    vi.mocked(listClubs).mockReturnValue(new Promise(() => {}));
    await renderSignedIn();

    fireEvent.focus(clubField());
    await waitFor(() => expect(listClubs).toHaveBeenCalledTimes(1));
    typeClub("ars");
    expect(vi.mocked(listClubs).mock.calls[0][2]?.signal?.aborted).toBe(true);
    expect(screen.getByText("Loading clubs…")).not.toBeNull();
  });

  it("offers a retry when the search fails, with the board still there", async () => {
    vi.mocked(listClubs).mockRejectedValue(new Error("down"));
    await renderSignedIn();
    fireEvent.focus(clubField());
    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByText("Emeka John")).not.toBeNull();

    clubResults(IKOYI);
    fireEvent.click(retry);
    expect(await screen.findByRole("option", { name: IKOYI.name })).not.toBeNull();
  });
});

describe("LeaderboardPage scope, region and empty states (Decision Log #662)", () => {
  it("offers Global and By region with the six continents on every tab, and keeps each tab's choice", async () => {
    await renderSignedIn();
    expect(screen.queryByRole("radio", { name: "By club" })).toBeNull();
    chooseRegion("Africa");
    expect(
      within(screen.getByLabelText("Region")).getAllByRole("option").map((o) => o.textContent),
    ).toEqual(["All regions", "Africa", "Asia", "Europe", "North America", "South America", "Oceania"]);
    await waitFor(() => expect(getLeaderboard).toHaveBeenLastCalledWith(expect.any(String), { region: "Africa" }));

    for (const name of ["Contest", "Competition"]) {
      openTab(name);
      expect(screen.getByRole("radio", { name: "Global" }).getAttribute("aria-checked")).toBe("true");
      expect(screen.queryByLabelText("Region")).toBeNull();
    }
    openTab("Overall");
    expect((screen.getByLabelText("Region") as HTMLSelectElement).value).toBe("Africa");
  });

  it("shows TIME PERIOD on Overall only and no CLUB on Contest", async () => {
    await renderSignedIn();
    expect(screen.getByText("TIME PERIOD")).not.toBeNull();
    openTab("Contest");
    expect(screen.queryByText("TIME PERIOD")).toBeNull();
    expect(screen.queryByRole("combobox", { name: "CLUB" })).toBeNull();
    openTab("Competition");
    expect(screen.queryByText("TIME PERIOD")).toBeNull();
    expect(clubField()).not.toBeNull();
  });

  it("uses the stated line for each Overall filter, and for both together", async () => {
    clubResults(IKOYI);
    vi.mocked(getLeaderboard).mockImplementation(async (_token, query) =>
      query?.clubId || query?.region ? { items: [], nextCursor: null } : LB_PAGE,
    );
    await renderSignedIn();

    chooseRegion("Asia");
    expect(await screen.findByText("No one on this board from this region yet.")).not.toBeNull();
    await pickClub(IKOYI.name);
    expect(await screen.findByText("Nobody matches these filters yet.")).not.toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Global" }));
    expect(await screen.findByText("No one on this board supports this club yet.")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(await screen.findByText("Emeka John")).not.toBeNull();
    expect(clubField().value).toBe("All clubs");
  });

  it("filters the Contest tab by region only, and labels people rows with their continent", async () => {
    vi.mocked(getCurrentContest).mockImplementation(async (_token, query) =>
      query?.region
        ? contestResponse({ weeklyWinners: [] })
        : contestResponse({
            weeklyWinners: [
              { weekNumber: 1, position: 1, userId: "u1", publicName: "Emeka John", entryId: "e1", postId: "p1", continent: "Europe" },
              { weekNumber: 1, position: 2, userId: "u2", publicName: "Chukwu James", entryId: "e2", postId: "p2", continent: null },
            ],
          }),
    );
    await renderSignedIn("/leaderboard?tab=contest", "Chukwu James");

    expect(screen.getByText("Europe", { selector: ".lb-continent" })).not.toBeNull();
    expect(document.querySelectorAll(".lb-continent")).toHaveLength(1);

    chooseRegion("Oceania");
    expect(await screen.findByText("No contest entries from this region yet.")).not.toBeNull();
    expect(getCurrentContest).toHaveBeenLastCalledWith(expect.any(String), { region: "Oceania" });
  });
});
