// The Leaderboard's Competition tab against real-shaped data (R119c), and the proof that the Overall and
// Contest tabs behave as before.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import LeaderboardPage from "../LeaderboardPage";
import type { CompetitionResultRow, LeaderboardCompetition } from "../../api/competitions";

vi.mock("../../api/competitions", async () => {
  const actual = await vi.importActual<typeof import("../../api/competitions")>("../../api/competitions");
  return { ...actual, listLeaderboardCompetitions: vi.fn(), getLeaderboardCompetitionResults: vi.fn() };
});
vi.mock("../../api/leaderboard", async () => {
  const actual = await vi.importActual<typeof import("../../api/leaderboard")>("../../api/leaderboard");
  return { ...actual, getLeaderboard: vi.fn() };
});
vi.mock("../../api/contest", async () => {
  const actual = await vi.importActual<typeof import("../../api/contest")>("../../api/contest");
  return { ...actual, getCurrentContest: vi.fn() };
});
vi.mock("../../api/clubs", async () => {
  const actual = await vi.importActual<typeof import("../../api/clubs")>("../../api/clubs");
  return { ...actual, listClubs: vi.fn() };
});
vi.mock("../../api/users", async () => {
  const actual = await vi.importActual<typeof import("../../api/users")>("../../api/users");
  return { ...actual, getUser: vi.fn() };
});

import { listLeaderboardCompetitions, getLeaderboardCompetitionResults } from "../../api/competitions";
import { getLeaderboard } from "../../api/leaderboard";
import { getCurrentContest } from "../../api/contest";
import { listClubs } from "../../api/clubs";
import { getUser } from "../../api/users";
import { openContest } from "../contest/contestFixtures";
import { seedSession, clearSession } from "../../test/session";

const token = `${btoa("{}")}.${btoa(JSON.stringify({ sub: "me", role: "fan" }))}.sig`;

const competition = (id: string, name: string, over: Partial<LeaderboardCompetition> = {}): LeaderboardCompetition => ({
  id,
  name,
  type: "prediction",
  publishedAt: "2026-11-30T12:00:00.000Z",
  metric: "accuracy",
  ...over,
});

// Newest first, as the API returns them.
const PUBLISHED = [
  competition("com-1", "Best take", { type: "commentary", metric: "votes" }),
  competition("pre-new", "Derby weekend"),
  competition("pre-old", "Opening weekend"),
];

const row = (rank: number, name: string, over: Partial<CompetitionResultRow> = {}): CompetitionResultRow => ({
  entryId: `e-${name}`,
  userId: `u-${name}`,
  publicName: name,
  club: { id: "k1", name: "Ikoyi Rovers FC" },
  rank,
  score: 10 - rank,
  accuracy: 70,
  votes: null,
  ...over,
});

const ROWS: Record<string, CompetitionResultRow[]> = {
  "pre-new": [row(1, "Ada"), row(2, "Ben", { userId: "me", club: null }), row(4, "Cid")],
  "pre-old": [row(1, "Dele")],
  "com-1": [row(1, "Efe", { score: 31, votes: 31, accuracy: null })],
};

const page = (competitionId: string, items = ROWS[competitionId] ?? [], nextCursor: string | null = null) => ({
  competition: PUBLISHED.find((c) => c.id === competitionId) ?? null,
  items,
  nextCursor,
});

beforeEach(() => {
  window.innerWidth = 1280;
  clearSession();
  seedSession(token);
  vi.mocked(listLeaderboardCompetitions).mockReset().mockResolvedValue({ items: PUBLISHED, nextCursor: null });
  vi.mocked(getLeaderboardCompetitionResults)
    .mockReset()
    .mockImplementation(async (_token, query) => page(query.competitionId));
  vi.mocked(getLeaderboard)
    .mockReset()
    .mockResolvedValue({ items: [{ userId: "o1", publicName: "Overall Person", points: 12, rank: 1 }], nextCursor: null });
  vi.mocked(getCurrentContest).mockReset().mockResolvedValue(openContest({ weeklyWinners: [] }));
  vi.mocked(listClubs).mockReset().mockResolvedValue({
    items: [
      { id: "k9", name: "Yaba Athletic", league: null, country: null, logoUrl: null, memberCount: 1, joined: false },
    ],
    nextCursor: null,
  });
  vi.mocked(getUser).mockReset().mockResolvedValue({ representedClub: null } as never);
});
afterEach(cleanup);

async function openTab() {
  render(
    <MemoryRouter initialEntries={["/leaderboard"]}>
      <LeaderboardPage />
    </MemoryRouter>,
  );
  await screen.findByText("Overall Person");
  fireEvent.click(screen.getByRole("tab", { name: "Competition" }));
}

const picker = () => screen.getByRole("combobox", { name: "Competition" }) as HTMLSelectElement;
const typeSelect = () => screen.getByRole("combobox", { name: "Competition type" });
const optionNames = () => within(picker()).getAllByRole("option").map((o) => o.textContent);

function chooseRegion(region: string) {
  fireEvent.click(screen.getByRole("radio", { name: "By region" }));
  fireEvent.change(screen.getByLabelText("Region"), { target: { value: region } });
}

async function pickClub(name: string) {
  fireEvent.focus(screen.getByRole("combobox", { name: "CLUB" }));
  fireEvent.click(await screen.findByRole("option", { name }));
}

describe("Leaderboard Competition tab", () => {
  it("asks for nothing until the tab is opened", async () => {
    render(
      <MemoryRouter initialEntries={["/leaderboard"]}>
        <LeaderboardPage />
      </MemoryRouter>,
    );
    await screen.findByText("Overall Person");
    expect(listLeaderboardCompetitions).not.toHaveBeenCalled();
    expect(getLeaderboardCompetitionResults).not.toHaveBeenCalled();
  });

  it("defaults to the latest published competition of the type, with the generic table", async () => {
    await openTab();
    expect(screen.getByText("Loading the results…")).toBeTruthy();
    expect(await screen.findByText("Ada")).toBeTruthy();

    expect(picker().value).toBe("pre-new");
    expect(optionNames()).toEqual(["Derby weekend", "Opening weekend"]);
    expect(getLeaderboardCompetitionResults).toHaveBeenLastCalledWith(token, {
      competitionId: "pre-new",
      clubId: undefined,
      region: undefined,
    });
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Rank",
      "Player",
      "Club",
      "Accuracy",
      "Score",
    ]);
    expect(screen.getByText("Ada").closest("tr")!.querySelector(".lb-medal--1")).not.toBeNull();
    expect(screen.getByText("Cid").closest("tr")!.querySelector(".lb-medal")).toBeNull();
    expect(screen.getByText("Ben").closest("tr")!.className).toContain("lb-row--you");
    expect(screen.queryByText(/sample data/i)).toBeNull();
  });

  it("lists only what the server lists, so an unlisted competition never appears", async () => {
    // The server leaves out every competition that is not leaderboardVisible; the tab adds none of its own
    // and never asks for results without naming a listed one.
    await openTab();
    await screen.findByText("Ada");
    const listed = PUBLISHED.map((c) => c.id);
    for (const [, query] of vi.mocked(getLeaderboardCompetitionResults).mock.calls) {
      expect(listed).toContain(query.competitionId);
    }
    expect(optionNames()).toEqual(["Derby weekend", "Opening weekend"]);
  });

  it("follows the list's pages", async () => {
    vi.mocked(listLeaderboardCompetitions)
      .mockResolvedValueOnce({ items: PUBLISHED.slice(0, 2), nextCursor: "next" })
      .mockResolvedValueOnce({ items: PUBLISHED.slice(2), nextCursor: null });
    await openTab();
    await screen.findByText("Ada");
    expect(optionNames()).toEqual(["Derby weekend", "Opening weekend"]);
    expect(listLeaderboardCompetitions).toHaveBeenLastCalledWith(token, "next");
  });

  it("resets the picker to the latest when the type changes", async () => {
    await openTab();
    await screen.findByText("Ada");
    fireEvent.change(picker(), { target: { value: "pre-old" } });
    expect(await screen.findByText("Dele")).toBeTruthy();

    fireEvent.change(typeSelect(), { target: { value: "commentary" } });
    expect(await screen.findByText("Efe")).toBeTruthy();
    expect(picker().value).toBe("com-1");
    expect(screen.getByRole("columnheader", { name: "Votes" })).toBeTruthy();

    fireEvent.change(typeSelect(), { target: { value: "prediction" } });
    expect(await screen.findByText("Ada")).toBeTruthy();
    expect(picker().value).toBe("pre-new");
  });

  it("filters by any club, joined or not, without renumbering, and says when the club has no placing", async () => {
    vi.mocked(getLeaderboardCompetitionResults).mockImplementation(async (_token, query) =>
      page(query.competitionId, query.clubId ? [row(4, "Cid")] : undefined),
    );
    await openTab();
    await screen.findByText("Ada");

    await pickClub("Yaba Athletic");
    await waitFor(() => expect(screen.queryByText("Ada")).toBeNull());
    expect(getLeaderboardCompetitionResults).toHaveBeenLastCalledWith(token, {
      competitionId: "pre-new",
      clubId: "k9",
      region: undefined,
    });
    expect(within((await screen.findByText("Cid")).closest("tr")!).getByText("4")).toBeTruthy();

    vi.mocked(getLeaderboardCompetitionResults).mockImplementation(async (_token, query) =>
      page(query.competitionId, []),
    );
    fireEvent.change(picker(), { target: { value: "pre-old" } });
    expect(await screen.findByText("No placings from this club in this competition.")).toBeTruthy();
  });

  it("filters by region, keeps the ranks, pages with the region, and has no TIME PERIOD", async () => {
    vi.mocked(getLeaderboardCompetitionResults).mockImplementation(async (_token, query) => {
      if (!query.region) return page(query.competitionId);
      return query.cursor ? page("pre-new", [row(9, "Gbenga")]) : page("pre-new", [row(4, "Cid")], "4");
    });
    await openTab();
    await screen.findByText("Ada");
    expect(screen.queryByText("TIME PERIOD")).toBeNull();
    expect((screen.getByRole("radio", { name: "By region" }) as HTMLButtonElement).disabled).toBe(false);

    chooseRegion("Africa");
    await waitFor(() => expect(screen.queryByText("Ada")).toBeNull());
    expect(getLeaderboardCompetitionResults).toHaveBeenLastCalledWith(token, {
      competitionId: "pre-new",
      clubId: undefined,
      region: "Africa",
    });
    expect(within((await screen.findByText("Cid")).closest("tr")!).getByText("4")).toBeTruthy();
    // No continent label on competition rows.
    expect(within(screen.getByRole("table")).queryByText("Africa")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(await screen.findByText("Gbenga")).toBeTruthy();
    expect(getLeaderboardCompetitionResults).toHaveBeenLastCalledWith(token, {
      competitionId: "pre-new",
      clubId: undefined,
      region: "Africa",
      cursor: "4",
    });

    fireEvent.click(screen.getByRole("radio", { name: "Global" }));
    expect(await screen.findByText("Ada")).toBeTruthy();
  });

  it("has an empty state for the region, and another for club and region together", async () => {
    vi.mocked(getLeaderboardCompetitionResults).mockImplementation(async (_token, query) =>
      page(query.competitionId, query.region || query.clubId ? [] : undefined),
    );
    await openTab();
    await screen.findByText("Ada");

    chooseRegion("Oceania");
    expect(await screen.findByText("No entries from this region yet.")).toBeTruthy();

    await pickClub("Yaba Athletic");
    expect(await screen.findByText("Nobody matches these filters yet.")).toBeTruthy();
    expect(getLeaderboardCompetitionResults).toHaveBeenLastCalledWith(token, {
      competitionId: "pre-new",
      clubId: "k9",
      region: "Oceania",
    });

    fireEvent.click(screen.getByRole("radio", { name: "Global" }));
    expect(await screen.findByText("No placings from this club in this competition.")).toBeTruthy();
  });

  it("says when a published competition has no placings", async () => {
    vi.mocked(getLeaderboardCompetitionResults).mockImplementation(async (_token, query) =>
      page(query.competitionId, []),
    );
    await openTab();
    expect(await screen.findByText("No placings in this competition.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("says when nothing of the type is published", async () => {
    vi.mocked(listLeaderboardCompetitions).mockResolvedValue({ items: [], nextCursor: null });
    await openTab();
    expect(await screen.findByText("No published Prediction competitions yet.")).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "Competition" })).toBeNull();
    expect(getLeaderboardCompetitionResults).not.toHaveBeenCalled();
  });

  it("offers Try again when the list fails, and when the rows fail", async () => {
    vi.mocked(listLeaderboardCompetitions).mockRejectedValueOnce(new Error("down"));
    vi.mocked(getLeaderboardCompetitionResults).mockRejectedValueOnce(new Error("down"));
    await openTab();
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn’t load competition results");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    // The list now loads and the rows fail.
    await waitFor(() => expect(getLeaderboardCompetitionResults).toHaveBeenCalledTimes(1));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ada")).toBeTruthy();
  });

  it("appends the next page of places", async () => {
    vi.mocked(getLeaderboardCompetitionResults).mockImplementation(async (_token, query) =>
      query.cursor ? page("pre-new", [row(5, "Femi")]) : page("pre-new", ROWS["pre-new"], "4"),
    );
    await openTab();
    fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
    expect(await screen.findByText("Femi")).toBeTruthy();
    expect(screen.getByText("Ada")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("stacks on mobile, keeping rank, player, metric and score", async () => {
    window.innerWidth = 390;
    await openTab();
    await screen.findByText("Ada");
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["#", "Player", "Score"]);
    expect(screen.getByRole("table").className).toContain("lb-table--compact");
    expect(screen.getByText("Ada").closest("tr")!.textContent).toContain("970% accuracy");
  });
});

describe("Overall and Contest tabs are unchanged", () => {
  it("keeps Overall's TIME PERIOD, columns and calls, and an enabled By region, after a visit to Competition", async () => {
    await openTab();
    await screen.findByText("Ada");
    fireEvent.click(screen.getByRole("tab", { name: "Overall" }));

    expect(screen.getByText("TIME PERIOD")).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "Competition" })).toBeNull();
    expect((screen.getByRole("radio", { name: "By region" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Rank",
      "Player",
      "Club",
      "7-day change",
      "Points",
    ]);
    expect(getLeaderboard).toHaveBeenCalledTimes(1);
    expect(getLeaderboard).toHaveBeenLastCalledWith(token, {
      clubId: undefined,
      region: undefined,
      period: undefined,
    });
  });

  it("keeps Contest's region filter and no CLUB filter", async () => {
    await openTab();
    fireEvent.click(screen.getByRole("tab", { name: "Contest" }));
    expect(screen.queryByRole("combobox", { name: "CLUB" })).toBeNull();
    expect((screen.getByRole("radio", { name: "By region" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole("radio", { name: "By region" }));
    fireEvent.change(screen.getByLabelText("Region"), { target: { value: "Africa" } });
    await waitFor(() => expect(getCurrentContest).toHaveBeenLastCalledWith(token, { region: "Africa" }));
  });
});
