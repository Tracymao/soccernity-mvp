import { describe, expect, it } from "vitest";
import { formatDate } from "../../lib/formatDate";
import { addDays, dateBounds, isSelectableDate, noonOf } from "./sportsDate";

describe("sportsDate", () => {
  it("steps across a month end and a year end", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("limits the range to 14 days either side of today", () => {
    expect(dateBounds("2026-12-25")).toEqual({ min: "2026-12-11", max: "2027-01-08" });
    expect(isSelectableDate("2026-12-11", "2026-12-25")).toBe(true);
    expect(isSelectableDate("2027-01-08", "2026-12-25")).toBe(true);
    expect(isSelectableDate("2026-12-10", "2026-12-25")).toBe(false);
    expect(isSelectableDate("2027-01-09", "2026-12-25")).toBe(false);
  });

  it("rejects values that are not real days", () => {
    for (const value of ["", "today", "2026-2-1", "2026-02-30", "2026-13-01"]) {
      expect(isSelectableDate(value, "2026-02-15")).toBe(false);
    }
  });

  it("formats the chosen calendar day itself", () => {
    expect(formatDate(noonOf("2026-03-01"))).toBe("01/03/2026");
  });
});
