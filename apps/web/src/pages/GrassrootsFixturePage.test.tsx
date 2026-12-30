// GrassrootsFixturePage — the status-driven manage / log-result screen
// (frames 6/7/8). Mocks src/api/grassroots.ts; session seeded into
// the in-memory session store. GET /fixtures/:id, PATCH /fixtures/:id/status and
// POST /fixtures/:id/result are real merged endpoints — the status
// machine and the "first write is final" race are exercised live by
// services/api's e2e layer (test/grassroots.e2e-spec.ts).
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import GrassrootsFixturePage from "./GrassrootsFixturePage";
import { GrassrootsApiError, type Fixture } from "../api/grassroots";
import type { UserProfile } from "../api/users";

vi.mock("../api/grassroots", async () => {
  const actual = await vi.importActual<typeof import("../api/grassroots")>("../api/grassroots");
  return {
    ...actual,
    getFixtureById: vi.fn(),
    updateFixtureStatus: vi.fn(),
    logResult: vi.fn(),
    cancelFixture: vi.fn(),
    getTeamById: vi.fn(),
    withdrawFixture: vi.fn(),
  };
});

// backend/team-organiser-flag — the manage buttons (Start match / Log the
// result / End match & save result) are gated on the caller's own
// User.isTeamOrganiser, fetched via GET /users/:id. Defaults to
// isTeamOrganiser: true below so the pre-existing action-flow tests still
// exercise the buttons; the "not an organiser" behavior gets its own
// dedicated tests.
vi.mock("../api/users", () => ({ getUser: vi.fn() }));

import { cancelFixture, getFixtureById, getTeamById, updateFixtureStatus, logResult, withdrawFixture } from "../api/grassroots";
import { getUser } from "../api/users";
import { seedSession, clearSession } from "../test/session";

// A decodable fake JWT so fetchIsTeamOrganiser has a `sub` to call
// GET /users/:id with — a plain, non-JWT-shaped string is not decodable,
// so with one isTeamOrganiser would stay false (the default) regardless
// of what getUser resolves to.
function tokenFor(sub: string): string {
  return `x.${btoa(JSON.stringify({ sub, role: "user" }))}.y`;
}

const TOKEN = tokenFor("me");

function organiserProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: "me",
    email: "me@example.com",
    phone: null,
    displayName: "Me",
    username: null,
    publicName: "Me",
    dateOfBirth: "2000-01-01",
    isMinor: false,
    role: "fan",
    verificationStatus: "unverified",
    profileComplete: true,
    guardianConsentStatus: "not_applicable",
    nextStep: "none",
    createdAt: "2026-01-01T00:00:00.000Z",
    clubAffiliationId: null,
    isTeamOrganiser: true,
    representedClub: null,
    bio: null,
    preferredClub: null,
    profileCountry: null,
    avatar: null,
    cover: null,
    ...overrides,
  };
}

function fixtureTeam(id: string, name: string) {
  return { id, name, city: "Lagos", verified: false };
}

function fixture(overrides: Partial<Fixture> = {}): Fixture {
  return {
    id: "fx-1",
    teamAId: "team-s",
    teamBId: "team-ik",
    opponentName: null,
    scheduledAt: "2026-09-12T15:00:00.000Z",
    venue: "Teslim Balogun Stadium",
    status: "scheduled",
    teamA: fixtureTeam("team-s", "Surulere United"),
    teamB: fixtureTeam("team-ik", "Ikorodu Rangers"),
    result: null,
    ...overrides,
  };
}

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getFixtureById).mockReset();
  vi.mocked(updateFixtureStatus).mockReset();
  vi.mocked(logResult).mockReset();
  vi.mocked(cancelFixture).mockReset();
  vi.mocked(getTeamById).mockReset();
  vi.mocked(withdrawFixture).mockReset();
  vi.mocked(getUser).mockReset().mockResolvedValue(organiserProfile());
});

function renderPage(id = "fx-1") {
  render(
    <MemoryRouter initialEntries={[`/grassroots/fixtures/${id}`]}>
      <Routes>
        <Route path="/grassroots/fixtures/:fixtureId" element={<GrassrootsFixturePage />} />
        <Route path="/grassroots/:teamId" element={<p>Team page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("GrassrootsFixturePage", () => {
  it("shows a log-in prompt with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to manage this fixture/i)).not.toBeNull();
    expect(getFixtureById).not.toHaveBeenCalled();
  });

  it("scheduled: starts the match via PATCH status -> live", async () => {
    seedSession(TOKEN);
    vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "scheduled" }));
    vi.mocked(updateFixtureStatus).mockResolvedValueOnce(fixture({ status: "live" }));

    renderPage();
    expect(await screen.findByRole("heading", { name: "Match day" })).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Start match" }));

    await waitFor(() => expect(updateFixtureStatus).toHaveBeenCalledWith(TOKEN, "fx-1", "live"));
    expect(await screen.findByRole("heading", { name: "Match in play" })).not.toBeNull();
  });

  it("surfaces an illegal-transition 409 verbatim (not a silently-disabled button)", async () => {
    seedSession(TOKEN);
    vi.mocked(getFixtureById)
      .mockResolvedValueOnce(fixture({ status: "scheduled" }))
      .mockResolvedValueOnce(fixture({ status: "full_time" })); // refetch after 409
    vi.mocked(updateFixtureStatus).mockRejectedValueOnce(
      new GrassrootsApiError('A fixture cannot move from "full_time" to "live"', { status: 409 }),
    );

    renderPage();
    await screen.findByRole("heading", { name: "Match day" });
    fireEvent.click(screen.getByRole("button", { name: "Start match" }));

    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(screen.getByRole("alert").textContent).toMatch(/cannot move from "full_time" to "live"/i);
    // and it refetched
    await waitFor(() => expect(getFixtureById).toHaveBeenCalledTimes(2));
  });

  it("live: logs the result via POST /fixtures/:id/result and shows 'Result saved'", async () => {
    seedSession(TOKEN);
    vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "live" }));
    vi.mocked(logResult).mockResolvedValueOnce(
      fixture({
        status: "full_time",
        result: { id: "r1", scoreA: 2, scoreB: 1, enteredById: "me", enteredAt: "x" },
      }),
    );

    renderPage();
    // live status -> "Log the result" primary opens the score form
    fireEvent.click(await screen.findByRole("button", { name: "Log the result" }));

    // bump Surulere to 2, Ikorodu to 1
    fireEvent.click(screen.getByRole("button", { name: /increase surulere united score/i }));
    fireEvent.click(screen.getByRole("button", { name: /increase surulere united score/i }));
    fireEvent.click(screen.getByRole("button", { name: /increase ikorodu rangers score/i }));

    fireEvent.click(screen.getByRole("button", { name: "End match & save result" }));

    await waitFor(() =>
      expect(logResult).toHaveBeenCalledWith(TOKEN, "fx-1", { scoreA: 2, scoreB: 1 }),
    );
    expect(await screen.findByRole("heading", { name: "Result saved" })).not.toBeNull();
    expect(screen.getByText(/2 - 1/)).not.toBeNull();
  });

  it("treats a 'first write is final' 409 on save as an expected outcome, not a generic error", async () => {
    seedSession(TOKEN);
    vi.mocked(getFixtureById)
      .mockResolvedValueOnce(fixture({ status: "live" }))
      .mockResolvedValueOnce(
        fixture({
          status: "full_time",
          result: { id: "r1", scoreA: 3, scoreB: 0, enteredById: "other", enteredAt: "x" },
        }),
      );
    vi.mocked(logResult).mockRejectedValueOnce(
      new GrassrootsApiError("A result has already been recorded for this fixture and can't be changed", {
        status: 409,
      }),
    );

    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Log the result" }));
    fireEvent.click(screen.getByRole("button", { name: "End match & save result" }));

    // The 409 message is shown as a status notice, NOT a red error alert,
    // and the page refetches to show the score that was actually recorded.
    expect(await screen.findByText(/already been recorded/i)).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(getFixtureById).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/3 - 0/)).not.toBeNull();
  });

  it("full_time: renders the read-only result with no success framing on a plain revisit", async () => {
    seedSession(TOKEN);
    vi.mocked(getFixtureById).mockResolvedValueOnce(
      fixture({
        status: "full_time",
        result: { id: "r1", scoreA: 2, scoreB: 1, enteredById: "me", enteredAt: "x" },
      }),
    );

    renderPage();

    expect(await screen.findByRole("heading", { name: "Full time" })).not.toBeNull();
    expect(screen.queryByRole("heading", { name: "Result saved" })).toBeNull();
    expect(screen.getByText(/2 - 1/)).not.toBeNull();
    expect(screen.getByRole("link", { name: "View on team page" }).getAttribute("href")).toBe(
      "/grassroots/team-s",
    );
  });

  it("renders a 'Fixture not found' state on a 404", async () => {
    seedSession(TOKEN);
    vi.mocked(getFixtureById).mockRejectedValueOnce(
      new GrassrootsApiError("Couldn't load that fixture (404).", { status: 404 }),
    );

    renderPage("nope");

    expect(await screen.findByText(/fixture not found/i)).not.toBeNull();
  });

  // backend/team-organiser-flag: a signed-in user who has never registered
  // a team sees the fixture read-only — no Start match / Log the result
  // buttons anywhere, just a plain note. Server enforcement is unaffected
  // either way; this is UI visibility only.
  it("hides the manage buttons and shows a read-only note for a non-organiser (scheduled)", async () => {
    seedSession(TOKEN);
    vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "scheduled" }));
    vi.mocked(getUser).mockResolvedValueOnce(organiserProfile({ isTeamOrganiser: false }));

    renderPage();

    expect(await screen.findByRole("heading", { name: "Match day" })).not.toBeNull();
    expect(
      await screen.findByText(/only a team organiser can start this match or log its result/i),
    ).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Start match" })).toBeNull();
    expect(screen.queryByRole("button", { name: /already been played/i })).toBeNull();
  });

  it("hides the manage buttons for a non-organiser (live)", async () => {
    seedSession(TOKEN);
    vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "live" }));
    vi.mocked(getUser).mockResolvedValueOnce(organiserProfile({ isTeamOrganiser: false }));

    renderPage();

    expect(await screen.findByRole("heading", { name: "Match in play" })).not.toBeNull();
    expect(
      await screen.findByText(/only a team organiser can start this match or log its result/i),
    ).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Log the result" })).toBeNull();
  });

  it("degrades to hidden manage buttons (never blocks the fixture view) when the profile fetch fails", async () => {
    seedSession(TOKEN);
    vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "scheduled" }));
    vi.mocked(getUser).mockRejectedValueOnce(new Error("boom"));

    renderPage();

    expect(await screen.findByRole("heading", { name: "Match day" })).not.toBeNull();
    expect(
      await screen.findByText(/only a team organiser can start this match or log its result/i),
    ).not.toBeNull();
  });

  describe("a fixture still waiting for the other team to accept it (A33-C)", () => {
    const LEDE = "This fixture is waiting for the organiser of Ikorodu Rangers to accept it. You can start it once they have.";
    const OLD_LEDE = /when the match kicks off, start it here/i;

    it("shows no Start match or Log the result button, and the waiting lede, to a team organiser", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "scheduled", teamBAcceptedAt: null }));
      vi.mocked(getTeamById).mockResolvedValueOnce({ id: "team-s", createdById: "me" } as never);
      renderPage();
      expect(await screen.findByRole("heading", { name: "Match day" })).not.toBeNull();
      expect(screen.getByText(LEDE)).not.toBeNull();
      expect(screen.queryByText(OLD_LEDE)).toBeNull();
      expect(screen.queryByRole("button", { name: /start match/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /already been played/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /log the result/i })).toBeNull();
      // Withdraw stays for the creating organiser, Cancel stays hidden
      expect(await screen.findByRole("button", { name: "Withdraw this fixture" })).not.toBeNull();
      expect(screen.queryByRole("button", { name: "Cancel this fixture" })).toBeNull();
    });

    it("uses the same wording for a team name that does not end in s", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(
        fixture({ status: "scheduled", teamBAcceptedAt: null, teamB: fixtureTeam("team-ik", "Ikorodu United") }),
      );
      vi.mocked(getTeamById).mockResolvedValueOnce({ id: "team-s", createdById: "someone-else" } as never);
      renderPage();
      expect(
        await screen.findByText("This fixture is waiting for the organiser of Ikorodu United to accept it. You can start it once they have."),
      ).not.toBeNull();
    });

    it("is tagged AWAITING REPLY, for the other organiser too", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "scheduled", teamBAcceptedAt: null }));
      vi.mocked(getTeamById).mockResolvedValueOnce({ id: "team-s", createdById: "someone-else" } as never);
      renderPage();
      expect((await screen.findByText("AWAITING REPLY")).className).toBe("grassroots-pill");
      expect(screen.queryByText("SCHEDULED")).toBeNull();
    });

    it.each([
      ["accepted", { teamBAcceptedAt: "2026-09-01T10:00:00.000Z" }],
      ["without teamBAcceptedAt", {}],
      ["against a team that is not registered", { teamBId: null, teamB: null, teamBAcceptedAt: null, opponentName: "Riverside FC" }],
    ])("stays SCHEDULED when %s", async (_name, overrides) => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "scheduled", ...overrides }));
      renderPage();
      expect(await screen.findByText("SCHEDULED")).not.toBeNull();
      expect(screen.queryByText("AWAITING REPLY")).toBeNull();
    });

    it("keeps the buttons and the usual lede once the fixture is accepted", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(
        fixture({ status: "scheduled", teamBAcceptedAt: "2026-09-01T10:00:00.000Z" }),
      );
      renderPage();
      expect(await screen.findByRole("button", { name: "Start match" })).not.toBeNull();
      expect(screen.getByRole("button", { name: /already been played/i })).not.toBeNull();
      expect(screen.getByText(OLD_LEDE)).not.toBeNull();
      expect(screen.queryByText(/is waiting for the organiser of/i)).toBeNull();
    });

    it("is unchanged for a fixture with no registered opponent", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(
        fixture({ status: "scheduled", teamBId: null, teamB: null, teamBAcceptedAt: null, opponentName: "Riverside FC" }),
      );
      renderPage();
      expect(await screen.findByRole("button", { name: "Start match" })).not.toBeNull();
      expect(screen.getByRole("button", { name: /already been played/i })).not.toBeNull();
      expect(screen.getByText(OLD_LEDE)).not.toBeNull();
      expect(screen.queryByText(/is waiting for the organiser of/i)).toBeNull();
    });
  });

  describe("withdrawing a fixture that is still waiting for the other team (A33-A)", () => {
    // teamA ("team-s") is the creating team; the signed-in person is "me".
    const waiting = () => fixture({ status: "scheduled", teamBAcceptedAt: null });
    const teamA = (createdById: string) =>
      ({ id: "team-s", name: "Surulere United", city: "Lagos", verified: false, createdById }) as never;
    const QUESTION = "Withdraw this fixture? It\u2019s removed for both teams, and the organiser of Ikorodu Rangers is told.";

    it("shows a secondary 'Withdraw this fixture' button to the creating team's organiser while it waits, and still no Cancel button", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(waiting());
      vi.mocked(getTeamById).mockResolvedValueOnce(teamA("me"));
      renderPage();
      const button = await screen.findByRole("button", { name: "Withdraw this fixture" });
      expect(button.className).toContain("grassroots-btn--secondary");
      expect(getTeamById).toHaveBeenCalledWith(TOKEN, "team-s");
      expect(screen.queryByRole("button", { name: "Cancel this fixture" })).toBeNull();
    });

    it("is not offered to the opposing organiser, to a non-organiser, once accepted, or for a free-text opponent", async () => {
      seedSession(TOKEN);
      // the opposing organiser: teamA was created by somebody else
      vi.mocked(getFixtureById).mockResolvedValueOnce(waiting());
      vi.mocked(getTeamById).mockResolvedValueOnce(teamA("someone-else"));
      renderPage();
      await screen.findByRole("heading", { name: "Match day" });
      await waitFor(() => expect(getTeamById).toHaveBeenCalled());
      expect(screen.queryByRole("button", { name: "Withdraw this fixture" })).toBeNull();
      cleanup();

      // accepted: nothing waits, so the team is not even looked up
      vi.mocked(getTeamById).mockClear();
      vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "scheduled", teamBAcceptedAt: "2026-09-01T10:00:00.000Z" }));
      renderPage();
      await screen.findByRole("heading", { name: "Match day" });
      expect(screen.queryByRole("button", { name: "Withdraw this fixture" })).toBeNull();
      expect(getTeamById).not.toHaveBeenCalled();
      cleanup();

      // a free-text opponent has nothing waiting: the existing cancel applies
      vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "scheduled", teamBId: null, teamB: null, opponentName: "Riverside FC" }));
      renderPage();
      await screen.findByRole("button", { name: "Cancel this fixture" });
      expect(screen.queryByRole("button", { name: "Withdraw this fixture" })).toBeNull();
      cleanup();

      // not a team organiser at all
      vi.mocked(getUser).mockResolvedValueOnce(organiserProfile({ isTeamOrganiser: false }));
      vi.mocked(getFixtureById).mockResolvedValueOnce(waiting());
      vi.mocked(getTeamById).mockResolvedValueOnce(teamA("me"));
      renderPage();
      await screen.findByRole("heading", { name: "Match day" });
      await waitFor(() => expect(getUser).toHaveBeenCalled());
      expect(screen.queryByRole("button", { name: "Withdraw this fixture" })).toBeNull();
    });

    it("a failed team lookup hides the button rather than breaking the page", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(waiting());
      vi.mocked(getTeamById).mockRejectedValueOnce(new GrassrootsApiError("no", { status: 500 }));
      renderPage();
      await screen.findByRole("heading", { name: "Match day" });
      await waitFor(() => expect(getTeamById).toHaveBeenCalled());
      expect(screen.queryByRole("button", { name: "Withdraw this fixture" })).toBeNull();
    });

    it("asks first (nothing is sent), then withdraws and goes to the creating team's page", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(waiting());
      vi.mocked(getTeamById).mockResolvedValueOnce(teamA("me"));
      vi.mocked(withdrawFixture).mockResolvedValueOnce(undefined);
      renderPage();

      fireEvent.click(await screen.findByRole("button", { name: "Withdraw this fixture" }));
      expect(screen.getByText(QUESTION)).not.toBeNull();
      expect(withdrawFixture).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "Yes, withdraw it" }));

      await waitFor(() => expect(withdrawFixture).toHaveBeenCalledWith(TOKEN, "fx-1"));
      expect(await screen.findByText("Team page")).not.toBeNull();
    });

    it("'Keep the fixture' closes the question without sending anything", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(waiting());
      vi.mocked(getTeamById).mockResolvedValueOnce(teamA("me"));
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Withdraw this fixture" }));
      fireEvent.click(screen.getByRole("button", { name: "Keep the fixture" }));
      expect(screen.queryByText(QUESTION)).toBeNull();
      expect(screen.getByRole("button", { name: "Withdraw this fixture" })).not.toBeNull();
      expect(withdrawFixture).not.toHaveBeenCalled();
    });

    it("shows 'Withdrawing…' while it is being sent", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(waiting());
      vi.mocked(getTeamById).mockResolvedValueOnce(teamA("me"));
      vi.mocked(withdrawFixture).mockReturnValueOnce(new Promise(() => undefined));
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Withdraw this fixture" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, withdraw it" }));
      expect(await screen.findByRole("button", { name: "Withdrawing…" })).not.toBeNull();
    });

    it("says 'Couldn't withdraw it. Try again.' on a failure and keeps the fixture", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(waiting());
      vi.mocked(getTeamById).mockResolvedValueOnce(teamA("me"));
      vi.mocked(withdrawFixture).mockRejectedValueOnce(new GrassrootsApiError("Couldn't withdraw that fixture (500).", { status: 500 }));
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Withdraw this fixture" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, withdraw it" }));
      expect((await screen.findByRole("alert")).textContent).toContain("Couldn't withdraw it. Try again.");
      expect(screen.getByRole("heading", { name: "Match day" })).not.toBeNull();
    });

    it("says 'This fixture has already been answered.' on a 409 and pulls the fresh state", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById)
        .mockResolvedValueOnce(waiting())
        .mockResolvedValueOnce(fixture({ status: "scheduled", teamBAcceptedAt: "2026-09-01T10:00:00.000Z" }));
      vi.mocked(getTeamById).mockResolvedValueOnce(teamA("me"));
      vi.mocked(withdrawFixture).mockRejectedValueOnce(new GrassrootsApiError("no longer waiting", { status: 409 }));
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Withdraw this fixture" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, withdraw it" }));
      expect((await screen.findByRole("alert")).textContent).toContain("This fixture has already been answered.");
      await waitFor(() => expect(getFixtureById).toHaveBeenCalledTimes(2));
      // accepted now: the Cancel button takes the place of the Withdraw button
      expect(await screen.findByRole("button", { name: "Cancel this fixture" })).not.toBeNull();
    });
  });

  describe("opting out of an accepted fixture", () => {
    it("asks first, then cancels via POST /cancel and shows the cancelled state", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "scheduled", teamBAcceptedAt: "2026-09-01T10:00:00.000Z" }));
      vi.mocked(cancelFixture).mockResolvedValueOnce(fixture({ status: "cancelled", teamBAcceptedAt: "2026-09-01T10:00:00.000Z" }));

      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Cancel this fixture" }));
      // nothing is sent until the confirmation
      expect(cancelFixture).not.toHaveBeenCalled();
      expect(screen.getByText(/You can.t undo this\./)).not.toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Yes, cancel the fixture" }));

      await waitFor(() => expect(cancelFixture).toHaveBeenCalledWith(TOKEN, "fx-1"));
      expect(await screen.findByRole("heading", { name: "Fixture cancelled" })).not.toBeNull();
      expect(screen.getByText("CANCELLED")).not.toBeNull();
      expect(screen.queryByRole("button", { name: "Start match" })).toBeNull();
    });

    it("'Keep the fixture' closes the question without sending anything", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "scheduled", teamBAcceptedAt: "2026-09-01T10:00:00.000Z" }));
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Cancel this fixture" }));
      fireEvent.click(screen.getByRole("button", { name: "Keep the fixture" }));
      expect(screen.getByRole("button", { name: "Cancel this fixture" })).not.toBeNull();
      expect(cancelFixture).not.toHaveBeenCalled();
    });

    it("is offered for a fixture with a free-text opponent, but not while waiting for acceptance, live, or to a non-organiser", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "scheduled", teamBId: null, teamB: null, opponentName: "Riverside FC" }));
      renderPage();
      expect(await screen.findByRole("button", { name: "Cancel this fixture" })).not.toBeNull();
      cleanup();

      vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "scheduled", teamBAcceptedAt: null }));
      renderPage();
      await screen.findByRole("heading", { name: "Match day" });
      expect(screen.queryByRole("button", { name: "Cancel this fixture" })).toBeNull();
      cleanup();

      vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "live", teamBAcceptedAt: "2026-09-01T10:00:00.000Z" }));
      renderPage();
      await screen.findByRole("heading", { name: "Match in play" });
      expect(screen.queryByRole("button", { name: "Cancel this fixture" })).toBeNull();
      cleanup();

      vi.mocked(getUser).mockResolvedValueOnce(organiserProfile({ isTeamOrganiser: false }));
      vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "scheduled", teamBAcceptedAt: "2026-09-01T10:00:00.000Z" }));
      renderPage();
      await screen.findByRole("heading", { name: "Match day" });
      await waitFor(() => expect(getUser).toHaveBeenCalled());
      expect(screen.queryByRole("button", { name: "Cancel this fixture" })).toBeNull();
    });

    it("shows the server's 409 (it started meanwhile) and refreshes the fixture", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById)
        .mockResolvedValueOnce(fixture({ status: "scheduled", teamBAcceptedAt: "2026-09-01T10:00:00.000Z" }))
        .mockResolvedValueOnce(fixture({ status: "live", teamBAcceptedAt: "2026-09-01T10:00:00.000Z" }));
      vi.mocked(cancelFixture).mockRejectedValueOnce(
        new GrassrootsApiError('A fixture can only be cancelled before it starts (this fixture is "live")', { status: 409 }),
      );
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Cancel this fixture" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, cancel the fixture" }));
      expect((await screen.findByRole("alert")).textContent).toContain('"live"');
      expect(await screen.findByRole("heading", { name: "Match in play" })).not.toBeNull();
    });

    it("a cancelled fixture opened later is read-only: no start, no result, no cancel", async () => {
      seedSession(TOKEN);
      vi.mocked(getFixtureById).mockResolvedValueOnce(fixture({ status: "cancelled", teamBAcceptedAt: "2026-09-01T10:00:00.000Z" }));
      renderPage();
      expect(await screen.findByRole("heading", { name: "Fixture cancelled" })).not.toBeNull();
      expect(screen.queryByRole("button")).toBeNull();
    });
  });
});
