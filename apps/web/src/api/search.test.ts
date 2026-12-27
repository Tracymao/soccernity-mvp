// api/search.ts: a signed-in search carries the session, a signed-out one does not.
import { afterEach, describe, expect, it, vi } from "vitest";
import { searchAll, searchClubs, searchPosts, searchUsers } from "./search";
import { installSilentRefresh } from "../lib/silentRefresh";
import { getStoredAccessToken } from "../lib/session";
import { seedSession } from "../test/session";

const API = "http://localhost:3000";
const originalFetch = window.fetch;

type FetchInput = Parameters<typeof fetch>[0];
type FetchInit = Parameters<typeof fetch>[1];

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function tokenExpiringAt(seconds: number, sub = "u1"): string {
  return `h.${btoa(JSON.stringify({ sub, role: "fan", exp: seconds }))}.s`;
}

const inAnHour = () => Math.floor(Date.now() / 1000) + 3600;
const aMinuteAgo = () => Math.floor(Date.now() / 1000) - 60;

function authorizationOf(init: FetchInit): string | null {
  return new Headers(init?.headers).get("Authorization");
}

afterEach(() => {
  window.fetch = originalFetch;
});

const CALLS: Array<[string, () => Promise<unknown>, string]> = [
  ["all results", () => searchAll("sam"), "/search?q=sam"],
  ["people", () => searchUsers("sam", "c1", 5), "/search?q=sam&scope=users&cursor=c1&limit=5"],
  [
    "people, adults only",
    () => searchUsers("sam", undefined, 5, { adultsOnly: true }),
    "/search?q=sam&scope=users&limit=5&adultsOnly=true",
  ],
  ["clubs", () => searchClubs("sam"), "/search?q=sam&scope=clubs"],
  ["posts", () => searchPosts("sam"), "/search?q=sam&scope=posts"],
];

describe("search API client", () => {
  it.each(CALLS)("signed in, %s: sends the session's access token", async (_name, call, path) => {
    const token = tokenExpiringAt(inAnHour());
    seedSession(token);
    const fetchMock = vi.fn().mockResolvedValue(json(200, {}));
    window.fetch = fetchMock;

    await call();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}${path}`);
    expect(authorizationOf(fetchMock.mock.calls[0][1])).toBe(`Bearer ${token}`);
  });

  it.each(CALLS)("signed out, %s: sends the address only, with no Authorization header", async (_name, call, path) => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, {}));
    window.fetch = fetchMock;

    await call();

    expect(fetchMock.mock.calls).toEqual([[`${API}${path}`]]);
  });

  it("an expired access token is renewed before the search, which then carries the new one", async () => {
    const stale = tokenExpiringAt(aMinuteAgo());
    const fresh = tokenExpiringAt(inAnHour());
    seedSession(stale);
    const searched: Array<string | null> = [];
    const backend = vi.fn(async (input: FetchInput, init?: FetchInit) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { accessToken: fresh });
      if (url === `${API}/users/u1`) return json(authorizationOf(init) === `Bearer ${fresh}` ? 200 : 401, {});
      searched.push(authorizationOf(init));
      return json(200, { items: [], nextCursor: null });
    });
    window.fetch = backend as typeof window.fetch;
    installSilentRefresh();

    await searchUsers("sam");

    expect(searched).toEqual([`Bearer ${fresh}`]);
    expect(getStoredAccessToken()).toBe(fresh);
  });

  it("a session that can no longer be renewed searches as signed out", async () => {
    seedSession(tokenExpiringAt(aMinuteAgo()));
    const searched: FetchInit[] = [];
    const backend = vi.fn(async (input: FetchInput, init?: FetchInit) => {
      const url = String(input);
      if (url === `${API}/auth/refresh` || url === `${API}/users/u1`) return json(401, {});
      searched.push(init);
      return json(200, { items: [], nextCursor: null });
    });
    window.fetch = backend as typeof window.fetch;
    installSilentRefresh();

    await searchUsers("sam");

    expect(searched).toEqual([undefined]);
    expect(getStoredAccessToken()).toBeNull();
  });
});
