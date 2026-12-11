import { describe, it, expect } from "vitest";
import { clockOffsetMs, creatableMonths, defaultCreateMonth, lateStartFor, londonMonthKey, notRunRangeLabel, weekOpensAtMs } from "./contestLateStart";

// CH-H54: the client copy of the API's late-start rule (contest-schedule.util.ts). Every instant is Europe/London.
const ms = (iso: string) => Date.parse(iso);

describe("lateStartFor: the three creation windows (November 2026, GMT)", () => {
  it.each([
    ["before the month", "2026-10-20T12:00:00Z", 1, []],
    ["the last millisecond before 08:00 on day 1", "2026-11-01T07:59:59.999Z", 1, []],
    ["exactly 08:00 on day 1", "2026-11-01T08:00:00Z", 2, [1]],
    ["day 5", "2026-11-05T12:00:00Z", 2, [1]],
    ["the last millisecond before 08:00 on day 8", "2026-11-08T07:59:59.999Z", 2, [1]],
    ["exactly 08:00 on day 8", "2026-11-08T08:00:00Z", 3, [1, 2]],
    ["the last millisecond before 08:00 on day 15", "2026-11-15T07:59:59.999Z", 3, [1, 2]],
  ])("%s", (_name, now, firstWeek, notRun) => {
    const r = lateStartFor("2026-11", ms(now));
    expect(r?.firstWeek).toBe(firstWeek);
    expect(r?.notRun).toEqual(notRun);
    expect(r?.firstOpensAtMs).toBe(weekOpensAtMs("2026-11", firstWeek as 1 | 2 | 3));
  });

  it("from 08:00 on day 15 the month can no longer be created", () => {
    expect(lateStartFor("2026-11", ms("2026-11-15T08:00:00Z"))).toBeNull();
    expect(lateStartFor("2026-11", ms("2026-12-02T08:00:00Z"))).toBeNull();
  });
});

describe("either side of the BST and GMT changes", () => {
  it("October 2027 (BST): the openings are 07:00Z", () => {
    expect(weekOpensAtMs("2027-10", 1)).toBe(ms("2027-10-01T07:00:00Z"));
    expect(lateStartFor("2027-10", ms("2027-10-01T06:59:59.999Z"))?.firstWeek).toBe(1);
    expect(lateStartFor("2027-10", ms("2027-10-01T07:00:00Z"))?.firstWeek).toBe(2);
    expect(lateStartFor("2027-10", ms("2027-10-15T06:59:59.999Z"))?.firstWeek).toBe(3);
    expect(lateStartFor("2027-10", ms("2027-10-15T07:00:00Z"))).toBeNull();
  });

  it("March 2027 (GMT until the 28th): the openings are 08:00Z", () => {
    expect(weekOpensAtMs("2027-03", 3)).toBe(ms("2027-03-15T08:00:00Z"));
    expect(lateStartFor("2027-03", ms("2027-03-15T07:59:59.999Z"))?.firstWeek).toBe(3);
    expect(lateStartFor("2027-03", ms("2027-03-15T08:00:00Z"))).toBeNull();
  });

  it("April 2027 (BST) and November 2027 (GMT) either side of those changes", () => {
    expect(lateStartFor("2027-04", ms("2027-04-15T06:59:59.999Z"))?.firstWeek).toBe(3);
    expect(lateStartFor("2027-04", ms("2027-04-15T07:00:00Z"))).toBeNull();
    expect(lateStartFor("2027-11", ms("2027-11-15T07:59:59.999Z"))?.firstWeek).toBe(3);
    expect(lateStartFor("2027-11", ms("2027-11-15T08:00:00Z"))).toBeNull();
  });
});

describe("creatableMonths", () => {
  it("includes the current London month only before its cutoff, then the next twelve", () => {
    const before = creatableMonths(ms("2026-11-15T07:59:59.999Z"));
    expect(before[0]).toBe("2026-11");
    expect(before).toHaveLength(13);
    expect(before[12]).toBe("2027-11");
    const after = creatableMonths(ms("2026-11-15T08:00:00Z"));
    expect(after[0]).toBe("2026-12");
    expect(after).toHaveLength(12);
  });

  it("takes the month from the London clock, not UTC (00:30 BST on 1 Oct is still 30 September in UTC)", () => {
    expect(londonMonthKey(ms("2027-09-30T23:30:00Z"))).toBe("2027-10");
    expect(creatableMonths(ms("2027-09-30T23:30:00Z"))[0]).toBe("2027-10");
  });

  it("rolls over the year", () => {
    expect(creatableMonths(ms("2026-12-10T12:00:00Z")).slice(0, 3)).toEqual(["2026-12", "2027-01", "2027-02"]);
  });
});

describe("notRunRangeLabel", () => {
  it("words the weeks that will not run", () => {
    expect(notRunRangeLabel([])).toBe("");
    expect(notRunRangeLabel([1])).toBe("Week 1");
    expect(notRunRangeLabel([1, 2])).toBe("Weeks 1 to 2");
  });
});

// CH-H55: the default month and the client-clock offset.
describe("defaultCreateMonth", () => {
  it("day 3, no contest: the current month", () => {
    expect(defaultCreateMonth(ms("2026-11-03T12:00:00Z"), ["2026-10"])).toBe("2026-11");
  });
  it("day 3, a contest exists for the month: the next month, and the month is not offered", () => {
    expect(defaultCreateMonth(ms("2026-11-03T12:00:00Z"), ["2026-11"])).toBe("2026-12");
    expect(creatableMonths(ms("2026-11-03T12:00:00Z"), ["2026-11"])[0]).toBe("2026-12");
  });
  it("after the cutoff: the next month", () => {
    expect(defaultCreateMonth(ms("2026-11-15T08:00:00Z"), [])).toBe("2026-12");
    expect(defaultCreateMonth(ms("2026-11-15T07:59:59.999Z"), [])).toBe("2026-11");
  });
  it("skips every month that already has a contest", () => {
    expect(defaultCreateMonth(ms("2026-11-20T12:00:00Z"), ["2026-12", "2027-01"])).toBe("2027-02");
  });
});

describe("clockOffsetMs", () => {
  it("is serverNow minus the local clock, so a clock 2 days wrong still gives the server's windows", () => {
    const local = ms("2026-11-17T12:00:00Z");
    const offset = clockOffsetMs("2026-11-10T12:00:00Z", local) as number;
    expect(offset).toBe(-7 * 24 * 3600 * 1000);
    expect(lateStartFor("2026-11", local + offset)?.notRun).toEqual([1, 2]);
    const behind = clockOffsetMs("2026-11-14T12:00:00Z", ms("2026-11-12T12:00:00Z")) as number;
    expect(behind).toBe(2 * 24 * 3600 * 1000);
    expect(defaultCreateMonth(ms("2026-11-12T12:00:00Z") + behind, [])).toBe("2026-11");
  });
  it("is null (use the local clock) when the server time is missing or unreadable", () => {
    expect(clockOffsetMs(undefined, 1)).toBeNull();
    expect(clockOffsetMs(null, 1)).toBeNull();
    expect(clockOffsetMs("not a date", 1)).toBeNull();
  });
});
