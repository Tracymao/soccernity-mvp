// @vitest-environment node
/* global Buffer */
import { afterAll, describe, it } from "vitest";
import {
  ENABLED,
  closeBrowser,
  runAll,
  get,
  post,
  put,
  del,
  ok,
  fail,
  hold,
  page,
  ME_ID,
  SIGNED_OUT,
  POST_AT,
  API_ORIGIN,
  type Handler,
  type Mock,
  type Page,
  type StateDef,
} from "./pagesSweepStatesFullHarness";
import { openContest, roundSummary } from "./contest/contestFixtures";
import type { Continent } from "@soccernity/shared";

// FA-1: contest, leaderboard and competition states with no picture before. Run (from apps/web, dev server on 5199):
//   SWEEP_STATES=1 npx vitest run src/pages/pagesSweepStatesFullContest.test.ts
// All names, ids and addresses are made up.

const NAMES = ["ade_b", "kemi_gk", "tolu_wing", "chi_m", "sam_o", "jo_k"];
const size = (pg: Page) => pg.viewportSize().width as number;
const click = (name: string | RegExp) => async (pg: Page) => {
  await pg.getByRole("button", { name }).first().click();
};
/** Clicks, then goes back to the top so a full-page shot is not taken mid-scroll. */
const clickTop = (name: string | RegExp) => async (pg: Page) => {
  await pg.getByRole("button", { name }).first().click();
  await pg.evaluate(() => window.scrollTo(0, 0));
};

// A one-second striped VP8 clip, so a video entry draws as one.
const CLIP =
  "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" +
  "gQC3iveBAfGCAaDwgQM=";
const CLIP_URL = `${API_ORIGIN}/media/uploads/clip.webm`;
const serveClip = async (pg: Page) => {
  await pg.route("**/media/uploads/clip.webm", (route: { fulfill: (r: unknown) => unknown }) =>
    route.fulfill({ status: 200, contentType: "video/webm", headers: { "access-control-allow-origin": "*" }, body: Buffer.from(CLIP, "base64") }),
  );
};

// ---------------------------------------------------------------- Leaderboard
const lbRow = (n: number, over: Record<string, unknown> = {}) => ({
  userId: n === 4 ? ME_ID : `u-${n}`,
  publicName: n === 4 ? "sam_okafor" : NAMES[n - 1],
  points: 1240 - n * 97,
  rank: n,
  club: n % 2 === 1 ? { id: "club-2", name: "Riverside FC" } : n === 4 ? { id: "club-1", name: "Lagos Lions" } : null,
  rankChange7d: [-2, 3, 0, -1, null, 5][n - 1],
  ...over,
});
const LB_ROWS = [1, 2, 3, 4, 5, 6].map((n) => lbRow(n));
const board = (items: unknown[] = LB_ROWS, next: string | null = null) => get("/leaderboard", ok({ items, nextCursor: next }));
const LB = "/leaderboard";
const LB_CONTEST = "/leaderboard?tab=contest";
const current = (body: unknown) => get("/contest/current", ok(body));
const NO_CONTEST_DATA = current(openContest({ cycle: null, calendarState: null, phase: null, rounds: [], activeRound: null }));
const CLUBS = ["Lagos Lions", "Riverside FC", "Harbour Town", "Northside Rovers", "Southside Athletic"].map((name, i) => ({ id: `club-${i + 1}`, name }));
const clubs = (items: unknown[] = CLUBS) => get("/clubs", ok(page(items)));
const boardAll = (first: unknown, rest: Mock["reply"]) =>
  get("/leaderboard", ((req) => (req.url.search === "" ? ok(first) : (rest as Handler | object))) as Handler);
/** First page answers; a request with a filter or a cursor gets `rest`. */
const boardThen = (rest: ReturnType<typeof ok> | typeof hold, next: string | null = null) => boardAll({ items: LB_ROWS, nextCursor: next }, rest);

const openClubs = async (pg: Page) => {
  if (size(pg) <= 820) await pg.locator("button.lb-combobox__trigger").click();
  else await pg.getByRole("combobox", { name: "CLUB" }).click();
};
const typeClub = (text: string) => async (pg: Page) => {
  await openClubs(pg);
  await pg.locator("input[role=combobox]").pressSequentially(text);
};
const allTime = async (pg: Page) => {
  await pg.getByRole("radio", { name: "All-time" }).click();
};
const byRegion = async (pg: Page) => {
  await pg.getByRole("radio", { name: "By region" }).click();
};
const pickRegion = async (pg: Page) => {
  await byRegion(pg);
  await pg.getByRole("combobox", { name: "Region" }).selectOption("Europe");
};

const winner = (weekNumber: number, position: number, n: number, continent: Continent | null = "Africa") => ({
  weekNumber,
  position,
  userId: `u-${n}`,
  publicName: NAMES[n - 1],
  entryId: `w${weekNumber}-${position}`,
  postId: `wp${weekNumber}-${position}`,
  continent,
});
const WEEK1 = [winner(1, 1, 1), winner(1, 2, 2, "Europe"), winner(1, 3, 3, null)];
const forfeitedRound2 = roundSummary(2, { status: "judged", forfeited: true, forfeitReason: "Fewer than three entries were sent in." });
const winnersContest = openContest({
  calendarState: { kind: "week_entries", weekNumber: 3, entriesCloseAt: "2026-09-19T23:00:00.000Z" },
  rounds: [roundSummary(1, { status: "judged" }), forfeitedRound2, roundSummary(3)],
  activeRound: roundSummary(3),
  weeklyWinners: WEEK1,
});
const finalRounds = [1, 2, 3, 4].map((n) => roundSummary(n, n === 4 ? { task: "Score from outside the box, then show us your celebration." } : { status: "judged" }));
const FINALISTS = [1, 2, 3].map((n) => ({ userId: `u-${n}`, publicName: NAMES[n - 1], continent: "Africa" }));
const finalUpload = (over: Record<string, unknown> = {}) =>
  openContest({
    phase: "weeks_1_3",
    calendarState: { kind: "final_upload", opensAt: "2026-09-22T07:00:00.000Z", revealsAt: "2026-09-25T00:00:00.000Z" },
    isAcceptingEntries: false,
    rounds: finalRounds,
    activeRound: finalRounds[3],
    ...over,
  });
const finalLive = openContest({
  phase: "final_live",
  calendarState: { kind: "final_live", revealedAt: "2026-09-25T00:00:00.000Z", endsAt: "2026-10-01T00:00:00.000Z" },
  isAcceptingEntries: false,
  rounds: finalRounds,
  activeRound: finalRounds[3],
  finalRanking: [1, 2, 3, 4].map((n) => ({ rank: n, entryId: `fe${n}`, postId: `fp${n}`, userId: `u-${n}`, publicName: NAMES[n - 1], points: 60 - n * 8, continent: "Africa" })),
});
const completed = (over: Record<string, unknown> = {}) =>
  openContest({
    phase: "crowned",
    calendarState: { kind: "completed", endedAt: "2026-10-01T00:00:00.000Z" },
    isAcceptingEntries: false,
    finalOutcome: "winners",
    rounds: finalRounds,
    activeRound: null,
    ...over,
  });
const STANDINGS = [1, 2, 3].map((n) => ({ position: n, userId: `u-${n}`, publicName: NAMES[n - 1], continent: "Africa" }));
const regionCurrent = (base: unknown, region: unknown) =>
  get("/contest/current", ((req) => (req.url.searchParams.get("region") ? region : ok(base))) as Handler);

const lbContest: StateDef[] = [
  { state: "leaderboard-contest-first-week", route: LB_CONTEST, ready: "The first weekly round is running now.", mocks: [board(), current(openContest({ calendarState: { kind: "week_entries", weekNumber: 1, entriesCloseAt: "2026-09-05T23:00:00.000Z" }, rounds: [roundSummary(1)], activeRound: roundSummary(1) }))] },
  { state: "leaderboard-contest-winners", route: LB_CONTEST, ready: "Forfeited", mocks: [board(), current(winnersContest)] },
  { state: "leaderboard-contest-no-winners-yet", route: LB_CONTEST, ready: "No weekly winners yet this month.", mocks: [board(), current(openContest())] },
  { state: "leaderboard-contest-finalists", route: LB_CONTEST, ready: "Task for the final", mocks: [board(), current(finalUpload({ finalists: FINALISTS }))] },
  { state: "leaderboard-contest-finalists-confirming", route: LB_CONTEST, ready: "The finalists are being confirmed.", mocks: [board(), current(finalUpload())] },
  { state: "leaderboard-contest-final-ranking", route: LB_CONTEST, ready: "Task for the final", mocks: [board(), current(finalLive)] },
  { state: "leaderboard-contest-monthly-winners", route: LB_CONTEST, ready: /Monthly winners decided/, mocks: [board(), current(completed({ monthlyStandings: STANDINGS }))] },
  { state: "leaderboard-contest-no-winner", route: LB_CONTEST, ready: "No winner this month.", mocks: [board(), current(completed({ finalOutcome: "no_winner" }))] },
  { state: "leaderboard-contest-no-contest", route: LB_CONTEST, ready: "No contest is running right now.", mocks: [board(), NO_CONTEST_DATA] },
  { state: "leaderboard-contest-error", route: LB_CONTEST, ready: /load the contest right now/, mocks: [board(), get("/contest/current", fail())] },
  { state: "leaderboard-contest-region-loading", route: LB_CONTEST, ready: "Forfeited", mocks: [board(), regionCurrent(winnersContest, hold)], act: pickRegion },
  { state: "leaderboard-contest-region-empty", route: LB_CONTEST, ready: "Forfeited", mocks: [board(), regionCurrent(winnersContest, ok({ ...winnersContest, weeklyWinners: [] }))], act: pickRegion, after: "No contest entries from this region yet." },
];

const LB_COMPS = [
  { id: "lc1", name: "December Commentary Challenge", type: "commentary", publishedAt: POST_AT, metric: "votes" },
  { id: "lp1", name: "Weekend Score Predictor", type: "prediction", publishedAt: POST_AT, metric: "accuracy" },
];
const comps = (items: unknown[] = LB_COMPS) => get("/leaderboard/competitions", ok({ items, nextCursor: null }));
const resultRows = (metric: "votes" | "accuracy" | null) =>
  [1, 2, 3, 4, 5].map((n) => ({
    entryId: `r${n}`,
    userId: n === 4 ? ME_ID : `u-${n}`,
    publicName: n === 4 ? "sam_okafor" : NAMES[n - 1],
    club: n % 2 === 1 ? { id: "club-2", name: "Riverside FC" } : null,
    rank: n,
    score: metric === "accuracy" ? 110 - n * 9 : metric === null ? 60 - n * 4 : null,
    accuracy: metric === "accuracy" ? 95 - n * 6 : null,
    votes: metric === "votes" ? 40 - n * 5 : null,
  }));
const results = (items: unknown[], next: string | null = null) => get("/leaderboard/competition-results", ok({ competition: null, items, nextCursor: next }));
const moreResults = (rest: unknown) =>
  get("/leaderboard/competition-results", ((req) => (req.url.searchParams.get("cursor") ? rest : ok({ competition: null, items: resultRows("accuracy"), nextCursor: "5" }))) as Handler);
const compTab = async (pg: Page) => {
  await pg.getByRole("tab", { name: "Competition" }).click();
};
const compTabThenMore = async (pg: Page) => {
  await compTab(pg);
  await pg.getByRole("button", { name: "Show more" }).click();
  // Back to the top, so the fixed skip link stays off a full-page shot.
  await pg.evaluate(() => window.scrollTo(0, 0));
};
const LB_BASE = [board(), current(openContest())];

const lbCompetition: StateDef[] = [
  { state: "leaderboard-competition-loading", route: LB, ready: "Player", mocks: [...LB_BASE, get("/leaderboard/competitions", hold)], act: compTab },
  { state: "leaderboard-competition-error", route: LB, ready: "Player", mocks: [...LB_BASE, get("/leaderboard/competitions", fail())], act: compTab, after: /load competition results/ },
  { state: "leaderboard-competition-none-published", route: LB, ready: "Player", mocks: [...LB_BASE, comps([])], act: compTab, after: "No published Prediction competitions yet." },
  { state: "leaderboard-competition-results", route: LB, ready: "Player", mocks: [...LB_BASE, comps(), results(resultRows("accuracy"))], act: compTab, after: "Browse competitions ›" },
  { state: "leaderboard-competition-hand-scored", route: LB, ready: "Player", mocks: [...LB_BASE, comps([{ ...LB_COMPS[1], metric: null }]), results(resultRows(null))], act: compTab, after: "Browse competitions ›" },
  { state: "leaderboard-competition-empty", route: LB, ready: "Player", mocks: [...LB_BASE, comps(), results([])], act: compTab, after: "No placings in this competition." },
  { state: "leaderboard-competition-show-more", route: LB, ready: "Player", mocks: [...LB_BASE, comps(), moreResults(hold)], act: compTab, after: "Show more" },
  { state: "leaderboard-competition-show-more-loading", route: LB, ready: "Player", mocks: [...LB_BASE, comps(), moreResults(hold)], act: compTabThenMore, after: "Loading…" },
  { state: "leaderboard-competition-show-more-error", route: LB, ready: "Player", mocks: [...LB_BASE, comps(), moreResults(fail())], act: compTabThenMore, after: /load more/ },
];

const lbOverall: StateDef[] = [
  { state: "leaderboard-logged-out", route: LB, ready: /Log in to see the Leaderboard/, mocks: [SIGNED_OUT] },
  { state: "leaderboard-loading", route: LB, ready: "Leaderboard", mocks: [board(), get("/contest/current", hold)] },
  { state: "leaderboard-overall", route: LB, ready: "tolu_wing", mocks: [...LB_BASE.slice(1), board(LB_ROWS, "c2")] },
  { state: "leaderboard-overall-loading-more", route: LB, ready: "tolu_wing", mocks: [current(openContest()), boardThen(hold, "c2")], act: clickTop("Load more"), after: "Loading…" },
  { state: "leaderboard-overall-load-more-error", route: LB, ready: "tolu_wing", mocks: [current(openContest()), boardThen(fail(), "c2")], act: clickTop("Load more"), after: /load more players/ },
  { state: "leaderboard-overall-error", route: LB, ready: /load the leaderboard right now/, mocks: [current(openContest()), get("/leaderboard", fail())] },
  { state: "leaderboard-overall-rows-loading", route: LB, ready: "tolu_wing", mocks: [current(openContest()), boardThen(hold)], act: allTime, after: "Overall board, live data, all-time" },
  { state: "leaderboard-overall-empty", route: LB, ready: "No ranked players here yet", mocks: [current(openContest()), board([])] },
  { state: "leaderboard-overall-empty-reset", route: LB, ready: "tolu_wing", mocks: [current(openContest()), boardThen(ok({ items: [], nextCursor: null }))], act: allTime, after: "Reset filters" },
  { state: "leaderboard-overall-empty-filtered", route: LB, ready: "tolu_wing", mocks: [current(openContest()), boardThen(ok({ items: [], nextCursor: null }))], act: pickRegion, after: "No one on this board from this region yet." },
  { state: "leaderboard-overall-all-time-region", route: LB, ready: "tolu_wing", mocks: [...LB_BASE], act: async (pg) => { await allTime(pg); await pickRegion(pg); }, after: "tolu_wing" },
  { state: "leaderboard-club-search-open", route: LB, ready: "tolu_wing", mocks: [...LB_BASE, clubs()], act: openClubs, after: "Harbour Town", viewportOnly: true, keepFocus: true },
  { state: "leaderboard-club-search-loading", route: LB, ready: "tolu_wing", mocks: [...LB_BASE, get("/clubs", hold)], act: openClubs, after: "Loading clubs…", viewportOnly: true, keepFocus: true },
  { state: "leaderboard-club-search-no-match", route: LB, ready: "tolu_wing", mocks: [...LB_BASE, clubs([])], act: typeClub("zzz"), after: "No clubs match that search.", viewportOnly: true, keepFocus: true },
  { state: "leaderboard-club-search-error", route: LB, ready: "tolu_wing", mocks: [...LB_BASE, get("/clubs", fail())], act: openClubs, after: /load clubs/, viewportOnly: true, keepFocus: true },
  { state: "leaderboard-club-search-highlight", route: LB, ready: "tolu_wing", mocks: [...LB_BASE, clubs()], act: async (pg) => { await openClubs(pg); await pg.getByText("Harbour Town").waitFor(); const input = pg.locator("input[role=combobox]"); await input.focus(); await input.press("ArrowDown"); await input.press("ArrowDown"); }, viewportOnly: true, keepFocus: true },
  { state: "leaderboard-club-selected", route: LB, ready: "tolu_wing", mocks: [...LB_BASE, clubs()], act: async (pg) => { await openClubs(pg); await pg.getByRole("option", { name: "Riverside FC" }).click(); }, after: "tolu_wing" },
];

// ---------------------------------------------------------------- Contest
const CONTEST = "/contest";
const entryView = (n: number, over: Record<string, unknown> = {}) => ({
  entryId: `e${n}`,
  roundId: "round-2",
  weekNumber: 2,
  kind: "weekly",
  entrant: { userId: `u-${n}`, publicName: NAMES[n - 1] },
  post: { id: `ep${n}`, contentText: ["First touch, left foot.", "Wall volley, ten in a row.", "Cone weave then strike."][n - 1], mediaUrls: n === 3 ? [`${API_ORIGIN}/media/uploads/t3.png`] : [CLIP_URL], createdAt: POST_AT },
  submittedAt: POST_AT,
  qualified: true,
  phase1Rank: n,
  voteCount: [12, 7, 1][n - 1],
  votedByCaller: false,
  position: null,
  pinned: false,
  ...over,
});
const ENTRIES = [entryView(1), entryView(2), entryView(3)];
const ROUND_PATH = /^\/contest\/rounds\/round-2\/entries/;
const roundBody = (items: unknown[], next: string | null = null) => ok({ round: roundSummary(2), calendarState: null, items, nextCursor: next, callerVote: null });
const roundEntries = (items: unknown[] = ENTRIES, next: string | null = null) => get(ROUND_PATH, roundBody(items, next));
const roundThen = (rest: unknown) => get(ROUND_PATH, ((req) => (req.url.searchParams.get("cursor") ? rest : roundBody(ENTRIES, "c2"))) as Handler);

const contestStates: StateDef[] = [
  { state: "contest-logged-out", route: CONTEST, ready: /Log in to see this month/, mocks: [SIGNED_OUT] },
  { state: "contest-no-contest", route: CONTEST, ready: "No contest right now", mocks: [NO_CONTEST_DATA] },
  { state: "contest-week-entries-entered", route: CONTEST, ready: /Your entry for week 2 is in/, mocks: [current(openContest({ callerCanEnter: false, callerEntry: { roundId: "round-2", weekNumber: 2, postId: "ep9" } })), roundEntries()], after: "Wall volley, ten in a row.", init: serveClip },
  { state: "contest-week-entries-cannot-enter", route: CONTEST, ready: "Task for this week", mocks: [current(openContest({ callerCanEnter: false })), roundEntries()], after: "Wall volley, ten in a row.", init: serveClip },
  { state: "contest-entries-so-far-loading-more", route: CONTEST, ready: "Wall volley, ten in a row.", mocks: [current(openContest()), roundThen(hold)], act: clickTop("Load more"), after: "Loading…", init: serveClip },
  { state: "contest-week-voting", route: CONTEST, ready: "Voting is open", mocks: [current(openContest({ calendarState: { kind: "week_voting", weekNumber: 2, locksAt: "2026-09-14T19:00:00.000Z" } }))] },
  { state: "contest-final-upload-entered", route: CONTEST, ready: /Your final entry is in/, mocks: [current(finalUpload({ callerIsFinalist: true, callerCanEnter: false, callerFinalEntry: { entryId: "fe1", postId: "fp1", submittedAt: POST_AT } }))] },
  { state: "contest-final-upload-not-finalist", route: CONTEST, ready: "Week 4 final: finalists are uploading", mocks: [current(finalUpload({ callerCanEnter: false }))] },
  { state: "contest-completed-no-winner", route: CONTEST, ready: "No winner this month.", mocks: [current(completed({ finalOutcome: "no_winner" }))] },
  { state: "contest-rules-modal", route: CONTEST, ready: "Task for this week", mocks: [current(openContest()), roundEntries()], act: click(/Contest rules/), after: /PLACEHOLDER/, viewportOnly: true, init: serveClip },
];

const VOTING = "/contest/voting";
const votingData = (over: Record<string, unknown> = {}) =>
  openContest({
    calendarState: { kind: "week_voting", weekNumber: 2, locksAt: "2026-09-14T19:00:00.000Z" },
    isAcceptingEntries: false,
    callerCanEnter: false,
    weeklyWinners: WEEK1,
    ...over,
  });
const VOTE_PATH = /^\/contest\/entries\/[^/]+\/vote$/;
const voteKemi = click("Vote for kemi_gk");
const voting = (state: string, extra: Partial<StateDef> & { mocks: Mock[]; ready?: string | RegExp }): StateDef => ({
  state,
  route: VOTING,
  ready: "First touch, left foot.",
  init: serveClip,
  ...extra,
});
const votingStates: StateDef[] = [
  voting("contest-voting", { mocks: [current(votingData()), roundEntries(ENTRIES, "c2")] }),
  voting("contest-voting-logged-out", { ready: /Log in to vote/, mocks: [SIGNED_OUT] }),
  voting("contest-voting-loading", { ready: "Loading the entries…", mocks: [get("/contest/current", hold)] }),
  voting("contest-voting-error", { ready: /load the entries/, mocks: [get("/contest/current", fail())] }),
  voting("contest-voting-not-open", { ready: /Voting isn.t open right now/, mocks: [current(openContest())] }),
  voting("contest-voting-empty", { ready: "There are no entries to vote on yet.", mocks: [current(votingData({ weeklyWinners: [] })), roundEntries([])] }),
  voting("contest-voting-voted", { mocks: [current(votingData()), roundEntries([entryView(1, { votedByCaller: true }), entryView(2), entryView(3)])] }),
  voting("contest-voting-vote-busy", { mocks: [current(votingData()), roundEntries(), put(VOTE_PATH, hold)], act: clickTop("Vote for kemi_gk") }),
  voting("contest-voting-vote-error", { mocks: [current(votingData()), roundEntries([entryView(1, { votedByCaller: true }), entryView(2), entryView(3)]), put(VOTE_PATH, { status: 409, json: { message: "Un-vote first to vote for someone else", code: "contest_already_voted" } })], act: clickTop("Vote for kemi_gk"), after: "Un-vote first to vote for someone else" }),
  voting("contest-voting-loading-more", { mocks: [current(votingData()), roundThen(hold)], act: clickTop("Load more"), after: "Loading…" }),
  voting("contest-voting-forfeit-popup", { ready: "Week 1 was forfeited", mocks: [current(votingData({ forfeitedWeeks: [{ weekNumber: 1, reason: "Fewer than three entries were sent in." }], weeklyWinners: [] })), roundEntries()], viewportOnly: true }),
];

// ---------------------------------------------------------------- Past contests
const PAST = "/contest/past";
const standing = (n: number) => ({ position: n, userId: `u-${n}`, publicName: NAMES[n - 1] });
const pastItem = (n: number, monthKey: string, outcome: "winners" | "no_winner") => ({
  id: `cy${n}`,
  monthKey,
  title: "Contest",
  outcome,
  topThree: outcome === "winners" ? [1, 2, 3].map(standing) : [],
  weeklyWinnersCount: 9,
});
const PAST_ITEMS = [pastItem(1, "2026-08", "winners"), pastItem(2, "2026-07", "no_winner")];
const pastList = (items: unknown[] = PAST_ITEMS, next: string | null = null) => get("/contest/cycles", ok({ items, nextCursor: next }));
const pastThen = (rest: unknown) =>
  get("/contest/cycles", ((req) => (req.url.searchParams.get("cursor") ? rest : ok({ items: PAST_ITEMS, nextCursor: "c2" }))) as Handler);
const pastDetail = (over: Record<string, unknown> = {}) => ({
  cycle: { id: "cy1", title: "August Contest", description: null, monthKey: "2026-08", status: "ended", startsAt: "2026-08-01T07:00:00.000Z", endsAt: "2026-09-01T00:00:00.000Z", finalOpenedAt: null, crownedAt: null },
  phase: "crowned",
  calendarState: null,
  rounds: [],
  weeklyWinners: [1, 2, 3].flatMap((w) => [winner(w, 1, 1), winner(w, 2, 2), winner(w, 3, 3)]),
  finalists: [],
  forfeitedWeeks: [],
  notRunWeeks: [],
  finalRanking: null,
  monthlyStandings: [1, 2, 3].map(standing),
  finalOutcome: "winners",
  ...over,
});
const DETAIL_PATH = "/contest/cycles/cy1";
const pastStates: StateDef[] = [
  { state: "contest-past-logged-out", route: PAST, ready: "Log in to see past contests.", mocks: [SIGNED_OUT] },
  { state: "contest-past-loading", route: PAST, ready: "Loading past contests…", mocks: [get("/contest/cycles", hold)] },
  { state: "contest-past-error", route: PAST, ready: /load past contests/, mocks: [get("/contest/cycles", fail())] },
  { state: "contest-past-empty", route: PAST, ready: "No past contests yet.", mocks: [pastList([])] },
  { state: "contest-past-list", route: PAST, ready: "Show earlier months", mocks: [pastList(PAST_ITEMS, "c2")] },
  { state: "contest-past-loading-more", route: PAST, ready: "Show earlier months", mocks: [pastThen(hold)], act: clickTop("Show earlier months"), after: "Loading…" },
  { state: "contest-past-load-more-error", route: PAST, ready: "Show earlier months", mocks: [pastThen(fail())], act: clickTop("Show earlier months"), after: /load more/ },
  { state: "contest-past-detail", route: `${PAST}/cy1`, ready: "August Contest", mocks: [get(DETAIL_PATH, ok(pastDetail()))] },
  { state: "contest-past-detail-no-winners", route: `${PAST}/cy1`, ready: "August Contest", mocks: [get(DETAIL_PATH, ok(pastDetail({ weeklyWinners: [], notRunWeeks: [1], forfeitedWeeks: [{ weekNumber: 2, reason: "Fewer than three entries were sent in." }], monthlyStandings: [], finalOutcome: "no_winner" })))] },
  { state: "contest-past-detail-not-found", route: `${PAST}/cy1`, ready: /find that contest/, mocks: [get(DETAIL_PATH, fail(404, "Not found"))] },
];

// ---------------------------------------------------------------- Competitions
const FUTURE = "2027-03-13T15:00:00.000Z";
const summary = (id: string, name: string, over: Record<string, unknown> = {}) => ({
  id,
  name,
  type: "commentary",
  status: "open",
  opensAt: POST_AT,
  closesAt: "2027-03-20T18:00:00.000Z",
  votingClosesAt: null,
  entryCount: 14,
  myEntryCount: 0,
  entryBrief: "Commentate the best goal you saw this month in under a minute.",
  maxEntriesPerUser: 1,
  topThree: [],
  ...over,
});
const detail = (over: Record<string, unknown> = {}) => {
  const { topThree: _t, ...base } = summary("c-open", "December Commentary Challenge") as Record<string, unknown>;
  void _t;
  return {
    ...base,
    mechanism: "community_vote",
    customScoringText: null,
    leaderboardVisible: true,
    publishedAt: null,
    fixtures: [],
    myEntries: [],
    results: null,
    canEnter: true,
    cannotEnterReason: null,
    notEligibleBecause: null,
    votingOpen: false,
    callerVote: null,
    ...over,
  };
};
const COMP = "/competitions/c-open";
const compGet = (body: unknown) => get(COMP, ok(body));
const fixture = (matchId: string, home: string, away: string, over: Record<string, unknown> = {}) => ({
  matchId,
  kickoffTime: FUTURE,
  matchStatus: "scheduled",
  leagueName: "Premier League",
  homeTeamName: home,
  awayTeamName: away,
  voided: false,
  locked: false,
  ...over,
});
const FIXTURES = [fixture("m1", "Arsenal", "Chelsea"), fixture("m2", "Liverpool", "Everton")];
const entry = (n: number, over: Record<string, unknown> = {}) => ({ entryId: `me${n}`, sequence: n, postId: null, submittedAt: POST_AT, removed: false, predictions: [], score: null, rank: null, ...over });
const pred = (over: Record<string, unknown> = {}) => detail({ type: "prediction", mechanism: "accuracy", maxEntriesPerUser: 1, fixtures: FIXTURES, ...over });
const ONE_ENTRY = pred({ canEnter: false, cannotEnterReason: "limit_reached", myEntries: [entry(1, { predictions: [{ matchId: "m1", homeGoals: 2, awayGoals: 1 }] })] });
const TWO_PICKS = [entry(1, { predictions: [{ matchId: "m1", homeGoals: 0, awayGoals: 2 }] }), entry(2)];
const PICK_PATH = /^\/competitions\/c-open\/entries\/[^/]+\/predictions\//;
const PREDICT = `${COMP}/predict`;
const bump = (team: string) => async (pg: Page) => {
  await pg.getByRole("button", { name: `Increase ${team} goals` }).click();
};

const SECTION = (items: unknown[], next: string | null = null) => ({ items, nextCursor: next });
const LIST = { open: SECTION([summary("c-open", "December Commentary Challenge", { myEntryCount: 1 })], "p2"), voting: SECTION([]), closed: SECTION([]), past: SECTION([]) };
const listThen = (rest: unknown) => get("/competitions", ((req) => (req.url.searchParams.get("cursor") ? rest : ok(LIST))) as Handler);

const listStates: StateDef[] = [
  { state: "competitions-logged-out", route: "/competitions", ready: "Log in to see competitions.", mocks: [SIGNED_OUT] },
  { state: "competitions-list-show-more-busy", route: "/competitions", ready: "Show more", mocks: [listThen(hold)], act: clickTop("Show more") },
  { state: "competitions-list-show-more-error", route: "/competitions", ready: "Show more", mocks: [listThen(fail())], act: clickTop("Show more"), after: /load more/ },
  { state: "competition-detail-rules-modal", route: COMP, ready: "December Commentary Challenge", mocks: [compGet(detail())], act: click(/Competition rules/), after: "Results and points", viewportOnly: true },
  {
    state: "competition-detail-entry-states",
    route: COMP,
    ready: "December Commentary Challenge",
    mocks: [
      compGet(
        pred({
          maxEntriesPerUser: 3,
          fixtures: [FIXTURES[0], fixture("m3", "Spurs", "Wolves", { locked: true }), fixture("m4", "Brighton", "Fulham", { voided: true })],
          myEntries: [entry(1, { predictions: [{ matchId: "m1", homeGoals: 2, awayGoals: 1 }] }), entry(2), entry(3, { removed: true })],
        }),
      ),
    ],
  },
  { state: "competition-play-logged-out", route: `${COMP}/vote`, ready: "Log in to see competitions.", mocks: [SIGNED_OUT] },
  { state: "competition-play-not-found", route: `${COMP}/enter`, ready: "This competition isn’t available.", mocks: [get(COMP, fail(404, "Not found"))] },
  { state: "competition-compose-banner", route: "/community?forCompetition=c-open", ready: /Writing a post for a competition/, mocks: [current(openContest()), get(/^\/contest\/final-week\/carousel/, ok({ live: false, items: [] }))] },
];

const predictStates: StateDef[] = [
  { state: "competition-predict-start-busy", route: PREDICT, ready: "Start your picks", mocks: [compGet(pred()), post(`${COMP}/entries`, hold)], act: click("Start your picks"), after: "Adding…" },
  { state: "competition-predict-start-error", route: PREDICT, ready: "Start your picks", mocks: [compGet(pred()), post(`${COMP}/entries`, fail(429, "Slow down"))], act: click("Start your picks"), after: /Too many changes/ },
  { state: "competition-predict-multi-entry", route: PREDICT, ready: "Add another entry", mocks: [compGet(pred({ maxEntriesPerUser: 3, myEntries: TWO_PICKS }))] },
  { state: "competition-predict-entries-used", route: `${COMP}/entries/me2`, ready: "Entry 2 of 2", mocks: [compGet(pred({ maxEntriesPerUser: 2, canEnter: false, cannotEnterReason: "limit_reached", myEntries: TWO_PICKS }))] },
  { state: "competition-predict-saving", route: PREDICT, ready: "1 of 2 picks made", mocks: [compGet(ONE_ENTRY), put(PICK_PATH, hold)], act: bump("Arsenal"), after: "Saving…" },
  { state: "competition-predict-incomplete", route: PREDICT, ready: "1 of 2 picks made", mocks: [compGet(ONE_ENTRY)], act: bump("Liverpool"), after: "Add both scores to save." },
  { state: "competition-predict-save-failed", route: PREDICT, ready: "1 of 2 picks made", mocks: [compGet(ONE_ENTRY), put(PICK_PATH, fail(429, "Slow down"))], act: bump("Arsenal"), after: /Not saved/ },
  { state: "competition-predict-locked-at-kickoff", route: PREDICT, ready: "Locked at kickoff", mocks: [compGet(pred({ canEnter: false, cannotEnterReason: "limit_reached", fixtures: [fixture("m1", "Arsenal", "Chelsea", { kickoffTime: POST_AT }), FIXTURES[1]], myEntries: [entry(1)] }))] },
  { state: "competition-predict-closed", route: PREDICT, ready: "Picks are closed for this competition.", mocks: [compGet(pred({ status: "scored", canEnter: false, cannotEnterReason: "closed" }))] },
];

const ownPost = (n: number, text: string, over: Record<string, unknown> = {}) => ({ postId: `mp${n}`, contentText: text, createdAt: POST_AT, mediaUrls: [], media: [], mediaKinds: [], mediaSensitive: false, mediaState: "ready", inCompetition: false, ...over });
const PIC = { mediaUrls: [`${API_ORIGIN}/media/uploads/p1.png`], media: [{ id: "pm1", kind: "image" }], mediaKinds: ["image"] };
const POSTS = [
  ownPost(1, "My commentary clip, take two.", PIC),
  ownPost(2, "Late edit, still checking.", { mediaState: "checking", mediaKinds: ["video"] }),
  ownPost(3, "Second half highlights.", { mediaState: "rejected", mediaKinds: ["image"] }),
  ownPost(4, "Last week's derby call.", { inCompetition: true }),
];
const myPosts = (items: unknown[] = POSTS, next: string | null = null) => get("/competitions/my-posts", ok({ items, nextCursor: next }));
const postsThen = (rest: unknown) =>
  get("/competitions/my-posts", ((req) => (req.url.searchParams.get("cursor") ? rest : ok({ items: POSTS, nextCursor: "c2" }))) as Handler);
const ENTER = `${COMP}/enter`;
const choose = async (pg: Page) => {
  await pg.getByText("My commentary clip, take two.").first().click();
};
const toConfirm = async (pg: Page) => {
  await choose(pg);
  await pg.getByRole("button", { name: "Continue" }).click();
};
const OPEN = compGet(detail());

const enterStates: StateDef[] = [
  { state: "competition-enter-post-states", route: ENTER, ready: "Show older posts", mocks: [OPEN, postsThen(hold)] },
  { state: "competition-enter-selected", route: ENTER, ready: "Continue", mocks: [OPEN, myPosts()], act: choose },
  { state: "competition-enter-older-loading", route: ENTER, ready: "Show older posts", mocks: [OPEN, postsThen(hold)], act: clickTop("Show older posts"), after: "Loading…" },
  { state: "competition-enter-older-error", route: ENTER, ready: "Show older posts", mocks: [OPEN, postsThen(fail())], act: clickTop("Show older posts"), after: /load more posts/ },
  { state: "competition-enter-entering", route: ENTER, ready: "Continue", mocks: [OPEN, myPosts(), post(`${COMP}/entries`, hold)], act: async (pg) => { await toConfirm(pg); await pg.getByRole("button", { name: "Enter this post" }).click(); }, after: "Entering…" },
  { state: "competition-enter-confirm-sensitive", route: ENTER, ready: "Continue", mocks: [OPEN, myPosts([ownPost(1, "My commentary clip, take two.", { ...PIC, mediaSensitive: true })])], act: toConfirm, after: "Tap to view" },
];

const VOTE = `${COMP}/vote`;
const VOTE_OPEN = compGet(detail({ status: "closed", canEnter: false, cannotEnterReason: "closed", votingOpen: true, votingClosesAt: "2027-03-25T18:00:00.000Z" }));
const item = (n: number, over: Record<string, unknown> = {}) => ({
  entryId: `ce${n}`,
  entrant: { userId: `u-${n}`, publicName: NAMES[n - 1] },
  post: { id: `cp${n}`, contentText: "Top bins from thirty yards, and the keeper never moved.", mediaUrls: [] },
  submittedAt: POST_AT,
  votedByCaller: false,
  ...over,
});
const ITEMS = [item(1), item(2)];
const ENTRIES_PATH = `${COMP}/entries`;
const voteBody = (items: unknown[] = ITEMS, callerVote: string | null = null, next: string | null = null) => ok({ competitionId: "c-open", votingOpen: true, callerVote, items, nextCursor: next });
const list = (items: unknown[] = ITEMS, callerVote: string | null = null) => get(ENTRIES_PATH, voteBody(items, callerVote));
const voteThen = (rest: unknown) => get(ENTRIES_PATH, ((req) => (req.url.searchParams.get("cursor") ? rest : voteBody(ITEMS, null, "c2"))) as Handler);
const VOTES = `${COMP}/votes`;
const refuse = (status: number, code: string, over: Record<string, unknown> = {}) => ({ status, json: { message: "no", code, ...over } });
// The first answer of each pair says "already voted"; the second (the move) fails.
let moveCalls = 0;
const moveReply: Handler = () => (moveCalls++ % 2 === 0 ? refuse(409, "competition_already_voted", { votedEntryId: "ce1" }) : fail());

const voteStates: StateDef[] = [
  { state: "competition-vote-voted", route: VOTE, ready: "kemi_gk", mocks: [VOTE_OPEN, list(ITEMS, "ce1")] },
  { state: "competition-vote-busy", route: VOTE, ready: "kemi_gk", mocks: [VOTE_OPEN, list(), post(VOTES, hold)], act: voteKemi, after: "Your vote" },
  { state: "competition-vote-not-votable", route: VOTE, ready: "kemi_gk", mocks: [VOTE_OPEN, list(), post(VOTES, refuse(409, "competition_entry_not_votable"))], act: voteKemi, after: "That entry can no longer be voted on." },
  { state: "competition-vote-move-half", route: VOTE, ready: "kemi_gk", mocks: [VOTE_OPEN, list(ITEMS, "ce1"), post(VOTES, moveReply), del(`${VOTES}/ce1`, ok({ competitionId: "c-open", entryId: "ce1", voted: false, callerVote: null }))], act: async (pg) => { await voteKemi(pg); await pg.getByRole("button", { name: "Move my vote here" }).click(); }, after: /Your old vote was removed/ },
  { state: "competition-vote-not-open", route: VOTE, ready: /Voting hasn.t opened yet\./, mocks: [compGet(detail())] },
  { state: "competition-vote-load-error", route: VOTE, ready: /load this page/, mocks: [VOTE_OPEN, get(ENTRIES_PATH, fail())] },
  { state: "competition-vote-show-more", route: VOTE, ready: "Show more", mocks: [VOTE_OPEN, voteThen(hold)] },
  { state: "competition-vote-show-more-busy", route: VOTE, ready: "Show more", mocks: [VOTE_OPEN, voteThen(hold)], act: clickTop("Show more"), after: "Loading…" },
  { state: "competition-vote-show-more-error", route: VOTE, ready: "Show more", mocks: [VOTE_OPEN, voteThen(fail())], act: clickTop("Show more"), after: /load more/ },
  { state: "competition-vote-media-unavailable", route: VOTE, ready: "This file can’t be shown yet.", mocks: [get("/media/uploads/gone", fail(404, "Not found")), VOTE_OPEN, list([item(1, { mediaKinds: ["image"], post: { id: "cp1", contentText: "Top bins from thirty yards.", mediaUrls: [`${API_ORIGIN}/media/uploads/gone`] } }), item(2)])] },
  { state: "competition-vote-sensitive-revealed", route: VOTE, ready: "Tap to view", mocks: [VOTE_OPEN, list([item(1, { mediaSensitive: true, mediaKinds: ["image"], media: [{ id: "vm1", kind: "image" }], post: { id: "cp1", contentText: "Top bins from thirty yards.", mediaUrls: [`${API_ORIGIN}/media/uploads/s1.png`] } }), item(2)])], act: click("Sensitive picture hidden. Tap to view."), after: "Hide" },
];

const all: StateDef[] = [...lbOverall, ...lbContest, ...lbCompetition, ...contestStates, ...votingStates, ...pastStates, ...listStates, ...predictStates, ...enterStates, ...voteStates];

afterAll(async () => {
  if (ENABLED) await closeBrowser();
});

(ENABLED ? describe : describe.skip)("FA-1 contest, leaderboard and competitions", () => {
  it("takes the states", () => runAll(all), 3600000);
});
