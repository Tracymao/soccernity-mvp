import { describe, it, expect } from "vitest";
import {
  emptyTournamentForm,
  hasErrors,
  moveRow,
  parsePastedNames,
  suggestedStages,
  toCreateInput,
  validateTournament,
  type TournamentFormValues,
} from "./tournamentForm";
import { openBlockers, todayIn } from "./tournamentShared";
import { LARGE, SMALL } from "./testData";

const filled = (over: Partial<TournamentFormValues> = {}): TournamentFormValues => ({
  ...emptyTournamentForm(),
  name: " Riverside Community Cup ",
  country: "GB",
  regionName: "Riverside State",
  timezone: "Europe/London",
  startDate: "2999-03-14",
  areas: [
    { key: 1, name: "North" },
    { key: 2, name: "Central" },
  ],
  stages: [{ key: 3, name: "Area knockout", scope: "per_area", format: "knockout" }],
  ...over,
});

describe("tournament form", () => {
  it("starts with the suggested age and the default word, and forces nothing else", () => {
    const form = emptyTournamentForm();
    expect(form.maxAge).toBe("17");
    expect(form.areaLabel).toBe("Area");
    expect(form.areas).toEqual([]);
    expect(form.stages).toEqual([]);
  });

  it("flags every required field the frames mark", () => {
    const errors = validateTournament(emptyTournamentForm());
    expect(Object.keys(errors).sort()).toEqual(["country", "name", "regionName", "timezone"]);
    expect(validateTournament(filled({ maxAge: "seventeen" })).maxAge).toMatch(/whole number/);
    expect(validateTournament(filled({ maxAge: "4" })).maxAge).toMatch(/5 to 30/);
    expect(hasErrors(validateTournament(filled()))).toBe(false);
  });

  it("flags a repeated area name (ignoring case) on the second one, and blank names and stages", () => {
    const e = validateTournament(
      filled({
        areaLabel: "County",
        areas: [
          { key: 1, name: "Central" },
          { key: 2, name: "central " },
          { key: 4, name: " " },
        ],
        stages: [{ key: 9, name: "", scope: "overall", format: "round_robin" }],
      }),
    );
    expect(e.areas?.[2]).toBe("“central” is listed twice. Rename one.");
    expect(e.areas?.[1]).toBeUndefined();
    expect(e.areas?.[4]).toBe("Give this county a name.");
    expect(e.stages?.[9]).toBe("Give the stage a name.");
  });

  it("builds the request body: trimmed, optional parts left out, scope and format as the API names them", () => {
    expect(toCreateInput(filled({ startDate: "" }))).toEqual({
      name: "Riverside Community Cup",
      country: "GB",
      regionName: "Riverside State",
      timezone: "Europe/London",
      areaLabel: "Area",
      maxAgeYears: 17,
      areas: ["North", "Central"],
      stages: [{ name: "Area knockout", scope: "per_area", format: "knockout" }],
    });
    const bare = toCreateInput(filled({ areas: [], stages: [], startDate: "2999-01-01" }));
    expect(bare).not.toHaveProperty("areas");
    expect(bare).not.toHaveProperty("stages");
    expect(bare.startDate).toBe("2999-01-01");
  });

  it("suggests stages from the admin's own word, offered and never forced", () => {
    expect(suggestedStages("County").map((s) => [s.name, s.scope, s.format])).toEqual([
      ["County knockout", "per_area", "knockout"],
      ["Final stage", "overall", "groups_knockout"],
    ]);
    expect(suggestedStages("  ")[0].name).toBe("Area knockout");
  });

  it("reads a pasted list: one per line, blanks and repeats skipped, order kept, existing names skipped", () => {
    expect(parsePastedNames("Alder\n\n Birchwood \r\nalder\nCedarfield", ["BIRCHWOOD"])).toEqual(["Alder", "Cedarfield"]);
    expect(parsePastedNames("")).toEqual([]);
    const twenty = Array.from({ length: 20 }, (_, i) => `Name ${i}`).join("\n");
    expect(parsePastedNames(twenty)).toHaveLength(20);
  });

  it("moves a row one place and stops at the ends", () => {
    expect(moveRow([1, 2, 3], 1, -1)).toEqual([2, 1, 3]);
    expect(moveRow([1, 2, 3], 1, 1)).toEqual([1, 3, 2]);
    const same = [1, 2];
    expect(moveRow(same, 0, -1)).toBe(same);
    expect(moveRow(same, 1, 1)).toBe(same);
  });
});

describe("start date on the create form (TRN-4J2)", () => {
  const now = new Date("2026-12-08T01:30:00Z");
  it("refuses today and earlier, counted in the tournament's own zone, and allows a later day or none", () => {
    expect(validateTournament(filled({ startDate: "2026-12-08" }), now).startDate).toMatch(/must be in the future/);
    expect(validateTournament(filled({ startDate: "2026-12-07" }), now).startDate).toMatch(/must be in the future/);
    expect(validateTournament(filled({ startDate: "2026-12-09" }), now).startDate).toBeUndefined();
    expect(validateTournament(filled({ startDate: "" }), now).startDate).toBeUndefined();
    // 01:30 UTC on the 8th is already the 8th in Auckland (14:30), so the 9th is the first day ahead there too.
    expect(validateTournament(filled({ timezone: "Pacific/Auckland", startDate: "2026-12-08" }), now).startDate).toBeDefined();
  });
});

describe("what blocks Open", () => {
  const now = new Date("2026-12-06T12:00:00Z");

  it("lists exactly what is missing, in the tournament's own word", () => {
    expect(openBlockers({ ...LARGE, areas: [], stages: [], startDate: null }, now)).toEqual([
      "The start date has not been set.",
      "No county has been added.",
      "No stages have been added.",
    ]);
  });

  it("flags a start date that is not after today in the tournament's own time zone", () => {
    expect(openBlockers({ ...SMALL, status: "draft", startDate: "2026-12-06" }, now)).toEqual([
      "The start date has passed. Choose a later one.",
    ]);
    // 23:30 UTC on the 6th is already the 7th in Auckland, so the 7th is not in the future there.
    const late = new Date("2026-12-06T23:30:00Z");
    expect(todayIn("Pacific/Auckland", late)).toBe("2026-12-07");
    expect(openBlockers({ ...SMALL, timezone: "Pacific/Auckland", startDate: "2026-12-07" }, late)).toHaveLength(1);
    expect(openBlockers({ ...SMALL, status: "draft" }, now)).toEqual([]);
  });
});
