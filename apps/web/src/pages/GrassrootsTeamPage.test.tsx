// GrassrootsTeamPage (Grassroots — Public Team Page). Same conventions as
// ClubFanPage.test.tsx: plain DOM assertions, mocks src/api/grassroots.ts,
// session seeded into the in-memory session store. GET /teams/:id and
// GET /teams/:id/fixtures are real merged endpoints — exercising them
// live is services/api's e2e layer's job (test/grassroots.e2e-spec.ts).
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import GrassrootsTeamPage from "./GrassrootsTeamPage";
import { GrassrootsApiError, type Fixture, type GrassrootsTeam } from "../api/grassroots";
import type { UserProfile } from "../api/users";

vi.mock("../api/grassroots", async () => {
  const actual = await vi.importActual<typeof import("../api/grassroots")>("../api/grassroots");
  return { ...actual, getTeamById: vi.fn(), getTeamFixtures: vi.fn(), getWaitingFixtures: vi.fn(), acceptFixture: vi.fn(), declineFixture: vi.fn() };
});

// backend/team-organiser-flag — canManage additionally requires the
// caller's own User.isTeamOrganiser (fetched via GET /users/:id).
// Defaults to true below so the pre-existing organiser-affordance tests
// (gated on team.createdById === myId) still see the toolbar/Manage
// links; the flag's own effect gets a dedicated test.
vi.mock("../api/users", () => ({ getUser: vi.fn() }));
vi.mock("./grassroots/TeamRoster", () => ({ default: () => null }));

import { acceptFixture, declineFixture, getTeamById, getTeamFixtures, getWaitingFixtures } from "../api/grassroots";
import { getUser } from "../api/users";
import { seedSession, clearSession } from "../test/session";

function organiserProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: "org-1",
    email: "org-1@example.com",
    phone: null,
    displayName: "Organiser",
    username: null,
    publicName: "Organiser",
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

// A decodable fake JWT so the organiser check (team.createdById === the
// token's `sub`) can run. A plain "test-token" is not decodable, so with
// it the page always renders as a non-organiser (no toolbar).
function tokenFor(sub: string): string {
  return `x.${btoa(JSON.stringify({ sub, role: "user" }))}.y`;
}

const SURULERE: GrassrootsTeam = {
  id: "team-s",
  name: "Surulere United",
  city: "Lagos",
  leagueType: "informal",
  createdById: "org-1",
  verified: true,
};

function team(overrides: Partial<GrassrootsTeam> = {}): GrassrootsTeam {
  return { ...SURULERE, ...overrides };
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

const EMPTY_PAGE = { items: [], nextCursor: null };

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getTeamById).mockReset();
  vi.mocked(getTeamFixtures).mockReset().mockResolvedValue(EMPTY_PAGE);
  vi.mocked(getUser).mockReset().mockResolvedValue(organiserProfile());
  vi.mocked(getWaitingFixtures).mockReset().mockResolvedValue(EMPTY_PAGE);
  vi.mocked(acceptFixture).mockReset();
  vi.mocked(declineFixture).mockReset();
});

function renderPage(id = "team-s") {
  render(
    <MemoryRouter initialEntries={[`/grassroots/${id}`]}>
      <Routes>
        <Route path="/grassroots/:teamId" element={<GrassrootsTeamPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("GrassrootsTeamPage", () => {
  it("shows a log-in prompt and never calls the API with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to view this team/i)).not.toBeNull();
    expect(getTeamById).not.toHaveBeenCalled();
    expect(getTeamFixtures).not.toHaveBeenCalled();
  });

  it("renders the team header — name, city • type, verified badge", async () => {
    seedSession("test-token");
    vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);

    renderPage();

    expect(await screen.findByRole("heading", { name: "Surulere United" })).not.toBeNull();
    expect(screen.getByText("Lagos • Informal team")).not.toBeNull();
    expect(screen.getByText(/verified team/i)).not.toBeNull();
    expect(getTeamById).toHaveBeenCalledWith("test-token", "team-s");
    expect(getTeamFixtures).toHaveBeenCalledWith("test-token", "team-s");
  });

  it("shows the unverified badge for a non-verified team", async () => {
    seedSession("test-token");
    vi.mocked(getTeamById).mockResolvedValueOnce(team({ verified: false }));

    renderPage();

    expect(await screen.findByText(/community team · unverified/i)).not.toBeNull();
    expect(screen.queryByText(/verified team/i)).toBeNull();
  });

  it("splits fixtures into Upcoming and Results, with the score from this team's perspective", async () => {
    seedSession("test-token");
    vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getTeamFixtures).mockReset().mockResolvedValueOnce({
      items: [
        // Upcoming — registered opponent.
        fixture({ id: "u1", scheduledAt: "2026-09-12T15:00:00.000Z" }),
        // Result where THIS team is the away side (teamB): won 2–1, so
        // "our" score (scoreB) must render first.
        fixture({
          id: "r1",
          teamAId: "team-ik",
          teamBId: "team-s",
          scheduledAt: "2026-09-05T15:00:00.000Z",
          status: "full_time",
          teamA: fixtureTeam("team-ik", "Ikorodu Rangers"),
          teamB: fixtureTeam("team-s", "Surulere United"),
          result: { id: "res-1", scoreA: 1, scoreB: 2, enteredById: "org-1", enteredAt: "x" },
        }),
      ],
      nextCursor: null,
    });

    renderPage();

    expect(await screen.findByRole("heading", { name: "Upcoming fixtures" })).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Results" })).not.toBeNull();
    // Opponent is Ikorodu Rangers in both rows (the not-this-team side).
    expect(screen.getAllByText(/Ikorodu Rangers/).length).toBe(2);
    // Score is "our – theirs" → 2 - 1, outcome "Won".
    expect(screen.getByText(/2\s*-\s*1/)).not.toBeNull();
    expect(screen.getByText("Won")).not.toBeNull();
  });

  it("renders 'Opponent TBC' when a fixture has neither a registered teamB nor an opponentName", async () => {
    seedSession("test-token");
    vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getTeamFixtures).mockReset().mockResolvedValueOnce({
      items: [fixture({ id: "u2", teamBId: null, teamB: null, opponentName: null })],
      nextCursor: null,
    });

    renderPage();

    expect(await screen.findByText(/v\s+Opponent TBC/)).not.toBeNull();
  });

  it("renders the free-text opponentName when there is no registered teamB", async () => {
    seedSession("test-token");
    vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getTeamFixtures).mockReset().mockResolvedValueOnce({
      items: [fixture({ id: "u3", teamBId: null, teamB: null, opponentName: "Riverside FC" })],
      nextCursor: null,
    });

    renderPage();

    expect(await screen.findByText(/v\s+Riverside FC/)).not.toBeNull();
  });

  it("shows the 'No fixtures yet' empty state", async () => {
    seedSession("test-token");
    vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);

    renderPage();

    expect(await screen.findByText("No fixtures yet")).not.toBeNull();
  });

  it("keeps the page working when fixtures fail to load (header still renders)", async () => {
    seedSession("test-token");
    vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getTeamFixtures).mockReset().mockRejectedValueOnce(new GrassrootsApiError("boom", { status: 500 }));

    renderPage();

    expect(await screen.findByRole("heading", { name: "Surulere United" })).not.toBeNull();
    expect(screen.getByText(/couldn.t load this team.s fixtures/i)).not.toBeNull();
  });

  it("renders an honest 'Team not found' state on a 404, with a link back to /grassroots", async () => {
    seedSession("test-token");
    vi.mocked(getTeamById).mockRejectedValueOnce(
      new GrassrootsApiError("Couldn't load that team (404).", { status: 404 }),
    );

    renderPage("does-not-exist");

    expect(await screen.findByText(/team not found/i)).not.toBeNull();
    expect(screen.getAllByRole("link", { name: /teams/i }).length).toBeGreaterThan(0);
    expect(getTeamFixtures).not.toHaveBeenCalled();
  });

  it("shows a generic error (not 'not found') on a non-404 team failure", async () => {
    seedSession("test-token");
    vi.mocked(getTeamById).mockRejectedValueOnce(
      new GrassrootsApiError("Couldn't load that team (500).", { status: 500 }),
    );

    renderPage();

    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t load this team/i);
  });

  it("shows the organiser a 'Schedule a fixture' link and per-fixture 'Manage' links", async () => {
    seedSession(tokenFor("org-1")); // === createdById
    vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getTeamFixtures).mockReset().mockResolvedValueOnce({
      items: [fixture({ id: "u1" })],
      nextCursor: null,
    });

    renderPage();

    expect(await screen.findByRole("heading", { name: "Surulere United" })).not.toBeNull();
    // isTeamOrganiser is fetched asynchronously alongside the team/fixtures
    // load, so these links appear on a later tick — findAllByRole/findByRole
    // (not the synchronous getBy* variants) wait for that.
    const scheduleLinks = await screen.findAllByRole("link", { name: "Schedule a fixture" });
    expect(scheduleLinks.length).toBeGreaterThan(0);
    expect(scheduleLinks[0].getAttribute("href")).toBe("/grassroots/team-s/fixtures/new");
    expect((await screen.findByRole("link", { name: "Manage" })).getAttribute("href")).toBe(
      "/grassroots/fixtures/u1",
    );
    expect(getUser).toHaveBeenCalledWith(tokenFor("org-1"), "org-1");
  });

  it("does NOT show organiser affordances when isTeamOrganiser is false, even for the team's own createdById", async () => {
    seedSession(tokenFor("org-1")); // === createdById
    vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getTeamFixtures).mockReset().mockResolvedValueOnce({
      items: [fixture({ id: "u1" })],
      nextCursor: null,
    });
    vi.mocked(getUser).mockResolvedValueOnce(organiserProfile({ isTeamOrganiser: false }));

    renderPage();

    expect(await screen.findByRole("heading", { name: "Surulere United" })).not.toBeNull();
    // Give the async isTeamOrganiser fetch a tick to settle before asserting
    // its absence.
    await screen.findByText(/upcoming fixtures/i);
    expect(screen.queryByRole("link", { name: "Schedule a fixture" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Manage" })).toBeNull();
  });

  it("does NOT show organiser affordances to a non-organiser viewer", async () => {
    seedSession(tokenFor("someone-else"));
    vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getTeamFixtures).mockReset().mockResolvedValueOnce({
      items: [fixture({ id: "u1" })],
      nextCursor: null,
    });

    renderPage();

    expect(await screen.findByRole("heading", { name: "Surulere United" })).not.toBeNull();
    expect(screen.queryByRole("link", { name: "Schedule a fixture" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Manage" })).toBeNull();
  });

  describe("fixtures waiting for acceptance", () => {
    const WAITING = {
      id: "w1",
      scheduledAt: "2026-10-03T14:00:00.000Z",
      venue: "Hackney Marshes",
      teamA: { id: "team-ik", name: "Ikorodu Rangers" },
      teamB: { id: "team-s", name: "Surulere United" },
    };

    it("lists the waiting fixtures to the team's organiser, who can Accept; accepted, it moves to the fixtures", async () => {
      seedSession(tokenFor("org-1"));
      vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
      vi.mocked(getWaitingFixtures).mockResolvedValue({ items: [WAITING], nextCursor: null });
      const accepted = fixture({ id: "w1", teamAId: "team-ik", teamBId: "team-s", teamA: fixtureTeam("team-ik", "Ikorodu Rangers"), teamB: fixtureTeam("team-s", "Surulere United"), teamBAcceptedAt: "2026-10-01T10:00:00.000Z" });
      vi.mocked(acceptFixture).mockResolvedValue(accepted);

      renderPage();

      expect(await screen.findByRole("heading", { name: "Fixtures waiting for you" })).not.toBeNull();
      expect(screen.getByText(/v Ikorodu Rangers/)).not.toBeNull();
      expect(screen.getByText("Hackney Marshes")).not.toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Accept" }));

      await waitFor(() => expect(screen.queryByRole("heading", { name: "Fixtures waiting for you" })).toBeNull());
      expect(acceptFixture).toHaveBeenCalledWith(tokenFor("org-1"), "w1");
      expect(await screen.findByRole("heading", { name: "Upcoming fixtures" })).not.toBeNull();
    });

    it("keeps the fixture waiting and says so when accepting fails", async () => {
      seedSession(tokenFor("org-1"));
      vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
      vi.mocked(getWaitingFixtures).mockResolvedValue({ items: [WAITING], nextCursor: null });
      vi.mocked(acceptFixture).mockRejectedValue(new GrassrootsApiError("no", { status: 500 }));

      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Accept" }));

      expect(await screen.findByText("Couldn't accept that fixture. Please try again.")).not.toBeNull();
      expect(screen.getByRole("button", { name: "Accept" })).not.toBeNull();
    });

    describe("Decline", () => {
      const QUESTION = "Decline this fixture? It will be removed for both teams, and the organiser of Ikorodu Rangers is told.";

      it("asks once, and on Decline removes the row from the list", async () => {
        seedSession(tokenFor("org-1"));
        vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
        vi.mocked(getWaitingFixtures).mockResolvedValue({ items: [WAITING], nextCursor: null });
        vi.mocked(declineFixture).mockResolvedValue(undefined);

        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Decline" }));

        // nothing is sent until the question is answered
        expect(screen.getByText(QUESTION)).not.toBeNull();
        expect(declineFixture).not.toHaveBeenCalled();
        expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Yes, decline it" }));

        await waitFor(() => expect(screen.queryByRole("heading", { name: "Fixtures waiting for you" })).toBeNull());
        expect(declineFixture).toHaveBeenCalledTimes(1);
        expect(declineFixture).toHaveBeenCalledWith(tokenFor("org-1"), "w1");
        // it is not added to the team's fixtures
        expect(screen.queryByText(/v Ikorodu Rangers/)).toBeNull();
      });

      it("Keep the fixture closes the question, sends nothing and leaves the fixture waiting with Accept and Decline", async () => {
        seedSession(tokenFor("org-1"));
        vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
        vi.mocked(getWaitingFixtures).mockResolvedValue({ items: [WAITING], nextCursor: null });

        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
        fireEvent.click(screen.getByRole("button", { name: "Keep the fixture" }));

        expect(screen.queryByText(QUESTION)).toBeNull();
        expect(screen.getByRole("button", { name: "Accept" })).not.toBeNull();
        expect(screen.getByRole("button", { name: "Decline" })).not.toBeNull();
        expect(declineFixture).not.toHaveBeenCalled();
      });

      it("keeps the fixture waiting and says so when declining fails", async () => {
        seedSession(tokenFor("org-1"));
        vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
        vi.mocked(getWaitingFixtures).mockResolvedValue({ items: [WAITING], nextCursor: null });
        vi.mocked(declineFixture).mockRejectedValue(new GrassrootsApiError("no", { status: 500 }));

        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
        fireEvent.click(screen.getByRole("button", { name: "Yes, decline it" }));

        expect(await screen.findByText("Couldn't decline that fixture. Please try again.")).not.toBeNull();
        expect(screen.getByRole("heading", { name: "Fixtures waiting for you" })).not.toBeNull();
        expect(screen.getByText(/v Ikorodu Rangers/)).not.toBeNull();
      });
    });

    it("only shows the waiting fixtures that are against THIS team", async () => {
      seedSession(tokenFor("org-1"));
      vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
      vi.mocked(getWaitingFixtures).mockResolvedValue({
        items: [{ ...WAITING, teamB: { id: "other-team", name: "Other FC" } }],
        nextCursor: null,
      });
      renderPage();
      await screen.findByRole("heading", { name: "Surulere United" });
      await waitFor(() => expect(getWaitingFixtures).toHaveBeenCalled());
      expect(screen.queryByRole("heading", { name: "Fixtures waiting for you" })).toBeNull();
    });

    it("never asks for the waiting list, or shows it, to someone who is not the team's organiser", async () => {
      seedSession(tokenFor("someone-else"));
      vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
      renderPage();
      await screen.findByRole("heading", { name: "Surulere United" });
      expect(getWaitingFixtures).not.toHaveBeenCalled();
      expect(screen.queryByRole("heading", { name: "Fixtures waiting for you" })).toBeNull();
    });

    it("shows the creating organiser 'Waiting for [team] to accept' on their own list, and nothing once accepted", async () => {
      seedSession(tokenFor("org-1"));
      vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
      vi.mocked(getTeamFixtures).mockReset().mockResolvedValueOnce({
        items: [
          fixture({ id: "wait", teamBAcceptedAt: null }),
          fixture({ id: "done", teamBAcceptedAt: "2026-10-01T10:00:00.000Z", teamB: fixtureTeam("team-x", "Accepted FC") }),
          fixture({ id: "free", teamBId: null, teamB: null, opponentName: "Riverside FC", teamBAcceptedAt: null }),
        ],
        nextCursor: null,
      });
      renderPage();
      expect(await screen.findByText("Waiting for Ikorodu Rangers to accept")).not.toBeNull();
      expect(screen.queryByText("Waiting for Accepted FC to accept")).toBeNull();
      expect(screen.getAllByText(/to accept$/)).toHaveLength(1);
    });

    it("does not show the 'Waiting for' label to a visitor who is not the organiser", async () => {
      seedSession(tokenFor("someone-else"));
      vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
      vi.mocked(getTeamFixtures).mockReset().mockResolvedValueOnce({
        items: [fixture({ id: "wait", teamBAcceptedAt: null })],
        nextCursor: null,
      });
      renderPage();
      await screen.findByRole("heading", { name: "Upcoming fixtures" });
      expect(screen.queryByText(/to accept$/)).toBeNull();
    });
  });

  it("marks a cancelled fixture CANCELLED on the team page", async () => {
    seedSession(tokenFor("someone-else"));
    vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getTeamFixtures).mockReset().mockResolvedValueOnce({
      items: [fixture({ id: "c1", status: "cancelled", teamBAcceptedAt: "2026-10-01T10:00:00.000Z" })],
      nextCursor: null,
    });
    renderPage();
    expect(await screen.findByText("CANCELLED")).not.toBeNull();
    expect(screen.queryByText("SCHEDULED")).toBeNull();
  });

  it("gives the organiser no Manage link on a cancelled fixture, and keeps it on the others", async () => {
    seedSession(tokenFor("org-1"));
    vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getTeamFixtures).mockReset().mockResolvedValueOnce({
      items: [
        fixture({ id: "c1", status: "cancelled", teamBAcceptedAt: "2026-10-01T10:00:00.000Z" }),
        fixture({ id: "u1", teamBAcceptedAt: "2026-10-01T10:00:00.000Z" }),
      ],
      nextCursor: null,
    });
    renderPage();
    expect(await screen.findByText("CANCELLED")).not.toBeNull();
    const manage = await screen.findAllByRole("link", { name: "Manage" });
    expect(manage.map((link) => link.getAttribute("href"))).toEqual(["/grassroots/fixtures/u1"]);
  });

  it("writes a fixture as 'v {team}' with a single space, waiting and upcoming alike", async () => {
    seedSession(tokenFor("org-1"));
    vi.mocked(getTeamById).mockResolvedValueOnce(SURULERE);
    vi.mocked(getTeamFixtures).mockReset().mockResolvedValueOnce({ items: [fixture({ id: "u1" })], nextCursor: null });
    vi.mocked(getWaitingFixtures).mockReset().mockResolvedValueOnce({
      items: [
        {
          id: "w1",
          scheduledAt: "2026-09-19T15:00:00.000Z",
          venue: null,
          teamA: { id: "team-ik", name: "Ikorodu Rangers" },
          teamB: { id: "team-s", name: "Surulere United" },
        },
      ],
      nextCursor: null,
    });
    renderPage();
    await screen.findByRole("button", { name: "Accept" });
    const names = [...document.querySelectorAll(".grassroots-fixture__name")].map((n) => n.textContent);
    expect(names).toEqual(["v Ikorodu Rangers", "v Ikorodu Rangers"]);
  });
});

// Founder decision 2026-12-30: a fixture the other registered team has not accepted is tagged AWAITING REPLY.
describe("GrassrootsTeamPage: the tag on a fixture waiting for the other team", () => {
  async function renderWith(overrides: Partial<Fixture>, createdById = "org-1") {
    seedSession(tokenFor("org-1"));
    vi.mocked(getTeamById).mockResolvedValueOnce(team({ createdById }));
    vi.mocked(getTeamFixtures).mockResolvedValueOnce({ items: [fixture(overrides)], nextCursor: null });
    renderPage();
    await screen.findByText("Teslim Balogun Stadium");
    return document.querySelector(".grassroots-pill")!.textContent!.trim();
  }

  it("says AWAITING REPLY to the organiser, and keeps the waiting line", async () => {
    expect(await renderWith({ teamBAcceptedAt: null })).toBe("AWAITING REPLY");
    expect(await screen.findByText("Waiting for Ikorodu Rangers to accept")).not.toBeNull();
    expect(document.querySelector(".grassroots-pill")!.className).toBe("grassroots-pill");
  });

  it("says AWAITING REPLY to someone who does not organise the team", async () => {
    expect(await renderWith({ teamBAcceptedAt: null }, "someone-else")).toBe("AWAITING REPLY");
    expect(screen.queryByText(/to accept/)).toBeNull();
  });

  it.each([
    ["an accepted fixture", { teamBAcceptedAt: "2026-09-01T10:00:00.000Z" }, "SCHEDULED"],
    ["a response without teamBAcceptedAt", {}, "SCHEDULED"],
    ["a team that is not registered", { teamBId: null, teamB: null, teamBAcceptedAt: null, opponentName: "Riverside FC" }, "SCHEDULED"],
    ["a live match", { status: "live" as const, teamBAcceptedAt: null }, "LIVE"],
    ["a cancelled fixture", { status: "cancelled" as const, teamBAcceptedAt: null }, "CANCELLED"],
    ["a played fixture", { status: "full_time" as const, teamBAcceptedAt: null, result: { scoreA: 1, scoreB: 0 } as Fixture["result"] }, "FULL TIME"],
  ])("leaves the tag on %s as it was", async (_name, overrides, expected) => {
    seedSession(tokenFor("org-1"));
    vi.mocked(getTeamById).mockResolvedValueOnce(team());
    vi.mocked(getTeamFixtures).mockResolvedValueOnce({ items: [fixture(overrides)], nextCursor: null });
    renderPage();
    await waitFor(() => expect(document.querySelector(".grassroots-pill")).not.toBeNull());
    expect(document.querySelector(".grassroots-pill")!.textContent!.trim()).toBe(expected);
  });
});
