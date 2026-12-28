// @vitest-environment node
/* global Buffer */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, it } from "vitest";
import {
  ADE_ID,
  ENABLED,
  KEMI_ID,
  ME,
  ME_ID,
  POST_AT,
  SIGNED_OUT,
  author,
  closeBrowser,
  fail,
  get,
  hold,
  jwt,
  mkPost,
  ok,
  page,
  post,
  runAll,
  type Mock,
  type Page,
  type StateDef,
} from "./pagesSweepStatesFullHarness";

// FA-1: public-area states with no picture before (home, Sports Hub, Match Centre, blog, search, contact,
// report, 404, coming soon, legal and the app shell). Run (from apps/web, dev server on 5199):
//   SWEEP_STATES=1 npx vitest run src/pages/pagesSweepStatesFullPublic.test.ts
// All names and addresses are made up.

// ---------- shared helpers ----------

const DAY = 86_400_000;
const TODAY = new Date().toISOString().slice(0, 10);
const dayFromToday = (n: number) => new Date(Date.parse(`${TODAY}T12:00:00.000Z`) + n * DAY).toISOString().slice(0, 10);
const desktop = [1280];
const phone = [390];

const click = (role: string, name: string | RegExp) => async (pg: Page) => {
  await pg.getByRole(role, { name }).first().click();
};
const seq =
  (...acts: ((pg: Page) => Promise<void>)[]) =>
  async (pg: Page) => {
    for (const a of acts) await a(pg);
  };
const waitCss = (selector: string) => async (pg: Page) => {
  await pg.locator(selector).first().waitFor({ state: "visible", timeout: 15000 });
};
const see = (text: string | RegExp) => async (pg: Page) => {
  await pg.getByText(text).first().waitFor({ state: "visible", timeout: 15000 });
};

// A short striped video for the clip tiles and the video dialog (the harness only serves pictures).
let video: Buffer | null = null;
function videoBytes(): Buffer {
  if (video) return video;
  const file = path.join(os.tmpdir(), "sn-sweep-public-clip.webm");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=0x7bb929:s=360x640:d=2:r=10", "-vf", "drawgrid=w=90:h=90:t=18:c=0x282e65", "-c:v", "libvpx", "-b:v", "120k", file]);
  video = readFileSync(file);
  return video;
}
const serveVideo = async (pg: Page) => {
  await pg.route(/\.webm(\?.*)?(#.*)?$/, (route: { fulfill: (r: unknown) => unknown }) =>
    route.fulfill({ status: 200, contentType: "video/webm", headers: { "access-control-allow-origin": "*" }, body: videoBytes() }),
  );
};

// ---------- matches ----------

const team = (id: string, name: string) => ({ id, name, logo: null });
const LIV = team("t-liv", "Liverpool");
const CHE = team("t-che", "Chelsea");
const ARS = team("t-ars", "Arsenal");
const TOT = team("t-tot", "Spurs");
const MCI = team("t-mci", "Man City");
const NEW = team("t-new", "Newcastle");
const RMA = team("t-rma", "Real Madrid");
const VIL = team("t-vil", "Villarreal");
const league = (id: string, name: string, rank: number, country: string) => ({ id, name, season: "2026", round: "Round 17", rank, country });
const PL = league("l-pl", "Premier League", 1, "England");
const LL = league("l-ll", "La Liga", 2, "Spain");
const SA = league("l-sa", "Serie A", 3, "Italy");
const BL = league("l-bl", "Bundesliga", 4, "Germany");

let matchNo = 0;
const match = (home: ReturnType<typeof team>, away: ReturnType<typeof team>, over: Record<string, unknown> = {}) => {
  matchNo += 1;
  const l = (over.league as typeof PL | undefined) ?? PL;
  return {
    id: `m-${matchNo}`,
    competition: l.name,
    league: l,
    venue: "Anfield",
    kickoffTime: `${TODAY}T23:30:00.000Z`,
    status: "scheduled",
    statusDetail: null,
    homeTeam: home,
    awayTeam: away,
    homeScore: null,
    awayScore: null,
    score: null,
    kickoffAlert: false,
    ...over,
  };
};
const finished = (hs: number, as_: number, hour = "01") => ({ status: "finished", homeScore: hs, awayScore: as_, score: `${hs}-${as_}`, kickoffTime: `${TODAY}T${hour}:00:00.000Z` });
const liveNow = (hs: number, as_: number, minute = "67'") => ({ status: "live", statusDetail: minute, homeScore: hs, awayScore: as_, score: `${hs}-${as_}`, kickoffTime: new Date(Date.now() - 67 * 60000).toISOString() });

const LIVE = [match(LIV, CHE, liveNow(1, 1)), match(ARS, TOT, liveNow(2, 0, "34'")), match(RMA, VIL, { ...liveNow(0, 1, "Half time"), league: LL })];
const DONE = [match(MCI, NEW, finished(3, 1)), match(team("t-int", "Inter"), team("t-rom", "Roma"), { ...finished(2, 2), league: SA }), match(team("t-bay", "Bayern"), team("t-dor", "Dortmund"), { ...finished(4, 2), league: BL })];
const UPCOMING = [match(MCI, ARS), match(NEW, TOT, { venue: null }), match(RMA, VIL, { league: LL, venue: "Santiago Bernabéu" }), match(CHE, LIV, { venue: "Stamford Bridge" })];

const fixturesFinished = (items: unknown[]) => get(/^\/sports\/fixtures\?.*status=finished/, ok(page(items)));
const fixturesScheduled = (items: unknown[]) => get(/^\/sports\/fixtures\?.*status=scheduled/, ok(page(items)));

// ---------- articles ----------

const cat = { id: "cat-1", name: "Grassroots", slug: "grassroots" };
const art = (n: number, title: string, cover = true) => ({
  id: `art-${n}`,
  title,
  excerpt: "A short read on how grassroots clubs are getting more out of their weekends.",
  publishedAt: "2026-12-02T10:00:00.000Z",
  category: cat,
  author: "Soccernity Editorial",
  coverImage: cover ? { url: "http://localhost:3000/media/uploads/cover.png", type: "image" } : null,
});
const ARTICLES = [art(1, "Five drills for a wet Sunday morning"), art(2, "How a Sunday league club found its first sponsor"), art(3, "Referees on the touchline: a short guide", false), art(4, "Why your warm-up matters more than you think", false)];
const MANY = [...ARTICLES, ...[5, 6, 7, 8, 9, 10].map((n) => art(n, `Matchday notes, part ${n - 4}`, false))];
const CATS = get("/categories", ok(page([cat, { id: "cat-2", name: "Fitness", slug: "fitness" }])));
const articles = (items: unknown[], cursor: string | null = null) => get("/articles", ok(page(items, cursor)));
const articlesByCategory = (reply: Parameters<typeof get>[1]) => get(/^\/articles\?.*categorySlug=/, reply);

// ---------- Home ----------

const clipItem = (n: number, headline: string, username: string, over: Record<string, unknown> = {}) => ({
  position: n,
  mediaUrl: `http://localhost:3000/media/uploads/clip${n}.webm`,
  durationSeconds: 14 + n,
  headline,
  username,
  slotType: "organic",
  sponsorName: null,
  sourceLabel: null,
  ...over,
});
const SLATE = {
  source: "community",
  items: [
    clipItem(1, "Top corner from 25 yards", "sam_okafor"),
    clipItem(2, "Last-minute save", "kemi_gk", { slotType: "editor_pick" }),
    clipItem(3, "Boots for every surface", "ade_b", { slotType: "sponsored", sponsorName: "Northside Sports" }),
  ],
};
const talents = (slate: unknown) => get("/public/talents/weekend-clips", ok(slate));
const homeBase = (extra: Mock[] = []): Mock[] => [
  SIGNED_OUT,
  ...extra,
  get("/sports/live-scores", ok(page(LIVE))),
  fixturesFinished(DONE),
  fixturesScheduled(UPCOMING),
  talents(SLATE),
  articles(ARTICLES),
];
const HOME_READY = "Every match you play";
const home = (state: string, extra: Mock[], after: string | RegExp, more: Partial<StateDef> = {}): StateDef => ({ state, route: "/", ready: HOME_READY, mocks: homeBase(extra), after, init: serveVideo, ...more });
const lazyClips = async (pg: Page) => {
  await pg.locator(".home-clip").first().scrollIntoViewIfNeeded();
  await pg.waitForTimeout(1200);
  await pg.evaluate(() => window.scrollTo(0, 0));
};

const homeStates: StateDef[] = [
  home("home-populated", [], "From the Blog", { act: seq(see("Clips from this weekend"), lazyClips) }),
  home("home-loading", [get("/sports/live-scores", hold), get(/^\/sports\/fixtures/, hold), get("/articles", hold), get("/public/talents/weekend-clips", hold)], "Matches today"),
  home("home-hero-tab-other", [talents({ source: null, items: [] })], "3 live now", { act: click("tab", "La Liga") }),
  home("home-hero-single-league", [get("/sports/live-scores", ok(page([]))), fixturesFinished([DONE[0]]), talents({ source: null, items: [] })], "Today’s matches"),
  home("home-no-hero-card", [get("/sports/live-scores", ok(page([]))), fixturesFinished([]), talents({ source: null, items: [] })], "From the Blog"),
  home("home-strip-latest-results", [fixturesScheduled([]), get("/sports/results/recent", ok({ date: dayFromToday(-1), items: DONE })), talents({ source: null, items: [] })], "LATEST RESULTS"),
  home("home-strip-empty", [get("/sports/live-scores", ok(page([]))), fixturesFinished([]), fixturesScheduled([]), get("/sports/results/recent", ok({ date: null, items: [] })), talents({ source: null, items: [] }), articles([])], "No matches today"),
  home("home-feeds-failed", [get("/sports/live-scores", fail()), get(/^\/sports\/fixtures/, fail()), get("/articles", fail()), get("/public/talents/weekend-clips", fail())], "WHY SOCCERNITY"),
  home("home-talents-contest", [talents({ source: "contest", items: SLATE.items.map((c) => ({ ...c, sourceLabel: "November Skills Contest" })) })], "Clips from past contests", { act: lazyClips }),
];

// ---------- Sports Hub ----------

const HUB_LEAGUES = [
  { id: "l-pl", name: "Premier League", country: "England", logo: null, rank: 1 },
  { id: "l-ll", name: "La Liga", country: "Spain", logo: null, rank: 2 },
  { id: "l-ch", name: "Championship", country: "England", logo: null, rank: null },
  { id: "l-npfl", name: "NPFL", country: "Nigeria", logo: null, rank: null },
  { id: "l-fr", name: "Club Friendlies", country: null, logo: null, rank: null },
];
const leagues = get("/sports/leagues", ok({ items: HUB_LEAGUES }));
const hubBase = (extra: Mock[] = []): Mock[] => [SIGNED_OUT, ...extra, leagues, get("/sports/live-scores", ok(page(LIVE))), get("/sports/fixtures", ok(page(UPCOMING))), articles(ARTICLES.slice(0, 3))];
const openLeagues = async (pg: Page) => {
  const toggle = pg.locator(".sh-league-toggle");
  if (await toggle.isVisible()) await toggle.click();
};
const hub = (state: string, route: string, extra: Mock[], after: string | RegExp, more: Partial<StateDef> = {}): StateDef => ({ state, route, ready: "Livescores", mocks: hubBase(extra), after, ...more });
const STATUS_CARDS = [
  match(LIV, CHE, finished(2, 1)),
  match(ARS, TOT, liveNow(1, 0)),
  match(MCI, NEW, { status: "postponed", statusDetail: "Postponed" }),
  match(RMA, VIL, { status: "cancelled", statusDetail: "Cancelled", league: LL }),
  match(CHE, LIV),
];
const emptyList = get("/sports/fixtures", ok(page([])));
const paged = (second: Parameters<typeof get>[1]): Mock[] => [get(/^\/sports\/fixtures\?.*cursor=c2/, second), get("/sports/fixtures", ok(page(UPCOMING, "c2")))];
const TOMORROW_URL = `/sports-hub?date=${dayFromToday(1)}`;

const hubStates: StateDef[] = [
  hub("sh-live-populated", "/sports-hub", [], "Liverpool"),
  hub("sh-live-empty", "/sports-hub", [get("/sports/live-scores", ok(page([])))], "No live matches right now."),
  hub("sh-today-empty", `/sports-hub?date=${TODAY}`, [emptyList], "No matches today."),
  hub("sh-past-date-empty", `/sports-hub?date=${dayFromToday(-3)}`, [emptyList], "No matches on this date."),
  hub("sh-date-at-limit", `/sports-hub?date=${dayFromToday(14)}`, [], "Liverpool"),
  hub("sh-cards-statuses", `/sports-hub?date=${TODAY}`, [get("/sports/fixtures", ok(page(STATUS_CARDS)))], "Cancelled"),
  hub("sh-league-selected", TOMORROW_URL, [get(/^\/sports\/fixtures\?.*league=l-ll/, ok(page([UPCOMING[2]])))], "Villarreal", { act: seq(openLeagues, click("button", "La Liga"), see("Real Madrid")) }),
  hub("sh-league-search-empty", TOMORROW_URL, [], "No leagues match that search.", { act: seq(openLeagues, async (pg) => pg.getByRole("searchbox", { name: "Search league" }).fill("zzz")) }),
  hub("sh-league-dropdown-open", TOMORROW_URL, [], "Sort by league", { act: openLeagues, widths: phone }),
  hub("sh-load-more", TOMORROW_URL, paged(ok(page([]))), "Load more"),
  hub("sh-load-more-busy", TOMORROW_URL, paged(hold), "Loading…", { act: click("button", "Load more") }),
  hub("sh-load-more-error", TOMORROW_URL, paged(fail()), "Couldn't load this right now. Please try again.", { act: click("button", "Load more") }),
  hub("sh-stories-loading", TOMORROW_URL, [get("/articles", hold)], "Most Recent Stories"),
  {
    state: "sh-alert-card-finished",
    route: `/sports-hub?date=${TODAY}`,
    ready: "Livescores",
    mocks: [leagues, get("/sports/fixtures", ok(page([match(LIV, CHE, finished(2, 1))])))],
    act: async (pg) => pg.getByRole("button", { name: "Match finished" }).hover(),
    after: "Match finished",
    widths: desktop,
    viewportOnly: true,
  },
];

// ---------- Match Centre ----------

const MC = "m-lfc-che";
const MC_URL = `/sports-hub/matches/${MC}`;
const shMatch = (over: Record<string, unknown> = {}) => ({
  id: MC, competition: "Premier League", league: PL, venue: "Anfield", kickoffTime: "2026-12-06T15:00:00.000Z", status: "finished", statusDetail: null,
  homeTeam: LIV, awayTeam: CHE, homeScore: 2, awayScore: 1, score: "2-1", kickoffAlert: false, ...over,
});
const sh = (suffix: string, reply: Parameters<typeof get>[1]) => get(`/sports/matches/${MC}${suffix}`, reply);
const mcBase = (matchOver: Record<string, unknown> = {}): Mock[] => [SIGNED_OUT, sh("", ok(shMatch(matchOver)))];
const stat = (label: string, value: number | string) => ({ label, value });
const statsPayload = (availability = { pressureIndex: "not_available_from_provider", shotMaps: "not_available_from_provider" }) => ({
  home: { team: LIV, statistics: [stat("Ball Possession", "58%"), stat("Total Shots", 14), stat("Shots on Target", 6), stat("Corner Kicks", 7), stat("Fouls", 10)] },
  away: { team: CHE, statistics: [stat("Ball Possession", "42%"), stat("Total Shots", 9), stat("Shots on Target", 3), stat("Corner Kicks", 4), stat("Fouls", 12)] },
  updatedAt: null,
  availability,
});
const player = (id: string, name: string, pos: string, rating: number, sub = false) => ({ id, name, shirtNumber: 7, position: pos, isSubstitute: sub, minutesPlayed: sub ? 30 : 90, rating, expectedGoals: 0.3, expectedAssists: 0.1, goals: 0, assists: 0, shots: 1, shotsOnTarget: 1, passes: 30, passAccuracy: 84, tackles: 2, fouls: 1 });
const BOX = {
  home: { team: LIV, expectedGoals: 2.14, players: [player("p1", "Mohamed Salah", "FW", 8.4), player("p2", "Luis Díaz", "FW", 7.9), player("p3", "Virgil van Dijk", "DF", 7.2)] },
  away: { team: CHE, expectedGoals: 1.38, players: [player("q1", "Cole Palmer", "MF", 7.8), player("q2", "Enzo Fernández", "MF", 7.1), player("q3", "Nicolas Jackson", "FW", 6.4, true)] },
  updatedAt: null,
  availability: { playerRatings: "available", expectedGoals: "available" },
};
const sum = (id: string, kickoff: string, h: ReturnType<typeof team>, a: ReturnType<typeof team>, hs: number, as_: number) => ({
  id, competition: "Premier League", league: PL, venue: null, kickoffTime: kickoff, status: "finished", statusDetail: null, homeTeam: h, awayTeam: a, homeScore: hs, awayScore: as_, score: `${hs}-${as_}`,
});
const H2H = {
  meetings: [sum("m-prev-1", "2026-04-20T15:30:00.000Z", CHE, LIV, 1, 1), sum("m-prev-2", "2025-12-14T15:00:00.000Z", LIV, CHE, 2, 0)],
  aggregate: { played: 2, homeTeamWins: 1, awayTeamWins: 0, draws: 1, homeTeamGoals: 3, awayTeamGoals: 1, bothTeamsScored: 1, cleanSheetsHome: 1, cleanSheetsAway: 0 },
  recentForm: { home: [sum("rf1", "2026-12-01T15:00:00.000Z", LIV, team("t-eve", "Everton"), 2, 0), sum("rf2", "2026-11-24T20:00:00.000Z", RMA, LIV, 1, 0)], away: [sum("rf4", "2026-12-02T19:45:00.000Z", CHE, ARS, 1, 1)] },
  updatedAt: null,
};
const TEAMS = ["Liverpool", "Arsenal", "Man City", "Chelsea", "Newcastle", "Aston Villa"];
const standRows = (form: boolean) =>
  TEAMS.map((name, i) => ({
    position: i + 1, team: team(i === 0 ? "t-liv" : i === 3 ? "t-che" : `t-s${i}`, name), points: 38 - i * 2, played: 16, won: 12 - i, drawn: 2, lost: 2 + i, goalsFor: 38 - i * 2, goalsAgainst: 14 + i, goalDifference: 24 - i * 3,
    ...(form ? { form: ["W", "W", "D", "L", "W"] } : {}),
  }));
const standings = (form = false) => get("/sports/standings", ok({ leagueId: "l-pl", season: "2026", groups: [{ name: null, rows: standRows(form) }], updatedAt: null }));
const scorers = (availability = "available", items: unknown[] = [{ rank: 1, player: { id: "ts1", name: "Erling Haaland" }, team: MCI, goals: 17, assists: 3 }]) =>
  get("/sports/top-scorers", ok({ leagueId: "l-pl", season: "2026", availability, items }));
const hl = (n: number, title: string, category: string, type = "UNVERIFIED") => ({ id: `h${n}`, type, title, description: null, thumbnailUrl: `http://localhost:3000/media/uploads/thumb${n}.png`, url: `https://example.com/clip${n}`, embedUrl: null, source: "Highlightly", category });
const HIGHLIGHTS = { items: [hl(1, "Salah opens the scoring at Anfield", "goal-clip", "VERIFIED"), hl(2, "Palmer levels it before the break", "goal-clip"), hl(3, "Full match highlights", "match-highlights"), hl(4, "Full-time reaction", "post-match-content")], updatedAt: null };
const lp = (id: string, name: string, number: number) => ({ id, name, number, position: "MF" });
const listSide = (t: ReturnType<typeof team>) => ({ team: t, formation: null, coach: "Sam Carter", rows: [], startingXI: [lp(`${t.id}1`, "J. Cole", 1), lp(`${t.id}2`, "T. Reed", 4), lp(`${t.id}3`, "O. Bello", 9)], substitutes: [lp(`${t.id}4`, "K. Mensah", 12)], missingPlayers: [] });
const EMPTY_BOX = { home: null, away: null, updatedAt: null, availability: { playerRatings: "not_available_from_provider", expectedGoals: "not_available_from_provider" } };

const mc = (state: string, suffix: string, mocks: Mock[], after: string | RegExp, more: Partial<StateDef> = {}): StateDef => ({
  state,
  route: `${MC_URL}${suffix}`,
  ready: "Sports Hub",
  mocks: [...mocks, ...mcBase()],
  after,
  ...more,
});
const recent = (reply: Parameters<typeof get>[1]) => get(/^\/sports\/teams\/t-liv\/recent-matches/, reply);
const seeMoreLiv = click("button", "See more matches for Liverpool");

const mcStates: StateDef[] = [
  mc("mc-stats-box-score-loading", "?sub=stats", [sh("/stats", ok(statsPayload())), sh("/box-score", hold)], "Loading player ratings and expected goals…"),
  mc("mc-stats-player-table-away", "?sub=stats", [sh("/stats", ok(statsPayload())), sh("/box-score", ok(BOX))], "Player statistics", { act: async (pg) => pg.locator(".mc-player-toggle").getByRole("button", { name: "Chelsea" }).click() }),
  mc("mc-stats-advanced-no-data", "?sub=stats", [sh("/stats", ok(statsPayload({ pressureIndex: "no_data", shotMaps: "no_data" }))), sh("/box-score", ok(EMPTY_BOX))], "Shot map"),
  mc("mc-lineups-expected-no-data", "?sub=lineups", [sh("/lineups", ok({ home: listSide(LIV), away: listSide(CHE), substitutions: [], expectedLineups: "no_data", updatedAt: null }))], "Expected lineups"),
  mc("mc-momentum-no-spell", "?sub=momentum", [sh("/momentum", ok({ bars: Array.from({ length: 90 }, (_, i) => ({ minute: i + 1, home: 0, away: 0 })), markers: [], updatedAt: null }))], "No spell recorded"),
  mc("mc-h2h-see-more-busy", "?tab=h2h", [sh("/h2h", ok(H2H)), recent(hold)], "Loading…", { act: seeMoreLiv }),
  mc("mc-h2h-see-more-error", "?tab=h2h", [sh("/h2h", ok(H2H)), recent(fail())], "Couldn't load this right now. Please try again.", { act: seeMoreLiv }),
  mc("mc-standings-form", "?tab=standings", [standings(true), scorers()], "Top scorers"),
  {
    state: "mc-standings-no-league",
    route: `${MC_URL}?tab=standings`,
    ready: "Sports Hub",
    mocks: mcBase({ league: { ...PL, id: null } }),
    after: "Top scorers aren't available for this match: no league information.",
  },
  mc("mc-top-scorers-empty", "?tab=standings", [standings(), scorers("available", [])], "No scorers recorded for this league yet."),
  mc("mc-top-scorers-no-data", "?tab=standings", [standings(), scorers("no_data", [])], "No data for this match yet"),
  mc("mc-video-category-selected", "?tab=video", [get(`/sports/highlights/${MC}`, ok(HIGHLIGHTS))], "All clips", { act: async (pg) => pg.locator(".mc-chips").getByRole("button", { name: "Goals" }).click() }),
];

// ---------- Blog ----------

const blog = (state: string, extra: Mock[], after: string | RegExp, more: Partial<StateDef> = {}): StateDef => ({ state, route: "/blog", ready: /Feel The Passion/, mocks: [...extra, CATS, articles(ARTICLES)], after, ...more });
const searchBlog = (text: string) => async (pg: Page) => pg.getByRole("searchbox", { name: "Search topics" }).fill(text);
const fitness = click("tab", "Fitness");
const BODY = "Warm up properly. Start light and build up.\n\n[[image:1]]\n\nKeep the drills short, keep the groups small, and finish with a game.";
// The article renderer only draws pictures from the app's own origin or a data: URL, so the fixture is a data: URL.
const BODY_PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#7bb929"/><path d="M0 90h640M0 180h640M0 270h640" stroke="#282e65" stroke-width="30"/></svg>')}`;
const fullArticle = { ...art(1, "Five drills for a wet Sunday morning"), body: BODY, images: [{ position: 1, url: BODY_PICTURE, alt: "Cones on a pitch", caption: "Cones set out for the passing drill.", width: 640, height: 360 }] };

const blogStates: StateDef[] = [
  { state: "blog-hero-with-image", route: "/blog", ready: /Feel The Passion/, mocks: [CATS, articles(ARTICLES)], after: "Why your warm-up" },
  blog("blog-loading", [get("/articles", hold)], "Loading articles…"),
  blog("blog-search-results", [], /Results for/, { act: searchBlog("sponsor") }),
  blog("blog-search-empty", [], "No articles match that search.", { act: searchBlog("zzzz") }),
  blog("blog-category-selected", [articlesByCategory(ok(page(ARTICLES)))], "Why your warm-up", { act: fitness }),
  blog("blog-category-loading", [articlesByCategory(hold)], "Loading articles…", { act: fitness }),
  blog("blog-category-error", [articlesByCategory(fail())], "Couldn’t load articles for this category. Please try again shortly.", { act: fitness }),
  blog("blog-see-more", [articles(MANY)], "See More"),
  blog("blog-see-more-expanded", [articles(MANY)], "Show less", { act: async (pg) => pg.getByRole("button", { name: "See More" }).first().click() }),
  { state: "article-loading", route: "/blog/art-1", ready: "Loading article…", mocks: [get("/articles/art-1", hold)] },
  { state: "article-error", route: "/blog/art-1", ready: "Couldn’t load this article. Please try again shortly.", mocks: [get("/articles/art-1", fail())] },
  { state: "article-body-image", route: "/blog/art-1", ready: "Cones set out for the passing drill.", mocks: [get("/articles/art-1", ok(fullArticle)), articles(ARTICLES)] },
];

// ---------- Search ----------

const person = (id: string, publicName: string) => ({ id, publicName });
const PEOPLE = [person(ME_ID, "sam_okafor"), person(ADE_ID, "ade_b"), person(KEMI_ID, "kemi_gk")];
const CLUBS = [
  { id: "club-1", name: "Lagos Lions", league: "Sunday League", country: "Nigeria", logoUrl: null, memberCount: 42 },
  { id: "club-2", name: "Riverside Rovers", league: null, country: null, logoUrl: null, memberCount: 7 },
];
const SPOSTS = [
  { id: "sp1", contentText: "Derby day on Saturday. Who is coming? #derby", author: person(ADE_ID, "ade_b"), createdAt: new Date(Date.now() - 3 * 3600000).toISOString(), likeCount: 8, commentCount: 2 },
  { id: "sp2", contentText: "Clean sheet in the derby. #derby", author: person(KEMI_ID, "kemi_gk"), createdAt: POST_AT, likeCount: 3, commentCount: 1 },
];
const results = (users: unknown[] = PEOPLE, clubs: unknown[] = CLUBS, posts: unknown[] = SPOSTS, more = true) => ({
  users: page(users, more ? "u2" : null),
  clubs: page(clubs, more ? "c2" : null),
  posts: page(posts, more ? "p2" : null),
});
const searchApi = (reply: Parameters<typeof get>[1]) => get("/search", reply);
const scoped = (scope: string, reply: Parameters<typeof get>[1]) => get(new RegExp(`^/search\\?.*scope=${scope}`), reply);
const tab = (name: string) => click("tab", name);
const srch = (state: string, route: string, mocks: Mock[], after: string | RegExp, more: Partial<StateDef> = {}): StateDef => ({ state, route, ready: "For you", mocks, after, ...more });
const NEWS = [...ARTICLES];
const todays = [match(LIV, CHE, finished(2, 1)), match(ARS, TOT, liveNow(1, 0)), match(MCI, NEW), match(RMA, VIL, { league: LL })];
const trends = (n: number) => ["sundayleague", "longthrow", "trials", "derby", "cleansheet", "freekick", "grassroots", "keepers", "boots", "preseason", "cupnight", "hattrick"].slice(0, n).map((tag, i) => ({ tag, postCount: 42 - i * 3, score: 20 - i }));
const trendsReply = (reply: Parameters<typeof get>[1]) => get("/trending", reply);
const suggested = (items: unknown[]) => get("/users/suggested", ok({ items }));
const SUGGESTED = [person(ADE_ID, "ade_b"), person(KEMI_ID, "kemi_gk"), person("44444444-4444-4444-8444-444444444444", "tunde_fc")];
const railData: Mock[] = [trendsReply(ok({ items: trends(7) })), suggested(SUGGESTED), articles(NEWS), get("/sports/fixtures", ok(page(todays)))];
const followReply = (reply: Parameters<typeof get>[1]) => post(`/users/${ADE_ID}/follow`, reply);
const followAde = click("button", "Follow ade_b");
const feedVideos = get("/posts/feed", ok(page([1, 2, 3].map((n) => mkPost(n, { contentText: "Free kick practice.", mediaUrls: [`http://localhost:3000/media/uploads/video${n}.webm`], author: author(ADE_ID, "ade_b"), viewCount: n === 1 ? 1 : n * 12 })))));
const viewPost = post(/^\/posts\/[^/]+\/view/, ok({ postId: "post-1", viewCount: 2 }));

let searchBroken = true;
const resetBroken = async () => {
  searchBroken = true;
};
let railBroken = false;
const resetRail = async () => {
  railBroken = false;
};
const railThen = (first: unknown, later: { hold?: boolean; status?: number; json?: unknown }) => () => (railBroken ? later : ok(first));
const refreshRails = async (pg: Page) => {
  await see("#sundayleague")(pg);
  await see("tunde_fc")(pg);
  railBroken = true;
  for (const name of ["Refresh news", "Refresh suggestions", "Refresh trends", "Refresh fixtures"]) await pg.getByRole("button", { name }).click();
  await pg.waitForTimeout(900);
};
const railSwitching = (later: { hold?: boolean; status?: number; json?: unknown }): Mock[] => [
  trendsReply(railThen({ items: trends(7) }, later)),
  get("/users/suggested", railThen({ items: SUGGESTED }, later)),
  get("/articles", railThen(page(NEWS), later)),
  get("/sports/fixtures", railThen(page(todays), later)),
];

const searchStates: StateDef[] = [
  { state: "search-signed-out", route: "/search", ready: "Log in to search Soccernity.", mocks: [SIGNED_OUT] },
  srch("search-for-you-loading", "/search?q=derby", [searchApi(hold)], "Searching…"),
  srch("search-for-you-error", "/search?q=derby", [searchApi({ abort: true })], "Couldn't reach the Soccernity server."),
  srch("search-for-you-retrying", "/search?q=derby", [searchApi(() => (searchBroken ? { abort: true } : hold))], "Try again", {
    init: resetBroken,
    act: seq(see("Couldn't reach the Soccernity server."), async (pg) => {
      searchBroken = false;
      await pg.getByRole("button", { name: "Try again" }).click();
    }),
  }),
  srch("search-no-results", "/search?q=zzzz", [searchApi(ok(results([], [], [], false)))], /No results for/),
  srch("search-results", "/search?q=derby", [searchApi(ok(results())), feedVideos], "Load more posts", { init: serveVideo }),
  srch("search-results-group-empty", "/search?q=derby", [searchApi(ok(results([], [], SPOSTS, false)))], "No clubs found."),
  srch("search-results-load-more-busy", "/search?q=derby", [scoped("users", hold), scoped("clubs", hold), scoped("posts", hold), searchApi(ok(results()))], "Loading…", {
    act: seq(click("button", "Load more people"), click("button", "Load more clubs"), click("button", "Load more posts")),
  }),
  srch("search-videos-loading", "/search", [get("/posts/feed", hold)], "Loading videos…", { widths: desktop }),
  srch("search-videos-error", "/search", [get("/posts/feed", { abort: true })], /Couldn't reach the Soccernity server/, { widths: desktop }),
  srch("search-videos-populated", "/search", [feedVideos, viewPost], "Videos from Leaderboard", { widths: desktop, init: serveVideo, act: seq(waitCss(".videos-card__tile"), async (pg) => pg.waitForTimeout(800)) }),
  srch("search-videos-dialog", "/search", [feedVideos, viewPost], "Free kick practice.", { widths: desktop, viewportOnly: true, init: serveVideo, act: seq(click("button", "Play video by ade_b"), async (pg) => pg.waitForTimeout(800)) }),

  srch("search-trending-tab-topics", "/search", [trendsReply(ok({ items: trends(8) }))], "Trending topics", { act: tab("Trending") }),
  srch("search-trending-tab-loading", "/search", [trendsReply(hold)], "Loading trends…", { act: tab("Trending") }),
  srch("search-trending-tab-error", "/search", [trendsReply({ abort: true })], "Try again", { act: tab("Trending") }),
  srch("search-trending-tab-empty", "/search", [trendsReply(ok({ items: [] }))], "No trends yet.", { act: tab("Trending") }),
  srch("search-trending-tab-posts", "/search?q=derby", [scoped("posts", ok(page(SPOSTS))), searchApi(ok(results()))], "Trending posts", { act: tab("Trending") }),
  srch("search-trending-tab-posts-empty", "/search?q=zzzz", [scoped("posts", ok(page([]))), searchApi(ok(results([], [], [], false)))], /No trending posts for/, { act: tab("Trending") }),

  srch("search-news-tab", "/search", [articles(NEWS, "n2")], "Load more news", { act: tab("News") }),
  srch("search-news-tab-loading", "/search", [get("/articles", hold)], "Loading news…", { act: tab("News") }),
  srch("search-news-tab-error", "/search", [get("/articles", { abort: true })], "Try again", { act: tab("News") }),
  srch("search-news-tab-empty", "/search", [articles([])], "No news yet.", { act: tab("News") }),
  srch("search-news-tab-load-more-busy", "/search", [get(/^\/articles\?.*cursor=n2/, hold), articles(NEWS, "n2")], "Loading…", { act: seq(tab("News"), click("button", "Load more news")) }),

  srch("search-sport-tab", "/search", [get("/sports/fixtures", ok(page(todays)))], "See all on Sports Hub", { widths: desktop, act: seq(tab("Sport"), see("Newcastle")) }),
  srch("search-sport-tab-results", "/search?q=liverpool", [scoped("clubs", ok(page(CLUBS, "c2"))), searchApi(ok(results())), get("/sports/fixtures", ok(page(todays)))], "Load more clubs", { widths: desktop, act: tab("Sport") }),
  srch("search-sport-tab-loading", "/search?q=liverpool", [scoped("clubs", hold), searchApi(ok(results())), get("/sports/fixtures", hold)], "Today’s fixtures", { widths: desktop, act: tab("Sport") }),
  srch("search-sport-tab-error", "/search?q=liverpool", [scoped("clubs", { abort: true }), searchApi(ok(results())), get("/sports/fixtures", fail())], "Try again", { widths: desktop, act: tab("Sport") }),
  srch("search-sport-tab-empty", "/search?q=zzzz", [scoped("clubs", ok(page([]))), searchApi(ok(results([], [], [], false))), get("/sports/fixtures", ok(page([])))], /No fixtures today match/, { widths: desktop, act: tab("Sport") }),
  srch("search-sport-tab-load-more-busy", "/search?q=liverpool", [get(/^\/search\?.*cursor=c2/, hold), scoped("clubs", ok(page(CLUBS, "c2"))), searchApi(ok(results())), get("/sports/fixtures", ok(page(todays)))], "Loading…", {
    widths: desktop,
    act: seq(tab("Sport"), click("button", "Load more clubs")),
  }),

  srch("search-rails-populated", "/search", railData, "tunde_fc", { widths: desktop, act: seq(see("#sundayleague"), see("Newcastle")) }),
  srch("search-rails-loading", "/search", [trendsReply(hold), get("/users/suggested", hold), get("/articles", hold), get("/sports/fixtures", hold)], "Loading fixtures…", { widths: desktop }),
  srch("search-rails-error", "/search", [trendsReply({ abort: true }), get("/users/suggested", { abort: true }), get("/articles", { abort: true }), get("/sports/fixtures", { abort: true })], "Trends for you", {
    widths: desktop,
    act: async (pg) => pg.locator(".trends-card__status--error").nth(3).waitFor(),
  }),
  srch("search-rails-empty", "/search", [trendsReply(ok({ items: [] })), suggested([]), articles([]), get("/sports/fixtures", ok(page([])))], "No suggestions right now.", { widths: desktop, act: see("No trends yet.") }),
  srch("search-rails-refreshing", "/search", railSwitching({ hold: true }), "Trends for you", { widths: desktop, init: resetRail, act: refreshRails, deviceMotionOff: true }),
  srch("search-rails-refresh-failed", "/search", railSwitching({ status: 500, json: { message: "Server error" } }), "Trends for you", {
    widths: desktop,
    init: resetRail,
    act: seq(refreshRails, async (pg) => pg.locator(".trends-card__status--error").nth(3).waitFor()),
  }),
  srch("search-rails-see-more-expanded", "/search", [trendsReply((r) => ok({ items: trends(Number(r.url.searchParams.get("limit")) > 7 ? 12 : 7) })), suggested(SUGGESTED)], "#hattrick", {
    widths: desktop,
    act: async (pg) => pg.locator(".trends-card__see-more").last().click(),
  }),
  srch("search-suggested-following", "/search", [suggested(SUGGESTED), followReply(ok({ following: true }))], "Following", { widths: desktop, act: followAde }),
  srch("search-suggested-requested", "/search", [suggested(SUGGESTED), followReply(ok({ following: false, requested: true }))], "Requested", { widths: desktop, act: followAde }),
  srch("search-suggested-busy", "/search", [suggested(SUGGESTED), followReply(hold)], "…", { widths: desktop, act: followAde }),
  srch("search-suggested-error", "/search", [suggested(SUGGESTED), followReply(fail(429, "You're following people too quickly. Please wait a little and try again."))], /following people too quickly/, { widths: desktop, act: followAde }),
];

// ---------- Contact ----------

const fill = (selector: string, value: string) => async (pg: Page) => pg.locator(selector).fill(value);
const submit = click("button", "Submit");
const openCategory = click("combobox", "Category");
const pickCategory = (name: string) => seq(openCategory, click("option", name));
const fillContact = seq(
  fill("#contact-name", "Ada Obi"),
  fill("#contact-email", "ada@example.com"),
  pickCategory("Feedback"),
  fill("#contact-subject", "Fixture times"),
  fill("#contact-message", "The fixture list is easy to follow. Thank you."),
);
const contactPost = (reply: Parameters<typeof post>[1]) => post("/contact", reply);
const contact = (state: string, mocks: Mock[], after: string | RegExp, more: Partial<StateDef> = {}): StateDef => ({ state, route: "/contact", ready: "Contact Us", mocks: [SIGNED_OUT, ...mocks], after, ...more });

const contactStates: StateDef[] = [
  contact("contact-empty", [], "Submit"),
  { state: "contact-prefilled", route: "/contact", ready: "Contact Us", act: async (pg) => pg.waitForFunction(() => (document.querySelector("#contact-name") as HTMLInputElement)?.value !== "") },
  contact("contact-validation-errors", [], "Enter a message.", { act: seq(fill("#contact-email", "adeniyi@"), submit) }),
  contact("contact-category-open", [], "Appeal a suspension", { act: openCategory }),
  contact("contact-suspension-appeal", [], "Use the email address your Soccernity account is registered with so we can find it.", { act: pickCategory("Appeal a suspension") }),
  contact("contact-submitting", [contactPost(hold)], "Sending…", { act: seq(fillContact, submit) }),
  contact("contact-rate-limited", [contactPost(fail(429, "Too many"))], /Each person can send a limited number/, { act: seq(fillContact, submit) }),
  contact("contact-server-error", [contactPost(fail())], /Something went wrong and your message/, { act: seq(fillContact, submit) }),
  contact("contact-success", [contactPost({ status: 201, json: { received: true } })], "Message sent", { act: seq(fillContact, submit) }),
];

// ---------- Report ----------

const reason = (name: string) => click("radio", name);
const fillReport = seq(fill("#report-email", "coach@example.com"), fill("#report-target-id", "post-4821"), reason("Harassment or bullying"));
const send = click("button", "Submit report");
const reportPost = (reply: Parameters<typeof post>[1]) => post("/reports/public", reply);
const report = (state: string, mocks: Mock[], after: string | RegExp, more: Partial<StateDef> = {}): StateDef => ({ state, route: "/report", ready: "Report a concern", mocks: [SIGNED_OUT, ...mocks], after, ...more });

const reportStates: StateDef[] = [
  report("report-empty", [], "Submit report"),
  report("report-filled", [], "Submit report", { act: fillReport }),
  report("report-other-required", [], "Details are required when you choose Other.", { act: reason("Other") }),
  report("report-child-safety", [], "Child safety concern", { act: reason("Child safety concern") }),
  report("report-submitting", [reportPost(hold)], "Submitting…", { act: seq(fillReport, send) }),
  report("report-error", [reportPost(fail(429, "Too many"))], "You're sending reports too quickly. Please wait a moment and try again.", { act: seq(fillReport, send) }),
  report("report-success", [reportPost({ status: 201, json: { id: "rep-1", concernsMinor: false } })], "Report submitted", { act: seq(fillReport, send) }),
];

// ---------- 404, coming soon, legal, app shell ----------

const UNREAD = get("/notifications/unread-count", ok({ unreadCount: 3 }));
const soon = (state: string, mocks: Mock[], after: string | RegExp, more: Partial<StateDef> = {}): StateDef => ({ state, route: "/scouting", ready: "COMING SOON", mocks, after, viewportOnly: true, ...more });
const avatar = click("button", /^Account menu/);
const hover = (name: string) => async (pg: Page) => {
  await pg.getByRole("link", { name, exact: true }).first().hover();
  await waitCss(".sn-header-tip")(pg);
};
const PICTURE = get(`/users/${ME_ID}`, ok({ ...ME, avatar: { url: "http://localhost:3000/media/uploads/me.png", status: "approved" } }));
const LOGIN_OK = post("/auth/login", ok({
  accessToken: jwt(ME_ID), accessTokenExpiresIn: 900, refreshTokenExpiresAt: "2027-01-28T00:00:00.000Z", deletionCancelled: true,
  user: { id: ME_ID, email: ME.email, displayName: ME.displayName, role: "player", isMinor: false, verificationStatus: "verified", nextStep: "none", guardianConsentStatus: "not_applicable" },
}));

const shellStates: StateDef[] = [
  soon("footer-font-tokens-after", [SIGNED_OUT], "Report a concern", { act: async (pg) => pg.locator(".sn-footer").scrollIntoViewIfNeeded() }),
  { state: "not-found-signed-out", route: "/no-such-page", ready: "We can’t find that page", mocks: [SIGNED_OUT] },
  { state: "not-found-signed-in", route: "/no-such-page", ready: "We can’t find that page" },
  { state: "coming-soon", route: "/academy", ready: "COMING SOON", mocks: [SIGNED_OUT] },
  { state: "terms-signed-out", route: "/terms", ready: "Draft, not approved.", mocks: [SIGNED_OUT], viewportOnly: true },

  soon("header-signed-out", [SIGNED_OUT], "Login"),
  soon("header-signed-in", [], "SO", { after: undefined }),
  soon("header-unread-dot", [UNREAD], "Scouting", { act: waitCss(".sn-header__avatar-dot") }),
  soon("header-avatar-picture", [PICTURE], "Scouting", { act: waitCss(".sn-header__avatar-img") }),
  soon("header-nav-tooltip", [], "Scouting", { act: hover("Sports Hub"), widths: desktop }),
  soon("account-dropdown-open", [], "Log out", { act: avatar, widths: desktop }),
  soon("account-dropdown-badge", [UNREAD], "Log out", { act: seq(waitCss(".sn-header__avatar-dot"), avatar), widths: desktop }),
  { state: "account-dropdown-active-item", route: "/settings", ready: "Settings", act: avatar, after: "Log out", widths: desktop, viewportOnly: true },
  soon("nav-drawer-signed-in", [], "sam_okafor", { act: avatar, widths: phone }),
  soon("nav-drawer-badge-active-row", [UNREAD, leagues, get("/sports/live-scores", ok(page(LIVE)))], "sam_okafor", { route: "/sports-hub", ready: "Livescores", act: seq(waitCss(".sn-header__avatar-dot"), avatar, waitCss(".sn-drawer__badge")), widths: phone }),
  soon("nav-drawer-profile-fallback", [get(`/users/${ME_ID}`, fail())], "Signed in", { act: avatar, widths: phone }),
  soon("nav-drawer-logged-out", [SIGNED_OUT], "Sign up", { act: click("button", "Open menu"), widths: phone }),

  { state: "app-splash-restoring", route: "/", ready: "Loading", mocks: [post("/auth/refresh", hold)], viewportOnly: true },
  { state: "app-route-progress", route: "/blog", ready: /Feel The Passion/, mocks: [SIGNED_OUT, CATS, get("/articles", hold)], act: waitCss('.sn-route-progress[data-phase="loading"]'), viewportOnly: true },
  soon("app-skip-link-focused", [SIGNED_OUT], "Skip to main content", { act: async (pg) => pg.keyboard.press("Tab"), keepFocus: true }),
  {
    state: "app-back-to-top",
    route: "/blog",
    ready: /Feel The Passion/,
    mocks: [SIGNED_OUT, CATS, articles(MANY)],
    act: seq(see("Why your warm-up"), async (pg) => pg.evaluate(() => window.scrollTo(0, 1600)), waitCss(".sn-back-to-top--visible"), async (pg) => pg.waitForTimeout(500)),
    viewportOnly: true,
  },
  {
    state: "terms-banner-stuck",
    route: "/terms",
    ready: "Draft, not approved.",
    mocks: [SIGNED_OUT],
    act: seq(async (pg) => pg.evaluate(() => window.scrollTo(0, 3200)), waitCss(".sn-back-to-top--visible"), async (pg) => pg.waitForTimeout(500)),
    viewportOnly: true,
  },
  {
    state: "app-deletion-cancelled-banner",
    route: "/login?returnTo=%2Fsearch",
    ready: "Welcome Back",
    mocks: [SIGNED_OUT, LOGIN_OK],
    act: seq(fill("#login-email", "sam@example.com"), fill("#login-password", "made-up-password"), async (pg) => pg.locator(".sn-login__submit").click()),
    after: /Welcome back\. Your account deletion is cancelled/,
  },
];

// A full-page capture taken while scrolled draws the fixed header pieces (the hidden skip link, the progress
// bar) part-way down the picture, so every full-page state goes back to the top after its clicks and moves
// the pointer off whatever it clicked.
const backToTop = (d: StateDef): StateDef => {
  if (d.viewportOnly || !d.act) return d;
  const act = d.act;
  return {
    ...d,
    act: async (pg: Page) => {
      await act(pg);
      await pg.mouse.move(0, 0); // no left-over hover styles
      await pg.evaluate(() => window.scrollTo(0, 0));
    },
  };
};
const defs: StateDef[] = [...homeStates, ...hubStates, ...mcStates, ...blogStates, ...searchStates, ...contactStates, ...reportStates, ...shellStates].map(backToTop);

afterAll(async () => {
  if (ENABLED) await closeBrowser();
});

(ENABLED ? describe : describe.skip)("FA-1 public", () => {
  it("takes the states", () => runAll(defs), 3600000);
});
