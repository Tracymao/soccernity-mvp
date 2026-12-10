// CH-H51: "Entries so far" on the Contest page (week_entries state only).
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import ContestPage from "../ContestPage";
import type { ContestEntryView } from "../../api/contest";
import { openContest } from "./contestFixtures";

vi.mock("../../api/contest", async () => {
  const actual = await vi.importActual<typeof import("../../api/contest")>("../../api/contest");
  return { ...actual, getCurrentContest: vi.fn(), getRoundEntries: vi.fn() };
});

import { getCurrentContest, getRoundEntries } from "../../api/contest";
import { seedSession, clearSession } from "../../test/session";

function b64(v: object): string {
  return btoa(JSON.stringify(v)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const TOKEN = `${b64({ alg: "none" })}.${b64({ sub: "user-1", role: "fan" })}.sig`;

function entry(n: number, over: Partial<ContestEntryView> = {}): ContestEntryView {
  return {
    entryId: `entry-${n}`,
    roundId: "round-2",
    weekNumber: 2,
    kind: "weekly",
    entrant: { userId: `user-${n}`, publicName: `Player${n}` },
    post: {
      id: `post-${n}`,
      contentText: `Caption ${n}`,
      mediaUrls: [`https://cdn.example.com/clip-${n}.mp4`],
      createdAt: "2026-09-09T10:00:00.000Z",
    },
    submittedAt: "2026-09-09T10:00:00.000Z",
    qualified: false,
    phase1Rank: null,
    voteCount: null,
    votedByCaller: false,
    position: null,
    pinned: false,
    ...over,
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/contest"]}>
      <ContestPage />
    </MemoryRouter>,
  );
}

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  seedSession(TOKEN);
  vi.mocked(getCurrentContest).mockReset().mockResolvedValue(openContest());
  vi.mocked(getRoundEntries).mockReset().mockResolvedValue({ items: [], nextCursor: null } as never);
});

describe("Contest page: Entries so far (week_entries)", () => {
  it("asks for the active round's entries and shows each one as a link to its post, newest first as served", async () => {
    vi.mocked(getRoundEntries).mockResolvedValue({ items: [entry(2), entry(1)], nextCursor: null } as never);
    renderPage();
    const list = await screen.findByRole("list", {}, { timeout: 3000 }).catch(() => null);
    expect(list).not.toBeNull();
    await screen.findByText("Player2");
    expect(vi.mocked(getRoundEntries)).toHaveBeenCalledWith(TOKEN, "round-2");
    const links = screen.getAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("/posts/"));
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/posts/post-2", "/posts/post-1"]);
    expect(within(links[0]).getByText("Caption 2")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Entries so far" })).toBeTruthy();
  });

  it("never shows a like, comment, view or impression figure", async () => {
    // The server leaves the counts out in every phase (CH-H54); even if a response carried them, the page must not show them.
    const withCounts = entry(1, { post: { ...entry(1).post, likeCount: 777, commentCount: 888 } as never });
    vi.mocked(getRoundEntries).mockResolvedValue({ items: [withCounts], nextCursor: null } as never);
    renderPage();
    await screen.findByText("Player1");
    const section = screen.getByRole("region", { name: "Entries so far" });
    expect(section.textContent).not.toMatch(/777|888/);
    expect(section.textContent?.toLowerCase()).not.toMatch(/\bviews?\b|impressions?|likes?|comments?/);
  });

  it("shows the empty state when there are no entries", async () => {
    renderPage();
    expect(await screen.findByText("There are no entries yet.")).toBeTruthy();
  });

  it("shows an error message when the list can't load, and the rest of the page stays", async () => {
    vi.mocked(getRoundEntries).mockRejectedValue(new Error("boom"));
    renderPage();
    expect(await screen.findByText(/couldn.t load the entries/i)).toBeTruthy();
    expect(screen.getByText("How Contest works")).toBeTruthy();
  });

  it("pages with Load more, appending the next page", async () => {
    vi.mocked(getRoundEntries)
      .mockResolvedValueOnce({ items: [entry(3)], nextCursor: "c1" } as never)
      .mockResolvedValueOnce({ items: [entry(2)], nextCursor: null } as never);
    renderPage();
    await screen.findByText("Player3");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("Player2");
    expect(vi.mocked(getRoundEntries)).toHaveBeenLastCalledWith(TOKEN, "round-2", "c1");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Load more" })).toBeNull());
  });

  it("uses a picture when the entry has no video, and shows no thumbnail media otherwise", async () => {
    vi.mocked(getRoundEntries).mockResolvedValue({
      items: [entry(1, { post: { ...entry(1).post, mediaUrls: ["https://cdn.example.com/a.jpg"] } })],
      nextCursor: null,
    } as never);
    const { container } = renderPage();
    await screen.findByText("Player1");
    expect(container.querySelector(".contest-entries__thumb img")).not.toBeNull();
    expect(container.querySelector(".contest-entries__thumb video")).toBeNull();
  });

  it.each([
    ["week_voting", { kind: "week_voting", weekNumber: 2, locksAt: "2026-09-14T19:00:00.000Z" }],
    ["upcoming", { kind: "upcoming", opensAt: "2026-09-01T07:00:00.000Z" }],
    ["final_live", { kind: "final_live", revealedAt: "2026-09-24T23:00:00.000Z", endsAt: "2026-09-30T23:00:00.000Z" }],
  ])("is not shown in the %s state and loads nothing", async (_n, calendarState) => {
    vi.mocked(getCurrentContest).mockResolvedValue(openContest({ calendarState: calendarState as never }));
    renderPage();
    await screen.findByText("How Contest works");
    expect(screen.queryByText("Entries so far")).toBeNull();
    expect(vi.mocked(getRoundEntries)).not.toHaveBeenCalled();
  });

  it("with no session it shows the log-in prompt and calls nothing", () => {
    clearSession();
    renderPage();
    expect(screen.getByText(/log in to see this month/i)).toBeTruthy();
    expect(vi.mocked(getCurrentContest)).not.toHaveBeenCalled();
    expect(vi.mocked(getRoundEntries)).not.toHaveBeenCalled();
  });
});
