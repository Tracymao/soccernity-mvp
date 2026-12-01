import { describe, it, expect } from "vitest";
import { emptyForm, formFromCompetition, toCreateInput, toPatch, validate } from "./competitionForm";
import { londonInputToMs, toLondonInput, toLondonIso } from "./londonTime";
import { competition } from "./testData";

const filled = {
  ...emptyForm(),
  name: "A",
  entryBrief: "B",
  opensAt: "2027-01-10T09:00",
  closesAt: "2027-01-20T18:00",
};

describe("London time", () => {
  it("writes GMT and BST offsets", () => {
    expect(toLondonIso(londonInputToMs("2027-01-20T18:00") as number)).toBe("2027-01-20T18:00:00+00:00");
    expect(toLondonIso(londonInputToMs("2027-07-20T18:00") as number)).toBe("2027-07-20T18:00:00+01:00");
    expect(toLondonInput("2027-07-20T17:00:00.000Z")).toBe("2027-07-20T18:00");
  });

  it("refuses the skipped hour and reads a repeated hour as the first one", () => {
    expect(londonInputToMs("2027-03-28T01:30")).toBeNull();
    expect(londonInputToMs("2027-10-31T01:30")).toBe(Date.parse("2027-10-31T00:30:00Z"));
    expect(londonInputToMs("")).toBeNull();
  });
});

describe("Competition form rules", () => {
  it("accepts a complete form", () => {
    expect(validate(filled)).toEqual({});
  });

  it("mirrors the API's limits", () => {
    expect(validate({ ...filled, name: "x".repeat(81) }).name).toBeDefined();
    expect(validate({ ...filled, name: "x".repeat(80) }).name).toBeUndefined();
    expect(validate({ ...filled, entryBrief: "x".repeat(2001) }).entryBrief).toBeDefined();
    expect(validate({ ...filled, mechanism: "custom" }).customScoringText).toBeDefined();
    expect(
      validate({ ...filled, mechanism: "custom", customScoringText: "x".repeat(2001) }).customScoringText,
    ).toBeDefined();
    expect(validate({ ...filled, closesAt: filled.opensAt }).closesAt).toBe("Closing must be after opening.");
    for (const bad of ["0", "6", "1.5", ""]) {
      expect(validate({ ...filled, maxEntriesPerUser: bad }).maxEntriesPerUser).toBeDefined();
    }
    expect(validate({ ...filled, maxEntriesPerUser: "5" }).maxEntriesPerUser).toBeUndefined();
    const voted = { ...filled, type: "commentary" as const, mechanism: "community_vote" as const };
    expect(validate({ ...voted, votingClosesAt: voted.closesAt }).votingClosesAt).toBe(
      "Voting must close after entries close.",
    );
  });

  it("defaults voting to 72 real hours after closing, across a clock change", () => {
    const body = toCreateInput({
      ...filled,
      type: "commentary",
      mechanism: "community_vote",
      closesAt: "2027-03-27T12:00",
    });
    expect(body.votingClosesAt).toBe("2027-03-30T13:00:00+01:00");
  });

  it("patches only what changed", () => {
    const original = formFromCompetition(competition());
    expect(toPatch(original, original)).toEqual({});
    expect(toPatch({ ...original, closesAt: "2027-06-21T18:00" }, original)).toEqual({
      closesAt: "2027-06-21T18:00:00+01:00",
    });
    expect(toPatch({ ...original, type: "commentary", mechanism: "community_vote" }, original)).toEqual({
      type: "commentary",
      mechanism: "community_vote",
      votingClosesAt: "2027-06-23T18:00:00+01:00",
    });
  });
});
