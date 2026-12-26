// Decision Log #991: a sign-out the server has not confirmed is remembered, sent again, and blocks renewal.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { login, logoutSession } from "../api/auth";
import { useAuth, type Auth } from "./AuthContext";
import { clearStoredSession, getStoredAccessToken, storeSession } from "./session";
import { installSilentRefresh, restoreSession } from "./silentRefresh";
import { isSignOutPending, markSignOutPending } from "./signOutPending";

const API = "http://localhost:3000";
const realFetch = window.fetch;
let backend: ReturnType<typeof vi.fn>;

function json(status: number, body: unknown = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function calls(path: string) {
  return backend.mock.calls.filter(([url]) => url === `${API}${path}`);
}

function Probe({ onAuth }: { onAuth: (auth: Auth) => void }) {
  onAuth(useAuth());
  return null;
}

function signOutOnScreen() {
  let auth!: Auth;
  render(<Probe onAuth={(a) => (auth = a)} />);
  act(() => auth.signOut());
}

beforeEach(() => {
  window.localStorage.clear();
  backend = vi.fn();
  window.fetch = backend as unknown as typeof fetch;
  installSilentRefresh();
});

afterEach(() => {
  cleanup();
  window.fetch = realFetch;
});

describe("signing out", () => {
  it("is remembered until the server answers", async () => {
    let answer!: (response: Response) => void;
    backend.mockReturnValue(new Promise<Response>((resolve) => (answer = resolve)));
    storeSession({ accessToken: "a" });

    signOutOnScreen();
    expect(isSignOutPending()).toBe(true);

    answer(new Response(null, { status: 204 }));
    await vi.waitFor(() => expect(isSignOutPending()).toBe(false));
  });

  it.each([
    ["the network is down", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["the server answers 500", () => Promise.resolve(json(500))],
  ])("stays remembered when %s", async (_name, respond) => {
    backend.mockImplementation(respond);
    storeSession({ accessToken: "a" });

    signOutOnScreen();
    await vi.waitFor(() => expect(calls("/auth/logout")).toHaveLength(1));
    await Promise.resolve();

    expect(isSignOutPending()).toBe(true);
  });
});

describe("the next page load while a sign-out is pending", () => {
  it("does not renew the session and sends the sign-out again", async () => {
    markSignOutPending();
    backend.mockResolvedValue(new Response(null, { status: 204 }));

    await restoreSession();

    expect(calls("/auth/refresh")).toHaveLength(0);
    expect(calls("/auth/logout")).toHaveLength(1);
    expect(getStoredAccessToken()).toBeNull();
    await vi.waitFor(() => expect(isSignOutPending()).toBe(false));
  });

  it("stays signed out, and pending, while still offline", async () => {
    markSignOutPending();
    backend.mockRejectedValue(new TypeError("Failed to fetch"));

    await restoreSession();

    expect(calls("/auth/refresh")).toHaveLength(0);
    expect(getStoredAccessToken()).toBeNull();
    expect(isSignOutPending()).toBe(true);
  });
});

describe("a renewal already on its way at sign-out", () => {
  it("is not adopted, even when the sign-out has been confirmed by then", async () => {
    let answerRefresh!: (response: Response) => void;
    backend.mockImplementation((url: string) =>
      url === `${API}/auth/refresh`
        ? new Promise<Response>((resolve) => (answerRefresh = resolve))
        : Promise.resolve(new Response(null, { status: 204 })),
    );

    const restoring = restoreSession();
    await vi.waitFor(() => expect(calls("/auth/refresh")).toHaveLength(1));
    clearStoredSession();
    await logoutSession();
    answerRefresh(json(200, { accessToken: "late" }));
    await restoring;

    expect(getStoredAccessToken()).toBeNull();
  });
});

describe("signing in again", () => {
  it("ends the pending state", () => {
    markSignOutPending();
    storeSession({ accessToken: "new" });
    expect(isSignOutPending()).toBe(false);
  });

  it("is sent only after a sign-out still on its way has been answered", async () => {
    let answerLogout!: (response: Response) => void;
    backend.mockImplementation((url: string) =>
      url === `${API}/auth/logout`
        ? new Promise<Response>((resolve) => (answerLogout = resolve))
        : Promise.resolve(json(200, { accessToken: "new" })),
    );

    void logoutSession();
    const signingIn = login({ email: "a@example.com", password: "x" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(calls("/auth/login")).toHaveLength(0);

    answerLogout(new Response(null, { status: 204 }));
    await signingIn;
    expect(calls("/auth/login")).toHaveLength(1);
  });
});
