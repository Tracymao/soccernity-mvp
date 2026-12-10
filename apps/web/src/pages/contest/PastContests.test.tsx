// Past contests pages (CH-H53, Decision Log #862): list, one month, empty, error, no session. Invented names only.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import PastContestsPage from "./PastContestsPage";
import PastContestPage from "./PastContestPage";
import { cycleSummary } from "./contestFixtures";
import { monthLabel, notRunLine } from "./contestTime";
import type { ContestCycleDetailResponse, PastContestSummary } from "../../api/contest";
import { seedSession, clearSession } from "../../test/session";

vi.mock("../../api/contest", async () => {
  const actual = await vi.importActual<typeof import("../../api/contest")>("../../api/contest");
  return { ...actual, listPastContests: vi.fn(), getContestCycle: vi.fn() };
});
import { ContestApiError, getContestCycle, listPastContests } from "../../api/contest";

function b64(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const token = () => `${b64({ alg: "none" })}.${b64({ sub: "user-1", role: "fan" })}.sig`;

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(listPastContests).mockReset();
  vi.mocked(getContestCycle).mockReset();
});

const WITH_WINNERS: PastContestSummary = {
  id: "c-nov",
  monthKey: "2026-11",
  title: "November Contest",
  outcome: "winners",
  topThree: [
    { position: 1, userId: "u1", publicName: "first_one" },
    { position: 2, userId: "u2", publicName: "second_one" },
  ],
  weeklyWinnersCount: 5,
};
const NO_WINNER: PastContestSummary = {
  id: "c-oct",
  monthKey: "2026-10",
  title: "October Contest",
  outcome: "no_winner",
  topThree: [],
  weeklyWinnersCount: 0,
};

function renderList() {
  return render(
    <MemoryRouter initialEntries={["/contest/past"]}>
      <PastContestsPage />
    </MemoryRouter>,
  );
}

describe("PastContestsPage", () => {
  it("shows a log-in prompt and calls nothing with no session", () => {
    renderList();
    expect(screen.getByText(/log in to see past contests/i)).not.toBeNull();
    expect(listPastContests).not.toHaveBeenCalled();
  });

  it("lists the months newest first with names only, 'No winner this month.', a back link and a link to each month", async () => {
    seedSession(token());
    vi.mocked(listPastContests).mockResolvedValueOnce({ items: [WITH_WINNERS, NO_WINNER], nextCursor: null });
    renderList();
    expect(await screen.findByRole("heading", { name: "November 2026" })).not.toBeNull();
    expect(screen.getByRole("heading", { name: "October 2026" })).not.toBeNull();
    expect(screen.getByText("first_one")).not.toBeNull();
    expect(screen.getByText(/1st · Monthly winner/)).not.toBeNull();
    expect(screen.getByText("No winner this month.")).not.toBeNull();
    expect(screen.getByRole("link", { name: /← Contest/ }).getAttribute("href")).toBe("/contest");
    expect(screen.getByRole("link", { name: "first_one" }).getAttribute("href")).toBe("/users/u1");
    expect(screen.getByRole("link", { name: "See November 2026" }).getAttribute("href")).toBe("/contest/past/c-nov");
    expect(screen.queryByText(/votes?\b|likes?\b|comments?\b|points/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /earlier months/i })).toBeNull();
  });

  it("says 'No past contests yet.' when there are none", async () => {
    seedSession(token());
    vi.mocked(listPastContests).mockResolvedValueOnce({ items: [], nextCursor: null });
    renderList();
    expect(await screen.findByText("No past contests yet.")).not.toBeNull();
  });

  it("shows an error when the list cannot be loaded", async () => {
    seedSession(token());
    vi.mocked(listPastContests).mockRejectedValueOnce(new ContestApiError("nope"));
    renderList();
    expect((await screen.findByRole("alert")).textContent).toMatch(/couldn.t load past contests/i);
  });

  it("loads earlier months with the cursor and appends them", async () => {
    seedSession(token());
    vi.mocked(listPastContests)
      .mockResolvedValueOnce({ items: [WITH_WINNERS], nextCursor: "2026-11" })
      .mockResolvedValueOnce({ items: [NO_WINNER], nextCursor: null });
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Show earlier months" }));
    expect(await screen.findByRole("heading", { name: "October 2026" })).not.toBeNull();
    expect(listPastContests).toHaveBeenLastCalledWith(expect.any(String), { cursor: "2026-11" });
    expect(screen.queryByRole("button", { name: "Show earlier months" })).toBeNull();
  });
});

function detail(over: Partial<ContestCycleDetailResponse> = {}): ContestCycleDetailResponse {
  return {
    cycle: cycleSummary({ id: "c-nov", title: "November Contest", monthKey: "2026-11", status: "completed" }),
    phase: "crowned",
    calendarState: null,
    rounds: [],
    weeklyWinners: [
      { weekNumber: 1, position: 1, userId: "u1", publicName: "first_one", entryId: "e1", postId: "p1" },
      { weekNumber: 1, position: 2, userId: "u2", publicName: "second_one", entryId: "e2", postId: "p2" },
      { weekNumber: 3, position: 1, userId: "u3", publicName: "third_one", entryId: "e3", postId: "p3" },
    ],
    finalists: [],
    forfeitedWeeks: [{ weekNumber: 2, reason: "too_few_entries" }],
    // CH-H54 clean-up A: an ended month carries no ranking with points any more.
    finalRanking: null,
    monthlyStandings: [{ position: 1, userId: "u1", publicName: "first_one" }],
    finalOutcome: "winners",
    ...over,
  };
}

function renderMonth() {
  return render(
    <MemoryRouter initialEntries={["/contest/past/c-nov"]}>
      <Routes>
        <Route path="/contest/past/:cycleId" element={<PastContestPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("PastContestPage", () => {
  it("shows the weekly winners week by week, a forfeited week, then the month's top 3; never a count", async () => {
    seedSession(token());
    vi.mocked(getContestCycle).mockResolvedValueOnce(detail());
    renderMonth();
    expect(await screen.findByRole("heading", { name: "November Contest" })).not.toBeNull();
    expect(getContestCycle).toHaveBeenCalledWith(expect.any(String), "c-nov");
    expect(screen.getByRole("link", { name: /← Past contests/ }).getAttribute("href")).toBe("/contest/past");
    const weekHeadings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(weekHeadings).toEqual(["Week 1", "Week 2", "Week 3"]);
    expect(screen.getByText("second_one")).not.toBeNull();
    expect(screen.getByText("This week was forfeited. No winners.")).not.toBeNull();
    const monthly = screen.getByRole("heading", { name: "Monthly winners" }).closest("section") as HTMLElement;
    expect(within(monthly).getByText("first_one")).not.toBeNull();
    expect(screen.queryByText(/987/)).toBeNull();
    expect(screen.queryByText(/votes?\b|likes?\b|comments?\b/i)).toBeNull();
  });

  it("names the weeks that did not run in one plain line above the winners, with no list entry and no forfeit (CH-H54)", async () => {
    seedSession(token());
    vi.mocked(getContestCycle).mockResolvedValueOnce(
      detail({
        notRunWeeks: [1, 2],
        weeklyWinners: [{ weekNumber: 3, position: 1, userId: "u3", publicName: "third_one", entryId: "e3", postId: "p3" }],
        forfeitedWeeks: [],
      }),
    );
    renderMonth();
    const line = await screen.findByText("Weeks 1 and 2 did not run.");
    expect(line.getAttribute("data-testid")).toBe("past-not-run");
    // above the weekly winners (it follows the heading, before the first week)
    const weekly = screen.getByRole("heading", { name: "Weekly winners" }).closest("section") as HTMLElement;
    expect(weekly.firstElementChild?.textContent).toBe("Weekly winners");
    expect(weekly.children[1]).toBe(line);
    // the weeks that did not run have no heading and no marker; week 3 is listed as usual
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Week 3"]);
    expect(screen.getByText("third_one")).not.toBeNull();
    expect(screen.queryByText(/forfeit/i)).toBeNull();
  });

  it("says 'Week 1 did not run.' for a single week, and nothing at all when every week ran", async () => {
    seedSession(token());
    vi.mocked(getContestCycle).mockResolvedValueOnce(detail({ notRunWeeks: [1], forfeitedWeeks: [] }));
    renderMonth();
    expect(await screen.findByText("Week 1 did not run.")).not.toBeNull();
    cleanup();
    vi.mocked(getContestCycle).mockResolvedValueOnce(detail({ notRunWeeks: [] }));
    renderMonth();
    await screen.findByRole("heading", { name: "November Contest" });
    expect(screen.queryByText(/did not run/)).toBeNull();
  });

  it("says 'No winner this month.' when nobody was ranked", async () => {
    seedSession(token());
    vi.mocked(getContestCycle).mockResolvedValueOnce(detail({ monthlyStandings: [], finalOutcome: "no_winner", weeklyWinners: [], forfeitedWeeks: [] }));
    renderMonth();
    expect(await screen.findByText("No winner this month.")).not.toBeNull();
    expect(screen.getAllByText("No winners this week.")).toHaveLength(3);
  });

  it("shows an error with the back link when the month cannot be loaded, and a not-found message for a 404", async () => {
    seedSession(token());
    vi.mocked(getContestCycle).mockRejectedValueOnce(new ContestApiError("x", { status: 500 }));
    renderMonth();
    expect((await screen.findByRole("alert")).textContent).toMatch(/couldn.t load this contest/i);
    expect(screen.getByRole("link", { name: /← Past contests/ })).not.toBeNull();
    cleanup();
    vi.mocked(getContestCycle).mockRejectedValueOnce(new ContestApiError("x", { status: 404 }));
    renderMonth();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/couldn.t find that contest/i));
  });

  it("with no session shows a log-in prompt and calls nothing", () => {
    renderMonth();
    expect(screen.getByText(/log in to see past contests/i)).not.toBeNull();
    expect(getContestCycle).not.toHaveBeenCalled();
  });
});

describe("notRunLine", () => {
  it("words the weeks that did not run, and is null when none", () => {
    expect(notRunLine([1])).toBe("Week 1 did not run.");
    expect(notRunLine([1, 2])).toBe("Weeks 1 and 2 did not run.");
    expect(notRunLine([])).toBeNull();
    expect(notRunLine(undefined)).toBeNull();
  });
});

describe("monthLabel", () => {
  it("turns a month key into a month and year, and leaves anything else alone", () => {
    expect(monthLabel("2026-11")).toBe("November 2026");
    expect(monthLabel("2027-01")).toBe("January 2027");
    expect(monthLabel("nonsense")).toBe("nonsense");
  });
});
