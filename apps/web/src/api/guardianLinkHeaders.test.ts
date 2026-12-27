// The guardian's team and featured-clip pages read their link token from the link's fragment (or ?token= for links already
// sent) and send it to the API in the X-Consent-Token header, so it is never in a request URL. fetch is stubbed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getGuardianRosterRequest } from "./grassrootsRoster";
import { getGuardianFeature } from "./talents";

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("guardian reads send the token in a header", () => {
  it("the team request: no token in the URL, no Authorization header, the token in X-Consent-Token", async () => {
    fetchMock.mockResolvedValue(json({ childName: "@kid", teamName: "T", teamCity: "C", organiserName: "@o" }));
    await getGuardianRosterRequest("row.secret");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/public\/grassroots\/membership-approval$/);
    expect(url).not.toContain("secret");
    expect(init.method).toBe("GET");
    expect(init.headers["X-Consent-Token"]).toBe("row.secret");
    expect(init.headers.Authorization).toBeUndefined();
  });

  it("the featured clip request: no token in the URL, the token in X-Consent-Token", async () => {
    fetchMock.mockResolvedValue(json({ name: "@kid", status: "pending", expired: false, withdrawnByAuthor: false, mediaUrl: null }));
    await getGuardianFeature("post.secret");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/public\/talents\/guardian-feature$/);
    expect(url).not.toContain("secret");
    expect(init.headers["X-Consent-Token"]).toBe("post.secret");
    expect(init.headers.Authorization).toBeUndefined();
  });
});
