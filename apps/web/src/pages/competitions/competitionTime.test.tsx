import { describe, it, expect } from "vitest";
import { londonShortDateTime } from "./competitionTime";

describe("londonShortDateTime (Europe/London, whatever the machine's zone)", () => {
  it.each([
    // Clocks go back on 25 October 2026: 18:00 London is 17:00 UTC before and 18:00 UTC after.
    ["2026-10-24T17:00:00.000Z", "Sat 24 Oct, 18:00"],
    ["2026-10-25T18:00:00.000Z", "Sun 25 Oct, 18:00"],
    // Clocks go forward on 28 March 2027.
    ["2027-03-27T18:00:00.000Z", "Sat 27 Mar, 18:00"],
    ["2027-03-28T17:00:00.000Z", "Sun 28 Mar, 18:00"],
    // A UTC evening that is already the next day in London.
    ["2027-06-30T23:30:00.000Z", "Thu 1 Jul, 00:30"],
  ])("formats %s", (iso, expected) => {
    expect(londonShortDateTime(iso)).toBe(expected);
  });

  it("returns nothing for an unreadable value", () => {
    expect(londonShortDateTime("not a date")).toBe("");
  });
});
