import { describe, it, expect, vi, afterEach } from "vitest";
import { ClubsApiError, listJoinedClubs } from "./clubs";

afterEach(() => vi.unstubAllGlobals());

const CLUB = { id: "club-z", name: "Zed Town FC", league: null, country: null, logoUrl: null, memberCount: 3, joined: true };

describe("listJoinedClubs (CH-H59)", () => {
  it("makes one request to GET /clubs/joined with the token and returns its items; it never walks GET /clubs", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ items: [CLUB, { ...CLUB, id: "club-d", disabled: true }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await listJoinedClubs("tok");

    expect(result.map((c) => c.id)).toEqual(["club-z", "club-d"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/clubs\/joined$/);
    expect(String(url)).not.toContain("cursor");
    expect((init as { headers: unknown }).headers).toEqual({ Authorization: "Bearer tok" });
  });

  it("returns an empty list when the person has joined nothing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [] }), { status: 200 })));
    await expect(listJoinedClubs("tok")).resolves.toEqual([]);
  });

  it("a non-OK answer throws a ClubsApiError carrying the status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    const err = await listJoinedClubs("tok").catch((e) => e);
    expect(err).toBeInstanceOf(ClubsApiError);
    expect(err.status).toBe(401);
  });

  it("a network failure throws a ClubsApiError", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(listJoinedClubs("tok")).rejects.toBeInstanceOf(ClubsApiError);
  });
});
