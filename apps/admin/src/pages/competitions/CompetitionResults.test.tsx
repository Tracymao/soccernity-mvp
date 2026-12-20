// R118b: the manage page from Closed onwards -- custom score entry, the results preview, Publish,
// Cancel with results, and what a moderator sees.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import CompetitionManagePage from "./CompetitionManagePage";
import * as api from "../../api/competitions";
import type { CompetitionDetail, CompetitionResultItem, CompetitionResults } from "../../api/competitions";
import { AdminApiError } from "../../api/adminClient";
import { useAdminAuth } from "../../auth/AdminAuthContext";
import { competition } from "./testData";

vi.mock("../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../api/competitions", async (original) => ({
  ...(await original<typeof import("../../api/competitions")>()),
  getCompetition: vi.fn(),
  getCompetitionResults: vi.fn(),
  setCompetitionScores: vi.fn(),
  markCompetitionReady: vi.fn(),
  publishCompetition: vi.fn(),
  transitionCompetition: vi.fn(),
}));

const as = (role: string) =>
  vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);

const entry = (n: number, over: Partial<CompetitionResultItem> = {}): CompetitionResultItem => ({
  entryId: `e${n}`,
  userId: `u${n}`,
  publicName: `Player ${n}`,
  club: { id: "k1", name: "Arsenal" },
  rank: null,
  overallRank: null,
  score: null,
  accuracy: null,
  votes: null,
  medal: null,
  submittedAt: "2027-06-10T10:00:00.000Z",
  placementPoints: null,
  ...over,
});
const placed = (n: number, points: number) => entry(n, { rank: n, score: 10 - n, accuracy: 60, placementPoints: points });
const THREE = [placed(1, 500), placed(2, 300), placed(3, 150), entry(4, { rank: 4, score: 1, accuracy: 10 })];

const page = (items: CompetitionResultItem[], over: Partial<CompetitionResults> = {}): CompetitionResults => ({
  competitionId: "c1",
  status: "scored",
  mechanism: "accuracy",
  metric: "accuracy",
  items,
  nextCursor: null,
  ...over,
});

const custom: Partial<CompetitionDetail> = { status: "closed", mechanism: "custom", customScoringText: "Judged by us." };

async function open(over: Partial<CompetitionDetail>) {
  vi.mocked(api.getCompetition).mockResolvedValue(competition(over));
  render(
    <MemoryRouter initialEntries={["/competitions/c1"]}>
      <Routes>
        <Route path="/competitions/:id" element={<CompetitionManagePage />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole("region", { name: "Summary" });
}

const button = (name: string) => screen.queryByRole("button", { name });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const inDialog = () => within(screen.getByRole("dialog"));
const score = (name: string) => screen.getByLabelText(`Score for ${name}`) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(score(name), { target: { value } });
const disabled = (name: string) => (screen.getByRole("button", { name }) as HTMLButtonElement).disabled;
const rows = () => within(screen.getByRole("table", { name: "Results" })).getAllByRole("row").slice(1);
const buttonTexts = () => screen.getAllByRole("button").map((b) => b.textContent);

beforeEach(() => as("editor"));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Closed, automatic mechanism", () => {
  it("accuracy: waits for scores, with the entry count and nothing to load", async () => {
    await open({ status: "closed", entryCount: 7 });
    expect(screen.getByRole("heading", { name: "Waiting for scores" })).not.toBeNull();
    expect(screen.getByText("Entries: 7. There is nothing to do here.")).not.toBeNull();
    expect(api.getCompetitionResults).not.toHaveBeenCalled();
    expect(button("Publish results")).toBeNull();
  });

  it("community vote: says until when voting is open, in London time", async () => {
    await open({
      status: "closed",
      type: "commentary",
      mechanism: "community_vote",
      votingClosesAt: "2027-06-23T17:00:00.000Z",
    });
    expect(screen.getByRole("heading", { name: "Voting is open until 23 Jun 2027, 18:00" })).not.toBeNull();
  });
});

describe("custom score entry", () => {
  it("reads every page, counts, and enables Mark ready only when all are saved", async () => {
    vi.mocked(api.getCompetitionResults)
      .mockResolvedValueOnce(page([entry(1, { score: 4 })], { nextCursor: "1" }))
      .mockResolvedValueOnce(page([entry(2)]));
    vi.mocked(api.setCompetitionScores).mockResolvedValue({ competitionId: "c1", changed: 1 });
    vi.mocked(api.markCompetitionReady).mockResolvedValue(competition({ ...custom, status: "scored" }));
    await open(custom);

    expect(await screen.findByText("1 of 2 scored")).not.toBeNull();
    expect(api.getCompetitionResults).toHaveBeenNthCalledWith(2, "c1", { cursor: "1" });
    expect(disabled("Mark results ready")).toBe(true);
    expect(disabled("Save scores")).toBe(true);

    type("Player 2", "1000001");
    expect(screen.getByText("Whole number, 0 to 1,000,000.")).not.toBeNull();
    expect(disabled("Save scores")).toBe(true);
    type("Player 1", "");
    expect(screen.getByText("A score cannot be cleared.")).not.toBeNull();
    type("Player 1", "4");

    type("Player 2", "0");
    expect(disabled("Mark results ready")).toBe(true);
    press("Save scores");
    expect(await screen.findByText("Batch 1 (1 scores): Saved")).not.toBeNull();
    expect(api.setCompetitionScores).toHaveBeenCalledWith("c1", [{ entryId: "e2", score: 0 }]);
    expect(screen.getByText("2 of 2 scored")).not.toBeNull();
    expect(disabled("Mark results ready")).toBe(false);

    press("Mark results ready");
    expect(inDialog().getByRole("heading", { name: "Mark results ready?" })).not.toBeNull();
    expect(api.markCompetitionReady).not.toHaveBeenCalled();
    vi.mocked(api.getCompetitionResults).mockResolvedValue(page([placed(1, 500)], { metric: null }));
    fireEvent.click(inDialog().getByRole("button", { name: "Mark results ready" }));
    expect(await screen.findByRole("table", { name: "Results" })).not.toBeNull();
    expect(api.markCompetitionReady).toHaveBeenCalledWith("c1");
    expect(screen.queryByLabelText(/^Score for/)).toBeNull();
    // Custom has no metric column.
    expect(screen.queryByRole("columnheader", { name: /Accuracy|Votes/ })).toBeNull();
  });

  it("saves in batches of 200 and keeps what a failed batch held", async () => {
    const entries = Array.from({ length: 201 }, (_, i) => entry(i + 1));
    vi.mocked(api.getCompetitionResults).mockResolvedValue(page(entries));
    vi.mocked(api.setCompetitionScores)
      .mockResolvedValueOnce({ competitionId: "c1", changed: 200 })
      .mockRejectedValueOnce(new AdminApiError(400, "One of those entries is not in this competition"));
    await open(custom);
    await screen.findByText("0 of 201 scored");

    // 50 rows to a page; the typed values survive paging.
    for (let p = 0; p < 5; p += 1) {
      for (const input of screen.getAllByLabelText(/^Score for/)) fireEvent.change(input, { target: { value: "5" } });
      if (p < 4) press("Next");
    }
    expect(screen.getByText("Page 5 of 5")).not.toBeNull();
    expect(screen.getByText("201 unsaved")).not.toBeNull();
    const save = screen.getByRole("button", { name: "Save scores" });
    fireEvent.click(save);
    fireEvent.click(save);

    expect(await screen.findByText(/Batch 2 \(1 scores\) not saved: One of those entries/)).not.toBeNull();
    expect(screen.getByText("Batch 1 (200 scores): Saved")).not.toBeNull();
    expect(vi.mocked(api.setCompetitionScores).mock.calls.map((c) => c[1].length)).toEqual([200, 1]);
    expect(screen.getByText("200 of 201 scored")).not.toBeNull();
    expect(screen.getByText("1 unsaved")).not.toBeNull();
    expect(score("Player 201").value).toBe("5");
    expect(disabled("Mark results ready")).toBe(true);
  }, 60_000);

  it("moderator reads the scores with no input, Save, Mark ready or Cancel", async () => {
    as("moderator");
    vi.mocked(api.getCompetitionResults).mockResolvedValue(page([entry(1, { score: 9 }), entry(2)]));
    await open(custom);
    expect(await screen.findByText("1 of 2 scored")).not.toBeNull();
    expect(screen.getByText("Not scored")).not.toBeNull();
    expect(screen.queryByLabelText(/^Score for/)).toBeNull();
    expect(buttonTexts()).toEqual(["Refresh"]);
  });

  it("shows an error with Try again, then a skeleton, then No entries", async () => {
    vi.mocked(api.getCompetitionResults)
      .mockRejectedValueOnce(new AdminApiError(500, "Something broke"))
      .mockResolvedValue(page([]));
    await open(custom);
    expect((await screen.findByRole("alert")).textContent).toContain("Something broke");
    expect(button("Mark results ready")).toBeNull();
    press("Try again");
    expect(screen.getByRole("status", { name: "Loading entries" })).not.toBeNull();
    expect(await screen.findByText("No entries")).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("results preview", () => {
  it.each(["scored", "judged"] as const)("%s: highlights the three places and their points", async (status) => {
    vi.mocked(api.getCompetitionResults).mockResolvedValue(page(THREE));
    await open({ status });
    await screen.findByRole("table", { name: "Results" });
    expect(rows().map((r) => r.classList.contains("cp-results__placed"))).toEqual([true, true, true, false]);
    for (const points of ["+500", "+300", "+150"]) expect(screen.getByText(points)).not.toBeNull();
    expect(screen.getByText(/works the places out again from the frozen scores/)).not.toBeNull();
    expect(screen.queryByText(/places can be filled/)).toBeNull();
    expect(buttonTexts()).toEqual(["Publish results", "Cancel competition", "Refresh"]);
    press("Refresh");
    await waitFor(() => expect(api.getCompetitionResults).toHaveBeenCalledTimes(2));
  });

  it("says when fewer than three can place", async () => {
    vi.mocked(api.getCompetitionResults).mockResolvedValue(page([placed(1, 500), entry(2)]));
    await open({ status: "scored" });
    expect(await screen.findByText("Only 1 of 3 places can be filled.")).not.toBeNull();
    expect(within(rows()[1]).getByText("No")).not.toBeNull();
  });

  it("says when nobody can place, and the confirm promises no points", async () => {
    vi.mocked(api.getCompetitionResults).mockResolvedValue(page([entry(1)]));
    await open({ status: "judged" });
    expect(await screen.findByText("Nobody can place. Publishing pays no points.")).not.toBeNull();
    press("Publish results");
    expect(inDialog().getByText(/Nobody can place, so no points are added/)).not.toBeNull();
    expect(inDialog().queryByRole("list")).toBeNull();
  });

  it("moderator sees the preview with no Publish or Cancel", async () => {
    as("moderator");
    vi.mocked(api.getCompetitionResults).mockResolvedValue(page(THREE));
    await open({ status: "scored" });
    await screen.findByRole("table", { name: "Results" });
    expect(buttonTexts()).toEqual(["Refresh"]);
  });
});

describe("publish and cancel", () => {
  beforeEach(() => {
    vi.mocked(api.getCompetitionResults).mockResolvedValue(page(THREE));
  });

  async function openPublish() {
    await open({ status: "scored" });
    await screen.findByRole("table", { name: "Results" });
    press("Publish results");
  }

  it("names the competition and winners, publishes once on a double click, then is read-only", async () => {
    vi.mocked(api.publishCompetition).mockResolvedValue(
      competition({ status: "published", publishedAt: "2027-07-01T09:00:00.000Z" }),
    );
    await openPublish();
    expect(inDialog().getByText("Matchday Predictions")).not.toBeNull();
    expect(inDialog().getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Player 1 +500",
      "Player 2 +300",
      "Player 3 +150",
    ]);
    expect(inDialog().getByText(/adds these points to their accounts and sends notifications.*cannot be undone/)).not.toBeNull();
    const confirm = inDialog().getByRole("button", { name: "Publish results" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(await screen.findByText("Published 1 Jul 2027, 10:00.")).not.toBeNull();
    expect(api.publishCompetition).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("columnheader", { name: "Points paid" })).not.toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Eligible to place" })).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows the API's message and leaves the page as it was when publish fails", async () => {
    vi.mocked(api.publishCompetition).mockRejectedValue(new AdminApiError(409, "A closed competition cannot be published"));
    await openPublish();
    fireEvent.click(inDialog().getByRole("button", { name: "Publish results" }));
    expect((await screen.findByRole("alert")).textContent).toContain("A closed competition cannot be published");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button("Publish results")).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Results preview" })).not.toBeNull();
  });

  it.each(["scored", "judged"] as const)("Cancel on %s says nothing is paid", async (status) => {
    vi.mocked(api.transitionCompetition).mockResolvedValue(
      competition({ status: "cancelled", cancelledAt: "2027-07-01T09:00:00.000Z" }),
    );
    await open({ status });
    press("Cancel competition");
    expect(inDialog().getByText(/Nothing is paid and players are not notified of points\./)).not.toBeNull();
    fireEvent.click(inDialog().getByRole("button", { name: "Cancel competition" }));
    expect(await screen.findByText("Competition cancelled.")).not.toBeNull();
    expect(api.transitionCompetition).toHaveBeenCalledWith("c1", "cancel");
    expect(screen.getByText("Cancelled: 1 Jul 2027, 10:00")).not.toBeNull();
    expect(screen.queryByRole("table", { name: "Results" })).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("Cancel before results keeps the old wording", async () => {
    await open({ status: "closed" });
    press("Cancel competition");
    expect(inDialog().queryByText(/Nothing is paid/)).toBeNull();
  });
});
