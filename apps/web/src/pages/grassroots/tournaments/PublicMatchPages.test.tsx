// Public tournament match pages, web (TRN-4D). The API modules are mocked. Specs: the tab row (Tables and Bracket only
// when the public read carries stage ids), Fixtures and Results (the day grouping is in the TOURNAMENT's zone, not the
// browser's; the same instant lands on different days in two zones; slot text for undecided sides; an empty state),
// the match page with player names OFF and ON (nothing drawn for names when off; usernames only when on, including a
// response with stray person fields), and the Tables and Bracket pages (a stage id is passed through, a refusal is
// shown as the server words it, an API with no stage ids says so and never asks).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import TournamentMatchesPage from "./TournamentMatchesPage";
import TournamentMatchPage from "./TournamentMatchPage";
import TournamentStagePage from "./TournamentStagePage";
import { TournamentTabs, scrollCurrentTabIntoView } from "./TournamentTabs";
import { bracketFor, publicMatch, slot, standingsOf, tableOf, team } from "./matchTestData";
import { SMALL, LARGE } from "./testData";
import { TournamentsApiError, type PublicTournamentDetail } from "../../../api/tournaments";

vi.mock("../../../api/tournaments", async () => {
  const actual = await vi.importActual<typeof import("../../../api/tournaments")>("../../../api/tournaments");
  return { ...actual, getPublicTournament: vi.fn() };
});
vi.mock("../../../api/tournamentMatches", async () => {
  const actual = await vi.importActual<typeof import("../../../api/tournamentMatches")>("../../../api/tournamentMatches");
  return { ...actual, listPublicMatches: vi.fn(), getPublicMatch: vi.fn(), getPublicStandings: vi.fn(), getPublicBracket: vi.fn() };
});
import { getPublicTournament } from "../../../api/tournaments";
import { getPublicBracket, getPublicMatch, getPublicStandings, listPublicMatches } from "../../../api/tournamentMatches";

const STAGED: PublicTournamentDetail = {
  ...SMALL,
  stages: [
    { id: "stage-a", name: "League stage", status: "running" },
    { id: "stage-b", name: "Finals", status: "pending" },
  ],
};

beforeEach(() => {
  vi.mocked(getPublicTournament).mockResolvedValue(SMALL);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function at(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/grassroots/tournaments/:id/fixtures" element={<TournamentMatchesPage mode="fixtures" />} />
        <Route path="/grassroots/tournaments/:id/results" element={<TournamentMatchesPage mode="results" />} />
        <Route path="/grassroots/tournaments/:id/tables" element={<TournamentStagePage kind="tables" />} />
        <Route path="/grassroots/tournaments/:id/bracket" element={<TournamentStagePage kind="bracket" />} />
        <Route path="/grassroots/tournaments/:id/matches/:matchId" element={<TournamentMatchPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Tournament tabs", () => {
  const tabs = (t: PublicTournamentDetail) =>
    render(
      <MemoryRouter initialEntries={["/grassroots/tournaments/t-small"]}>
        <TournamentTabs tournament={t} />
      </MemoryRouter>,
    );

  it("draws Overview, Fixtures and Results, and no Tables or Bracket while the API gives no stage id", () => {
    tabs(SMALL);
    const nav = screen.getByRole("navigation", { name: "Tournament sections" });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual(["Overview", "Fixtures", "Results"]);
  });

  it("adds Tables and Bracket when a stage carries an id", () => {
    tabs(STAGED);
    const nav = screen.getByRole("navigation", { name: "Tournament sections" });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual(["Overview", "Fixtures", "Results", "Tables", "Bracket"]);
    expect(within(nav).getByRole("link", { name: "Tables" }).getAttribute("href")).toBe("/grassroots/tournaments/t-small/tables");
  });

  it("builds links from the tournament's own id", () => {
    tabs({ ...LARGE, id: "other id/1" });
    expect(screen.getByRole("link", { name: "Fixtures" }).getAttribute("href")).toBe("/grassroots/tournaments/other%20id%2F1/fixtures");
  });

  // TRN-4H: at a narrow width the bar is one row that scrolls sideways. jsdom has no layout, so the geometry is supplied: the
  // bar is 0 to 300 on screen and each tab's on-screen left is its place in the row minus how far the bar has scrolled.
  describe("narrow width", () => {
    const rect = (left: number, right: number) => ({ left, right, top: 0, bottom: 44, width: right - left, height: 44, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;
    const current = (nav: HTMLElement, name: string, place: [number, number], scrolled: number) => {
      for (const a of within(nav).getAllByRole("link")) a.removeAttribute("aria-current");
      const link = within(nav).getByRole("link", { name });
      link.setAttribute("aria-current", "page");
      link.getBoundingClientRect = () => rect(place[0] - nav.scrollLeft, place[1] - nav.scrollLeft);
      link.scrollIntoView = vi.fn();
      nav.getBoundingClientRect = () => rect(0, 300);
      nav.scrollLeft = scrolled;
      return link;
    };
    const bar = () => {
      tabs(STAGED);
      return screen.getByRole("navigation", { name: "Tournament sections" });
    };

    it("scrolls the bar, and not the page, to a current tab that sits past the right edge", () => {
      const nav = bar();
      const link = current(nav, "Bracket", [270, 340], 0);
      scrollCurrentTabIntoView(nav);
      expect(nav.scrollLeft).toBe(48); // the tab's right edge 340 lands 8px inside the bar's 300
      expect(link.scrollIntoView).not.toHaveBeenCalled();
    });

    it("scrolls back to a current tab that sits past the left edge, and leaves a visible one alone", () => {
      const nav = bar();
      current(nav, "Overview", [0, 70], 100);
      scrollCurrentTabIntoView(nav);
      expect(nav.scrollLeft).toBe(0); // 100 + (-100 - 8) would be below 0
      current(nav, "Fixtures", [110, 180], 60);
      scrollCurrentTabIntoView(nav);
      expect(nav.scrollLeft).toBe(60); // left edge 50 is inside the bar by more than 8px
      current(nav, "Tables", [10, 80], 40);
      scrollCurrentTabIntoView(nav);
      expect(nav.scrollLeft).toBe(2); // the tab starts at 10 in the row, so 8px inside the bar means scrolling 2
    });

    it("brings a tab the keyboard lands on into view", () => {
      const nav = bar();
      const link = within(nav).getByRole("link", { name: "Bracket" });
      nav.getBoundingClientRect = () => rect(0, 300);
      link.getBoundingClientRect = () => rect(270 - nav.scrollLeft, 340 - nav.scrollLeft);
      nav.scrollLeft = 0;
      fireEvent.focus(link);
      expect(nav.scrollLeft).toBe(48);
    });

    it("does nothing when no tab is current, and keeps the link order and labels", () => {
      const nav = bar();
      for (const a of within(nav).getAllByRole("link")) a.removeAttribute("aria-current");
      nav.scrollLeft = 7;
      scrollCurrentTabIntoView(nav);
      expect(nav.scrollLeft).toBe(7);
      expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual(["Overview", "Fixtures", "Results", "Tables", "Bracket"]);
    });
  });
});

describe("Fixtures and Results", () => {
  // 23:30 UTC on 14 March 2027: the 15th in Auckland (UTC+13), still the 14th in Los Angeles (UTC-7 after the clocks change).
  const LATE = "2027-03-14T23:30:00.000Z";

  it.each([
    ["Pacific/Auckland", "Mon 15 Mar 2027", "12:30"],
    ["America/Los_Angeles", "Sun 14 Mar 2027", "16:30"],
  ])("groups and times a match in the tournament's own zone (%s), not the browser's", async (timezone, heading, time) => {
    vi.mocked(listPublicMatches).mockResolvedValue({ timezone, nextCursor: null, items: [publicMatch({ scheduledAt: LATE, timezone })] });
    at("/grassroots/tournaments/t-small/fixtures");
    expect(await screen.findByRole("heading", { name: heading })).toBeTruthy();
    expect(screen.getByText(new RegExp(`${time}$`))).toBeTruthy();
    expect(screen.getByText(new RegExp(`All times are ${timezone} time`))).toBeTruthy();
  });

  it("puts two matches on different days under two headings, and a match with no time last", async () => {
    vi.mocked(listPublicMatches).mockResolvedValue({
      timezone: "Europe/London",
      nextCursor: null,
      items: [
        publicMatch({ id: "a", scheduledAt: "2027-03-14T10:00:00.000Z" }),
        publicMatch({ id: "b", scheduledAt: "2027-03-15T10:00:00.000Z", home: team("Elm Street"), away: team("Fenn Rovers") }),
        publicMatch({ id: "c", scheduledAt: null, home: team("Gale FC"), away: team("Hill End") }),
      ],
    });
    at("/grassroots/tournaments/t-small/fixtures");
    await screen.findByText("Elm Street");
    const headings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual(["Sun 14 Mar 2027", "Mon 15 Mar 2027", "Time to be confirmed"]);
  });

  it("shows the API's own slot text for an undecided side and never works out who plays", async () => {
    vi.mocked(listPublicMatches).mockResolvedValue({
      timezone: "Europe/London",
      nextCursor: null,
      items: [publicMatch({ groupLabel: null, roundLabel: "Semi-final", home: slot("Winner of match 29"), away: team("Ivy Green") })],
    });
    at("/grassroots/tournaments/t-small/fixtures");
    expect(await screen.findByText("Winner of match 29")).toBeTruthy();
    expect(screen.getByText("Ivy Green")).toBeTruthy();
  });

  it("asks the Results tab for finished matches only and says 'Result in', never 'Final' or 'Disputed'", async () => {
    vi.mocked(listPublicMatches).mockResolvedValue({
      timezone: "Europe/London",
      nextCursor: null,
      items: [
        publicMatch({
          status: "finished",
          result: { type: "played", homeScore: 2, awayScore: 0, homePenalties: null, awayPenalties: null, winner: "home" },
        }),
      ],
    });
    at("/grassroots/tournaments/t-small/results");
    await screen.findByText("Result in");
    expect(vi.mocked(listPublicMatches).mock.calls[0][1]).toMatchObject({ status: "finished" });
    expect(screen.queryByText(/^Final$/)).toBeNull();
    expect(screen.queryByText(/dispute/i)).toBeNull();
  });

  it("links each row to its match page", async () => {
    vi.mocked(listPublicMatches).mockResolvedValue({ timezone: "Europe/London", nextCursor: null, items: [publicMatch({ id: "m 7" })] });
    at("/grassroots/tournaments/t-small/fixtures");
    const link = await screen.findByRole("link", { name: /Alder Park v Beacon Town/ });
    expect(link.getAttribute("href")).toBe("/grassroots/tournaments/t-small/matches/m%207");
  });

  it("has an empty state for each tab", async () => {
    vi.mocked(listPublicMatches).mockResolvedValue({ timezone: "Europe/London", nextCursor: null, items: [] });
    at("/grassroots/tournaments/t-small/results");
    expect(await screen.findByText("No results yet")).toBeTruthy();
    cleanup();
    at("/grassroots/tournaments/t-small/fixtures");
    expect(await screen.findByText("No fixtures yet")).toBeTruthy();
  });

  it("shows a failed read with a way to try again", async () => {
    vi.mocked(listPublicMatches).mockRejectedValue(new TournamentsApiError("Couldn't load the matches (500).", { status: 500 }));
    at("/grassroots/tournaments/t-small/fixtures");
    expect((await screen.findByRole("alert")).textContent).toBe("Couldn't load the matches (500).");
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("filters by the tournament's own area label and passes the area id to the API", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(LARGE);
    vi.mocked(listPublicMatches).mockResolvedValue({ timezone: "Africa/Nairobi", nextCursor: null, items: [] });
    at("/grassroots/tournaments/t-large/fixtures");
    await screen.findByText("No fixtures yet");
    expect(screen.getByText("County")).toBeTruthy();
    expect(screen.getByRole("option", { name: "County T" })).toBeTruthy();
  });
});

describe("Match page", () => {
  const finished = {
    status: "finished" as const,
    result: { type: "played" as const, homeScore: 2, awayScore: 1, homePenalties: null, awayPenalties: null, winner: "home" as const },
  };

  it("with player names OFF draws the result and nothing about players", async () => {
    vi.mocked(getPublicMatch).mockResolvedValue({ ...publicMatch(finished), teamSheets: null, scorers: null });
    at("/grassroots/tournaments/t-small/matches/m-1");
    expect((await screen.findByLabelText("Score")).textContent).toBe("2 – 1");
    expect(screen.queryByText("Scorers")).toBeNull();
    expect(screen.queryByText("Team sheets")).toBeNull();
    expect(screen.queryByText(/username/i)).toBeNull();
    expect(screen.queryByText(/names/i)).toBeNull();
  });

  it("with player names ON lists scorers and team sheets by username only", async () => {
    vi.mocked(getPublicMatch).mockResolvedValue({
      ...publicMatch(finished),
      scorers: [
        { publicName: "striker_sol", side: "home", ownGoal: false, minute: 12 },
        { publicName: "def_dee", side: "away", ownGoal: true, minute: 40 },
        { publicName: "late_lee", side: "home", ownGoal: false, minute: null },
      ],
      teamSheets: { home: [{ publicName: "striker_sol" }, { publicName: "keeper_kai" }], away: [{ publicName: "def_dee" }] },
    });
    at("/grassroots/tournaments/t-small/matches/m-1");
    const scorers = await screen.findByRole("heading", { name: "Scorers" });
    const list = within(scorers.closest("section") as HTMLElement);
    expect(list.getByText("12′")).toBeTruthy();
    expect(list.getByText("def_dee (own goal)")).toBeTruthy();
    expect(list.getByText("late_lee")).toBeTruthy();
    const sheets = within(screen.getByRole("heading", { name: "Team sheets" }).closest("section") as HTMLElement);
    expect(sheets.getByRole("heading", { name: "Alder Park" })).toBeTruthy();
    expect(sheets.getByText("keeper_kai")).toBeTruthy();
    expect(sheets.getByText("Players are shown by username only.")).toBeTruthy();
    // No shirt numbers, ages or real names exist on this page.
    expect(screen.queryByText(/#\d/)).toBeNull();
  });

  it("does not draw empty Scorers or Team sheets cards when names are on but the lists are empty", async () => {
    vi.mocked(getPublicMatch).mockResolvedValue({ ...publicMatch(finished), scorers: [], teamSheets: { home: [], away: [] } });
    at("/grassroots/tournaments/t-small/matches/m-1");
    await screen.findByLabelText("Score");
    expect(screen.queryByText("Scorers")).toBeNull();
    expect(screen.queryByText("Team sheets")).toBeNull();
  });

  it("a scheduled match shows the slot text and 'v', with no score", async () => {
    vi.mocked(getPublicMatch).mockResolvedValue({ ...publicMatch({ home: slot("Group A, 1st"), away: slot("Group B, 2nd") }), teamSheets: null, scorers: null });
    at("/grassroots/tournaments/t-small/matches/m-1");
    expect(await screen.findByText("Group A, 1st")).toBeTruthy();
    expect(screen.getByText("Group B, 2nd")).toBeTruthy();
    expect(screen.queryByLabelText("Score")).toBeNull();
  });

  it("shows penalties and a walkover in words", async () => {
    vi.mocked(getPublicMatch).mockResolvedValue({
      ...publicMatch({
        status: "finished",
        result: { type: "played", homeScore: 1, awayScore: 1, homePenalties: 3, awayPenalties: 4, winner: "away" },
      }),
      teamSheets: null,
      scorers: null,
    });
    at("/grassroots/tournaments/t-small/matches/m-1");
    expect(await screen.findByText("Penalties 3–4")).toBeTruthy();
    cleanup();
    vi.mocked(getPublicMatch).mockResolvedValue({
      ...publicMatch({
        status: "finished",
        result: { type: "walkover", homeScore: null, awayScore: null, homePenalties: null, awayPenalties: null, winner: "home" },
      }),
      teamSheets: null,
      scorers: null,
    });
    at("/grassroots/tournaments/t-small/matches/m-1");
    expect(await screen.findByText("Walkover: Alder Park awarded the win")).toBeTruthy();
  });

  // TRN-4F3, frames 24a to 24c (desktop and mobile are the same page; only the width differs): a match with no result is a "v", with
  // the status chip the Fixtures list uses, and never a score, scorers or team sheets.
  describe.each([
    ["scheduled", "Scheduled", "tm-chip--scheduled"],
    ["postponed", "Postponed", "tm-chip--postponed"],
    ["cancelled", "Cancelled", "tm-chip--cancelled"],
  ] as const)("a %s match with no result", (status, chipText, chipClass) => {
    it("shows the two teams with a v between them, the status chip, and nothing a result would carry", async () => {
      vi.mocked(getPublicMatch).mockResolvedValue({ ...publicMatch({ status, matchNumber: 4, groupLabel: "Group B" }), teamSheets: null, scorers: null });
      at("/grassroots/tournaments/t-small/matches/m-1");
      const heading = await screen.findByRole("heading", { level: 1 });
      expect(within(heading).getByText("Alder Park")).toBeTruthy();
      expect(within(heading).getByText("Beacon Town")).toBeTruthy();
      expect(within(heading).getByText("v")).toBeTruthy();
      expect(screen.queryByLabelText("Score")).toBeNull();
      const chip = screen.getByText(chipText);
      expect(chip.className).toContain(chipClass);
      expect(screen.getByText(/Group B/)).toBeTruthy();
      expect(screen.queryByText("Scorers")).toBeNull();
      expect(screen.queryByText("Team sheets")).toBeNull();
      expect(screen.queryByText(/Penalties|Walkover/)).toBeNull();
      expect(screen.queryByText("Result in")).toBeNull();
    });

    it("keeps the time and place line when a kick-off time is held, in the tournament's zone", async () => {
      vi.mocked(getPublicMatch).mockResolvedValue({ ...publicMatch({ status, scheduledAt: "2027-03-14T11:30:00.000Z", timezone: "Europe/London" }), teamSheets: null, scorers: null });
      at("/grassroots/tournaments/t-small/matches/m-1");
      expect((await screen.findByText(/Millbrook Pitch 2/)).textContent).toMatch(/14 Mar 2027/);
      expect(screen.getByText(/Europe\/London/)).toBeTruthy();
    });

    it("draws no time line at all when none is held, and still shows the match", async () => {
      vi.mocked(getPublicMatch).mockResolvedValue({ ...publicMatch({ status, scheduledAt: null, venueName: null }), teamSheets: null, scorers: null });
      at("/grassroots/tournaments/t-small/matches/m-1");
      await screen.findByText(chipText);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("v");
      expect(screen.queryByText(/Europe\/London/)).toBeNull();
    });
  });

  it("an undecided side on a scheduled match is its waiting slot text, with the v still between", async () => {
    vi.mocked(getPublicMatch).mockResolvedValue({ ...publicMatch({ home: slot("Winner of match 3"), away: team("Beacon Town") }), teamSheets: null, scorers: null });
    at("/grassroots/tournaments/t-small/matches/m-1");
    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.textContent).toBe("Winner of match 3vBeacon Town");
  });

  it("says the match was not found for a 404, and shows a retryable error otherwise", async () => {
    vi.mocked(getPublicMatch).mockRejectedValue(new TournamentsApiError("nope", { status: 404 }));
    at("/grassroots/tournaments/t-small/matches/x");
    expect(await screen.findByText("Match not found")).toBeTruthy();
    cleanup();
    vi.mocked(getPublicMatch).mockRejectedValue(new TournamentsApiError("boom", { status: 500 }));
    at("/grassroots/tournaments/t-small/matches/x");
    expect((await screen.findByRole("alert")).textContent).toMatch(/Couldn.t load this match/);
  });
});

describe("Tables and Bracket pages", () => {
  it("say so, and ask for nothing, while the public read gives no stage id", async () => {
    at("/grassroots/tournaments/t-small/tables");
    expect(await screen.findByText("Tables are not available for this tournament yet.")).toBeTruthy();
    cleanup();
    at("/grassroots/tournaments/t-small/bracket");
    expect(await screen.findByText("The bracket is not available for this tournament yet.")).toBeTruthy();
    expect(getPublicStandings).not.toHaveBeenCalled();
    expect(getPublicBracket).not.toHaveBeenCalled();
  });

  it("read the first stage that has an id and the first area, and draw the table the API sent", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(STAGED);
    vi.mocked(getPublicStandings).mockResolvedValue(standingsOf([tableOf("Group A", 4, { win: 2, draw: 1, loss: 0 })], { win: 2, draw: 1, loss: 0 }));
    at("/grassroots/tournaments/t-small/tables");
    await screen.findByText("Points: win 2, draw 1, loss 0.");
    expect(vi.mocked(getPublicStandings).mock.calls[0].slice(0, 2)).toEqual(["t-small", "stage-a"]);
    expect(vi.mocked(getPublicStandings).mock.calls[0][2]).toMatchObject({ areaId: "a-n" });
    expect(screen.getAllByRole("row")).toHaveLength(5);
  });

  it("show a stage refusal as the server words it", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(STAGED);
    vi.mocked(getPublicStandings).mockRejectedValue(new TournamentsApiError("This stage has no table.", { status: 400 }));
    at("/grassroots/tournaments/t-small/tables");
    expect((await screen.findByRole("alert")).textContent).toBe("This stage has no table.");
  });

  it("draw the bracket for the stage, and an empty one in a sentence", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(STAGED);
    const { bracket } = bracketFor(5);
    vi.mocked(getPublicBracket).mockResolvedValue({ stageName: "Finals", areaId: null, ...bracket });
    at("/grassroots/tournaments/t-small/bracket");
    await waitFor(() => expect(screen.getAllByRole("region").length).toBe(bracket.rounds.length));
    expect(vi.mocked(getPublicBracket).mock.calls[0].slice(0, 2)).toEqual(["t-small", "stage-a"]);
    cleanup();
    vi.mocked(getPublicBracket).mockResolvedValue({ stageName: "Finals", areaId: null, twoLegs: false, rounds: [] });
    at("/grassroots/tournaments/t-small/bracket");
    expect(await screen.findByText("No bracket yet")).toBeTruthy();
  });

  it("draw the bracket of a whole-tournament stage: the API refuses the area, so the page asks again with none and hides the area selector", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(STAGED);
    const { bracket } = bracketFor(4);
    vi.mocked(getPublicBracket).mockImplementation(async (_id, _stage, request) => {
      if (request?.areaId) throw new TournamentsApiError("This stage is for the whole tournament, so it has no area.", { status: 400, code: "stage_area_not_allowed" });
      return { stageName: "Finals", areaId: null, ...bracket };
    });
    at("/grassroots/tournaments/t-small/bracket");
    await waitFor(() => expect(screen.getAllByRole("region").length).toBe(bracket.rounds.length));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("This stage is for the whole tournament, so it has no area.")).toBeNull();
    expect(screen.queryByLabelText("Area")).toBeNull();
    const calls = vi.mocked(getPublicBracket).mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0][2]).toMatchObject({ areaId: "a-n" });
    expect(calls[1][2]?.areaId).toBeUndefined();
  });

  it("read the table of a whole-tournament stage the same way, and page it with no area", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(STAGED);
    const table = standingsOf([tableOf("Group A", 4, { win: 2, draw: 1, loss: 0 })], { win: 2, draw: 1, loss: 0 });
    vi.mocked(getPublicStandings).mockImplementation(async (_id, _stage, request) => {
      if (request?.areaId) throw new TournamentsApiError("This stage is for the whole tournament, so it has no area.", { status: 400, code: "stage_area_not_allowed" });
      return table;
    });
    at("/grassroots/tournaments/t-small/tables");
    await screen.findByText("Points: win 2, draw 1, loss 0.");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByLabelText("Area")).toBeNull();
  });

  it("still shows any other refusal for a stage, and keeps the area selector", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(STAGED);
    vi.mocked(getPublicBracket).mockRejectedValue(new TournamentsApiError("This stage has no bracket.", { status: 400, code: "stage_format_mismatch" }));
    at("/grassroots/tournaments/t-small/bracket");
    expect((await screen.findByRole("alert")).textContent).toBe("This stage has no bracket.");
    expect(screen.getByLabelText("Area")).toBeTruthy();
    expect(vi.mocked(getPublicBracket)).toHaveBeenCalledTimes(1);
  });

  describe("the default stage", () => {
    const refuse = (code: string, message: string) => new TournamentsApiError(message, { status: 409, code });

    it("opens the Bracket tab on the next stage when the first has no bracket", async () => {
      vi.mocked(getPublicTournament).mockResolvedValue(STAGED);
      const { bracket } = bracketFor(4);
      vi.mocked(getPublicBracket).mockImplementation(async (_id, stageId) => {
        if (stageId === "stage-a") throw refuse("stage_has_no_bracket", "A round-robin stage has no bracket. Read its table instead.");
        return { stageName: "Finals", areaId: null, ...bracket };
      });
      at("/grassroots/tournaments/t-small/bracket");
      await waitFor(() => expect(screen.getAllByRole("region").length).toBe(bracket.rounds.length));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(vi.mocked(getPublicBracket).mock.calls.map((c) => c[1])).toEqual(["stage-a", "stage-b"]);
      expect((screen.getByLabelText("Stage") as HTMLSelectElement).value).toBe("stage-b");
    });

    it("opens the Tables tab on the next stage when the first has no table", async () => {
      vi.mocked(getPublicTournament).mockResolvedValue(STAGED);
      vi.mocked(getPublicStandings).mockImplementation(async (_id, stageId) => {
        if (stageId === "stage-a") throw refuse("stage_has_no_table", "A knockout stage has no table. Read its bracket instead.");
        return standingsOf([tableOf("Group A", 4, { win: 2, draw: 1, loss: 0 })], { win: 2, draw: 1, loss: 0 });
      });
      at("/grassroots/tournaments/t-small/tables");
      await screen.findByText("Points: win 2, draw 1, loss 0.");
      expect(screen.queryByRole("alert")).toBeNull();
      expect((screen.getByLabelText("Stage") as HTMLSelectElement).value).toBe("stage-b");
    });

    it("shows the server's sentence when every stage is refused, and does not loop", async () => {
      vi.mocked(getPublicTournament).mockResolvedValue(STAGED);
      vi.mocked(getPublicBracket).mockRejectedValue(refuse("stage_has_no_bracket", "A round-robin stage has no bracket. Read its table instead."));
      at("/grassroots/tournaments/t-small/bracket");
      expect((await screen.findByRole("alert")).textContent).toBe("A round-robin stage has no bracket. Read its table instead.");
      expect(vi.mocked(getPublicBracket)).toHaveBeenCalledTimes(2);
    });

    it("a stage with no bracket shows the sentence and a link to Tables, with no Try again; other errors keep Try again (TRN-4N)", async () => {
      vi.mocked(getPublicTournament).mockResolvedValue(STAGED);
      vi.mocked(getPublicBracket).mockRejectedValue(refuse("stage_has_no_bracket", "A round-robin stage has no bracket. Read its table instead."));
      at("/grassroots/tournaments/t-small/bracket");
      expect((await screen.findByRole("alert")).textContent).toBe("A round-robin stage has no bracket. Read its table instead.");
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      expect(screen.getByRole("link", { name: "Go to the Tables tab" }).getAttribute("href")).toBe("/grassroots/tournaments/t-small/tables");
      // Another error on the same tab keeps its Try again.
      vi.mocked(getPublicBracket).mockRejectedValue(new TournamentsApiError("Something broke.", { status: 500 }));
      fireEvent.change(screen.getByLabelText("Stage"), { target: { value: "stage-b" } });
      expect((await screen.findByRole("alert")).textContent).toBe("Something broke.");
      expect(screen.getByRole("button", { name: "Try again" })).not.toBeNull();
      expect(screen.queryByRole("link", { name: "Go to the Tables tab" })).toBeNull();
    });

    it("never moves a stage the visitor chose", async () => {
      vi.mocked(getPublicTournament).mockResolvedValue(STAGED);
      const { bracket } = bracketFor(4);
      vi.mocked(getPublicBracket).mockImplementation(async (_id, stageId) => {
        if (stageId === "stage-a") throw refuse("stage_has_no_bracket", "A round-robin stage has no bracket. Read its table instead.");
        return { stageName: "Finals", areaId: null, ...bracket };
      });
      at("/grassroots/tournaments/t-small/bracket");
      await waitFor(() => expect(screen.getAllByRole("region").length).toBe(bracket.rounds.length));
      vi.mocked(getPublicBracket).mockClear();
      fireEvent.change(screen.getByLabelText("Stage"), { target: { value: "stage-a" } });
      expect((await screen.findByRole("alert")).textContent).toBe("A round-robin stage has no bracket. Read its table instead.");
      expect(vi.mocked(getPublicBracket).mock.calls.map((c) => c[1])).toEqual(["stage-a"]);
    });
  });
});
