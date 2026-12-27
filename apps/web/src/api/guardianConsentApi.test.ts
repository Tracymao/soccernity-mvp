import { describe, it, expect, vi, afterEach } from "vitest";
import {
  AuthApiError,
  confirmGuardianConsent,
  declineGuardianConsent,
  reopenGuardianConsentRequest,
  resendOwnGuardianConsentRequest,
} from "./auth";

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("guardian consent decline/confirm client", () => {
  it("POSTs the token to /auth/guardian-consent/decline, unauthenticated", async () => {
    const fetchMock = mockFetch(200, { message: "Guardian consent declined." });
    await declineGuardianConsent("tok");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/auth\/guardian-consent\/decline$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ consentToken: "tok" });
    expect(init.headers.Authorization).toBeUndefined();
  });

  it("passes through a non-generic 400 message (already confirmed)", async () => {
    mockFetch(400, { message: "Consent for this account has already been confirmed. Request a withdrawal link instead." });
    await expect(declineGuardianConsent("tok")).rejects.toThrow(/already been confirmed/);
  });

  it("collapses the backend's generic rejection to the invalid-link message", async () => {
    mockFetch(400, { message: "Invalid or expired consent token" });
    await expect(declineGuardianConsent("tok")).rejects.toThrow(/invalid or has expired/i);
  });

  it("maps 429 to a rate-limit message and validation-array 400s to the generic one", async () => {
    mockFetch(429, {});
    await expect(declineGuardianConsent("tok")).rejects.toThrow(/too many attempts/i);
    mockFetch(400, { message: ["consentToken must be a UUID"] });
    await expect(confirmGuardianConsent("tok")).rejects.toBeInstanceOf(AuthApiError);
  });
});

describe("reopenGuardianConsentRequest (W1-C)", () => {
  it("POSTs to /auth/guardian-consent/reopen with the session and no body", async () => {
    const fetchMock = mockFetch(200, { message: "reopened" });
    await expect(reopenGuardianConsentRequest("access-token")).resolves.toEqual({ message: "reopened" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/auth\/guardian-consent\/reopen$/);
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer access-token");
    expect(init.body).toBeUndefined();
  });

  it("throws an AuthApiError carrying the status on a refusal (409, 429)", async () => {
    mockFetch(409, {});
    await expect(reopenGuardianConsentRequest("t")).rejects.toMatchObject({ status: 409 });
    mockFetch(429, {});
    await expect(reopenGuardianConsentRequest("t")).rejects.toBeInstanceOf(AuthApiError);
  });
});

describe("resendOwnGuardianConsentRequest (CH-H58)", () => {
  it("POSTs to /auth/guardian-consent/resend-request with the session and no body", async () => {
    const fetchMock = mockFetch(200, { message: "sent" });
    await expect(resendOwnGuardianConsentRequest("access-token")).resolves.toEqual({ message: "sent" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/auth\/guardian-consent\/resend-request$/);
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer access-token");
    expect(init.body).toBeUndefined();
  });

  it("carries the server's sentence on a 429 and the status on 404 / 409", async () => {
    mockFetch(429, { message: "Too many emails have been sent to your guardian. Please try again later." });
    await expect(resendOwnGuardianConsentRequest("t")).rejects.toMatchObject({
      status: 429,
      message: "Too many emails have been sent to your guardian. Please try again later.",
    });
    mockFetch(409, { message: "internal wording" });
    await expect(resendOwnGuardianConsentRequest("t")).rejects.toMatchObject({ status: 409, message: "Couldn't send that request (409)." });
    mockFetch(404, {});
    await expect(resendOwnGuardianConsentRequest("t")).rejects.toBeInstanceOf(AuthApiError);
  });
});
