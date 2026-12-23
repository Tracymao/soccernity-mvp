import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/contest", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/contest")>();
  return {
    ...actual,
    getCurrentContest: vi.fn(),
    getContestCycle: vi.fn(),
    getContestExposure: vi.fn(),
    listContestCycles: vi.fn(),
    createContestCycle: vi.fn(),
    updateContestCycle: vi.fn(),
  };
});

import {
  getCurrentContest,
  getContestCycle,
  getContestExposure,
  listContestCycles,
  createContestCycle,
  updateContestCycle,
  type AdminContestCycleDetail,
  type AdminContestEditability,
  type AdminContestRoundDetail,
  type AdminExposureEntry,
  type AdminExposureResponse,
  type AdminCurrentContest,
} from "../../api/contest";
import ContestConsolePage from "./ContestConsolePage";
import ContestFormPage from "./ContestFormPage";
import ContestHistoryPage from "./ContestHistoryPage";
import ContestImpressionsPage from "./ContestImpressionsPage";
import ContestCycleDetailPage from "./ContestCycleDetailPage";

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(getCurrentContest).mockReset();
  vi.mocked(getContestCycle).mockReset();
  vi.mocked(getContestExposure).mockReset();
  vi.mocked(listContestCycles).mockReset();
  vi.mocked(createContestCycle).mockReset();
  vi.mocked(updateContestCycle).mockReset();
});

function Probe() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname}</div>;
}

function renderAt(ui: ReactNode, routePath: string, initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path={routePath} element={ui} />
        <Route path="*" element={<Probe />} />
      </Routes>
    </MemoryRouter>,
  );
}

// ---- fixtures --------------------------------------------------------

function round(weekNumber: number, over: Partial<AdminContestRoundDetail> = {}): AdminContestRoundDetail {
  return {
    id: `r${weekNumber}`,
    weekNumber,
    status: "open",
    opensAt: `2026-11-0${weekNumber}T08:00:00.000Z`,
    closesAt: `2026-11-1${weekNumber}T20:00:00.000Z`,
    judgedAt: null,
    task: weekNumber < 4 ? `Task for week ${weekNumber}` : "Final task text",
    entriesCloseAt: `2026-11-0${weekNumber}T23:59:00.000Z`,
    votesLockAt: `2026-11-0${weekNumber}T20:00:00.000Z`,
    viewWatchLimitSeconds: weekNumber < 4 ? 10 : null,
    forfeited: false,
    forfeitReason: null,
    entryCount: 0,
    entries: [],
    ...over,
  };
}

const allLocked: AdminContestEditability = {
  beforeLaunch: false,
  title: false,
  description: true,
  minimumTally: false,
  placementPoints: false,
  followersExcludedWeek4: true,
  exposureTolerancePercent: true,
  exposureViewerDailyCap: true,
  taskByWeek: { 1: false, 2: true, 3: true, 4: true },
  watchLimitByWeek: { 1: false, 2: true, 3: true },
};

const allOpen: AdminContestEditability = {
  beforeLaunch: true,
  title: true,
  description: true,
  minimumTally: true,
  placementPoints: true,
  followersExcludedWeek4: true,
  exposureTolerancePercent: true,
  exposureViewerDailyCap: true,
  taskByWeek: { 1: true, 2: true, 3: true, 4: true },
  watchLimitByWeek: { 1: true, 2: true, 3: true },
};

function detail(over: Partial<AdminContestCycleDetail> = {}): AdminContestCycleDetail {
  return {
    cycle: {
      id: "c1",
      title: "November Challenge",
      description: "Show your skills",
      monthKey: "2026-11",
      status: "active",
      startsAt: "2026-11-01T08:00:00.000Z",
      endsAt: "2026-12-01T00:00:00.000Z",
      finalOpenedAt: null,
      crownedAt: null,
    },
    settings: {
      minimumTally: 40,
      weeklyPoints: [500, 300, 150],
      monthlyPoints: [2000, 1200, 600],
      followersExcludedWeek4: false,
      exposureTolerancePercent: 10,
      exposureViewerDailyCap: 3,
    },
    editable: allOpen,
    phase: "vacant",
    calendarState: { kind: "week_entries", weekNumber: 1, entriesCloseAt: "2026-11-05T00:00:00.000Z" },
    rounds: [round(1), round(2), round(3), round(4)],
    weeklyWinners: [],
    finalists: [],
    forfeitedWeeks: [],
    finalRanking: null,
    monthlyStandings: [],
    finalOutcome: "pending",
    ...over,
  };
}

function current(over: Partial<AdminContestCycleDetail> = {}): AdminCurrentContest {
  return detail(over) as AdminCurrentContest;
}

// ---- Contest console: read-only status -----------------------------------

// CH-H51: the two warnings are computed by the API; the console renders them as given.
describe("ContestConsolePage: warnings (CH-H51)", () => {
  it("shows the next-month reminder, linking to Create a contest, and nothing else when the sweep is fine", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue({
      ...current(),
      warnings: { nextMonthMissing: { monthKey: "2026-12" }, sweepStale: null },
    });
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    const banner = await screen.findByTestId("warning-next-month");
    expect(banner.textContent).toContain("Next month\u2019s contest has not been created yet.");
    const link = banner.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/contest/cycles/new");
    expect(link?.textContent).toBe("Create the December 2026 contest");
    expect(screen.queryByTestId("warning-sweep")).toBeNull();
  });

  it("shows the sweep warning with the London time of the last sweep", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue({
      ...current(),
      warnings: { nextMonthMissing: null, sweepStale: { lastSweepAt: "2026-11-10T12:00:00.000Z" } },
    });
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    const banner = await screen.findByTestId("warning-sweep");
    expect(banner.textContent).toContain("has not run for more than 10 minutes");
    expect(banner.textContent).toContain("10 Nov, 12:00 (London time)");
    expect(screen.queryByTestId("warning-next-month")).toBeNull();
  });

  it("says none was recorded when the API has no sweep time", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue({
      ...current(),
      warnings: { nextMonthMissing: null, sweepStale: { lastSweepAt: null } },
    });
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    expect((await screen.findByTestId("warning-sweep")).textContent).toContain("Last sweep: none recorded.");
  });

  it("shows both, and neither when the API sends none (or the older shape without the field)", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue({
      ...current(),
      warnings: { nextMonthMissing: { monthKey: "2026-12" }, sweepStale: { lastSweepAt: null } },
    });
    const first = renderAt(<ContestConsolePage />, "/contest", "/contest");
    await screen.findByTestId("warning-next-month");
    expect(screen.getByTestId("warning-sweep")).toBeTruthy();
    first.unmount?.();
    cleanup();

    vi.mocked(getCurrentContest).mockResolvedValue({ ...current(), warnings: { nextMonthMissing: null, sweepStale: null } });
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    await screen.findByText("Edit contest");
    expect(screen.queryByTestId("warning-next-month")).toBeNull();
    expect(screen.queryByTestId("warning-sweep")).toBeNull();
  });

  it("shows the reminder even when no contest has ever been created", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue({
      ...NO_CONTEST,
      warnings: { nextMonthMissing: { monthKey: "2026-12" }, sweepStale: null },
    });
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    await screen.findByTestId("warning-next-month");
    expect(screen.getByText("No contest yet")).toBeTruthy();
  });
});

// CH-H54 (the late start): the current month has no contest. The API decides; the console renders it as given.
describe("ContestConsolePage: the current month has no contest (CH-H54)", () => {
  it("before the cutoff: says it can still be started until 08:00 on day 15, and which week it would begin with", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue({
      ...NO_CONTEST,
      warnings: {
        nextMonthMissing: null,
        currentMonthMissing: { monthKey: "2026-11", cutoffPassed: false, firstWeek: 3, cutoffAt: "2026-11-15T08:00:00.000Z" },
        sweepStale: null,
      },
    });
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    const banner = await screen.findByTestId("warning-current-month");
    expect(banner.textContent).toContain(
      "This month has no contest yet. You can still start it until 08:00 on day 15; it would begin with week 3.",
    );
    const link = banner.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/contest/cycles/new");
    expect(link?.textContent).toBe("Create the November 2026 contest");
    expect(screen.queryByTestId("warning-current-month-closed")).toBeNull();
  });

  it("after the cutoff: says the cutoff for starting it has passed, with no link to create it", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue({
      ...NO_CONTEST,
      warnings: {
        nextMonthMissing: null,
        currentMonthMissing: { monthKey: "2026-11", cutoffPassed: true, cutoffAt: "2026-11-15T08:00:00.000Z" },
        sweepStale: null,
      },
    });
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    const banner = await screen.findByTestId("warning-current-month-closed");
    expect(banner.textContent).toBe("This month has no contest. The cutoff for starting it has passed.");
    expect(banner.querySelector("a")).toBeNull();
    expect(screen.queryByTestId("warning-current-month")).toBeNull();
  });

  it("is independent of the day-20 reminder, and absent when the API sends none", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue({
      ...current(),
      warnings: {
        nextMonthMissing: { monthKey: "2026-12" },
        currentMonthMissing: { monthKey: "2026-11", cutoffPassed: true, cutoffAt: "2026-11-15T08:00:00.000Z" },
        sweepStale: null,
      },
    });
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    await screen.findByTestId("warning-next-month");
    expect(screen.getByTestId("warning-current-month-closed")).toBeTruthy();
    cleanup();
    vi.mocked(getCurrentContest).mockResolvedValue({ ...current(), warnings: { nextMonthMissing: null, currentMonthMissing: null, sweepStale: null } });
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    await screen.findByText("Edit contest");
    expect(screen.queryByTestId("warning-current-month")).toBeNull();
    expect(screen.queryByTestId("warning-current-month-closed")).toBeNull();
  });

  it("marks a week that did not run as 'Did not run' (never Forfeited) and shows no phase dates or entry count for it", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(
      current({
        notRunWeeks: [1, 2],
        rounds: [
          round(1, { notRun: true, status: "not_run", task: null, viewWatchLimitSeconds: null }),
          round(2, { notRun: true, status: "not_run", task: null, viewWatchLimitSeconds: null }),
          round(3),
          round(4),
        ],
        calendarState: { kind: "upcoming", opensAt: "2026-11-15T08:00:00.000Z" },
      }),
    );
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    await screen.findByText("Edit contest");
    expect(screen.getAllByText("Did not run")).toHaveLength(2);
    expect(screen.queryByText("Forfeited")).toBeNull();
  });
});

describe("ContestConsolePage — read-only status", () => {
  it("no cycle: says so and offers Create a contest", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue({
      cycle: null,
      settings: null,
      editable: null,
      phase: null,
      calendarState: null,
      rounds: [],
      weeklyWinners: [],
      finalists: [],
      forfeitedWeeks: [],
      finalRanking: null,
      monthlyStandings: [],
      finalOutcome: null,
    });
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    await screen.findByText("No contest yet");
    expect(screen.getAllByRole("link", { name: "Create a contest" })[0].getAttribute("href")).toBe("/contest/cycles/new");
  });

  it("running: shows the calendar position and admin-only settings, with NO judge / open-final / crown control", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(current());
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    await screen.findByText("Week 1 · Phase 1 · entries");
    expect(screen.getByText("40 points")).toBeTruthy();
    expect(screen.getByText("500 / 300 / 150")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /judge/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /crown/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /open the final/i })).toBeNull();
    expect(screen.getByRole("link", { name: "Edit contest" }).getAttribute("href")).toBe("/contest/cycles/c1/edit");
  });

  it("a forfeited week is shown as status with its reason", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(
      current({
        rounds: [
          round(1, { forfeited: true, forfeitReason: "Fewer than three entries", status: "judged" }),
          round(2),
          round(3),
          round(4),
        ],
      }),
    );
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    await screen.findByText("Fewer than three entries");
    expect(screen.getAllByText("Forfeited").length).toBeGreaterThan(0);
  });

  it("No winner this month is a read-only outcome", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(
      current({
        cycle: { ...detail().cycle, status: "completed", crownedAt: "2026-12-01T00:00:00.000Z" },
        calendarState: { kind: "completed", endedAt: "2026-12-01T00:00:00.000Z" },
        finalOutcome: "no_winner",
      }),
    );
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    await screen.findByText("No winner this month");
  });

  it("expands a week's entries with the Phase 1 tally and rank", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(
      current({
        rounds: [
          round(1, {
            entryCount: 1,
            entries: [
              {
                entryId: "e1",
                kind: "weekly",
                submittedAt: "2026-11-02T10:00:00.000Z",
                entrant: { userId: "u1", publicName: "Ada B." },
                post: { id: "p1", contentText: "x", mediaUrls: [], createdAt: "2026-11-02T10:00:00.000Z", likeCount: 1, commentCount: 0 },
                qualified: true,
                phase1Tally: 7,
                phase1Rank: 1,
                voteCount: 0,
                finalTally: null,
                finalRank: null,
                position: null,
              },
            ],
          }),
          round(2),
          round(3),
          round(4),
        ],
      }),
    );
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    fireEvent.click(await screen.findByRole("button", { name: /Show 1/ }));
    expect(screen.getByText("Ada B.")).toBeTruthy();
    expect(screen.getByText("Tally 7")).toBeTruthy();
    expect(screen.getByText("Phase 1 rank 1")).toBeTruthy();
  });

  it("a failed load shows the error with a retry", async () => {
    vi.mocked(getCurrentContest).mockRejectedValueOnce(new Error("boom"));
    renderAt(<ContestConsolePage />, "/contest", "/contest");
    await screen.findByText(/boom/);
    vi.mocked(getCurrentContest).mockResolvedValueOnce(current());
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Week 1 · Phase 1 · entries");
  });
});

// ---- Create ------------------------------------------------------------

function fillCreateForm(over: { tally?: string } = {}) {
  fireEvent.change(screen.getByPlaceholderText("e.g. November Challenge"), { target: { value: "December Challenge" } });
  if (over.tally !== "") {
    fireEvent.change(screen.getByPlaceholderText("Enter points"), { target: { value: over.tally ?? "50" } });
  }
  for (let i = 1; i <= 3; i += 1) {
    fireEvent.change(screen.getByLabelText(new RegExp("^Weekly task [(]week " + i + "[)]")), { target: { value: `Do trick ${i}` } });
    fireEvent.change(screen.getByLabelText(new RegExp(`View-qualifying watch limit, week ${i}`)), { target: { value: "10" } });
  }
}

describe("ContestFormPage — create", () => {
  // CH-H55: the form now defaults to the current month. Fixing the date just before 08:00 on day 1 keeps all three weeks running.
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-01T07:00:00Z") }));
  afterEach(() => vi.useRealTimers());
  it("is blocked until title, tally and every watch limit are set (the tally has no default)", () => {
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    const create = screen.getByRole("button", { name: "Create contest" }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    expect((screen.getByPlaceholderText("Enter points") as HTMLInputElement).value).toBe("");
    expect(screen.getByText(/Create is blocked until/)).toBeTruthy();
  });

  it("D-19: names every missing field next to the disabled Create button and shows the per-field errors without a submit", () => {
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    // Nothing changed yet: no red on a pristine form, but the reason is already there.
    expect(screen.queryByText("Write the week 1 task.")).toBeNull();
    const reason = screen.getByText(/Create is blocked until these are set:/);
    expect(reason.textContent).toMatch(/contest title/);
    expect(reason.textContent).toMatch(/minimum tally/);
    expect(reason.textContent).toMatch(/week 1 task/);
    expect(reason.textContent).toMatch(/week 3 watch limit/);

    // Fill exactly what the old hint listed (title, tally, watch limits): the tasks are still missing.
    fireEvent.change(screen.getByPlaceholderText("e.g. November Challenge"), { target: { value: "QA Month" } });
    fireEvent.change(screen.getByPlaceholderText("Enter points"), { target: { value: "3" } });
    for (let i = 1; i <= 3; i += 1) {
      fireEvent.change(screen.getByLabelText(new RegExp(`View-qualifying watch limit, week ${i}`)), { target: { value: "10" } });
    }
    expect((screen.getByRole("button", { name: "Create contest" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Write the week 1 task.")).toBeTruthy();
    expect(screen.getByText("Write the week 3 task.")).toBeTruthy();
    const after = screen.getByText(/Create is blocked until these are set:/).textContent ?? "";
    expect(after).toMatch(/week 1 task/);
    expect(after).not.toMatch(/contest title|minimum tally|watch limit/);
  });

  it("D-22: the followers-excluded helper text is separated from its label", () => {
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    const label = screen.getByText("Followers-excluded counting");
    const hint = screen.getByText(/Count only engagement from accounts that do not follow the finalist/);
    expect(label.parentElement?.textContent).toMatch(/Followers-excluded counting\s+Count only/);
    expect(hint.className).toMatch(/ct-switch__hint/);
  });

  it("prefills the confirmed placement points", () => {
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    expect((screen.getByLabelText("Weekly placement points, 1st") as HTMLInputElement).value).toBe("500");
    expect((screen.getByLabelText("Weekly placement points, 3rd") as HTMLInputElement).value).toBe("150");
    expect((screen.getByLabelText("Monthly placement points, 1st") as HTMLInputElement).value).toBe("2000");
    expect((screen.getByLabelText("Monthly placement points, 3rd") as HTMLInputElement).value).toBe("600");
  });

  it("stays blocked when a watch limit is outside 3-120 seconds", () => {
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    fillCreateForm();
    fireEvent.change(screen.getByLabelText(/View-qualifying watch limit, week 2/), { target: { value: "500" } });
    expect((screen.getByRole("button", { name: "Create contest" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("submits the full contest and returns to the console", async () => {
    vi.mocked(createContestCycle).mockResolvedValue(detail());
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    fillCreateForm();
    fireEvent.click(screen.getByLabelText(/Followers-excluded counting/));
    const create = screen.getByRole("button", { name: "Create contest" }) as HTMLButtonElement;
    expect(create.disabled).toBe(false);
    fireEvent.click(create);
    await waitFor(() => expect(createContestCycle).toHaveBeenCalledTimes(1));
    const body = vi.mocked(createContestCycle).mock.calls[0][0];
    expect(body.title).toBe("December Challenge");
    expect(body.minimumTally).toBe(50);
    expect(body.weeks).toHaveLength(3);
    expect(body.weeks[0]).toEqual({ weekNumber: 1, task: "Do trick 1", viewWatchLimitSeconds: 10 });
    expect(body.placementPoints).toEqual({ weekly: [500, 300, 150], monthly: [2000, 1200, 600] });
    expect(body.followersExcludedWeek4).toBe(true);
    await screen.findByTestId("loc");
    expect(screen.getByTestId("loc").textContent).toBe("/contest");
  });

  it("shows the server's error and stays on the form", async () => {
    vi.mocked(createContestCycle).mockRejectedValue(new AdminApiError(409, "A contest already exists for that month."));
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    fillCreateForm();
    fireEvent.click(screen.getByRole("button", { name: "Create contest" }));
    await screen.findByText("A contest already exists for that month.");
    expect(screen.queryByTestId("loc")).toBeNull();
  });
});

// CH-H54 (the late start). The form offers the CURRENT month until 08:00 on day 15 and shows only the weeks that run.
// The date is faked (Date only) so the cutoff is exact; November 2026 is GMT.
describe("ContestFormPage — the late start (CH-H54)", () => {
  const at = (iso: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });
  afterEach(() => vi.useRealTimers());

  const monthSelect = () => screen.getByLabelText("Contest month") as HTMLSelectElement;
  const pick = (month: string) => fireEvent.change(monthSelect(), { target: { value: month } });
  const optionLabels = () => Array.from(monthSelect().options).map((o) => o.textContent);

  it("offers the current month before the cutoff and pre-selects it when it has no contest (CH-H55)", () => {
    at("2026-11-10T12:00:00Z");
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    expect(optionLabels()[0]).toBe("November 2026");
    expect(optionLabels()[1]).toBe("December 2026");
    expect(optionLabels()).toHaveLength(13);
    expect(monthSelect().value).toBe("2026-11");
    expect(screen.getByTestId("late-start-line")).toBeTruthy();
  });

  it("from 08:00 on day 15 the current month is no longer offered (exact to the millisecond)", () => {
    at("2026-11-15T07:59:59.999Z");
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    expect(optionLabels()[0]).toBe("November 2026");
    cleanup();
    vi.useRealTimers();
    at("2026-11-15T08:00:00Z");
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    expect(optionLabels()[0]).toBe("December 2026");
    expect(optionLabels()).toHaveLength(12);
    expect(screen.getByText(/A month can be created until 08:00 on day 15\./)).toBeTruthy();
  });

  it("day 10 (weeks 1 and 2 did not run): the line, only week 3's fields, and the minimum-tally hint", () => {
    at("2026-11-10T12:00:00Z");
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    pick("2026-11");
    expect(screen.getByTestId("late-start-line").textContent).toBe(
      "Weeks 1 to 2 will not run. The first week opens on 15 Nov 2026 at 08:00.",
    );
    expect(screen.queryByLabelText(/Weekly task \(week 1\)/)).toBeNull();
    expect(screen.queryByLabelText(/Weekly task \(week 2\)/)).toBeNull();
    expect(screen.queryByLabelText(/watch limit, week 1/)).toBeNull();
    expect(screen.getByLabelText(/Weekly task \(week 3\)/)).toBeTruthy();
    expect(screen.getByLabelText(/watch limit, week 3/)).toBeTruthy();
    expect(screen.getByTestId("week-1-not-run").textContent).toBe(
      "Week 1Will not run. This contest starts after this week opens, so it has no task or watch limit.",
    );
    expect(screen.getByTestId("tally-hint").textContent).toBe(
      "Fewer weeks run this month, so there will be fewer finalists. A lower minimum tally may suit.",
    );
    // only week 3 is missing from the blocked reason
    const reason = screen.getByText(/Create is blocked until these are set:/).textContent ?? "";
    expect(reason).toMatch(/week 3 task/);
    expect(reason).not.toMatch(/week [12] (task|watch limit)/);
  });

  it("day 3 (week 1 did not run): the line is singular and week 2 opens on day 8", () => {
    at("2026-11-03T12:00:00Z");
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    pick("2026-11");
    expect(screen.getByTestId("late-start-line").textContent).toBe("Week 1 will not run. The first week opens on 8 Nov 2026 at 08:00.");
    expect(screen.queryByLabelText(/Weekly task \(week 1\)/)).toBeNull();
    expect(screen.getByLabelText(/Weekly task \(week 2\)/)).toBeTruthy();
    expect(screen.getByLabelText(/Weekly task \(week 3\)/)).toBeTruthy();
  });

  it("a month that has not started shows all three weeks, no line and no hint", () => {
    at("2026-11-10T12:00:00Z");
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    pick("2026-12");
    expect(screen.queryByTestId("late-start-line")).toBeNull();
    expect(screen.queryByTestId("tally-hint")).toBeNull();
    for (const i of [1, 2, 3]) expect(screen.getByLabelText(new RegExp(`Weekly task [(]week ${i}[)]`))).toBeTruthy();
  });

  it("sends only the weeks that will run", async () => {
    at("2026-11-10T12:00:00Z");
    vi.mocked(createContestCycle).mockResolvedValue(detail());
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    pick("2026-11");
    fireEvent.change(screen.getByPlaceholderText("e.g. November Challenge"), { target: { value: "Late November" } });
    fireEvent.change(screen.getByPlaceholderText("Enter points"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText(/Weekly task \(week 3\)/), { target: { value: "Do trick 3" } });
    fireEvent.change(screen.getByLabelText(/View-qualifying watch limit, week 3/), { target: { value: "15" } });
    const create = screen.getByRole("button", { name: "Create contest" }) as HTMLButtonElement;
    expect(create.disabled).toBe(false);
    fireEvent.click(create);
    await waitFor(() => expect(createContestCycle).toHaveBeenCalledTimes(1));
    const body = vi.mocked(createContestCycle).mock.calls[0][0];
    expect(body.month).toBe("2026-11");
    expect(body.weeks).toEqual([{ weekNumber: 3, task: "Do trick 3", viewWatchLimitSeconds: 15 }]);
  });

  it("edit: a contest created late shows its not-run weeks as 'Did not run', with no fields, and keeps the tally hint", async () => {
    vi.mocked(getContestCycle).mockResolvedValue(
      detail({
        notRunWeeks: [1, 2],
        editable: allOpen,
        rounds: [
          round(1, { notRun: true, status: "not_run", task: null, viewWatchLimitSeconds: null }),
          round(2, { notRun: true, status: "not_run", task: null, viewWatchLimitSeconds: null }),
          round(3),
          round(4),
        ],
      }),
    );
    renderAt(<ContestFormPage mode="edit" />, "/contest/cycles/:id/edit", "/contest/cycles/c1/edit");
    await screen.findByDisplayValue("November Challenge");
    expect(screen.getByTestId("week-1-not-run").textContent).toMatch(/Did not run\. This contest was created after the week opened/);
    expect(screen.getByTestId("week-2-not-run")).toBeTruthy();
    expect(screen.queryByLabelText(/Weekly task \(week 1\)/)).toBeNull();
    expect(screen.getByLabelText(/Weekly task \(week 3\)/)).toBeTruthy();
    expect(screen.getByTestId("tally-hint")).toBeTruthy();
    expect(screen.queryByTestId("late-start-line")).toBeNull();
  });
});

// CH-H55: the default month and the server's clock on the Create form.
describe("ContestFormPage — default month and server clock (CH-H55)", () => {
  const at = (iso: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });
  afterEach(() => vi.useRealTimers());
  const monthSelect = () => screen.getByLabelText("Contest month") as HTMLSelectElement;
  const cycleItem = (monthKey: string) =>
    ({ cycle: { monthKey } }) as unknown as Awaited<ReturnType<typeof listContestCycles>>["items"][number];
  const list = (serverNowIso: string | undefined, months: string[]) =>
    ({ items: months.map(cycleItem), serverNowIso }) as Awaited<ReturnType<typeof listContestCycles>>;

  it("day 3 with no contest for the month: the current month is the default", async () => {
    at("2026-11-03T12:00:00Z");
    vi.mocked(listContestCycles).mockResolvedValue(list("2026-11-03T12:00:00Z", ["2026-10"]));
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    await waitFor(() => expect(listContestCycles).toHaveBeenCalled());
    await waitFor(() => expect(monthSelect().value).toBe("2026-11"));
  });

  it("day 3 with a contest for the month: that month is not offered and the next month is the default", async () => {
    at("2026-11-03T12:00:00Z");
    vi.mocked(listContestCycles).mockResolvedValue(list("2026-11-03T12:00:00Z", ["2026-11"]));
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    await waitFor(() => expect(monthSelect().value).toBe("2026-12"));
    expect(Array.from(monthSelect().options).map((o) => o.value)).not.toContain("2026-11");
  });

  it("after the cutoff (08:00 on day 15): the next month is the default", async () => {
    at("2026-11-15T08:00:00Z");
    vi.mocked(listContestCycles).mockResolvedValue(list("2026-11-15T08:00:00Z", []));
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    await waitFor(() => expect(listContestCycles).toHaveBeenCalled());
    await waitFor(() => expect(monthSelect().value).toBe("2026-12"));
  });

  it("uses the server's clock: a computer 2 days wrong still gets the server's windows", async () => {
    // This computer says 17 Nov (past the cutoff); the server says 10 Nov (weeks 1 and 2 did not run).
    at("2026-11-17T12:00:00Z");
    vi.mocked(listContestCycles).mockResolvedValue(list("2026-11-10T12:00:00Z", []));
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    await waitFor(() => expect(monthSelect().value).toBe("2026-11"));
    expect(screen.getByTestId("late-start-line").textContent).toBe(
      "Weeks 1 to 2 will not run. The first week opens on 15 Nov 2026 at 08:00.",
    );
  });

  it("falls back to the local clock, silently, when the read fails or has no server time", async () => {
    at("2026-11-10T12:00:00Z");
    vi.mocked(listContestCycles).mockRejectedValue(new AdminApiError(500, "boom"));
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    await waitFor(() => expect(listContestCycles).toHaveBeenCalled());
    expect(monthSelect().value).toBe("2026-11");
    expect(screen.queryByRole("alert")).toBeNull();
    cleanup();
    vi.mocked(listContestCycles).mockResolvedValue(list(undefined, []));
    renderAt(<ContestFormPage mode="create" />, "/contest/cycles/new", "/contest/cycles/new");
    await waitFor(() => expect(monthSelect().value).toBe("2026-11"));
    expect(screen.getByTestId("late-start-line").textContent).toMatch(/^Weeks 1 to 2 will not run/);
  });
});

// ---- Edit --------------------------------------------------------------

describe("ContestFormPage — edit and locking", () => {
  it("before launch everything but the month is editable", async () => {
    vi.mocked(getContestCycle).mockResolvedValue(detail());
    renderAt(<ContestFormPage mode="edit" />, "/contest/cycles/:id/edit", "/contest/cycles/c1/edit");
    await screen.findByDisplayValue("November Challenge");
    expect((screen.getByPlaceholderText("Enter points") as HTMLInputElement).disabled).toBe(false);
    expect((screen.getByLabelText("Contest month") as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByTestId("ct-locked-note")).toBeNull();
  });

  it("after launch the locked fields are disabled and the note says so", async () => {
    vi.mocked(getContestCycle).mockResolvedValue(detail({ editable: allLocked }));
    renderAt(<ContestFormPage mode="edit" />, "/contest/cycles/:id/edit", "/contest/cycles/c1/edit");
    await screen.findByDisplayValue("November Challenge");
    expect(screen.getByTestId("ct-locked-note")).toBeTruthy();
    expect((screen.getByPlaceholderText("Enter points") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText("Weekly placement points, 1st") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText("Weekly task (week 1)") as HTMLTextAreaElement).disabled).toBe(true);
    expect((screen.getByLabelText("Weekly task (week 2)") as HTMLTextAreaElement).disabled).toBe(false);
  });

  it("sends only the fields that changed", async () => {
    vi.mocked(getContestCycle).mockResolvedValue(detail({ editable: allLocked }));
    vi.mocked(updateContestCycle).mockResolvedValue(detail({ editable: allLocked }));
    renderAt(<ContestFormPage mode="edit" />, "/contest/cycles/:id/edit", "/contest/cycles/c1/edit");
    await screen.findByDisplayValue("November Challenge");
    fireEvent.change(screen.getByLabelText("Weekly task (week 2)"), { target: { value: "A new week 2 task" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(updateContestCycle).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateContestCycle).mock.calls[0]).toEqual([
      "c1",
      { weeks: [{ weekNumber: 2, task: "A new week 2 task" }] },
    ]);
    await screen.findByText("Saved.");
  });

  it("surfaces a 409 contest_field_locked from the server without changing the form", async () => {
    vi.mocked(getContestCycle).mockResolvedValue(detail());
    vi.mocked(updateContestCycle).mockRejectedValue(new AdminApiError(409, "That field is locked now."));
    renderAt(<ContestFormPage mode="edit" />, "/contest/cycles/:id/edit", "/contest/cycles/c1/edit");
    await screen.findByDisplayValue("November Challenge");
    fireEvent.change(screen.getByPlaceholderText("Enter points"), { target: { value: "99" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await screen.findByText("That field is locked now.");
    expect((screen.getByPlaceholderText("Enter points") as HTMLInputElement).value).toBe("99");
  });

  it("a load that failed offers Try again, and Try again opens the form", async () => {
    vi.mocked(getContestCycle).mockRejectedValueOnce(new AdminApiError(500, "Server error")).mockResolvedValue(detail());
    renderAt(<ContestFormPage mode="edit" />, "/contest/cycles/:id/edit", "/contest/cycles/c1/edit");
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Save changes" })).not.toBeNull();
    expect(screen.queryByText("Server error")).toBeNull();
  });

  it("a 404 load shows an error, not a form", async () => {
    vi.mocked(getContestCycle).mockRejectedValue(new AdminApiError(404, "Contest not found"));
    renderAt(<ContestFormPage mode="edit" />, "/contest/cycles/:id/edit", "/contest/cycles/zzz/edit");
    await screen.findByText("Contest not found");
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
  });
});

// ---- History, detail, impressions -----------------------------------------

describe("ContestHistoryPage", () => {
  it("lists contests newest first with entries per week and the outcome", async () => {
    vi.mocked(listContestCycles).mockResolvedValue({
      items: [
        {
          cycle: detail().cycle,
          settings: detail().settings,
          phase: "crowned",
          calendarState: { kind: "completed", endedAt: "2026-12-01T00:00:00.000Z" },
          rounds: [round(1, { entryCount: 12 }), round(2, { entryCount: 8 }), round(3, { entryCount: 5 }), round(4, { entryCount: 3 })],
          weeklyWinners: [],
          monthlyStandings: [{ position: 1, userId: "u1", publicName: "Ada B." }],
          finalOutcome: "winners",
        },
      ],
    });
    renderAt(<ContestHistoryPage />, "/contest/history", "/contest/history");
    await screen.findByText("November Challenge");
    expect(screen.getByText("12 · 8 · 5 · 3")).toBeTruthy();
    expect(screen.getByText("Won by Ada B.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "View ›" }).getAttribute("href")).toBe("/contest/cycles/c1");
  });

  it("a week that did not run reads 'Did not run' in its place, not 0 (CH-H54)", async () => {
    vi.mocked(listContestCycles).mockResolvedValue({
      items: [
        {
          cycle: detail().cycle,
          settings: detail().settings,
          phase: "weeks_1_3",
          calendarState: { kind: "between_weeks", afterWeek: 3, nextWeek: 4, nextOpensAt: "2026-11-22T08:00:00.000Z", result: "winners" },
          rounds: [
            round(1, { notRun: true, status: "not_run" }),
            round(2, { notRun: true, status: "not_run" }),
            round(3, { entryCount: 5 }),
            round(4, { entryCount: 0 }),
          ],
          weeklyWinners: [],
          monthlyStandings: [],
          finalOutcome: "pending",
        },
      ],
    });
    renderAt(<ContestHistoryPage />, "/contest/history", "/contest/history");
    await screen.findByText("November Challenge");
    expect(screen.getByText("Did not run · Did not run · 5 · 0")).toBeTruthy();
  });

  it("empty and error states", async () => {
    vi.mocked(listContestCycles).mockResolvedValueOnce({ items: [] });
    renderAt(<ContestHistoryPage />, "/contest/history", "/contest/history");
    await screen.findByText("No contests yet");
    cleanup();
    vi.mocked(listContestCycles).mockRejectedValueOnce(new Error("history down"));
    renderAt(<ContestHistoryPage />, "/contest/history", "/contest/history");
    await screen.findByText(/history down/);
  });
});

describe("ContestCycleDetailPage", () => {
  it("shows a past cycle read-only", async () => {
    vi.mocked(getContestCycle).mockResolvedValue(detail());
    renderAt(<ContestCycleDetailPage />, "/contest/cycles/:id", "/contest/cycles/c1");
    await screen.findAllByRole("heading", { name: "November Challenge" });
    expect(screen.queryByRole("button", { name: /judge|crown/i })).toBeNull();
  });

  it("a 404 renders an honest not-found state", async () => {
    vi.mocked(getContestCycle).mockRejectedValue(new AdminApiError(404, "nope"));
    renderAt(<ContestCycleDetailPage />, "/contest/cycles/:id", "/contest/cycles/zzz");
    await screen.findByText("Contest not found");
  });
});

// ---- Finalist impressions (B-092 / B-095) ---------------------------------

function expo(over: Partial<AdminExposureResponse> = {}): AdminExposureResponse {
  const names = ["Ada B.", "Ben C.", "Cid D.", "Ken O.", "Bola A.", "Tolu M.", "Femi S.", "Zara K.", "Nia P."];
  const counts = [1262, 1198, 1305, 1241, 1176, 1339, 1290, 1122, 1087];
  const entries: AdminExposureEntry[] = names.map((n, i) => ({
    entryId: `e${i}`,
    finalist: { userId: `u${i}`, publicName: n },
    inRotation: true,
    impressions: counts[i],
    status: n === "Nia P." ? "below" : "within",
    deviationPercent: n === "Nia P." ? -11.2 : 3.1,
  }));
  return {
    cycleId: "c1",
    title: "November Challenge",
    monthKey: "2026-11",
    settings: { tolerancePercent: 10, viewerDailyCap: 3 },
    live: true,
    revealed: true,
    source: "live",
    finalistCount: 9,
    mean: 1224.44,
    lowerBound: 1102,
    upperBound: 1346.89,
    min: 1087,
    max: 1339,
    outsideTolerance: 1,
    entries,
    ...over,
  };
}

const NO_CONTEST: AdminCurrentContest = {
  cycle: null,
  settings: null,
  editable: null,
  phase: null,
  calendarState: null,
  rounds: [],
  weeklyWinners: [],
  finalists: [],
  forfeitedWeeks: [],
  finalRanking: null,
  monthlyStandings: [],
  finalOutcome: null,
};

function renderImpressions() {
  return renderAt(<ContestImpressionsPage />, "/contest/impressions", "/contest/impressions");
}

describe("ContestImpressionsPage", () => {
  it("live: shows the mean, the tolerance band, the flag count and a row per finalist with the outside one flagged", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(current());
    vi.mocked(getContestExposure).mockResolvedValue(expo());
    renderImpressions();

    await screen.findByTestId("ct-impressions-table");
    expect(getContestExposure).toHaveBeenCalledWith("c1");
    expect(screen.getByTestId("ct-imp-mean").textContent).toBe("1,224.44");
    expect(screen.getByTestId("ct-imp-band").textContent).toBe("1,102 to 1,346.89");
    expect(screen.getByTestId("ct-imp-outside").textContent).toBe("1");
    expect(screen.getByText("Live from reveal")).toBeTruthy();
    const rows = screen.getAllByTestId("ct-impressions-row");
    expect(rows).toHaveLength(9);
    expect(rows[0].textContent).toContain("Ada B.");
    expect(rows[0].textContent).toContain("1,262");
    expect(rows[0].textContent).toContain("+3.1%");
    expect(rows[0].textContent).toContain("Within tolerance");
    const nia = rows[8];
    expect(nia.textContent).toContain("Nia P.");
    expect(nia.textContent).toContain("−11.2%");
    expect(nia.textContent).toContain("Outside tolerance");
    expect(nia.querySelector(".ct-bar__fill--outside")).not.toBeNull();
    expect(rows[0].querySelector(".ct-bar__fill--outside")).toBeNull();
  });

  it("is aggregates only: no viewer, event or timestamp appears anywhere on the page", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(current());
    vi.mocked(getContestExposure).mockResolvedValue(expo());
    const { container } = renderImpressions();
    await screen.findByTestId("ct-impressions-table");
    expect(screen.getByTestId("ct-impressions-method").textContent).toMatch(/no per-viewer data is shown/);
    expect(container.textContent).not.toMatch(/viewerId|eventId|dayKey|occurredAt/);
  });

  it("states how an impression is counted, and says when the figures are the final totals", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(current());
    vi.mocked(getContestExposure).mockResolvedValue(expo({ live: false, source: "final_totals" }));
    renderImpressions();
    await screen.findByTestId("ct-impressions-table");
    expect(screen.getByText("Final totals")).toBeTruthy();
    const method = screen.getByTestId("ct-impressions-method").textContent ?? "";
    expect(method).toMatch(/at least half of it is in view for at least one second/);
    expect(method).toMatch(/final totals/);
  });

  it("fewer than nine finalists: lists exactly who is in the final", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(current());
    const base = expo();
    vi.mocked(getContestExposure).mockResolvedValue(
      expo({ finalistCount: 6, entries: base.entries.slice(0, 6), outsideTolerance: 0 }),
    );
    renderImpressions();
    await screen.findByTestId("ct-impressions-table");
    expect(screen.getAllByTestId("ct-impressions-row")).toHaveLength(6);
    expect(screen.getByTestId("ct-imp-outside").textContent).toBe("0");
  });

  it("a finalist whose account is no longer eligible is listed as not in rotation", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(current());
    const entries = [...expo().entries];
    entries[0] = { ...entries[0], inRotation: false, status: null, deviationPercent: null };
    vi.mocked(getContestExposure).mockResolvedValue(expo({ entries }));
    renderImpressions();
    await screen.findByTestId("ct-impressions-table");
    const first = screen.getAllByTestId("ct-impressions-row")[0];
    expect(first.textContent).toContain("Not in rotation");
  });

  it("before the reveal: shows the finalists with nothing to compare and says why", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(
      current({
        calendarState: { kind: "final_upload", opensAt: "2026-11-22T08:00:00.000Z", revealsAt: "2026-11-25T00:00:00.000Z" },
      }),
    );
    vi.mocked(getContestExposure).mockResolvedValue(
      expo({
        live: false,
        revealed: false,
        mean: 0,
        lowerBound: 0,
        upperBound: 0,
        min: 0,
        max: 0,
        outsideTolerance: 0,
        entries: expo().entries.map((e) => ({ ...e, impressions: 0, status: "within", deviationPercent: null })),
      }),
    );
    renderImpressions();
    const note = await screen.findByTestId("ct-impressions-before-reveal");
    expect(note.textContent).toMatch(/hidden until the reveal at 25 Nov, 00:00/);
    expect(note.textContent).toMatch(/nothing to compare yet/);
    expect(screen.getByTestId("ct-imp-mean").textContent).toBe("—");
    expect(screen.getByTestId("ct-imp-band").textContent).toBe("—");
    expect(screen.getAllByText("No impressions yet")).toHaveLength(9);
    expect(screen.queryByTestId("ct-impressions-method")).toBeNull();
  });

  it("no finalists: says there is no final, and shows no table or settings", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(current());
    vi.mocked(getContestExposure).mockResolvedValue(
      expo({ finalistCount: 0, entries: [], live: false, revealed: false }),
    );
    renderImpressions();
    await screen.findByTestId("ct-impressions-none");
    expect(screen.getByText("No finalists this month")).toBeTruthy();
    expect(screen.queryByTestId("ct-impressions-table")).toBeNull();
    expect(screen.queryByTestId("ct-impressions-settings")).toBeNull();
  });

  it("settings stay editable (via the Edit screen) until week 4 starts", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(current());
    vi.mocked(getContestExposure).mockResolvedValue(expo());
    renderImpressions();
    await screen.findByTestId("ct-impressions-settings");
    expect(screen.getByText("10% of the mean")).toBeTruthy();
    expect(screen.getByText("3 times per day")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Edit settings" }).getAttribute("href")).toBe("/contest/cycles/c1/edit");
    expect(screen.queryByTestId("ct-impressions-locked")).toBeNull();
  });

  it("settings are read-only with a lock note once week 4 has started", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(
      current({ editable: { ...allOpen, exposureTolerancePercent: false, exposureViewerDailyCap: false } }),
    );
    vi.mocked(getContestExposure).mockResolvedValue(expo());
    renderImpressions();
    const locked = await screen.findByTestId("ct-impressions-locked");
    expect(locked.textContent).toMatch(/cannot be changed once week 4 starts/);
    expect(screen.getByText("Distribution settings · locked")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Edit settings" })).toBeNull();
  });

  it("no contest at all: says so and never calls the exposure endpoint", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(NO_CONTEST);
    renderImpressions();
    await screen.findByText("No contest yet");
    expect(getContestExposure).not.toHaveBeenCalled();
  });

  it("a failed load shows the error with Try again, and retrying reloads", async () => {
    vi.mocked(getCurrentContest).mockResolvedValue(current());
    vi.mocked(getContestExposure).mockRejectedValueOnce(new AdminApiError(500, "The server fell over"));
    vi.mocked(getContestExposure).mockResolvedValueOnce(expo());
    renderImpressions();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("The server fell over");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByTestId("ct-impressions-table");
  });
});
