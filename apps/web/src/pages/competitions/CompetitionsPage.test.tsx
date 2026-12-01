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
import { detail, sections, summary } from "./testData";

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
  vi.mocked(getCompetition).mockRejectedValue(new Error("none"));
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

  it("offers Retry after an error", async () => {
    vi.mocked(listCompetitions).mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(sections());
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No competitions right now. Check back soon.")).toBeTruthy();
  });

  it("orders the sections Open now, Voting, Past and makes each card one link", async () => {
    vi.mocked(listCompetitions).mockResolvedValue(
      sections({
        open: [summary()],
        voting: [
          summary({ id: "c2", name: "Best take", type: "commentary", votingClosesAt: "2026-12-08T18:00:00.000Z" }),
        ],
        past: [summary({ id: "c3", name: "Last week", status: "published" })],
      }),
    );
    show();
    await screen.findByText("Weekend predictor");
    expect(sectionTitles()).toEqual(["Open now", "Voting", "Past"]);
    const card = screen.getByRole("link", { name: /Best take/ });
    expect(card.getAttribute("href")).toBe("/competitions/c2");
    expect(within(card).getByText("Commentary")).toBeTruthy();
    expect(card.textContent).toContain("Voting ends Tue 8 Dec, 18:00");
    expect(card.querySelector("time")?.getAttribute("datetime")).toBe("2026-12-08T18:00:00.000Z");
    expect(screen.getByRole("link", { name: /Weekend predictor/ }).textContent).toContain("Closes Sat 5 Dec, 18:00");
  });

  it("hides an empty section", async () => {
    vi.mocked(listCompetitions).mockResolvedValue(sections({ past: [summary({ status: "published" })] }));
    show();
    await screen.findByText("Weekend predictor");
    expect(sectionTitles()).toEqual(["Past"]);
  });

  it("shows the caller's status chip, with the limit once the detail arrives", async () => {
    vi.mocked(listCompetitions).mockResolvedValue(
      sections({ open: [summary(), summary({ id: "c2", name: "Second", myEntryCount: 1 })] }),
    );
    vi.mocked(getCompetition).mockImplementation(async (_token, id) => detail({ id }));
    show();
    await screen.findByText("Second");
    expect(screen.getByText("Not entered")).toBeTruthy();
    expect(await screen.findByText("1 of 3 entries")).toBeTruthy();
    expect(screen.getAllByText("12 entries")).toHaveLength(2);
    expect(screen.getAllByText("Call the scores for the weekend.")).toHaveLength(2);
  });

  it("still shows the card and a plain chip when the detail fails", async () => {
    vi.mocked(listCompetitions).mockResolvedValue(sections({ open: [summary({ myEntryCount: 1 })] }));
    show();
    await screen.findByText("Weekend predictor");
    expect(screen.getByText("You: 1 entry")).toBeTruthy();
  });

  it("names the top three on a past card, with the place in text", async () => {
    vi.mocked(listCompetitions).mockResolvedValue(sections({ past: [summary({ status: "published" })] }));
    vi.mocked(getCompetition).mockResolvedValue(
      detail({
        status: "published",
        results: {
          items: ["Ada", "Bayo", "Chi", "Dee"].map((publicName, i) => ({
            entryId: `e${i}`,
            userId: `u${i}`,
            publicName,
            rank: i + 1,
            club: null,
            score: 9 - i,
            accuracy: 80,
            votes: null,
          })),
          metric: "accuracy",
          hasMore: false,
          mine: null,
        },
      }),
    );
    show();
    const podium = await screen.findByRole("list", { name: "Top three" });
    expect(
      within(podium)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["11st: Ada", "22nd: Bayo", "33rd: Chi"]);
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
