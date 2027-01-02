// SportsHubPage -- real data as of sprint-4/sports-hub-frontend-wiring.
// Mocks src/api/sports.ts, same convention as GrassrootsPage.test.tsx.
// No session gate to seed -- every SportsService route is public.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import SportsHubPage, { groupLeagues } from "./SportsHubPage";
import { SportsApiError, type League, type MatchSummary, type MatchesPage } from "../api/sports";

vi.mock("../api/sports", async () => {
  const actual = await vi.importActual<typeof import("../api/sports")>("../api/sports");
  return { ...actual, listLiveScores: vi.fn(), listFixtures: vi.fn(), listLeagues: vi.fn() };
});

import { listLiveScores, listFixtures, listLeagues } from "../api/sports";
import { listArticles, type ArticleSummary } from "../api/blog";
import { addDays } from "./sports-hub/sportsDate";
import { todayIso } from "./sports-hub/format";
import { clearSession } from "../test/session";

vi.mock("../api/blog", async () => {
  const actual = await vi.importActual<typeof import("../api/blog")>("../api/blog");
  return { ...actual, listArticles: vi.fn() };
});

const article = (n: number): ArticleSummary => ({
  id: `a${n}`,
  title: `Story ${n}`,
  excerpt: "",
  publishedAt: "2026-09-10T12:00:00.000Z",
  category: { id: "c1", name: "News", slug: "news" },
  author: "Desk",
  coverImage: null,
});

function team(id: string, name: string) {
  return { id, name, logo: null };
}

function match(overrides: Partial<MatchSummary> = {}): MatchSummary {
  return {
    id: "m1",
    competition: "Premier League",
    league: { id: "39", name: "Premier League", season: "2026", round: "Matchday 5" },
    venue: "Anfield",
    kickoffTime: "2026-09-16T15:00:00.000Z",
    status: "live",
    statusDetail: "Second half",
    homeTeam: team("hp1", "Liverpool"),
    awayTeam: team("ap1", "Chelsea"),
    homeScore: 1,
    awayScore: 3,
    score: "1 - 3",
    ...overrides,
  };
}

function page(items: MatchSummary[], nextCursor: string | null = null): MatchesPage {
  return { items, nextCursor };
}

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(listLiveScores).mockReset().mockResolvedValue(page([]));
  vi.mocked(listFixtures).mockReset().mockResolvedValue(page([]));
  vi.mocked(listLeagues).mockReset().mockResolvedValue([]);
  vi.mocked(listArticles).mockReset().mockResolvedValue({ items: [], nextCursor: null });
});

const lg = (id: string, name: string, rank: number | null, country: string | null = null): League => ({
  id, name, rank, country, logo: null,
});

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/sports-hub"]}>
      <SportsHubPage />
    </MemoryRouter>,
  );
}

describe("SportsHubPage", () => {
  it("renders with no session at all -- no login gate on this page", async () => {
    clearSession();
    vi.mocked(listLiveScores).mockResolvedValueOnce(page([match()]));

    renderPage();

    expect(screen.getByText("Livescores")).not.toBeNull();
    expect(await screen.findAllByText("Chelsea")).not.toHaveLength(0);
    expect(listLiveScores).toHaveBeenCalled();
  });

  it("defaults to the Live view and calls GET /sports/live-scores", async () => {
    vi.mocked(listLiveScores).mockResolvedValueOnce(page([match()]));

    renderPage();

    await screen.findByText("Liverpool");
    expect(listLiveScores).toHaveBeenCalledWith(undefined);
    expect(listFixtures).not.toHaveBeenCalled();
    // CH-H24: the phone layout places each name by these classes.
    expect(screen.getByText("Liverpool").classList.contains("sh-match__team--home")).toBe(true);
    expect(screen.getByText("Chelsea").classList.contains("sh-match__team--away")).toBe(true);
  });

  it("switching to Today calls GET /sports/fixtures?date=", async () => {
    vi.mocked(listLiveScores).mockResolvedValueOnce(page([match()]));
    vi.mocked(listFixtures).mockResolvedValueOnce(page([match({ id: "m2", status: "scheduled", statusDetail: null })]));

    renderPage();
    await screen.findByText("Liverpool");

    fireEvent.click(screen.getByRole("button", { name: "Today" }));

    await screen.findByText("Liverpool");
    expect(listFixtures).toHaveBeenCalledTimes(1);
    const [dateArg] = vi.mocked(listFixtures).mock.calls[0];
    expect(dateArg).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("shows an honest empty state when there are no live matches", async () => {
    vi.mocked(listLiveScores).mockResolvedValueOnce(page([]));

    renderPage();

    expect(await screen.findByText(/no live matches right now/i)).not.toBeNull();
  });

  it("shows an error state when the load fails", async () => {
    vi.mocked(listLiveScores).mockRejectedValueOnce(new SportsApiError("boom", { status: 500 }));

    renderPage();

    expect(await screen.findByRole("alert")).not.toBeNull();
  });

  it("offers Try again under the list error and reads the list again", async () => {
    vi.mocked(listLiveScores)
      .mockRejectedValueOnce(new SportsApiError("boom", { status: 500 }))
      .mockResolvedValueOnce(page([match({ id: "m1" })]));

    renderPage();

    expect((await screen.findByRole("alert")).textContent).toBe("Couldn't load this right now. Please try again.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Liverpool")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(vi.mocked(listLiveScores)).toHaveBeenCalledTimes(2);
  });

  it("lists leagues from GET /sports/leagues and filters by clicking one", async () => {
    vi.mocked(listLeagues).mockResolvedValue([lg("39", "Premier League", 1, "England"), lg("61", "Ligue 1", 6, "France")]);
    vi.mocked(listLiveScores)
      .mockResolvedValueOnce(page([match({ id: "m1" })]))
      .mockResolvedValueOnce(page([match({ id: "m2", league: { id: "61", name: "Ligue 1", season: "2026", round: null } })]));

    renderPage();
    await screen.findByText("Liverpool");

    expect(await screen.findByRole("button", { name: "Premier League" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Ligue 1" })).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Ligue 1" }));

    await screen.findByText("Ligue 1", { selector: "p.sh-section-title" });
    expect(listLiveScores).toHaveBeenLastCalledWith({ league: "61" });
    expect(screen.getByRole("button", { name: "Premier League" })).not.toBeNull();
  });

  it("shows ranked leagues under Top competitions, then countries A to Z, keeping All leagues", async () => {
    vi.mocked(listLeagues).mockResolvedValue([
      lg("1", "Premier League", 1, "England"),
      lg("2", "Zebra Cup", null, "Zambia"),
      lg("3", "Alpha League", null, "Algeria"),
      lg("4", "Mystery League", null, null),
    ]);
    renderPage();
    await screen.findByRole("button", { name: "Premier League" });
    expect(screen.getByRole("button", { name: "All leagues" })).not.toBeNull();
    const labels = Array.from(document.querySelectorAll("li.sh-league-group")).map((e) => e.textContent);
    expect(labels).toEqual(["Top competitions", "Algeria", "Zambia", "Other"]);
    // A list may hold only list items: a row with another role breaks it for screen readers (axe "list").
    expect(document.querySelectorAll(".sh-league-list > :not(li), .sh-league-list > li[role]").length).toBe(0);
  });

  it("keeps the sidebar empty and the matches visible when the league list fails", async () => {
    vi.mocked(listLeagues).mockRejectedValue(new Error("boom"));
    vi.mocked(listLiveScores).mockResolvedValueOnce(page([match()]));
    renderPage();
    await screen.findByText("Liverpool");
    expect(document.querySelectorAll("li.sh-league-group").length).toBe(0);
  });

  it("filters the league sidebar itself by the search box (client-side)", async () => {
    vi.mocked(listLeagues).mockResolvedValue([lg("39", "Premier League", 1, "England"), lg("78", "Bundesliga", 2, "Germany")]);
    vi.mocked(listLiveScores).mockResolvedValueOnce(page([match()]));

    renderPage();
    await screen.findByRole("button", { name: "Bundesliga" });

    fireEvent.change(screen.getByLabelText(/search league/i), { target: { value: "bundes" } });

    expect(screen.queryByRole("button", { name: "Premier League" })).toBeNull();
    expect(screen.getByRole("button", { name: "Bundesliga" })).not.toBeNull();
  });

  it("each match row links to its own Match Centre page", async () => {
    vi.mocked(listLiveScores).mockResolvedValueOnce(page([match({ id: "match-77" })]));

    renderPage();

    const link = await screen.findByRole("link", { name: /Liverpool.*Chelsea/s });
    expect(link.getAttribute("href")).toBe("/sports-hub/matches/match-77");
  });

  it("supports Load more via the returned cursor", async () => {
    vi.mocked(listLiveScores)
      .mockResolvedValueOnce(page([match({ id: "m1" })], "cursor-1"))
      .mockResolvedValueOnce(page([match({ id: "m2", homeTeam: team("hp2", "Arsenal"), awayTeam: team("ap2", "Fulham") })]));

    renderPage();
    await screen.findByText("Liverpool");

    fireEvent.click(screen.getByRole("button", { name: /load more/i }));

    await screen.findByText("Arsenal");
    expect(listLiveScores).toHaveBeenLastCalledWith({ cursor: "cursor-1" });
    // Original row is still there -- Load More appends, not replaces.
    expect(screen.getByText("Liverpool")).not.toBeNull();
  });

  it("shows the latest three Blog articles as links", async () => {
    vi.mocked(listArticles).mockResolvedValue({ items: [1, 2, 3, 4].map(article), nextCursor: null });

    renderPage();

    const first = await screen.findByRole("link", { name: /Story 1/ });
    expect(first.getAttribute("href")).toBe("/blog/a1");
    expect(screen.getByText("Most Recent Stories")).not.toBeNull();
    expect(screen.queryByText("Story 4")).toBeNull();
  });

  it.each([
    ["there are no articles", () => vi.mocked(listArticles).mockResolvedValue({ items: [], nextCursor: null })],
    ["the read fails", () => vi.mocked(listArticles).mockRejectedValue(new Error("boom"))],
  ])("leaves the stories column out when %s", async (_label, arrange) => {
    arrange();

    renderPage();

    await waitFor(() => expect(screen.queryByText("Most Recent Stories")).toBeNull());
  });

  // Structure only: jsdom computes no layout, so heights are not checked.
  it("shows match-card placeholders while loading, then the real matches", async () => {
    let finish: (value: MatchesPage) => void = () => {};
    vi.mocked(listLiveScores).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderPage();

    const list = screen.getByText("Loading matches…").parentElement as HTMLElement;
    expect(list.getAttribute("role")).toBe("status");
    expect(list.classList.contains("sh-match-list")).toBe(true);
    expect(list.querySelectorAll('.sh-match[aria-hidden="true"]').length).toBe(6);

    await act(async () => finish(page([match()])));
    expect(screen.queryByText("Loading matches…")).toBeNull();
    expect(document.querySelector(".sh-match--skeleton")).toBeNull();
    expect(screen.getByText("Liverpool")).not.toBeNull();
  });

  it("shows three story-shaped placeholders under the panel title while stories load", () => {
    vi.mocked(listArticles).mockReturnValue(new Promise(() => {}));
    renderPage();

    expect(screen.getByText("Most Recent Stories")).not.toBeNull();
    const list = screen.getByText("Loading stories…").parentElement as HTMLElement;
    const items = list.querySelectorAll('.sh-story[aria-hidden="true"]');
    expect(items.length).toBe(3);
    expect(items[0].querySelector(".sh-story__thumb--skeleton")).not.toBeNull();
    expect(items[0].querySelector(".sh-story__title")).not.toBeNull();
    expect(items[0].querySelector(".sh-story__meta")).not.toBeNull();
  });

  it("links News to the Blog", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "News" }).getAttribute("href")).toBe("/blog");
  });
});

describe("SportsHubPage date in the URL", () => {
  const renderAt = (url: string) =>
    render(
      <MemoryRouter initialEntries={[url]}>
        <SportsHubPage />
        <Where />
      </MemoryRouter>,
    );

  function Where() {
    return <output data-testid="search">{useLocation().search}</output>;
  }
  const search = () => screen.getByTestId("search").textContent;

  it("loads the day named in ?date=", async () => {
    const day = addDays(todayIso(), -3);

    renderAt(`/sports-hub?date=${day}`);

    expect(await screen.findByText("No matches on this date.")).not.toBeNull();
    expect(listFixtures).toHaveBeenCalledWith(day, undefined);
    expect(listLiveScores).not.toHaveBeenCalled();
  });

  it.each(["nonsense", "2000-01-01"])("drops the unusable value %s and stays on Live", async (value) => {
    renderAt(`/sports-hub?date=${value}`);

    await screen.findByText(/no live matches right now/i);
    expect(search()).toBe("");
    expect(listFixtures).not.toHaveBeenCalled();
  });

  it("steps days with the arrows, writing the URL, and Today and Live clear it", async () => {
    renderAt("/sports-hub");

    fireEvent.click(screen.getByRole("button", { name: "Next day" }));
    expect(search()).toBe(`?date=${addDays(todayIso(), 1)}`);
    expect(await screen.findByText("No matches scheduled for this date.")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(search()).toBe("");
    expect(await screen.findByText("No matches today.")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Live" }));
    expect(await screen.findByText(/no live matches right now/i)).not.toBeNull();
  });

  it("disables the arrow at the end of the range", () => {
    renderAt(`/sports-hub?date=${addDays(todayIso(), 14)}`);
    expect((screen.getByRole("button", { name: "Next day" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("ignores an older answer that arrives after a newer one", async () => {
    let finishLive: (value: MatchesPage) => void = () => {};
    vi.mocked(listLiveScores).mockReturnValueOnce(new Promise((resolve) => (finishLive = resolve)));
    vi.mocked(listFixtures).mockResolvedValue(page([]));

    renderAt("/sports-hub");
    fireEvent.click(screen.getByRole("button", { name: "Previous day" }));
    await screen.findByText("No matches on this date.");
    await act(async () => finishLive(page([match()])));

    expect(screen.queryByText("Liverpool")).toBeNull();
  });
});

// Decision Log #584. jsdom applies no stylesheet, so "hidden" is asserted through the collapsed
// class and the CSS file itself; the rendered behaviour is checked in a real browser.
describe("SportsHubPage league drop-down", () => {
  const toggle = () => screen.getByRole("button", { name: /^Leagues/ });
  const panel = () => document.getElementById("sh-league-panel")!;
  const collapsed = () => panel().classList.contains("sh-sidebar__panel--collapsed");

  async function renderWithLeagues() {
    vi.mocked(listLeagues).mockResolvedValue([lg("39", "Premier League", 1, "England"), lg("61", "Ligue 1", 6, "France")]);
    renderPage();
    await screen.findByRole("button", { name: "Ligue 1" });
  }

  it("starts collapsed, with the search box and list inside the controlled region", async () => {
    await renderWithLeagues();

    expect(toggle().getAttribute("type")).toBe("button");
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(toggle().getAttribute("aria-controls")).toBe("sh-league-panel");
    expect(toggle().textContent).toBe("LeaguesAll leagues");
    expect(collapsed()).toBe(true);
    expect(panel().contains(screen.getByLabelText("Search league"))).toBe(true);
    expect(panel().contains(screen.getByText("Sort by league"))).toBe(true);
    expect(panel().contains(screen.getByRole("button", { name: "Ligue 1" }))).toBe(true);
    expect(panel().contains(toggle())).toBe(false);
  });

  it("opens and closes from the toggle", async () => {
    await renderWithLeagues();

    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(collapsed()).toBe(false);

    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(collapsed()).toBe(true);
  });

  it("collapses after a league is picked, shows the selection and moves focus to the toggle", async () => {
    await renderWithLeagues();

    fireEvent.click(toggle());
    fireEvent.click(screen.getByRole("button", { name: "Ligue 1" }));

    expect(collapsed()).toBe(true);
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(toggle().textContent).toBe("LeaguesLigue 1");
    expect(document.activeElement).toBe(toggle());
    await screen.findByText("No live matches in Ligue 1 right now.");
    expect(listLiveScores).toHaveBeenLastCalledWith({ league: "61" });

    fireEvent.click(toggle());
    fireEvent.click(screen.getByRole("button", { name: "All leagues" }));

    expect(collapsed()).toBe(true);
    expect(toggle().textContent).toBe("LeaguesAll leagues");
  });

  it("stays open while the person searches", async () => {
    await renderWithLeagues();

    fireEvent.click(toggle());
    fireEvent.change(screen.getByLabelText("Search league"), { target: { value: "ligue" } });

    expect(screen.queryByRole("button", { name: "Premier League" })).toBeNull();
    expect(screen.getByRole("button", { name: "Ligue 1" })).not.toBeNull();
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(collapsed()).toBe(false);
  });

  it("hides the toggle on desktop and applies the collapsed class only at 960px and below", () => {
    const css = readFileSync("src/pages/sports-hub/SportsHubPage.css", "utf8").replace(/\r\n/g, "\n");
    const parts = css.split("@media (max-width: 960px)");
    expect(parts).toHaveLength(2);
    const [desktop, narrow] = parts;

    expect(desktop).toMatch(/\.sh-league-toggle \{\s*display: none;\s*\}/);
    expect(desktop).not.toContain("sh-sidebar__panel--collapsed");
    expect(narrow).toMatch(/\.sh-league-toggle \{\s*display: flex;[^}]*min-height: 44px;/);
    expect(narrow).toMatch(/\.sh-sidebar__panel--collapsed \{\s*display: none;\s*\}/);
  });
});

describe("groupLeagues", () => {
  it("puts ranked leagues first in server order and sorts countries A to Z", () => {
    const groups = groupLeagues([
      lg("1", "A", 1, "England"),
      lg("2", "B", 2, "Spain"),
      lg("3", "C", null, "Brazil"),
      lg("4", "D", null, "Argentina"),
      lg("5", "E", null, "Brazil"),
    ]);
    expect(groups.map((g) => g.label)).toEqual(["Top competitions", "Argentina", "Brazil"]);
    expect(groups[0].leagues.map((l) => l.id)).toEqual(["1", "2"]);
    expect(groups[2].leagues.map((l) => l.id)).toEqual(["3", "5"]);
  });

  it("omits Top competitions when nothing is ranked and returns nothing for no leagues", () => {
    expect(groupLeagues([lg("1", "A", null, "Chile")]).map((g) => g.label)).toEqual(["Chile"]);
    expect(groupLeagues([])).toEqual([]);
  });
});

describe("SportsHubPage keeps live scores and today's list up to date", () => {
  let visibility: "visible" | "hidden";

  beforeEach(() => {
    visibility = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubEnv("VITE_SPORTS_AUTO_REFRESH", "true");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  const tick = (ms = 60_000) => act(() => vi.advanceTimersByTimeAsync(ms));
  const show = (state: "visible" | "hidden") =>
    act(async () => {
      visibility = state;
      document.dispatchEvent(new Event("visibilitychange"));
    });

  it.each(["", "false", "TRUE"])("reads once only when the setting is %j", async (value) => {
    vi.stubEnv("VITE_SPORTS_AUTO_REFRESH", value);
    renderPage();
    await screen.findByText("No live matches right now.");

    await tick(180_000);
    await show("hidden");
    await tick(120_000);
    await show("visible");

    expect(listLiveScores).toHaveBeenCalledTimes(1);
  });

  it("reads the live list again every 60 seconds and swaps the score with no loading placeholders", async () => {
    vi.mocked(listLiveScores).mockResolvedValue(page([match({ homeScore: 0 })]));
    renderPage();
    const row = await screen.findByRole("link", { name: /Liverpool/ });

    vi.mocked(listLiveScores).mockResolvedValue(page([match({ homeScore: 2 })]));
    await tick();

    expect(listLiveScores).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("link", { name: /Liverpool/ })).toBe(row); // the same row, updated
    expect(row.textContent).toContain("2");
    expect(screen.queryByText("Loading matches…")).toBeNull();
  });

  it("shows a match that was not there on the first read", async () => {
    renderPage();
    await screen.findByText("No live matches right now.");

    vi.mocked(listLiveScores).mockResolvedValue(page([match()]));
    await tick();

    expect(screen.getByRole("link", { name: /Liverpool/ })).not.toBeNull();
  });

  it("waits while the tab is hidden and reads at once on return", async () => {
    renderPage();
    await screen.findByText("No live matches right now.");

    await show("hidden");
    await tick(180_000);
    expect(listLiveScores).toHaveBeenCalledTimes(1);

    await show("visible");
    expect(listLiveScores).toHaveBeenCalledTimes(2);

    await show("hidden");
    await show("visible"); // just read
    expect(listLiveScores).toHaveBeenCalledTimes(2);
  });

  it("does the same for today's list, and reads another day once", async () => {
    renderPage();
    await screen.findByText("No live matches right now.");
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    await screen.findByText("No matches today.");

    await tick();
    expect(listFixtures).toHaveBeenCalledTimes(2);
    expect(listLiveScores).toHaveBeenCalledTimes(1);

    cleanup();
    vi.mocked(listFixtures).mockClear();
    render(
      <MemoryRouter initialEntries={[`/sports-hub?date=${addDays(todayIso(), 2)}`]}>
        <SportsHubPage />
      </MemoryRouter>,
    );
    await screen.findByText("No matches scheduled for this date.");
    await tick(180_000);
    expect(listFixtures).toHaveBeenCalledTimes(1);
  });

  it("keeps the league filter and every page already loaded", async () => {
    const liverpool = match();
    const arsenal = match({ id: "m2", homeTeam: team("hp2", "Arsenal") });
    vi.mocked(listLeagues).mockResolvedValue([lg("39", "Premier League", 5)]);
    vi.mocked(listLiveScores).mockImplementation(async (options) =>
      options?.cursor ? page([arsenal]) : page([liverpool], "next"),
    );
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Premier League" }));
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    await screen.findByRole("link", { name: /Arsenal/ });

    vi.mocked(listLiveScores).mockClear();
    await tick();

    expect(vi.mocked(listLiveScores).mock.calls).toEqual([[{ league: "39" }], [{ league: "39", cursor: "next" }]]);
    expect(screen.getByRole("link", { name: /Liverpool/ })).not.toBeNull();
    expect(screen.getByRole("link", { name: /Arsenal/ })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("keeps what is shown when a re-read fails, and tries again", async () => {
    vi.mocked(listLiveScores).mockResolvedValue(page([match()]));
    renderPage();
    await screen.findByRole("link", { name: /Liverpool/ });

    vi.mocked(listLiveScores).mockRejectedValueOnce(new SportsApiError("down"));
    await tick();
    expect(screen.getByRole("link", { name: /Liverpool/ })).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();

    await tick();
    expect(listLiveScores).toHaveBeenCalledTimes(3);
  });

  it("does not let a slow re-read undo Load more", async () => {
    const arsenal = match({ id: "m2", homeTeam: team("hp2", "Arsenal") });
    vi.mocked(listLiveScores).mockResolvedValue(page([match()], "next"));
    renderPage();
    await screen.findByRole("link", { name: /Liverpool/ });

    let answer!: (value: MatchesPage) => void;
    vi.mocked(listLiveScores).mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    await tick(); // the re-read is now waiting
    vi.mocked(listLiveScores).mockResolvedValueOnce(page([arsenal]));
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByRole("link", { name: /Arsenal/ });
    await act(async () => answer(page([match()], "next")));

    expect(screen.getByRole("link", { name: /Arsenal/ })).not.toBeNull();
  });
});
