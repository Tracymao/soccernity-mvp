import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import CompetitionDetailPage from "./CompetitionDetailPage";
import { primaryAction } from "./competitionState";
import type { CompetitionDetail } from "../../api/competitions";

vi.mock("../../api/competitions", async () => {
  const actual = await vi.importActual<typeof import("../../api/competitions")>("../../api/competitions");
  return { ...actual, getCompetition: vi.fn() };
});

import { CompetitionApiError, getCompetition } from "../../api/competitions";
import { seedSession, clearSession } from "../../test/session";
import { detail, ownEntry } from "./testData";

const show = () =>
  render(
    <MemoryRouter initialEntries={["/competitions/c1"]}>
      <Routes>
        <Route path="/competitions/:id" element={<CompetitionDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );

async function showing(over: Partial<CompetitionDetail>) {
  vi.mocked(getCompetition).mockResolvedValue(detail(over));
  show();
  await screen.findByRole("heading", { level: 1 });
}

const pill = () => document.querySelector(".competition-pill")?.textContent;

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  seedSession("token");
  vi.mocked(getCompetition).mockReset();
});

describe("primaryAction", () => {
  const cannot = (over: Partial<CompetitionDetail>) =>
    primaryAction(detail({ canEnter: false, cannotEnterReason: "not_eligible", ...over }))!;

  it.each([
    ["enter", detail()],
    ["predict", detail({ myEntries: [ownEntry()] })],
    ["predict", detail({ status: "closed", canEnter: false, cannotEnterReason: "closed", myEntries: [ownEntry()] })],
    ["vote", detail({ type: "commentary", status: "closed", votingOpen: true, canEnter: false })],
    ["enter", detail({ type: "commentary", myEntries: [ownEntry()] })],
  ])("chooses %s", (kind, c) => {
    const action = primaryAction(c)!;
    expect(action.kind).toBe(kind);
    expect(action.to).toBe(`/competitions/c1/${kind}`);
    expect(action.reason).toBeNull();
  });

  it.each([
    ["account_restricted", "Your account can’t enter competitions right now."],
    ["guardian_consent_pending", "You can enter once your parent or guardian has given consent."],
    ["email_not_verified", "Verify your email address to enter."],
    ["profile_incomplete", "Finish setting up your profile to enter."],
    ["age", "This competition isn’t open to your age group."],
  ] as const)("explains %s", (notEligibleBecause, sentence) => {
    expect(cannot({ notEligibleBecause }).reason).toBe(sentence);
  });

  it.each([
    ["not_open_yet", "This competition hasn’t opened yet."],
    ["closed", "Entries are closed."],
    ["limit_reached", "You’ve used all your entries."],
  ] as const)("explains %s", (cannotEnterReason, sentence) => {
    expect(cannot({ cannotEnterReason }).reason).toBe(sentence);
  });

  it("has no action once published: the results are on the page", () => {
    expect(primaryAction(detail({ status: "published", canEnter: false }))).toBeNull();
  });

  it("lets a voter with an incomplete profile vote, but not one with an unverified email", () => {
    const voting = { type: "commentary", status: "closed", votingOpen: true } as const;
    expect(cannot({ ...voting, notEligibleBecause: "profile_incomplete" }).reason).toBeNull();
    expect(cannot({ ...voting, notEligibleBecause: "email_not_verified" }).reason).toBe(
      "Verify your email address to enter.",
    );
  });

  it("does not offer picks once every fixture is locked", () => {
    const fixtures = detail().fixtures.map((f) => ({ ...f, locked: true }));
    const c = detail({
      status: "closed",
      canEnter: false,
      cannotEnterReason: "closed",
      myEntries: [ownEntry()],
      fixtures,
    });
    expect(primaryAction(c)!.kind).toBe("enter");
  });
});

describe("CompetitionDetailPage", () => {
  it("asks a signed-out visitor to log in and calls nothing", () => {
    clearSession();
    show();
    expect(screen.getByRole("link", { name: "Log in" })).toBeTruthy();
    expect(getCompetition).not.toHaveBeenCalled();
  });

  it("shows loading, then a not-available message for a 404", async () => {
    vi.mocked(getCompetition).mockRejectedValue(new CompetitionApiError("x", { status: 404 }));
    show();
    expect(screen.getByRole("status").textContent).toContain("Loading the competition");
    expect(await screen.findByText("This competition isn’t available.")).toBeTruthy();
  });

  it("offers Try again after any other error", async () => {
    vi.mocked(getCompetition).mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(detail());
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Weekend predictor" })).toBeTruthy();
  });

  it("draws the Prediction page: scoring, fixtures, own picks and the picks action", async () => {
    await showing({ myEntries: [ownEntry()] });
    expect(pill()).toBe("Open");
    expect(screen.getByText(/3 points for the exact score and 1 for the right result\. Picks lock/)).toBeTruthy();
    expect(screen.getByText("Northside v Southside")).toBeTruthy();
    expect(screen.getByText("Your pick: 2–1")).toBeTruthy();
    expect(screen.getByText(/1 of 1 match picked/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Make your picks" }).getAttribute("href")).toBe("/competitions/c1/predict");
  });

  it.each([
    ["Enter", "enter", {}],
    ["Vote", "vote", { type: "commentary" as const, status: "closed" as const, votingOpen: true, canEnter: false }],
  ])("links %s to its screen", async (label, path, over) => {
    await showing(over);
    expect(screen.getByRole("link", { name: label }).getAttribute("href")).toBe(`/competitions/c1/${path}`);
  });

  it("draws no action button once published", async () => {
    await showing({ status: "published", canEnter: false });
    expect(screen.queryByRole("button", { name: /^(Enter|Vote|View results|Make your picks)$/ })).toBeNull();
  });

  it("marks a locked and a voided fixture in words", async () => {
    const [fixture] = detail().fixtures;
    await showing({
      fixtures: [
        { ...fixture, locked: true },
        { ...fixture, matchId: "m2", locked: true, voided: true },
      ],
    });
    expect(screen.getByText("Locked")).toBeTruthy();
    expect(screen.getByText("Void")).toBeTruthy();
  });

  it("describes Commentary, with a link to the caller's own post and no fixtures", async () => {
    await showing({
      type: "commentary",
      mechanism: "community_vote",
      fixtures: [],
      myEntries: [ownEntry({ postId: "p1", predictions: [] })],
    });
    expect(screen.getByText("Post your take, then the community votes.")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Matches" })).toBeNull();
    expect(screen.getByRole("link", { name: "View post" }).getAttribute("href")).toBe("/posts/p1");
  });

  it("shows the custom scoring text", async () => {
    await showing({ mechanism: "custom", customScoringText: "Judged on originality." });
    expect(screen.getByText("Judged on originality.")).toBeTruthy();
  });

  it("puts the reason under the disabled button and ties it to it", async () => {
    await showing({ canEnter: false, cannotEnterReason: "limit_reached" });
    const button = screen.getByRole("button", { name: "Enter" });
    const reason = screen.getByText("You’ve used all your entries.");
    expect(button.getAttribute("aria-describedby")).toBe(reason.id);
  });

  it.each([
    ["Voting", { type: "commentary", status: "closed", votingOpen: true }],
    ["Closed", { status: "judged" }],
    ["Results", { status: "published" }],
  ] as const)("shows the %s pill", async (label, over) => {
    await showing(over);
    expect(pill()).toBe(label);
  });

  it("opens the rules modal and returns focus to the link on close", async () => {
    await showing({});
    const link = screen.getByRole("button", { name: /Competition rules/ });
    link.focus();
    fireEvent.click(link);
    expect(screen.getByRole("dialog", { name: "Competition rules" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(link);
  });
});
