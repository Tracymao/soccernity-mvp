// The tournament players client (TRN-3C). fetch is stubbed. The client copies only the fields it names, so a response
// that carries a real name, an email, an age or any other person field never reaches a page; and the guardian routes send
// no Authorization header.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addTournamentPlayer,
  approveGuardianConsent,
  declineGuardianConsent,
  getGuardianConsent,
  getGuardianWithdraw,
  getMyTournamentPlayers,
  getPublicSquad,
  listTournamentPlayers,
  withdrawGuardianConsent,
} from "./tournamentPlayers";
import { getPublicAreaTeams, TournamentsApiError } from "./tournaments";
import { storeSession } from "../lib/session";
import { clearSession } from "../test/session";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  clearSession();
});

const PERSON_FIELDS = { realName: "Dana Whitfield", email: "dana@example.com", dateOfBirth: "2011-05-02", age: 14, phone: "+44 7700 900123" };

describe("manager list and add", () => {
  it("keeps only the id, the names and the clearance of each player", async () => {
    fetchMock.mockResolvedValue(
      json({ items: [{ id: "p1", publicName: "kai_9", username: "kai_9", clearance: "awaiting_guardian", isMinor: true, ...PERSON_FIELDS }] }),
    );
    const rows = await listTournamentPlayers("tok", "team-1", "entry-1");
    expect(rows).toEqual([{ id: "p1", publicName: "kai_9", username: "kai_9", clearance: "awaiting_guardian" }]);
    expect(JSON.stringify(rows)).not.toMatch(/Dana|example\.com|2011|isMinor/);
  });

  it("sends the optional guardian phone as given and returns the API's notice untouched", async () => {
    fetchMock.mockResolvedValue(
      json({ id: "p2", publicName: "mia_keeper", username: "mia_keeper", clearance: "awaiting_guardian", notice: "This player’s guardian can’t be asked yet." }, 201),
    );
    const added = await addTournamentPlayer("tok", "team-1", "entry-1", "user-2", "+44 7700 900123");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ userId: "user-2", guardianPhone: "+44 7700 900123" });
    expect(added.notice).toBe("This player’s guardian can’t be asked yet.");
  });

  it("shows the API's refusal words as they come", async () => {
    fetchMock.mockResolvedValue(json({ message: "You can’t add this player.", code: "x" }, 403));
    await expect(addTournamentPlayer("tok", "team-1", "entry-1", "user-3")).rejects.toMatchObject({
      message: "You can’t add this player.",
      status: 403,
    });
  });
});

describe("the player's own list", () => {
  it("takes the born-on-or-after date from the API and drops any other person field", async () => {
    fetchMock.mockResolvedValue(
      json({
        items: [
          {
            id: "p1",
            tournamentId: "t1",
            tournamentName: "Cup",
            teamName: "Team",
            areaLabel: "County",
            areaName: "Alpha",
            bornOnOrAfter: "2009-03-15",
            clearance: "awaiting_player_consent",
            ageProofStatus: "approved",
            ageProofRejectReason: null,
            ageProofRejectSentence: null,
            consentNeeded: true,
            consentFrom: "self",
            consentStatements: ["You may play."],
            ...PERSON_FIELDS,
          },
        ],
      }),
    );
    const [row] = await getMyTournamentPlayers("tok");
    expect(row.bornOnOrAfter).toBe("2009-03-15");
    expect(row.consentFrom).toBe("self");
    expect(Object.keys(row)).not.toContain("realName");
    expect(JSON.stringify(row)).not.toMatch(/Dana|example\.com|"age"/);
  });
});

describe("guardian routes (no sign-in)", () => {
  it("reads the request with no Authorization header and returns the child's username only", async () => {
    fetchMock.mockResolvedValue(
      json({ tournamentName: "Cup", teamName: "Team", playerName: "@kai_9", statements: ["a", "b"], childRealName: "Kai Adeyemi", ...PERSON_FIELDS }),
    );
    const view = await getGuardianConsent("pid.secret");
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
    // The token travels in the X-Consent-Token header, never in the URL.
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/public\/tournament-consent$/);
    expect(fetchMock.mock.calls[0][1].headers["X-Consent-Token"]).toBe("pid.secret");
    expect(view).toEqual({ tournamentName: "Cup", teamName: "Team", playerName: "@kai_9", statements: ["a", "b"] });
  });

  it("reads the withdraw link with a GET, no-store and no Authorization header, copying only the three named fields", async () => {
    fetchMock.mockResolvedValue(json({ tournamentName: "Cup", teamName: "Team", playerName: "@kai_9", childRealName: "Kai Adeyemi", ...PERSON_FIELDS }));
    const view = await getGuardianWithdraw("pid.w");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/public\/tournament-consent\/withdraw$/);
    expect(init.headers["X-Consent-Token"]).toBe("pid.w");
    expect(init.method ?? "GET").toBe("GET");
    expect(init.cache).toBe("no-store");
    expect(init.headers.Authorization).toBeUndefined();
    expect(view).toEqual({ tournamentName: "Cup", teamName: "Team", playerName: "@kai_9" });
  });

  it("posts approve, decline and withdraw with the token in the body and no Authorization header", async () => {
    fetchMock.mockResolvedValue(json({ status: "ok" }));
    await approveGuardianConsent("tok.x", { emergencyName: "Dana", emergencyRelationship: "Parent", emergencyPhone: "+44 7700 900123" });
    await declineGuardianConsent("tok.x");
    await withdrawGuardianConsent("tok.x");
    const calls = fetchMock.mock.calls.map(([url, init]) => [url.replace(/^.*\/public/, "/public"), init.method, JSON.parse(init.body), init.headers.Authorization]);
    expect(calls).toEqual([
      ["/public/tournament-consent/approve", "POST", { token: "tok.x", emergencyName: "Dana", emergencyRelationship: "Parent", emergencyPhone: "+44 7700 900123" }, undefined],
      ["/public/tournament-consent/decline", "POST", { token: "tok.x" }, undefined],
      ["/public/tournament-consent/withdraw", "POST", { token: "tok.x" }, undefined],
    ]);
  });

  it("raises the 404 of a dead link with the API's words", async () => {
    fetchMock.mockResolvedValue(json({ message: "This link has expired or has already been used." }, 404));
    const error = await getGuardianConsent("nope").catch((e) => e);
    expect(error).toBeInstanceOf(TournamentsApiError);
    expect(error).toMatchObject({ status: 404, message: "This link has expired or has already been used." });
  });
});

describe("public squad and area teams", () => {
  it("returns usernames only and drops every other field on a squad member", async () => {
    fetchMock.mockResolvedValue(json({ players: [{ publicName: "kai_9", ...PERSON_FIELDS, id: "p1" }, { publicName: "" }, { ...PERSON_FIELDS }] }));
    const squad = await getPublicSquad("t1", "team-1");
    expect(squad).toEqual([{ publicName: "kai_9" }]);
  });

  it("sends the signed-in session when there is one, and nothing when signed out", async () => {
    const authorization = () => (fetchMock.mock.calls.at(-1)?.[1]?.headers as Record<string, string> | undefined)?.Authorization;
    fetchMock.mockResolvedValueOnce(json({ players: [] })).mockResolvedValueOnce(json({ players: [] }));
    await getPublicSquad("t1", "team-1");
    expect(authorization()).toBeUndefined();
    storeSession({ accessToken: "session-token" });
    await getPublicSquad("t1", "team-1");
    expect(authorization()).toBe("Bearer session-token");
  });

  it("keeps a team's id and players-shown flag and nothing else about a team", async () => {
    fetchMock.mockResolvedValue(
      json({
        areaName: "North",
        teams: [{ teamId: "team-1", name: "Northgate Rovers", city: "Wexley", playersShown: true, organiserEmail: "o@example.com", players: [{ realName: "Dana" }] }],
        nextCursor: null,
      }),
    );
    const result = await getPublicAreaTeams("t1", "a-n");
    expect(result.teams).toEqual([{ teamId: "team-1", name: "Northgate Rovers", city: "Wexley", playersShown: true }]);
  });
});
