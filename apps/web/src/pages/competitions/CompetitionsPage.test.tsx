import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import CompetitionsPage from "./CompetitionsPage";

vi.mock("../../api/competitions", async () => {
  const actual = await vi.importActual<typeof import("../../api/competitions")>("../../api/competitions");
  return { ...actual, listCompetitions: vi.fn(), listCompetitionSection: vi.fn(), getCompetition: vi.fn() };
});

import { getCompetition, listCompetitions, listCompetitionSection } from "../../api/competitions";
import { seedSession, clearSession } from "../../test/session";
import { sections, summary } from "./testData";

const show = () =>
  render(
    <MemoryRouter>
      <CompetitionsPage />
    </MemoryRouter>,
  );

const sectionTitles = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  seedSession("token");
  vi.mocked(listCompetitions).mockReset();
  vi.mocked(listCompetitionSection).mockReset();
  vi.mocked(getCompetition).mockReset();
});

describe("CompetitionsPage", () => {
  it("asks a signed-out visitor to log in and calls nothing", () => {
    clearSession();
    show();
    expect(screen.getByRole("link", { name: "Log in" })).toBeTruthy();
    expect(listCompetitions).not.toHaveBeenCalled();
  });

  it("shows loading cards first", () => {
    vi.mocked(listCompetitions).mockReturnValue(new Promise(() => undefined));
    show();
    expect(screen.getByRole("status").textContent).toContain("Loading competitions");
  });

  it("says when nothing is running", async () => {
    vi.mocked(listCompetitions).mockResolvedValue(sections());
    show();
    expect(await screen.findByText("No competitions right now. Check back soon.")).toBeTruthy();
    expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);
  });

  it("offers Try again after an error", async () => {
    vi.mocked(listCompetitions).mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(sections());
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No competitions right now. Check back soon.")).toBeTruthy();
  });

  it("opens with exactly one request and never reads a single competition", async () => {
    vi.mocked(listCompetitions).mockResolvedValue(
      sections({
        open: [summary(), summary({ id: "c2" }), summary({ id: "c3" })],
        past: [summary({ id: "c4", status: "published" })],
      }),
    );
    show();
    await screen.findAllByText("Weekend predictor");
    expect(listCompetitions).toHaveBeenCalledTimes(1);
    expect(getCompetition).not.toHaveBeenCalled();
    expect(listCompetitionSection).not.toHaveBeenCalled();
  });

  it("orders the sections Open now, Voting, Waiting for results, Past and makes each card one link", async () => {
    vi.mocked(listCompetitions).mockResolvedValue(
      sections({
        open: [summary()],
        voting: [
          summary({ id: "c2", name: "Best take", type: "commentary", votingClosesAt: "2026-12-08T18:00:00.000Z" }),
        ],
        closed: [summary({ id: "c5", name: "Just ended", status: "closed" })],
        past: [summary({ id: "c3", name: "Last week", status: "published" })],
      }),
    );
    show();
    await screen.findByText("Weekend predictor");
    expect(sectionTitles()).toEqual(["Open now", "Voting", "Waiting for results", "Past"]);
    const card = screen.getByRole("link", { name: /Best take/ });
    expect(card.getAttribute("href")).toBe("/competitions/c2");
    expect(within(card).getByText("Commentary")).toBeTruthy();
    expect(card.textContent).toContain("Voting ends Tue 8 Dec, 18:00");
    expect(card.querySelector("time")?.getAttribute("datetime")).toBe("2026-12-08T18:00:00.000Z");
    expect(screen.getByRole("link", { name: /Weekend predictor/ }).textContent).toContain("Closes Sat 5 Dec, 18:00");
  });

  it("shows the closed section's card with the waiting line, and no top three", async () => {
    vi.mocked(listCompetitions).mockResolvedValue(
      sections({ closed: [summary({ id: "c5", name: "Just ended", status: "scored" })] }),
    );
    show();
    const card = await screen.findByRole("link", { name: /Just ended/ });
    expect(sectionTitles()).toEqual(["Waiting for results"]);
    expect(card.getAttribute("href")).toBe("/competitions/c5");
    expect(card.textContent).toContain("Entries are closed. Results will be published soon.");
    expect(card.textContent).toContain("Closed Sat 5 Dec, 18:00");
    expect(within(card).queryByRole("list", { name: "Top three" })).toBeNull();
    // The other sections do not carry the line.
    cleanup();
    vi.mocked(listCompetitions).mockResolvedValue(sections({ open: [summary()] }));
    show();
    await screen.findByText("Weekend predictor");
    expect(screen.queryByText("Entries are closed. Results will be published soon.")).toBeNull();
  });

  it("hides an empty section, the waiting section included", async () => {
    vi.mocked(listCompetitions).mockResolvedValue(sections({ past: [summary({ status: "published" })] }));
    show();
    await screen.findByText("Weekend predictor");
    expect(sectionTitles()).toEqual(["Past"]);
  });

  it("shows the brief, the entry count and the chip from the list item alone", async () => {
    vi.mocked(listCompetitions).mockResolvedValue(
      sections({
        open: [
          summary(),
          summary({ id: "c2", name: "Second", myEntryCount: 1, maxEntriesPerUser: 3, entryBrief: "Second brief." }),
          summary({ id: "c3", name: "Solo", myEntryCount: 1, maxEntriesPerUser: 1 }),
        ],
      }),
    );
    show();
    await screen.findByText("Second");
    expect(screen.getByText("Not entered")).toBeTruthy();
    expect(screen.getByText("1 of 3 entries")).toBeTruthy();
    expect(screen.getByText("1 of 1 entry")).toBeTruthy();
    expect(screen.getAllByText("12 entries")).toHaveLength(3);
    expect(screen.getAllByText("Call the scores for the weekend.")).toHaveLength(2);
    expect(screen.getByText("Second brief.")).toBeTruthy();
  });

  it("names the top three on a past card from the list, with the place in text", async () => {
    const place = (rank: number, publicName: string) => ({ rank, publicName, medal: ["gold", "silver", "bronze"][rank - 1] });
    vi.mocked(listCompetitions).mockResolvedValue(
      sections({
        past: [
          summary({ status: "published", topThree: [place(1, "Ada"), place(2, "Bayo"), place(3, "Chi")] }),
          summary({ id: "c8", name: "No placings", status: "published", topThree: [] }),
        ],
      }),
    );
    show();
    const podium = await screen.findByRole("list", { name: "Top three" });
    expect(
      within(podium)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["11st: Ada", "22nd: Bayo", "33rd: Chi"]);
    // A card with no placings (private leaderboard) shows no empty list.
    expect(screen.getAllByRole("list", { name: "Top three" })).toHaveLength(1);
  });

  it("pages one section with Show more", async () => {
    const first = sections({ past: [summary({ status: "published" })] });
    first.past.nextCursor = "next";
    vi.mocked(listCompetitions).mockResolvedValue(first);
    vi.mocked(listCompetitionSection).mockResolvedValue({
      items: [summary({ id: "c9", name: "Older one", status: "published" })],
      nextCursor: null,
    });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
    expect(await screen.findByText("Older one")).toBeTruthy();
    expect(listCompetitionSection).toHaveBeenCalledWith("token", "past", "next");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Show more" })).toBeNull());
  });
});
