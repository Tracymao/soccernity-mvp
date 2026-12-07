import { describe, expect, it, vi } from "vitest";
import { formatZoned, isKnownZone, toZonedInput, zonedInputToIso, zonedInputToMs, zoneName } from "./zonedTime";

describe("zonedTime", () => {
  it.each([
    ["Europe/London", "2027-01-14T10:00", "2027-01-14T10:00:00.000Z"],
    ["Europe/London", "2027-07-14T10:00", "2027-07-14T09:00:00.000Z"],
    ["Africa/Nairobi", "2027-03-14T10:00", "2027-03-14T07:00:00.000Z"],
    ["America/New_York", "2027-07-04T12:00", "2027-07-04T16:00:00.000Z"],
    ["Asia/Kolkata", "2027-03-14T10:00", "2027-03-14T04:30:00.000Z"],
    ["UTC", "2027-03-14T10:00", "2027-03-14T10:00:00.000Z"],
  ])("%s %s is %s", (zone, typed, iso) => {
    expect(zonedInputToIso(typed, zone)).toBe(iso);
    expect(toZonedInput(iso, zone)).toBe(typed);
  });

  it("does not depend on the browser's zone", () => {
    for (const tz of ["Pacific/Auckland", "America/Los_Angeles"]) {
      vi.stubEnv("TZ", tz);
      expect(zonedInputToIso("2027-03-14T10:00", "Africa/Nairobi")).toBe("2027-03-14T07:00:00.000Z");
      expect(formatZoned("2027-03-14T10:00:00.000Z", "Africa/Nairobi")).toBe("14 Mar 2027, 13:00");
    }
    vi.unstubAllEnvs();
  });

  it("reads the hour skipped when clocks go forward as the same reading after the change", () => {
    // London, 28 March 2027: 01:00 jumps to 02:00, so 01:30 does not exist.
    expect(zonedInputToIso("2027-03-28T01:30", "Europe/London")).toBe("2027-03-28T01:30:00.000Z");
  });

  it("reads a time that happens twice the way the API does (same two-step reading)", () => {
    // London, 31 October 2027: 02:00 goes back to 01:00, so 01:30 happens twice. The API's localTimeToUtc gives the later one; so do we.
    expect(zonedInputToIso("2027-10-31T01:30", "Europe/London")).toBe("2027-10-31T01:30:00.000Z");
  });

  it("rejects values that are not real times", () => {
    expect(zonedInputToMs("", "Europe/London")).toBeNull();
    expect(zonedInputToMs("2027-02-30T10:00", "Europe/London")).toBeNull();
    expect(zonedInputToMs("2027-03-14T25:00", "Europe/London")).toBeNull();
    expect(zonedInputToMs("2027-03-14 10:00", "Europe/London")).toBeNull();
  });

  it("formats an instant in the zone given and says 'Not scheduled' for none", () => {
    expect(formatZoned("2027-03-14T10:00:00.000Z", "Africa/Nairobi")).toBe("14 Mar 2027, 13:00");
    expect(formatZoned("2027-07-14T23:30:00.000Z", "Europe/London")).toBe("15 Jul 2027, 00:30");
    expect(formatZoned(null, "Europe/London")).toBe("Not scheduled");
    expect(formatZoned("nonsense", "Europe/London")).toBe("Not scheduled");
    expect(toZonedInput(undefined, "Europe/London")).toBe("");
    expect(toZonedInput("nonsense", "Europe/London")).toBe("");
  });

  it("knows a real zone and not a made-up one, and names it readably", () => {
    expect(isKnownZone("Europe/London")).toBe(true);
    expect(isKnownZone("Mars/Olympus")).toBe(false);
    expect(zoneName("America/New_York")).toBe("America/New York");
  });
});
