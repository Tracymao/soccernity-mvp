// The result form's rules mirror ONLY what the API checks (tournament-match-result.ts).
import { describe, expect, it } from "vitest";
import { buildResultInput, draftFromResult, emptyDraft, hasErrors, validateResult, type ResultDraft } from "./resultRules";

const ctx = { homeEntryId: "eh", awayEntryId: "ea", mustHaveWinner: false, isLeg: false };
const played = (over: Partial<ResultDraft>): ResultDraft => ({ ...emptyDraft(), homeScore: "2", awayScore: "1", ...over });

describe("validateResult", () => {
  it("accepts a normal score, a draw and the largest score the API takes", () => {
    for (const [h, a] of [["2", "1"], ["0", "0"], ["99", "0"]]) expect(hasErrors(validateResult(played({ homeScore: h, awayScore: a }), ctx))).toBe(false);
  });

  it.each(["", " ", "-1", "1.5", "abc", "100", "1e1"])("refuses the score %j", (bad) => {
    expect(validateResult(played({ homeScore: bad }), ctx).homeScore).toBe("Enter a whole number from 0 to 99.");
    expect(validateResult(played({ awayScore: bad }), ctx).awayScore).toBe("Enter a whole number from 0 to 99.");
  });

  it("takes penalties only for a drawn match that needs a winner, both counts, not level", () => {
    const need = { ...ctx, mustHaveWinner: true };
    expect(validateResult(played({ homeScore: "1", awayScore: "1" }), need).homePenalties).toBe("This match needs a winner, so a drawn score needs penalties.");
    expect(hasErrors(validateResult(played({ homeScore: "1", awayScore: "1", homePenalties: "4", awayPenalties: "3" }), need))).toBe(false);
    expect(validateResult(played({ homeScore: "1", awayScore: "1", homePenalties: "3", awayPenalties: "3" }), need).awayPenalties).toBe("The penalties can’t be level. One team must win.");
    expect(validateResult(played({ homeScore: "1", awayScore: "1", homePenalties: "3" }), need).awayPenalties).toBe("Enter a whole number from 0 to 99.");
    expect(validateResult(played({ homeScore: "2", awayScore: "1", homePenalties: "3", awayPenalties: "1" }), need).homePenalties).toBe("Penalties can only be entered when the match was drawn.");
  });

  it("refuses penalties on a match that does not need a winner", () => {
    expect(validateResult(played({ homeScore: "1", awayScore: "1", homePenalties: "4", awayPenalties: "3" }), ctx).homePenalties).toBe("This match does not need a winner, so penalties can’t be entered.");
  });

  it("leaves a leg of a two-legged tie to the API (the aggregate decides)", () => {
    const leg = { ...ctx, mustHaveWinner: true, isLeg: true };
    expect(hasErrors(validateResult(played({ homeScore: "2", awayScore: "1" }), leg))).toBe(false);
    expect(hasErrors(validateResult(played({ homeScore: "1", awayScore: "1" }), leg))).toBe(false);
    expect(hasErrors(validateResult(played({ homeScore: "2", awayScore: "1", homePenalties: "4", awayPenalties: "2" }), leg))).toBe(false);
  });

  it("refuses more goals named for a team than its score, counting own goals for the side credited", () => {
    const goal = (side: "home" | "away", over = {}) => ({ side, tournamentPlayerId: "", ownGoal: false, minute: "", ...over });
    expect(hasErrors(validateResult(played({ goals: [goal("home"), goal("home"), goal("away")] }), ctx))).toBe(false);
    expect(validateResult(played({ goals: [goal("home"), goal("home"), goal("home")] }), ctx).goals).toMatch(/home team \(3\) than its score \(2\)/);
    expect(validateResult(played({ goals: [goal("away"), goal("away")] }), ctx).goals).toMatch(/away team \(2\) than its score \(1\)/);
    // an own goal by an away player is credited to the home side
    expect(validateResult(played({ goals: [goal("home", { ownGoal: true }), goal("home")] }), ctx).goals).toBeUndefined();
  });

  it("checks a goal minute only against the API's range", () => {
    const g = (minute: string) => ({ side: "home" as const, tournamentPlayerId: "", ownGoal: false, minute });
    expect(validateResult(played({ goals: [g("200")] }), ctx).goalRows).toBeUndefined();
    expect(validateResult(played({ goals: [g("201")] }), ctx).goalRows?.[0]).toMatch(/0 to 200/);
    expect(validateResult(played({ goals: [g("x")] }), ctx).goalRows?.[0]).toMatch(/0 to 200/);
    expect(validateResult(played({ goals: [g("")] }), ctx).goalRows).toBeUndefined();
  });

  it("a walkover needs only a winner and carries no scores", () => {
    expect(validateResult({ ...emptyDraft(), resultType: "walkover" }, ctx).walkoverWinner).toBe("Choose the team that wins the walkover.");
    expect(hasErrors(validateResult({ ...emptyDraft(), resultType: "walkover", walkoverWinner: "away" }, ctx))).toBe(false);
  });
});

describe("buildResultInput", () => {
  it("builds the API's body for a played match with scorers, and for a walkover", () => {
    const body = buildResultInput(played({ homeScore: "3", awayScore: "3", homePenalties: "5", awayPenalties: "4", goals: [{ side: "away", tournamentPlayerId: "p4", ownGoal: false, minute: "12" }] }), { ...ctx, mustHaveWinner: true });
    expect(body).toEqual({
      resultType: "played", homeScore: 3, awayScore: 3, homePenalties: 5, awayPenalties: 4,
      goals: [{ entryId: "ea", tournamentPlayerId: "p4", ownGoal: false, minute: 12 }],
    });
    expect(buildResultInput({ ...emptyDraft(), resultType: "walkover", walkoverWinner: "home" }, ctx)).toEqual({ resultType: "walkover", walkoverWinnerEntryId: "eh" });
  });

  it("sends no penalty keys when none were typed", () => {
    expect(buildResultInput(played({}), ctx)).not.toHaveProperty("homePenalties");
  });

  it("starts a correction from the saved result", () => {
    expect(draftFromResult({ type: "played", homeScore: 2, awayScore: 2, homePenalties: 4, awayPenalties: 3, winner: "home" })).toMatchObject({ homeScore: "2", awayScore: "2", homePenalties: "4", awayPenalties: "3" });
    expect(draftFromResult({ type: "walkover", homeScore: null, awayScore: null, homePenalties: null, awayPenalties: null, winner: "away" })).toMatchObject({ resultType: "walkover", walkoverWinner: "away" });
  });
});
