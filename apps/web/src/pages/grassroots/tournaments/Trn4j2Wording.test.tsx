// TRN-4J2: three small wording fixes from the TRN-4I1 staging pass. "Choose an area", a tournament that started early
// does not read "Started" with a date still ahead, and an unplayed match in a finished tournament is "Not played".
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MatchStatusChip } from "./matchShared";
import { whenLine, withArticle } from "./tournamentShared";

afterEach(cleanup);

describe("withArticle", () => {
  it("says an before a vowel and a before a consonant, whatever case the organiser typed", () => {
    expect(withArticle("Area")).toBe("an area");
    expect(withArticle(" Region ")).toBe("a region");
    expect(withArticle("County")).toBe("a county");
    expect(withArticle("Ward")).toBe("a ward");
  });
});

describe("whenLine for a tournament that is under way or finished", () => {
  const eighthDec = new Date(2026, 11, 8, 10, 0, 0);
  it("keeps the date once it is today or earlier", () => {
    expect(whenLine({ status: "running", startDate: "2026-12-08" }, eighthDec)).toBe("Started 8 December 2026");
    expect(whenLine({ status: "finished", startDate: "2026-11-07" }, eighthDec)).toBe("Started 7 November 2026");
  });
  it("says only Started when the planned date is still ahead (it was started early)", () => {
    expect(whenLine({ status: "running", startDate: "2026-12-09" }, eighthDec)).toBe("Started");
  });
  it("leaves the other statuses as they were", () => {
    expect(whenLine({ status: "open", startDate: "2026-12-09" }, eighthDec)).toBe("Starts 9 December 2026");
    expect(whenLine({ status: "cancelled", startDate: "2026-12-09" }, eighthDec)).toBe("Was due to start 9 December 2026");
  });
});

describe("MatchStatusChip", () => {
  it("reads Not played for a scheduled match in a finished tournament only", () => {
    const { rerender } = render(<MatchStatusChip status="scheduled" tournamentFinished />);
    expect(screen.getByText("Not played")).not.toBeNull();
    rerender(<MatchStatusChip status="scheduled" />);
    expect(screen.getByText("Scheduled")).not.toBeNull();
    rerender(<MatchStatusChip status="finished" tournamentFinished />);
    expect(screen.getByText("Result in")).not.toBeNull();
  });
});
