// Tournament matches client (TRN-4D) -- services/api, TRN-4A and TRN-4B:
//   public   GET /public/tournaments/:id/matches, /matches/:matchId, /stages/:stageId/standings, /stages/:stageId/bracket
//   manager  GET /teams/:teamId/tournament-entries/:entryId/matches, GET and PUT .../matches/:matchId/team-sheet,
//            POST .../matches/:matchId/dispute
// The contract is services/api/src/modules/tournaments/README.md (Decision Log #798 and #805).
//
// WHAT THIS FILE KEEPS OUT OF THE BROWSER.
//   - Every parser copies only the fields it names. A response that carries any other person field is dropped here, so
//     no page can render it by accident. The only person text that survives is a username in a team sheet, a scorer
//     list or a manager's own sheet, and only when the response carries it.
//   - Nothing is worked out here that the API already says: a winner, a position, a table, a bracket pairing, the time
//     left to dispute. The browser never decides who plays whom.
//   - Times arrive as UTC ISO strings with the tournament's own `timezone`; pages show them in that zone (matchTime.ts),
//     never in the browser's.
//   - Refusals are the server's own words (`TournamentsApiError.message`). This file never invents a reason.
import { TournamentsApiError } from "./tournaments";
import { getStoredAccessToken } from "../lib/session";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:3000";

// ---------- shapes ----------

/** The words the public sees. `disputed` is never one of them: the API reads a disputed match as `finished`. */
export type PublicMatchStatus = "scheduled" | "postponed" | "cancelled" | "finished";

export interface MatchSide {
  teamId: string | null;
  teamName: string | null;
  areaName: string | null;
  /** Text for an undecided side ("Winner of match 29", "Group A, 1st"). Null when a team is set. */
  slot: string | null;
}

export interface MatchResult {
  type: "played" | "walkover";
  homeScore: number | null;
  awayScore: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  /** home, away, or null for a draw. A walkover always has a winner. */
  winner: "home" | "away" | null;
}

export interface PublicMatch {
  id: string;
  stageName: string;
  areaName: string | null;
  groupLabel: string | null;
  round: number | null;
  roundLabel: string | null;
  matchNumber: number | null;
  /** UTC ISO string, or null while there is no time. */
  scheduledAt: string | null;
  timezone: string;
  venueName: string | null;
  home: MatchSide;
  away: MatchSide;
  status: PublicMatchStatus;
  result: MatchResult | null;
}

export interface PublicMatchPage {
  timezone: string;
  items: PublicMatch[];
  nextCursor: string | null;
}

/** Present on the match page only when the tournament shows names AND the match has a result. A username, nothing more. */
export interface SheetName {
  publicName: string;
}
export interface Scorer {
  publicName: string;
  side: "home" | "away";
  ownGoal: boolean;
  minute: number | null;
}

export interface PublicMatchDetail extends PublicMatch {
  teamSheets: { home: SheetName[]; away: SheetName[] } | null;
  scorers: Scorer[] | null;
}

export interface StandingsRow {
  position: number;
  teamName: string;
  areaName: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: string[];
  /** Level with another team after every tie-break: the position is shared. */
  tiedUnresolved: boolean;
}

export interface StandingsTable {
  groupLabel: string | null;
  rows: StandingsRow[];
}

export interface PublicStandings {
  stageName: string;
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
  tables: StandingsTable[];
  nextCursor: string | null;
}

export interface BracketLeg {
  id: string;
  leg: number | null;
  matchNumber: number | null;
  scheduledAt: string | null;
  timezone: string;
  venueName: string | null;
  home: MatchSide;
  away: MatchSide;
  status: PublicMatchStatus;
  result: MatchResult | null;
}

export interface BracketTie {
  tieNumber: number;
  legs: BracketLeg[];
  /** Of the FIRST leg's home and away sides. Given only when every leg is published and confirmed. */
  winner: "home" | "away" | null;
}

export interface BracketRound {
  round: number;
  roundLabel: string | null;
  ties: BracketTie[];
}

export interface PublicBracket {
  stageName: string;
  areaId: string | null;
  twoLegs: boolean;
  rounds: BracketRound[];
}

/** Manager: one fixture of the entry. The opponent is a team name or a slot, never a person. */
export interface ManagerMatch {
  id: string;
  stageName: string;
  areaName: string | null;
  groupLabel: string | null;
  round: number | null;
  roundLabel: string | null;
  matchNumber: number | null;
  side: "home" | "away";
  opponent: MatchSide;
  scheduledAt: string | null;
  timezone: string;
  venueName: string | null;
  status: PublicMatchStatus;
  result: MatchResult | null;
  teamSheet: { open: boolean };
  /** null until a dispute is made; then `open` while staff look at it and `resolved` after. */
  dispute: { state: "open" | "resolved" } | null;
  canDispute: boolean;
}

export interface ManagerMatchList {
  timezone: string;
  items: ManagerMatch[];
}

export interface SheetPlayer {
  tournamentPlayerId: string;
  /** Null for a player who is no longer cleared: such a row is drawn as "Player withdrawn", never with a name. */
  username: string | null;
  shirtNumber: number | null;
  cleared: boolean;
}

export interface ManagerTeamSheet {
  matchId: string;
  open: boolean;
  players: SheetPlayer[];
}

// ---------- plumbing ----------

async function call(path: string, token: string | null, init?: { method?: string; body?: unknown }): Promise<Response> {
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      method: init?.method,
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init?.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
    });
  } catch {
    throw new TournamentsApiError("Couldn't reach the Soccernity server.");
  }
}

// The server's own words (a string, or the first of a list of validation messages), its status and its code.
async function failure(response: Response, fallback: string): Promise<TournamentsApiError> {
  const body = await response.json().catch(() => null);
  let message = fallback;
  if (body && typeof body.message === "string") message = body.message;
  else if (body && Array.isArray(body.message) && typeof body.message[0] === "string") message = body.message[0];
  const code = body && typeof body.code === "string" ? body.code : undefined;
  return new TournamentsApiError(message, { status: response.status, ...(code ? { code } : {}) });
}

async function ok<T>(response: Response, fallback: string, parse: (body: unknown) => T): Promise<T> {
  if (!response.ok) throw await failure(response, fallback);
  return parse(await response.json().catch(() => null));
}

const part = (value: string) => encodeURIComponent(value);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const text = (value: unknown, fallback = ""): string => (typeof value === "string" ? value : fallback);
const textOrNull = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const num = (value: unknown, fallback = 0): number => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const numOrNull = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const STATUSES: readonly string[] = ["scheduled", "postponed", "cancelled", "finished"];
const status = (value: unknown): PublicMatchStatus => (STATUSES.includes(value as string) ? (value as PublicMatchStatus) : "scheduled");

function side(raw: unknown): MatchSide {
  const r = isObject(raw) ? raw : {};
  return { teamId: textOrNull(r.teamId), teamName: textOrNull(r.teamName), areaName: textOrNull(r.areaName), slot: textOrNull(r.slot) };
}

function result(raw: unknown): MatchResult | null {
  if (!isObject(raw)) return null;
  return {
    type: raw.type === "walkover" ? "walkover" : "played",
    homeScore: numOrNull(raw.homeScore),
    awayScore: numOrNull(raw.awayScore),
    homePenalties: numOrNull(raw.homePenalties),
    awayPenalties: numOrNull(raw.awayPenalties),
    winner: raw.winner === "home" || raw.winner === "away" ? raw.winner : null,
  };
}

function publicMatch(raw: unknown, fallbackZone: string): PublicMatch {
  const r = isObject(raw) ? raw : {};
  return {
    id: text(r.id),
    stageName: text(r.stageName),
    areaName: textOrNull(r.areaName),
    groupLabel: textOrNull(r.groupLabel),
    round: numOrNull(r.round),
    roundLabel: textOrNull(r.roundLabel),
    matchNumber: numOrNull(r.matchNumber),
    scheduledAt: textOrNull(r.scheduledAt),
    timezone: text(r.timezone, fallbackZone),
    venueName: textOrNull(r.venueName),
    home: side(r.home),
    away: side(r.away),
    status: status(r.status),
    result: result(r.result),
  };
}

function query(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  const out = search.toString();
  return out ? `?${out}` : "";
}

// ---------- public reads ----------

export interface PublicMatchesRequest {
  stageId?: string;
  areaId?: string;
  teamId?: string;
  status?: PublicMatchStatus;
  limit?: number;
  cursor?: string | null;
}

export async function listPublicMatches(tournamentId: string, request: PublicMatchesRequest = {}): Promise<PublicMatchPage> {
  const response = await call(`/public/tournaments/${part(tournamentId)}/matches${query({ ...request })}`, null);
  return ok(response, `Couldn't load the matches (${response.status}).`, (body) => {
    const r = isObject(body) ? body : {};
    const zone = text(r.timezone, "UTC");
    return { timezone: zone, items: list(r.items).map((m) => publicMatch(m, zone)), nextCursor: textOrNull(r.nextCursor) };
  });
}

export async function getPublicMatch(tournamentId: string, matchId: string): Promise<PublicMatchDetail> {
  // Scorers and team sheets carry player names, which the API gives signed-in visitors only.
  const response = await call(`/public/tournaments/${part(tournamentId)}/matches/${part(matchId)}`, getStoredAccessToken());
  return ok(response, `Couldn't load that match (${response.status}).`, (body) => {
    const r = isObject(body) ? body : {};
    const sheets = isObject(r.teamSheets) ? r.teamSheets : null;
    const names = (v: unknown): SheetName[] =>
      list(v)
        .map((n) => (isObject(n) ? text(n.publicName) : ""))
        .filter((n) => n !== "")
        .map((publicName) => ({ publicName }));
    return {
      ...publicMatch(r, text(r.timezone, "UTC")),
      teamSheets: sheets ? { home: names(sheets.home), away: names(sheets.away) } : null,
      scorers: Array.isArray(r.scorers)
        ? r.scorers
            .filter(isObject)
            .map((s) => ({
              publicName: text(s.publicName),
              side: s.side === "away" ? ("away" as const) : ("home" as const),
              ownGoal: s.ownGoal === true,
              minute: numOrNull(s.minute),
            }))
            .filter((s) => s.publicName !== "")
        : null,
    };
  });
}

function standingsRow(raw: unknown): StandingsRow {
  const r = isObject(raw) ? raw : {};
  return {
    position: num(r.position),
    teamName: text(r.teamName),
    areaName: textOrNull(r.areaName),
    played: num(r.played),
    won: num(r.won),
    drawn: num(r.drawn),
    lost: num(r.lost),
    goalsFor: num(r.goalsFor),
    goalsAgainst: num(r.goalsAgainst),
    goalDifference: num(r.goalDifference),
    points: num(r.points),
    form: list(r.form).filter((f): f is string => typeof f === "string"),
    tiedUnresolved: r.tiedUnresolved === true,
  };
}

export async function getPublicStandings(
  tournamentId: string,
  stageId: string,
  request: { areaId?: string; group?: string; cursor?: string | null } = {},
): Promise<PublicStandings> {
  const response = await call(`/public/tournaments/${part(tournamentId)}/stages/${part(stageId)}/standings${query({ ...request })}`, null);
  return ok(response, `Couldn't load the table (${response.status}).`, (body) => {
    const r = isObject(body) ? body : {};
    return {
      stageName: text(r.stageName),
      pointsWin: num(r.pointsWin),
      pointsDraw: num(r.pointsDraw),
      pointsLoss: num(r.pointsLoss),
      tables: list(r.tables).map((t) => {
        const table = isObject(t) ? t : {};
        return { groupLabel: textOrNull(table.groupLabel), rows: list(table.rows).map(standingsRow) };
      }),
      nextCursor: textOrNull(r.nextCursor),
    };
  });
}

export async function getPublicBracket(tournamentId: string, stageId: string, request: { areaId?: string } = {}): Promise<PublicBracket> {
  const response = await call(`/public/tournaments/${part(tournamentId)}/stages/${part(stageId)}/bracket${query({ ...request })}`, null);
  return ok(response, `Couldn't load the bracket (${response.status}).`, (body) => {
    const r = isObject(body) ? body : {};
    return {
      stageName: text(r.stageName),
      areaId: textOrNull(r.areaId),
      twoLegs: r.twoLegs === true,
      rounds: list(r.rounds).map((round) => {
        const ro = isObject(round) ? round : {};
        return {
          round: num(ro.round),
          roundLabel: textOrNull(ro.roundLabel),
          ties: list(ro.ties).map((tie) => {
            const t = isObject(tie) ? tie : {};
            return {
              tieNumber: num(t.tieNumber),
              winner: t.winner === "home" || t.winner === "away" ? t.winner : null,
              legs: list(t.legs).map((leg) => {
                const l = publicMatch(leg, "UTC");
                return {
                  id: l.id,
                  leg: numOrNull(isObject(leg) ? leg.leg : null),
                  matchNumber: l.matchNumber,
                  scheduledAt: l.scheduledAt,
                  timezone: l.timezone,
                  venueName: l.venueName,
                  home: l.home,
                  away: l.away,
                  status: l.status,
                  result: l.result,
                };
              }),
            };
          }),
        };
      }),
    };
  });
}

// ---------- the manager (the team's own organiser; a bearer token) ----------

const entryPath = (teamId: string, entryId: string) => `/teams/${part(teamId)}/tournament-entries/${part(entryId)}/matches`;

export async function listManagerMatches(token: string, teamId: string, entryId: string): Promise<ManagerMatchList> {
  const response = await call(entryPath(teamId, entryId), token);
  return ok(response, `Couldn't load your fixtures (${response.status}).`, (body) => {
    const r = isObject(body) ? body : {};
    const zone = text(r.timezone, "UTC");
    return {
      timezone: zone,
      items: list(r.items).map((raw) => {
        const m = isObject(raw) ? raw : {};
        const base = publicMatch({ ...m, home: m.side === "away" ? m.opponent : {}, away: m.side === "away" ? {} : m.opponent }, zone);
        const sheet = isObject(m.teamSheet) ? m.teamSheet : {};
        const dispute = isObject(m.dispute) ? m.dispute : null;
        return {
          id: base.id,
          stageName: base.stageName,
          areaName: base.areaName,
          groupLabel: base.groupLabel,
          round: base.round,
          roundLabel: base.roundLabel,
          matchNumber: base.matchNumber,
          side: m.side === "away" ? ("away" as const) : ("home" as const),
          opponent: side(m.opponent),
          scheduledAt: base.scheduledAt,
          timezone: base.timezone,
          venueName: base.venueName,
          status: base.status,
          result: base.result,
          teamSheet: { open: sheet.open === true },
          dispute: dispute ? { state: dispute.state === "resolved" ? ("resolved" as const) : ("open" as const) } : null,
          canDispute: m.canDispute === true,
        };
      }),
    };
  });
}

function sheetPlayer(raw: unknown): SheetPlayer {
  const r = isObject(raw) ? raw : {};
  const cleared = r.clearance === "cleared";
  return {
    tournamentPlayerId: text(r.tournamentPlayerId),
    // A player who is no longer cleared has no name on this page at all.
    username: cleared ? textOrNull(r.username) ?? textOrNull(r.publicName) : null,
    shirtNumber: numOrNull(r.shirtNumber),
    cleared,
  };
}

export async function getManagerTeamSheet(token: string, teamId: string, entryId: string, matchId: string): Promise<ManagerTeamSheet> {
  const response = await call(`${entryPath(teamId, entryId)}/${part(matchId)}/team-sheet`, token);
  return ok(response, `Couldn't load the team sheet (${response.status}).`, (body) => {
    const r = isObject(body) ? body : {};
    return { matchId: text(r.matchId, matchId), open: r.open === true, players: list(r.players).map(sheetPlayer) };
  });
}

/** PUT replaces the whole side's list. Only cleared players can be named; the server checks. A refusal is the server's own words. */
export async function saveManagerTeamSheet(
  token: string,
  teamId: string,
  entryId: string,
  matchId: string,
  players: { tournamentPlayerId: string; shirtNumber: number | null }[],
): Promise<ManagerTeamSheet> {
  const response = await call(`${entryPath(teamId, entryId)}/${part(matchId)}/team-sheet`, token, { method: "PUT", body: { players } });
  return ok(response, `Couldn't save the team sheet (${response.status}).`, (body) => {
    const r = isObject(body) ? body : {};
    return { matchId: text(r.matchId, matchId), open: r.open !== false, players: list(r.players).map(sheetPlayer) };
  });
}

/** POST. One dispute per match, inside the window. 409 refusals are plain sentences from the server. */
export async function disputeManagerMatch(token: string, teamId: string, entryId: string, matchId: string, note: string): Promise<void> {
  const response = await call(`${entryPath(teamId, entryId)}/${part(matchId)}/dispute`, token, { method: "POST", body: { note } });
  if (!response.ok) throw await failure(response, `Couldn't send your report (${response.status}).`);
}

/** The longest note the dispute route takes (MATCH_NOTE_MAX_LENGTH). */
export const DISPUTE_NOTE_MAX = 300;
