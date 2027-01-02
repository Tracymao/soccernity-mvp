// GrassrootsScheduleFixturePage. Mocks src/api/grassroots.ts; session
// seeded into the in-memory session store as a decodable fake JWT so the organiser
// guard (team.createdById === token `sub`) can run. GET /teams/:id,
// GET /teams?city= and POST /fixtures are real merged endpoints —
// exercised live by services/api's e2e layer.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import GrassrootsScheduleFixturePage from "./GrassrootsScheduleFixturePage";
import { GrassrootsApiError, type Fixture, type GrassrootsTeam } from "../api/grassroots";
import type { UserProfile } from "../api/users";

vi.mock("../api/grassroots", async () => {
  const actual = await vi.importActual<typeof import("../api/grassroots")>("../api/grassroots");
  return { ...actual, getTeamById: vi.fn(), listTeams: vi.fn(), createFixture: vi.fn() };
});

// backend/team-organiser-flag — the "loaded" (schedulable) state now also
// requires the caller's own User.isTeamOrganiser (fetched via
// GET /users/:id). Defaults to true below so the pre-existing schedule-flow
// tests (gated on team.createdById === myId) still see the form.
vi.mock("../api/users", () => ({ getUser: vi.fn() }));

import { getTeamById, listTeams, createFixture } from "../api/grassroots";
import { getUser } from "../api/users";
import { seedSession, clearSession } from "../test/session";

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

function tokenFor(sub: string): string {
  return `x.${btoa(JSON.stringify({ sub, role: "user" }))}.y`;
}

const MY_TEAM: GrassrootsTeam = {
  id: "team-s",
  name: "Surulere United",
  city: "Lagos",
  leagueType: "informal",
  createdById: "me",
  verified: false,
};

function fixtureTeam(id: string, name: string) {
  return { id, name, city: "Lagos", verified: false };
}

function scheduledFixture(overrides: Partial<Fixture> = {}): Fixture {
  return {
    id: "fx-new",
    teamAId: "team-s",
    teamBId: null,
    opponentName: "Riverside FC",
    scheduledAt: "2099-10-01T15:00:00.000Z",
    venue: null,
    status: "scheduled",
    teamA: fixtureTeam("team-s", "Surulere United"),
    teamB: null,
    result: null,
    ...overrides,
  };
}

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getTeamById).mockReset().mockResolvedValue(MY_TEAM);
  vi.mocked(listTeams).mockReset().mockResolvedValue({ items: [], nextCursor: null });
  vi.mocked(createFixture).mockReset();
  vi.mocked(getUser).mockReset().mockResolvedValue(organiserProfile());
});

function renderPage(teamId = "team-s") {
  render(
    <MemoryRouter initialEntries={[`/grassroots/${teamId}/fixtures/new`]}>
      <Routes>
        <Route path="/grassroots/:teamId/fixtures/new" element={<GrassrootsScheduleFixturePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("GrassrootsScheduleFixturePage", () => {
  it("shows a log-in prompt with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to schedule a fixture/i)).not.toBeNull();
    expect(getTeamById).not.toHaveBeenCalled();
  });

  it("blocks a non-organiser with a clear message", async () => {
    seedSession(tokenFor("someone-else"));
    renderPage();
    expect(await screen.findByText(/only schedule fixtures for a team you registered/i)).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Schedule fixture" })).toBeNull();
  });

  // backend/team-organiser-flag: the team's own createdById alone is no
  // longer sufficient — isTeamOrganiser must also be true. In practice the
  // two are always in lockstep (the flag flips in the same transaction
  // team creation does), so this exercises the defensive AND, not a real
  // reachable-in-production gap.
  it("blocks the team's own createdById when isTeamOrganiser is false", async () => {
    seedSession(tokenFor("me")); // === MY_TEAM.createdById
    vi.mocked(getUser).mockResolvedValueOnce(organiserProfile({ isTeamOrganiser: false }));
    renderPage();
    expect(await screen.findByText(/only schedule fixtures for a team you registered/i)).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Schedule fixture" })).toBeNull();
  });

  it("refuses a match date that has passed, without calling the server", async () => {
    seedSession(tokenFor("me"));
    renderPage();
    fireEvent.change(await screen.findByLabelText("Match date"), { target: { value: "2020-10-01" } });
    fireEvent.change(screen.getByLabelText("Kick-off time"), { target: { value: "15:00" } });
    fireEvent.submit(screen.getByRole("button", { name: "Schedule fixture" }).closest("form") as HTMLFormElement);
    expect((await screen.findByRole("alert")).textContent).toContain("Choose a date and time that has not passed yet.");
    expect(createFixture).not.toHaveBeenCalled();
  });

  it("schedules a free-text opponent and shows the confirmation", async () => {
    seedSession(tokenFor("me"));
    vi.mocked(createFixture).mockResolvedValueOnce(scheduledFixture());

    renderPage();
    await screen.findByRole("heading", { name: "Schedule a fixture" });

    fireEvent.click(screen.getByRole("radio", { name: "Other team" }));
    fireEvent.change(screen.getByLabelText("Opponent name"), { target: { value: "Riverside FC" } });
    fireEvent.change(screen.getByLabelText("Match date"), { target: { value: "2099-10-01" } });
    fireEvent.change(screen.getByLabelText("Kick-off time"), { target: { value: "15:00" } });

    fireEvent.click(screen.getByRole("button", { name: "Schedule fixture" }));

    await waitFor(() => expect(createFixture).toHaveBeenCalledTimes(1));
    const arg = vi.mocked(createFixture).mock.calls[0][1];
    expect(arg.teamAId).toBe("team-s");
    expect(arg.opponentName).toBe("Riverside FC");
    expect(arg.teamBId).toBeUndefined();

    expect(await screen.findByRole("heading", { name: "Fixture scheduled" })).not.toBeNull();
    expect(screen.getByRole("link", { name: "Manage this fixture" }).getAttribute("href")).toBe(
      "/grassroots/fixtures/fx-new",
    );
  });

  it("schedules a 'decide later' fixture (neither teamBId nor opponentName)", async () => {
    seedSession(tokenFor("me"));
    vi.mocked(createFixture).mockResolvedValueOnce(scheduledFixture({ opponentName: null }));

    renderPage();
    await screen.findByRole("heading", { name: "Schedule a fixture" });

    fireEvent.click(screen.getByRole("radio", { name: "Decide later" }));
    fireEvent.change(screen.getByLabelText("Match date"), { target: { value: "2099-10-01" } });
    fireEvent.change(screen.getByLabelText("Kick-off time"), { target: { value: "15:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Schedule fixture" }));

    await waitFor(() => expect(createFixture).toHaveBeenCalledTimes(1));
    const arg = vi.mocked(createFixture).mock.calls[0][1];
    expect(arg.teamBId).toBeUndefined();
    expect(arg.opponentName).toBeUndefined();
  });

  it("keeps Schedule disabled until date and time are set", async () => {
    seedSession(tokenFor("me"));
    renderPage();
    await screen.findByRole("heading", { name: "Schedule a fixture" });

    const btn = () => screen.getByRole("button", { name: "Schedule fixture" }) as HTMLButtonElement;
    expect(btn().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Match date"), { target: { value: "2099-10-01" } });
    expect(btn().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Kick-off time"), { target: { value: "15:00" } });
    expect(btn().disabled).toBe(false);
  });

  it("surfaces a guardian-consent 403 with a link to /guardian-consent", async () => {
    seedSession(tokenFor("me"));
    vi.mocked(createFixture).mockRejectedValueOnce(
      new GrassrootsApiError("This account is awaiting guardian consent and cannot access this feature yet.", {
        status: 403,
        code: "guardian_consent_pending",
      }),
    );

    renderPage();
    await screen.findByRole("heading", { name: "Schedule a fixture" });
    fireEvent.click(screen.getByRole("radio", { name: "Decide later" }));
    fireEvent.change(screen.getByLabelText("Match date"), { target: { value: "2099-10-01" } });
    fireEvent.change(screen.getByLabelText("Kick-off time"), { target: { value: "15:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Schedule fixture" }));

    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(screen.getByRole("link", { name: /consent status/i }).getAttribute("href")).toBe("/guardian-consent");
  });

  // ---- Pre-publication sensitive-content screen ----

  async function fillOtherOpponentForm() {
    seedSession(tokenFor("me"));
    renderPage();
    await screen.findByRole("heading", { name: "Schedule a fixture" });
    fireEvent.click(screen.getByRole("radio", { name: "Other team" }));
    fireEvent.change(screen.getByLabelText("Opponent name"), { target: { value: "Riverside FC" } });
    fireEvent.change(screen.getByLabelText("Match date"), { target: { value: "2099-10-01" } });
    fireEvent.change(screen.getByLabelText("Kick-off time"), { target: { value: "15:00" } });
    fireEvent.change(screen.getByLabelText("Venue (optional)"), { target: { value: "St Mary Church Hall" } });
  }

  function flaggedVenue() {
    return new GrassrootsApiError("This looks like it may mention something sensitive about someone.", {
      status: 422,
      code: "sensitive_content_review_required",
      flaggedFields: [{ field: "venue", categories: ["religion"] }],
    });
  }

  it("a 422 from the screen shows confirm-or-edit (naming the flagged field), not an error", async () => {
    vi.mocked(createFixture).mockRejectedValueOnce(flaggedVenue());
    await fillOtherOpponentForm();
    fireEvent.click(screen.getByRole("button", { name: "Schedule fixture" }));

    expect(await screen.findByText(/may mention something sensitive about someone/i)).not.toBeNull();
    expect(screen.getByText(/Flagged: Venue/)).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Schedule fixture" })).toBeNull();
    expect(vi.mocked(createFixture).mock.calls[0][1]).not.toHaveProperty("confirmSensitive");
  });

  it("'Share anyway' resends the same fixture with confirmSensitive: true", async () => {
    vi.mocked(createFixture).mockRejectedValueOnce(flaggedVenue()).mockResolvedValueOnce(scheduledFixture());
    await fillOtherOpponentForm();
    fireEvent.click(screen.getByRole("button", { name: "Schedule fixture" }));
    fireEvent.click(await screen.findByRole("button", { name: "Share anyway" }));

    await waitFor(() => expect(createFixture).toHaveBeenCalledTimes(2));
    expect(vi.mocked(createFixture).mock.calls[1][1]).toMatchObject({
      venue: "St Mary Church Hall",
      confirmSensitive: true,
    });
    expect(await screen.findByRole("heading", { name: "Fixture scheduled" })).not.toBeNull();
  });

  it("editing the venue withdraws the warning so a confirmation can't cover new text", async () => {
    vi.mocked(createFixture).mockRejectedValueOnce(flaggedVenue());
    await fillOtherOpponentForm();
    fireEvent.click(screen.getByRole("button", { name: "Schedule fixture" }));
    await screen.findByRole("button", { name: "Share anyway" });

    fireEvent.change(screen.getByLabelText("Venue (optional)"), { target: { value: "Hackney Marshes" } });

    expect(screen.queryByRole("button", { name: "Share anyway" })).toBeNull();
    expect(screen.getByRole("button", { name: "Schedule fixture" })).not.toBeNull();
    expect(createFixture).toHaveBeenCalledTimes(1);
  });
});
