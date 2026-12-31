// @vitest-environment node
import { afterAll, describe, it } from "vitest";
import { ENABLED, SIGNED_OUT, closeBrowser, get, ok, runAll, type StateDef } from "./pagesSweepStatesFullHarness";

// DM-2 (Decision Log #1048): the states the other FA-1 files do not have. Run (from apps/web, dev server on 5199):
//   SWEEP_STATES=1 SWEEP_THEME=dark SWEEP_OUT=<dir> npx vitest run src/pages/pagesSweepStatesFullDark.test.ts
// All names are made up.

const MC = "m-lfc-che";
const LIV = { id: "t-liv", name: "Liverpool", logo: null };
const CHE = { id: "t-che", name: "Chelsea", logo: null };
const MATCH = {
  id: MC, competition: "Premier League", league: { id: "l-pl", name: "Premier League", tier: 1, country: "England", logo: null }, venue: "Anfield",
  kickoffTime: "2026-12-06T15:00:00.000Z", status: "finished", statusDetail: null, homeTeam: LIV, awayTeam: CHE, homeScore: 2, awayScore: 1, score: "2-1", kickoffAlert: false,
};
const lp = (id: string, name: string, number: number, position: string) => ({ id, name, number, position });
const LU_HOME = {
  team: LIV, formation: "4-3-3", coach: "Arne Slot",
  rows: [[lp("l1", "Alisson", 1, "GK")], [lp("l2", "Trent Alexander-Arnold", 66, "DF"), lp("l3", "Ibrahima Konaté", 5, "DF"), lp("l4", "Virgil van Dijk", 4, "DF"), lp("l5", "Andrew Robertson", 26, "DF")], [lp("l6", "Dominik Szoboszlai", 8, "MF"), lp("l7", "Alexis Mac Allister", 10, "MF"), lp("l8", "Ryan Gravenberch", 38, "MF")], [lp("l9", "Mohamed Salah", 11, "FW"), lp("l10", "Cody Gakpo", 18, "FW"), lp("l11", "Luis Díaz", 7, "FW")]],
  startingXI: [] as unknown[], substitutes: [lp("l12", "Caoimhín Kelleher", 62, "GK"), lp("l13", "Joe Gomez", 2, "DF"), lp("l14", "Curtis Jones", 17, "MF")], missingPlayers: [lp("l15", "Diogo Jota", 20, "FW")],
};
LU_HOME.startingXI = LU_HOME.rows.flat();
const LU_AWAY = {
  team: CHE, formation: "4-2-3-1", coach: "Enzo Maresca",
  rows: [[lp("c1", "Robert Sánchez", 1, "GK")], [lp("c2", "Malo Gusto", 27, "DF"), lp("c3", "Levi Colwill", 26, "DF"), lp("c4", "Wesley Fofana", 29, "DF"), lp("c5", "Marc Cucurella", 3, "DF")], [lp("c6", "Moisés Caicedo", 25, "MF"), lp("c7", "Enzo Fernández", 8, "MF")], [lp("c8", "Noni Madueke", 11, "FW"), lp("c9", "Cole Palmer", 20, "MF"), lp("c10", "Pedro Neto", 7, "FW")], [lp("c11", "Christopher Nkunku", 18, "FW")]],
  startingXI: [] as unknown[], substitutes: [lp("c12", "Filip Jörgensen", 12, "GK"), lp("c13", "Nicolas Jackson", 15, "FW")], missingPlayers: [],
};
LU_AWAY.startingXI = LU_AWAY.rows.flat();
const LINEUPS = { home: LU_HOME, away: LU_AWAY, substitutions: [{ minute: 60, side: "away", playerOff: "Christopher Nkunku", playerOn: "Nicolas Jackson" }, { minute: 72, side: "home", playerOff: "Cody Gakpo", playerOn: "Curtis Jones" }], expectedLineups: "available", updatedAt: "2026-12-06T17:00:00.000Z" };

const defs: StateDef[] = [
  { state: "privacy-page", route: "/privacy", ready: "Draft, not approved.", mocks: [SIGNED_OUT], viewportOnly: true },
  { state: "accessibility-theme", route: "/settings/display/accessibility", ready: "System follows your device setting." },
  {
    state: "accessibility-increase-contrast",
    route: "/settings/display/accessibility",
    ready: "System follows your device setting.",
    init: async (pg) => pg.addInitScript(() => window.localStorage.setItem("soccernity.accessibility.v1", JSON.stringify({ contrast: true }))),
  },
  { state: "accessibility-theme-signed-out", route: "/settings/display/accessibility", ready: "System follows your device setting.", mocks: [SIGNED_OUT] },
  {
    state: "mc-lineups-pitch",
    route: `/sports-hub/matches/${MC}?sub=lineups`,
    ready: "Sports Hub",
    mocks: [SIGNED_OUT, get(`/sports/matches/${MC}`, ok(MATCH)), get(`/sports/matches/${MC}/lineups`, ok(LINEUPS)), get("/sports/leagues", ok({ items: [] }))],
    after: "Substitutions",
  },
];

afterAll(async () => {
  if (ENABLED) await closeBrowser();
});

(ENABLED ? describe : describe.skip)("DM-2 dark mode states", () => {
  it("takes the states", () => runAll(defs), 600000);
});
