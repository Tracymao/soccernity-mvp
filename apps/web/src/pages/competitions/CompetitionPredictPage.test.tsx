import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import CompetitionPredictPage from "./CompetitionPredictPage";
import { PICK_DEBOUNCE_MS } from "./usePredictionAutosave";
import type { CompetitionDetail, CompetitionFixture } from "../../api/competitions";

vi.mock("../../api/competitions", async () => {
  const actual = await vi.importActual<typeof import("../../api/competitions")>("../../api/competitions");
  return {
    ...actual,
    getCompetition: vi.fn(),
    setPrediction: vi.fn(),
    createCompetitionEntry: vi.fn(),
    listCompetitionEntries: vi.fn(),
  };
});

import {
  CompetitionApiError,
  createCompetitionEntry,
  getCompetition,
  listCompetitionEntries,
  setPrediction,
} from "../../api/competitions";
import { seedSession, clearSession } from "../../test/session";
import { detail, ownEntry } from "./testData";

const KICKOFF = "2026-12-06T15:00:00.000Z";
const fixture = (over: Partial<CompetitionFixture> = {}): CompetitionFixture => ({
  ...detail().fixtures[0],
  ...over,
});
const second = fixture({ matchId: "m2", homeTeamName: "Eastside", awayTeamName: "Westside" });
const voided = fixture({ matchId: "m3", homeTeamName: "Old Town", awayTeamName: "New Town", voided: true, locked: true });

const entry = (over: Parameters<typeof ownEntry>[0] = {}) => ownEntry({ predictions: [], ...over });

let clockNow = Date.parse("2026-12-01T12:00:00.000Z");
const clock = () => clockNow;

/** Lets pending promises and timers up to `ms` run. */
const advance = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

async function show(over: Partial<CompetitionDetail> = {}, path = "/competitions/c1/predict") {
  vi.mocked(getCompetition).mockResolvedValue(detail({ myEntries: [entry()], ...over }));
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/competitions/:id" element={<p>detail page</p>} />
        <Route path="/competitions/:id/predict" element={<CompetitionPredictPage now={clock} />} />
        <Route path="/competitions/:id/entries/:entryId" element={<CompetitionPredictPage now={clock} />} />
      </Routes>
    </MemoryRouter>,
  );
  await advance();
  return view;
}

const row = (name: string) => within(screen.getByRole("listitem", { name }));
const goals = (team: string) => screen.getByRole("spinbutton", { name: `${team} goals` }) as HTMLInputElement;
const up = (team: string) => fireEvent.click(screen.getByRole("button", { name: `Increase ${team} goals` }));
const down = (team: string) => fireEvent.click(screen.getByRole("button", { name: `Decrease ${team} goals` }));
const type = (team: string, value: string) => fireEvent.change(goals(team), { target: { value } });

beforeEach(() => {
  vi.useFakeTimers();
  clockNow = Date.parse("2026-12-01T12:00:00.000Z");
  clearSession();
  seedSession("token");
  vi.mocked(getCompetition).mockReset();
  vi.mocked(setPrediction).mockReset().mockResolvedValue({ submittedAt: "2026-12-01T12:00:01.000Z" });
  vi.mocked(createCompetitionEntry).mockReset();
  vi.mocked(listCompetitionEntries).mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("score steppers", () => {
  it("starts empty, makes 0 on the first press and stays inside 0 to 99", async () => {
    await show();
    expect(goals("Northside").value).toBe("");
    up("Northside");
    expect(goals("Northside").value).toBe("0");
    expect((screen.getByRole("button", { name: "Decrease Northside goals" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(goals("Northside"), { key: "ArrowDown" });
    expect(goals("Northside").value).toBe("0");
    fireEvent.keyDown(goals("Northside"), { key: "End" });
    expect(goals("Northside").value).toBe("99");
    fireEvent.keyDown(goals("Northside"), { key: "ArrowUp" });
    expect(goals("Northside").value).toBe("99");
    expect((screen.getByRole("button", { name: "Increase Northside goals" }) as HTMLButtonElement).disabled).toBe(true);
    down("Northside");
    expect(goals("Northside").value).toBe("98");
    fireEvent.keyDown(goals("Northside"), { key: "Home" });
    expect(goals("Northside").value).toBe("0");
    expect(goals("Northside").getAttribute("aria-valuemax")).toBe("99");
  });

  it("keeps typed text to two digits and no other characters", async () => {
    await show();
    type("Northside", "-1.5e3");
    expect(goals("Northside").value).toBe("53");
    type("Northside", "100");
    expect(goals("Northside").value).toBe("0");
    type("Northside", "ab");
    expect(goals("Northside").value).toBe("");
  });
});

describe("autosave", () => {
  it("waits for both scores, then saves once after the debounce and announces it", async () => {
    await show();
    up("Northside");
    await advance(PICK_DEBOUNCE_MS * 2);
    expect(setPrediction).not.toHaveBeenCalled();
    expect(row("Northside v Southside").getByText("Add both scores to save.")).toBeTruthy();

    up("Southside");
    up("Southside");
    expect(row("Northside v Southside").getByText("Saving…")).toBeTruthy();
    await advance(PICK_DEBOUNCE_MS - 1);
    expect(setPrediction).not.toHaveBeenCalled();
    await advance(1);
    expect(setPrediction).toHaveBeenCalledTimes(1);
    expect(setPrediction).toHaveBeenCalledWith("token", "c1", "e1", "m1", { homeGoals: 0, awayGoals: 1 });
    expect(row("Northside v Southside").getByText("Saved")).toBeTruthy();
    expect(screen.getByTestId("pick-announcement").textContent).toBe("Saved: Northside 0, Southside 1");
    expect(screen.getByText("1 of 1 pick made")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^save/i })).toBeNull();
  });

  it("sends the latest value after the one in flight, never two at once", async () => {
    let finish!: (v: { submittedAt: string }) => void;
    vi.mocked(setPrediction).mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    await show();
    type("Northside", "1");
    type("Southside", "1");
    await advance(PICK_DEBOUNCE_MS);
    type("Southside", "2");
    await advance(PICK_DEBOUNCE_MS);
    expect(setPrediction).toHaveBeenCalledTimes(1);
    await act(async () => finish({ submittedAt: "x" }));
    await advance();
    expect(setPrediction).toHaveBeenCalledTimes(2);
    expect(vi.mocked(setPrediction).mock.calls[1][4]).toEqual({ homeGoals: 1, awayGoals: 2 });
  });

  it("does not send a value the server already holds", async () => {
    await show({ myEntries: [ownEntry()] });
    expect(row("Northside v Southside").getByText("Saved")).toBeTruthy();
    type("Northside", "3");
    type("Northside", "2");
    await advance(PICK_DEBOUNCE_MS * 2);
    expect(setPrediction).not.toHaveBeenCalled();
  });

  it("shows a failure with Try again, and Try again saves", async () => {
    vi.mocked(setPrediction).mockRejectedValueOnce(new CompetitionApiError("x", { status: 500 }));
    await show();
    type("Northside", "2");
    type("Southside", "0");
    await advance(PICK_DEBOUNCE_MS);
    expect(row("Northside v Southside").getByRole("alert").textContent).toContain("Not saved.");
    expect(screen.getByText("0 of 1 pick made")).toBeTruthy();
    fireEvent.click(row("Northside v Southside").getByRole("button", { name: "Try again" }));
    await advance();
    expect(setPrediction).toHaveBeenCalledTimes(2);
    expect(row("Northside v Southside").getByText("Saved")).toBeTruthy();
  });

  it.each([
    [new CompetitionApiError("x", { status: 429 }), "Too many changes at once."],
    [new CompetitionApiError("x", { status: 403, code: "email_verification_required" }), "Verify your email address"],
  ])("says why a save was refused (%#)", async (error, text) => {
    vi.mocked(setPrediction).mockRejectedValueOnce(error);
    await show();
    type("Northside", "2");
    type("Southside", "0");
    await advance(PICK_DEBOUNCE_MS);
    expect(row("Northside v Southside").getByRole("alert").textContent).toContain(text);
  });

  it("sends a waiting change when the page is left", async () => {
    const view = await show();
    type("Northside", "4");
    type("Southside", "4");
    view.unmount();
    await advance();
    expect(setPrediction).toHaveBeenCalledWith("token", "c1", "e1", "m1", { homeGoals: 4, awayGoals: 4 });
  });
});

describe("locks and voided matches", () => {
  it("locks a row when the injected clock reaches kickoff, showing the pick read-only", async () => {
    clockNow = Date.parse(KICKOFF) - 2000;
    await show({ myEntries: [ownEntry()] });
    expect(screen.getAllByRole("spinbutton")).toHaveLength(2);
    clockNow = Date.parse(KICKOFF);
    await advance(1000);
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(screen.queryByRole("button", { name: /Increase/ })).toBeNull();
    expect(row("Northside v Southside").getByText("Locked at kickoff")).toBeTruthy();
    expect(row("Northside v Southside").getByText("2")).toBeTruthy();
    expect(row("Northside v Southside").getByText("1")).toBeTruthy();
  });

  it("locks and rereads when the server refuses a late pick", async () => {
    vi.mocked(setPrediction).mockRejectedValueOnce(
      new CompetitionApiError("x", { status: 409, code: "competition_prediction_locked" }),
    );
    await show();
    vi.mocked(getCompetition).mockResolvedValue(
      detail({ myEntries: [entry()], fixtures: [fixture({ locked: true })] }),
    );
    type("Northside", "2");
    type("Southside", "0");
    await advance(PICK_DEBOUNCE_MS);
    expect(getCompetition).toHaveBeenCalledTimes(2);
    expect(row("Northside v Southside").getByText("Locked")).toBeTruthy();
    expect(row("Northside v Southside").getByText("No pick")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("shows a voided match as Void and leaves it out of the count", async () => {
    await show({ fixtures: [fixture(), second, voided], myEntries: [ownEntry()] });
    expect(row("Old Town v New Town").getByText("Void")).toBeTruthy();
    expect(row("Old Town v New Town").queryByRole("spinbutton")).toBeNull();
    expect(screen.getByText("1 of 2 picks made")).toBeTruthy();
    expect(screen.getByText(/3 points for the exact score, 1 for the right result/)).toBeTruthy();
  });
});

describe("several entries", () => {
  const two = [
    ownEntry({ entryId: "e1", sequence: 1 }),
    ownEntry({ entryId: "e2", sequence: 2, predictions: [{ matchId: "m1", homeGoals: 5, awayGoals: 6 }] }),
  ];

  it("switches between entries", async () => {
    await show({ myEntries: two });
    expect(screen.getByText("Entry 1 of 2")).toBeTruthy();
    expect(goals("Northside").value).toBe("2");
    fireEvent.click(screen.getByRole("link", { name: "Next entry" }));
    await advance();
    expect(screen.getByText("Entry 2 of 2")).toBeTruthy();
    expect(goals("Northside").value).toBe("5");
    expect(screen.queryByRole("link", { name: "Next entry" })).toBeNull();
    expect(screen.getByRole("link", { name: "Previous entry" })).toBeTruthy();
  });

  it("adds another entry until the limit", async () => {
    vi.mocked(createCompetitionEntry).mockResolvedValue({ entryId: "e2" });
    await show({ maxEntriesPerUser: 2, myEntries: [two[0]] });
    expect(screen.queryByRole("navigation", { name: "Your entries" })).toBeNull();
    vi.mocked(getCompetition).mockResolvedValue(
      detail({ maxEntriesPerUser: 2, myEntries: two, canEnter: false, cannotEnterReason: "limit_reached" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Add another entry" }));
    await advance();
    expect(createCompetitionEntry).toHaveBeenCalledWith("token", "c1");
    expect(screen.getByText("Entry 2 of 2")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add another entry" })).toBeNull();
    expect(screen.getByText("You’ve used all your entries.")).toBeTruthy();
  });

  it("starts a first entry, and says why when refused", async () => {
    vi.mocked(createCompetitionEntry).mockRejectedValue(
      new CompetitionApiError("x", { status: 409, code: "competition_entry_limit_reached" }),
    );
    await show({ myEntries: [] });
    expect(screen.queryByRole("spinbutton")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Start your picks" }));
    await advance();
    expect(screen.getByRole("alert").textContent).toBe("You’ve used all your entries.");
  });
});

describe("privacy", () => {
  it("renders only the player's own picks and never asks for anyone else's", async () => {
    // Even if a response carried another player's pick, the screen draws `myEntries` alone.
    const extra = {
      results: { items: [{ entryId: "other", userId: "u2", publicName: "Rival", rank: 1 }] },
      otherEntries: [{ entryId: "other", predictions: [{ matchId: "m1", homeGoals: 77, awayGoals: 88 }] }],
    } as unknown as Partial<CompetitionDetail>;
    await show({ ...extra, myEntries: [ownEntry()] });
    expect([goals("Northside").value, goals("Southside").value]).toEqual(["2", "1"]);
    const html = document.body.innerHTML;
    for (const secret of ["77", "88", "Rival", "other"]) expect(html).not.toContain(`>${secret}<`);
    expect(screen.queryByDisplayValue("77")).toBeNull();
    expect(listCompetitionEntries).not.toHaveBeenCalled();
  });

  it("shows nothing for an entry id that is not the player's own", async () => {
    await show({ myEntries: [ownEntry()] }, "/competitions/c1/entries/someone-else");
    expect(screen.getByText("That entry isn’t available.")).toBeTruthy();
    expect(screen.queryByRole("spinbutton")).toBeNull();
  });
});

describe("states", () => {
  it.each([
    [{ notEligibleBecause: "guardian_consent_pending" as const }, "You can enter once your parent or guardian"],
    [{ cannotEnterReason: "not_open_yet" as const }, "This competition hasn’t opened yet."],
    [{ status: "published" as const }, "Picks are closed for this competition."],
    [{ myEntries: [], canEnter: false, cannotEnterReason: "closed" as const }, "Picks are closed"],
  ])("closed and not eligible (%#)", async (over, text) => {
    await show(over);
    expect(screen.getByText(text, { exact: false })).toBeTruthy();
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(screen.getAllByRole("link", { name: /Back to the competition/ }).length).toBeGreaterThan(0);
  });

  it("shows a skeleton, then an error with Try again", async () => {
    vi.mocked(getCompetition).mockRejectedValueOnce(new CompetitionApiError("x", { status: 500 }));
    vi.mocked(getCompetition).mockResolvedValue(detail({ myEntries: [entry()] }));
    render(
      <MemoryRouter initialEntries={["/competitions/c1/predict"]}>
        <Routes>
          <Route path="/competitions/:id/predict" element={<CompetitionPredictPage now={clock} />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("Loading…")).toBeTruthy();
    await advance();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await advance();
    expect(screen.getAllByRole("spinbutton")).toHaveLength(2);
  });
});
