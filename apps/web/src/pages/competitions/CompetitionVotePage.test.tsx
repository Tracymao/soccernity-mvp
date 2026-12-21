import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import CompetitionVotePage from "./CompetitionVotePage";
import type { CompetitionDetail, CompetitionEntryListItem, CompetitionEntryPage } from "../../api/competitions";

vi.mock("../../api/competitions", async () => {
  const actual = await vi.importActual<typeof import("../../api/competitions")>("../../api/competitions");
  return {
    ...actual,
    getCompetition: vi.fn(),
    listCompetitionEntries: vi.fn(),
    castCompetitionVote: vi.fn(),
    retractCompetitionVote: vi.fn(),
  };
});

import {
  CompetitionApiError,
  castCompetitionVote,
  getCompetition,
  listCompetitionEntries,
  retractCompetitionVote,
} from "../../api/competitions";
import { seedSession, clearSession } from "../../test/session";
import { detail } from "./testData";

const item = (id: string, name: string, urls: string[] = []): CompetitionEntryListItem => ({
  entryId: id,
  entrant: { userId: `u-${id}`, publicName: name },
  post: { id: `post-${id}`, contentText: `${name} take`, mediaUrls: urls },
  submittedAt: "2026-12-01T10:00:00.000Z",
  votedByCaller: false,
});

const page = (over: Partial<CompetitionEntryPage> = {}): CompetitionEntryPage => ({
  competitionId: "c1",
  votingOpen: true,
  callerVote: null,
  items: [item("a", "Ada", ["https://x/a.mp4"]), item("b", "Bola")],
  nextCursor: null,
  ...over,
});

const state = (entryId: string, callerVote: string | null) => ({
  competitionId: "c1",
  entryId,
  voted: callerVote === entryId,
  callerVote,
});

const voting = (over: Partial<CompetitionDetail> = {}) =>
  detail({
    type: "commentary",
    mechanism: "community_vote",
    status: "closed",
    votingOpen: true,
    votingClosesAt: "2026-12-09T18:00:00.000Z",
    canEnter: false,
    cannotEnterReason: "closed",
    fixtures: [],
    ...over,
  });

function show(over: Partial<CompetitionDetail> = {}) {
  vi.mocked(getCompetition).mockResolvedValue(voting(over));
  return render(
    <MemoryRouter initialEntries={["/competitions/c1/vote"]}>
      <Routes>
        <Route path="/competitions/:id/vote" element={<CompetitionVotePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const tile = (name: string) => within(screen.getByRole("listitem", { name }));
const voteButton = (name: string) =>
  screen.getByRole("button", { name: new RegExp(`(Vote for|Remove your vote for) ${name}`) }) as HTMLButtonElement;
const chosen = () => screen.queryAllByText("Your vote").map((n) => n.closest("li")?.getAttribute("aria-label"));
const ready = () => screen.findByRole("listitem", { name: "Ada" });

beforeEach(() => {
  clearSession();
  seedSession("token");
  vi.mocked(getCompetition).mockReset();
  vi.mocked(listCompetitionEntries).mockReset().mockResolvedValue(page());
  vi.mocked(castCompetitionVote).mockReset().mockImplementation(async (_t, _c, id) => state(id, id));
  vi.mocked(retractCompetitionVote).mockReset().mockImplementation(async (_t, _c, id) => state(id, null));
});
afterEach(cleanup);

describe("voting", () => {
  it("votes, shows the choice at once, and retracts", async () => {
    let finish!: () => void;
    vi.mocked(castCompetitionVote).mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve(state("a", "a")))),
    );
    show();
    await ready();
    expect(screen.getByText(/You have 1 vote\. You can change it until voting closes\./)).toBeTruthy();
    fireEvent.click(voteButton("Ada"));
    expect(chosen()).toEqual(["Ada"]);
    expect(voteButton("Bola").disabled).toBe(true);
    finish();
    await waitFor(() => expect(voteButton("Ada").disabled).toBe(false));
    expect(voteButton("Ada").getAttribute("aria-pressed")).toBe("true");
    expect(castCompetitionVote).toHaveBeenCalledWith("token", "c1", "a");

    fireEvent.click(voteButton("Ada"));
    await waitFor(() => expect(chosen()).toEqual([]));
    expect(retractCompetitionVote).toHaveBeenCalledWith("token", "c1", "a");
  });

  it("explains a 409 in a sentence and moves the vote when asked", async () => {
    vi.mocked(listCompetitionEntries).mockResolvedValue(page({ callerVote: "a" }));
    vi.mocked(castCompetitionVote).mockRejectedValueOnce(
      new CompetitionApiError("x", { status: 409, code: "competition_already_voted", votedEntryId: "a" }),
    );
    show();
    await ready();
    fireEvent.click(voteButton("Bola"));
    expect(await screen.findByText("You’ve already voted for another entry.")).toBeTruthy();
    expect(chosen()).toEqual(["Ada"]);
    expect(retractCompetitionVote).not.toHaveBeenCalled();

    fireEvent.click(tile("Bola").getByRole("button", { name: "Move my vote here" }));
    await waitFor(() => expect(castCompetitionVote).toHaveBeenCalledTimes(2));
    expect(retractCompetitionVote).toHaveBeenCalledWith("token", "c1", "a");
    await waitFor(() => expect(chosen()).toEqual(["Bola"]));
  });

  it("leaves the vote alone when the person keeps it", async () => {
    vi.mocked(listCompetitionEntries).mockResolvedValue(page({ callerVote: "a" }));
    vi.mocked(castCompetitionVote).mockRejectedValueOnce(
      new CompetitionApiError("x", { status: 409, code: "competition_already_voted", votedEntryId: "a" }),
    );
    show();
    await ready();
    fireEvent.click(voteButton("Bola"));
    fireEvent.click(await screen.findByRole("button", { name: "Keep my vote" }));
    expect(screen.queryByText("You’ve already voted for another entry.")).toBeNull();
    expect(chosen()).toEqual(["Ada"]);
  });

  it("says the old vote was removed when a move fails half way", async () => {
    vi.mocked(listCompetitionEntries).mockResolvedValue(page({ callerVote: "a" }));
    vi.mocked(castCompetitionVote)
      .mockRejectedValueOnce(
        new CompetitionApiError("x", { status: 409, code: "competition_already_voted", votedEntryId: "a" }),
      )
      .mockRejectedValueOnce(new CompetitionApiError("x", { status: 500 }));
    show();
    await ready();
    fireEvent.click(voteButton("Bola"));
    fireEvent.click(await screen.findByRole("button", { name: "Move my vote here" }));
    expect(await screen.findByText(/Your old vote was removed/)).toBeTruthy();
    expect(chosen()).toEqual([]);
  });

  it("rolls back a failed vote and says so", async () => {
    vi.mocked(castCompetitionVote).mockRejectedValue(new CompetitionApiError("x", { status: 500 }));
    show();
    await ready();
    fireEvent.click(voteButton("Ada"));
    expect(await screen.findByText("Couldn’t update your vote. Please try again.")).toBeTruthy();
    expect(chosen()).toEqual([]);
    expect(voteButton("Ada").getAttribute("aria-pressed")).toBe("false");
  });

  it("takes away an entry that can no longer be voted on", async () => {
    vi.mocked(castCompetitionVote).mockRejectedValue(
      new CompetitionApiError("x", { status: 409, code: "competition_entry_not_votable" }),
    );
    show();
    await ready();
    fireEvent.click(voteButton("Bola"));
    expect(await screen.findByText("That entry can no longer be voted on.")).toBeTruthy();
    expect(screen.queryByRole("listitem", { name: "Bola" })).toBeNull();
  });

  it("closes the screen when voting ends under the person", async () => {
    vi.mocked(castCompetitionVote).mockRejectedValue(
      new CompetitionApiError("x", { status: 409, code: "competition_voting_closed" }),
    );
    show();
    await ready();
    fireEvent.click(voteButton("Ada"));
    expect(await screen.findByText("Voting isn’t open.")).toBeTruthy();
    expect(screen.queryByRole("listitem", { name: "Ada" })).toBeNull();
  });
});

describe("what is shown", () => {
  it("shows no counts, keeps the server's order and uses the shared player", async () => {
    // A count in a response (the API sends none) must still not be drawn.
    const counted = { ...item("a", "Ada", ["https://x/a.mp4"]), voteCount: 41 } as CompetitionEntryListItem;
    vi.mocked(listCompetitionEntries).mockResolvedValue(page({ items: [counted, item("b", "Bola")] }));
    show();
    await ready();
    expect(document.body.textContent).not.toMatch(/41|\bvotes\b|\d+ vote\b(?!\.)/i);
    expect(document.querySelector(".vote-toggle__count")).toBeNull();
    const names = Array.from(document.querySelectorAll("li.voting-entry")).map((li) => li.getAttribute("aria-label"));
    expect(names).toEqual(["Ada", "Bola"]);
    expect(tile("Ada").getByRole("button", { name: "Mute video" })).toBeTruthy();
    expect(document.querySelector("video")?.hasAttribute("controls")).toBe(false);
    expect(tile("Ada").getByRole("link", { name: "View post" }).getAttribute("href")).toBe("/posts/post-a");
  });

  it("shows only what the server returns, so a removed entry is absent, and loads more", async () => {
    vi.mocked(listCompetitionEntries)
      .mockResolvedValueOnce(page({ nextCursor: "n", items: [item("a", "Ada"), { ...item("r", "Removed"), post: null }] }))
      .mockResolvedValueOnce(page({ items: [item("c", "Chi")] }));
    show();
    await ready();
    expect(screen.queryByRole("listitem", { name: "Removed" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(await screen.findByRole("listitem", { name: "Chi" })).toBeTruthy();
  });

  it("shows the empty state with a way back", async () => {
    vi.mocked(listCompetitionEntries).mockResolvedValue(page({ items: [] }));
    show();
    expect(await screen.findByText("No entries to vote on")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /Back to the competition/ }).length).toBeGreaterThan(0);
  });

  it("shows an error with Try again", async () => {
    vi.mocked(listCompetitionEntries).mockRejectedValueOnce(new Error("down")).mockResolvedValue(page());
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await ready()).toBeTruthy();
  });

  it.each([
    [{ votingOpen: false, status: "open" as const }, "Voting hasn’t opened yet."],
    [{ votingOpen: false, status: "published" as const }, "Voting isn’t open."],
    [{ notEligibleBecause: "email_not_verified" as const }, "Verify your email address to enter."],
  ])("closed and not eligible (%#)", async (over, text) => {
    show(over);
    expect(await screen.findByText(text)).toBeTruthy();
    expect(listCompetitionEntries).not.toHaveBeenCalled();
  });

  it("lets a player with an unfinished profile vote, as the API does", async () => {
    show({ notEligibleBecause: "profile_incomplete" });
    expect(await ready()).toBeTruthy();
  });
});

describe("the files of an entry (R121)", () => {
  const withMedia = (over: Partial<CompetitionEntryListItem>): CompetitionEntryListItem => ({
    ...item("a", "Ada", ["https://x/a"]),
    ...over,
  });
  const show1 = async (entry: CompetitionEntryListItem) => {
    vi.mocked(listCompetitionEntries).mockResolvedValue(page({ items: [entry] }));
    show();
    await ready();
  };

  it("takes the file's kind from mediaKinds, not from the address", async () => {
    await show1(withMedia({ media: [{ id: "m1", kind: "video" }], mediaKinds: ["video"] }));
    expect(document.querySelector("video")).toBeTruthy();
    cleanup();
    await show1(withMedia({ media: [{ id: "m1", kind: "image" }], mediaKinds: ["image"] }));
    expect(document.querySelector("video")).toBeNull();
    expect(document.querySelector("img.voting-entry__media")?.getAttribute("src")).toBe("https://x/a");
  });

  it("says a player's own file is still being checked, from its signed link, not 'can't be shown'", async () => {
    await show1(
      withMedia({ media: [{ id: "m1", kind: "image", viewUrl: "https://x/signed.jpg" }], mediaKinds: ["image"] }),
    );
    const img = document.querySelector("img.voting-entry__media") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("https://x/signed.jpg");
    expect(screen.getByText("This file is still being checked.")).toBeTruthy();
    // Even when the signed link does not load, the state is still "being checked".
    fireEvent.error(img);
    expect(await screen.findByText("This file is still being checked.")).toBeTruthy();
    expect(screen.queryByText("This file can’t be shown yet.")).toBeNull();
  });

  it("still says it can't be shown for a public file that fails to load", async () => {
    await show1(withMedia({ media: [{ id: "m1", kind: "image" }], mediaKinds: ["image"] }));
    fireEvent.error(document.querySelector("img.voting-entry__media") as HTMLImageElement);
    expect(await screen.findByText("This file can’t be shown yet.")).toBeTruthy();
    expect(screen.queryByText("This file is still being checked.")).toBeNull();
  });

  it("blurs a sensitive file behind the feed's tap to view, and reveals it on tap", async () => {
    await show1(
      withMedia({ media: [{ id: "m1", kind: "image" }], mediaKinds: ["image"], mediaSensitive: true }),
    );
    expect(document.querySelector(".sensitive__media--blurred")).toBeTruthy();
    fireEvent.load(document.querySelector(".sensitive img.post__media-img") as HTMLImageElement);
    fireEvent.click(await screen.findByRole("button", { name: "Sensitive picture hidden. Tap to view." }));
    expect(document.querySelector(".sensitive__media--blurred")).toBeNull();
    expect(screen.getByRole("button", { name: "Hide" })).toBeTruthy();
  });

  it("leaves a file that is not sensitive unblurred", async () => {
    await show1(withMedia({ media: [{ id: "m1", kind: "image" }], mediaKinds: ["image"], mediaSensitive: false }));
    expect(document.querySelector(".sensitive")).toBeNull();
  });
});
