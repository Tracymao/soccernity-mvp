// @vitest-environment node
import { afterAll, describe, it } from "vitest";
import { ENABLED, closeBrowser, runAll, get, ok, page, type Page, type StateDef } from "./pagesSweepStatesFullHarness";

// FA-1: states found by checking the wording left over after the area sweeps. Run (from apps/web, dev server on 5199):
//   SWEEP_STATES=1 npx vitest run src/pages/pagesSweepStatesFullLeftover.test.ts

const showMore = async (pg: Page) => {
  await pg.getByRole("button", { name: "Show more", exact: true }).first().click();
};

const detail = {
  id: "tn-1",
  name: "Riverside Community Cup",
  country: "NG",
  regionName: "Lagos",
  areaLabel: "Local government area",
  maxAgeYears: 16,
  status: "running",
  startDate: "2026-11-07",
  startedOn: "2026-11-07",
  registrationOpen: false,
  stages: [
    { id: "st-1", name: "Group stage", status: "finished" },
    { id: "st-2", name: "Knockout", status: "running" },
  ],
  areas: [{ id: "area-1", name: "Surulere", approvedTeamCount: 6 }],
};
const tournament = get("/public/tournaments/tn-1", ok(detail));

const row = (position: number, teamName: string, points: number) => ({
  position,
  teamName,
  areaName: "Surulere",
  played: 3,
  won: 2,
  drawn: 0,
  lost: 1,
  goalsFor: 6,
  goalsAgainst: 3,
  goalDifference: 3,
  points,
  form: ["W", "L", "W"],
  tiedUnresolved: false,
});
const standings = (rows: unknown[], nextCursor: string | null) => ({
  stageName: "Group stage",
  pointsWin: 3,
  pointsDraw: 1,
  pointsLoss: 0,
  nextCursor,
  tables: [{ groupLabel: "Group A", rows }],
});

const entry = {
  id: "entry-1",
  status: "approved",
  decisionNote: null,
  createdAt: "2026-12-01T09:00:00.000Z",
  teamId: "team-1",
  teamName: "Surulere United",
  city: "Lagos",
  areaId: "area-1",
  areaName: "Surulere",
  areaLabel: "Local government area",
  tournamentId: "tn-1",
  tournamentName: "Riverside Community Cup",
  tournamentStatus: "open",
};
const member = (id: string, name: string) => ({ userId: id, publicName: name, username: name, avatarUrl: null, position: null });

// Report-outcome notification rows (moderation_decision, Decision Log #997).
const moderation = (n: number, moderationData: { side: string; outcome: string } | null, read = false) => ({
  id: `n-${n}`,
  type: "moderation_decision",
  read,
  createdAt: "2026-12-08T17:29:00.000Z",
  payloadRefId: null,
  data: moderationData ? { moderation: moderationData } : null,
});
const moderationList = (side: string, outcomes: string[], removedRow = false) => {
  const items = outcomes.map((outcome, i) => moderation(i + 1, { side, outcome }, i > 1));
  if (removedRow) items.push(moderation(outcomes.length + 1, null, true));
  return get("/notifications", ok({ items, nextCursor: null, unreadCount: 2 }));
};
const SHARED = ["content_removed", "warning_issued", "user_suspended", "room_deactivated", "under_review"];

const defs: StateDef[] = [
  {
    state: "notifications-moderation-reporter-rows",
    route: "/notifications",
    ready: /looked at again/,
    mocks: [moderationList("reporter", [...SHARED, "dismissed"], true)],
  },
  {
    state: "notifications-moderation-reported-rows",
    route: "/notifications",
    ready: /looked at again/,
    mocks: [moderationList("reported", [...SHARED, "appeal_upheld", "appeal_overturned"])],
  },
  {
    state: "tournament-add-players-show-more-end",
    route: "/grassroots/tournaments/entries/entry-1/players/add",
    ready: "gbenga_5",
    mocks: [
      get("/users/me/tournament-entries", ok({ items: [entry] })),
      get("/teams/team-1/tournament-entries/entry-1/players", ok({ items: [] })),
      get("/teams/team-1/members", (r) =>
        r.url.searchParams.get("cursor")
          ? ok({ items: [member("u-9", "seun_mid")], count: 3, nextCursor: null })
          : ok({ items: [member("u-1", "ade_b"), member("u-8", "gbenga_5")], count: 3, nextCursor: "c2" }),
      ),
    ],
    act: showMore,
    after: /everyone on the roster/,
  },
  {
    state: "tournament-tables-show-more-end",
    route: "/grassroots/tournaments/tn-1/tables",
    ready: "Show more",
    mocks: [
      tournament,
      get(/^\/public\/tournaments\/tn-1\/stages\/[^/]+\/standings/, (r) =>
        ok(
          r.url.searchParams.get("cursor")
            ? standings([row(3, "Harbour Town", 3)], null)
            : standings([row(1, "Surulere United", 7), row(2, "Yaba College FC", 6)], "c2"),
        ),
      ),
      get("/public/tournaments", ok(page([]))),
    ],
    act: showMore,
    after: /every table/,
  },
];

afterAll(async () => {
  if (ENABLED) await closeBrowser();
});

(ENABLED ? describe : describe.skip)("FA-1 leftover states", () => {
  it("takes the states", () => runAll(defs), 600000);
});
