// The result form's checks (TRN-4D). They mirror ONLY what the API checks (services/api tournament-match-result.ts), so the form
// never refuses a result the API would take, and never accepts a typing slip the API would refuse. Anything the form cannot know
// (a two-legged tie's aggregate, whether a team is cleared) is left to the API, and its refusal is shown as it comes.
import { MAX_GOAL_MINUTE, MAX_MATCH_SCORE, type ResultInput } from "../../../api/tournamentMatches";

export interface GoalDraft {
  /** "home" or "away": the side credited with the goal (for an own goal, the side that benefits). */
  side: "home" | "away";
  tournamentPlayerId: string;
  ownGoal: boolean;
  minute: string;
}

export interface ResultDraft {
  resultType: "played" | "walkover";
  homeScore: string;
  awayScore: string;
  homePenalties: string;
  awayPenalties: string;
  walkoverWinner: "" | "home" | "away";
  goals: GoalDraft[];
}

export interface ResultContext {
  homeEntryId: string;
  awayEntryId: string;
  mustHaveWinner: boolean;
  /** A leg of a two-legged tie: the aggregate decides penalties, which only the API can know. */
  isLeg: boolean;
}

export type ResultErrors = Partial<Record<"homeScore" | "awayScore" | "homePenalties" | "awayPenalties" | "walkoverWinner" | "goals", string>> & { goalRows?: Record<number, string> };

export const emptyDraft = (): ResultDraft => ({ resultType: "played", homeScore: "", awayScore: "", homePenalties: "", awayPenalties: "", walkoverWinner: "", goals: [] });

const count = (value: string): number | null => {
  const text = value.trim();
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  return n <= MAX_MATCH_SCORE ? n : null;
};

const SCORE_WORDS = `Enter a whole number from 0 to ${MAX_MATCH_SCORE}.`;

export function validateResult(draft: ResultDraft, ctx: ResultContext): ResultErrors {
  const errors: ResultErrors = {};
  if (draft.resultType === "walkover") {
    if (draft.walkoverWinner === "") errors.walkoverWinner = "Choose the team that wins the walkover.";
    return errors;
  }
  const home = count(draft.homeScore);
  const away = count(draft.awayScore);
  if (home === null) errors.homeScore = SCORE_WORDS;
  if (away === null) errors.awayScore = SCORE_WORDS;

  const hasPens = draft.homePenalties.trim() !== "" || draft.awayPenalties.trim() !== "";
  if (hasPens) {
    if (!ctx.mustHaveWinner) {
      errors.homePenalties = "This match does not need a winner, so penalties can’t be entered.";
    } else {
      const hp = count(draft.homePenalties);
      const ap = count(draft.awayPenalties);
      if (hp === null) errors.homePenalties = SCORE_WORDS;
      if (ap === null) errors.awayPenalties = SCORE_WORDS;
      if (hp !== null && ap !== null && hp === ap) errors.awayPenalties = "The penalties can’t be level. One team must win.";
      if (!ctx.isLeg && home !== null && away !== null && home !== away) errors.homePenalties = "Penalties can only be entered when the match was drawn.";
    }
  } else if (ctx.mustHaveWinner && !ctx.isLeg && home !== null && away !== null && home === away) {
    errors.homePenalties = "This match needs a winner, so a drawn score needs penalties.";
  }

  // More goals named for a team than its score. Own goals count for the side credited.
  const rows: Record<number, string> = {};
  let homeNamed = 0;
  let awayNamed = 0;
  draft.goals.forEach((g, i) => {
    if (g.minute.trim() !== "") {
      const m = Number(g.minute);
      if (!/^\d+$/.test(g.minute.trim()) || m > MAX_GOAL_MINUTE) rows[i] = `A goal minute must be a whole number from 0 to ${MAX_GOAL_MINUTE}.`;
    }
    if (g.side === "home") homeNamed += 1;
    else awayNamed += 1;
  });
  if (home !== null && homeNamed > home) errors.goals = `More goals are named for the home team (${homeNamed}) than its score (${home}). Own goals count for the other team.`;
  else if (away !== null && awayNamed > away) errors.goals = `More goals are named for the away team (${awayNamed}) than its score (${away}). Own goals count for the other team.`;
  if (Object.keys(rows).length > 0) errors.goalRows = rows;
  return errors;
}

export const hasErrors = (e: ResultErrors): boolean => Object.keys(e).length > 0;

export function buildResultInput(draft: ResultDraft, ctx: ResultContext): ResultInput {
  if (draft.resultType === "walkover") {
    return { resultType: "walkover", walkoverWinnerEntryId: draft.walkoverWinner === "home" ? ctx.homeEntryId : ctx.awayEntryId };
  }
  const input: ResultInput = {
    resultType: "played",
    homeScore: Number(draft.homeScore),
    awayScore: Number(draft.awayScore),
    goals: draft.goals.map((g) => ({
      entryId: g.side === "home" ? ctx.homeEntryId : ctx.awayEntryId,
      tournamentPlayerId: g.tournamentPlayerId || null,
      ownGoal: g.ownGoal,
      minute: g.minute.trim() === "" ? null : Number(g.minute),
    })),
  };
  if (draft.homePenalties.trim() !== "" || draft.awayPenalties.trim() !== "") {
    input.homePenalties = draft.homePenalties.trim() === "" ? null : Number(draft.homePenalties);
    input.awayPenalties = draft.awayPenalties.trim() === "" ? null : Number(draft.awayPenalties);
  }
  return input;
}

/** The draft a saved result starts a correction from. */
export function draftFromResult(result: { type: "played" | "walkover"; homeScore: number | null; awayScore: number | null; homePenalties: number | null; awayPenalties: number | null; winner: "home" | "away" | null }): ResultDraft {
  return {
    resultType: result.type,
    homeScore: result.homeScore?.toString() ?? "",
    awayScore: result.awayScore?.toString() ?? "",
    homePenalties: result.homePenalties?.toString() ?? "",
    awayPenalties: result.awayPenalties?.toString() ?? "",
    walkoverWinner: result.type === "walkover" ? (result.winner ?? "") : "",
    goals: [],
  };
}
