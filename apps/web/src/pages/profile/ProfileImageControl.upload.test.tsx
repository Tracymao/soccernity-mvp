// Decision Log #919: a profile picture or cover upload can never spin forever, and a 401 that survives the
// silent refresh says so. These run the REAL uploadProfileImage and the REAL installed silent-refresh wrapper
// against a fake backend (the avatar and the cropped cover share upload(), so the avatar stands in for both;
// the cover crop dialog needs a canvas that jsdom does not have).
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import ProfileImageControl from "./ProfileImageControl";
import { PROFILE_IMAGE_UPLOAD_TIMEOUT_MS, UPLOAD_TIMEOUT_MESSAGE } from "../../api/users";
import { installSilentRefresh, __resetSilentRefreshForTests } from "../../lib/silentRefresh";
import { initSessionChannel, getStoredAccessToken } from "../../lib/session";
import { clearSession, seedSession } from "../../test/session";

type FetchInit = NonNullable<Parameters<typeof fetch>[1]>;
const API = "http://localhost:3000";
const realFetch = window.fetch;
let backend: ReturnType<typeof vi.fn>;
const json = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const bearer = (init?: FetchInit) => new Headers(init?.headers).get("Authorization");
const never = (init?: FetchInit) =>
  new Promise<Response>((_, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
  });
const PENDING = { url: "https://img/c.jpg", status: "pending" };

beforeEach(() => {
  __resetSilentRefreshForTests();
  clearSession();
  backend = vi.fn();
  window.fetch = backend as unknown as typeof fetch;
  installSilentRefresh();
  initSessionChannel();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.fetch = realFetch;
});

function renderAvatar(accessToken = "old") {
  return render(<ProfileImageControl kind="avatar" accessToken={accessToken} userId="u1" image={null} />);
}
function choose() {
  const f = new File(["x"], "me.jpg", { type: "image/jpeg" });
  fireEvent.change(screen.getByTestId("profile-image-avatar-input"), { target: { files: [f] } });
}
const uploadingBar = () => screen.queryByRole("progressbar", { name: /^Uploading/ });
const alertText = () => screen.queryByRole("alert")?.textContent ?? null;

describe("a normal upload still finishes", () => {
  it("with a valid token: one POST, then the pending state", async () => {
    seedSession("good");
    backend.mockResolvedValue(json(201, { avatar: PENDING }));
    renderAvatar("good");
    choose();
    expect(await screen.findByRole("progressbar", { name: /Checking/ })).not.toBeNull();
    expect(uploadingBar()).toBeNull();
    expect(backend).toHaveBeenCalledTimes(1);
  });

  it("with a stale prop token: 401, one refresh, one replay (multipart body intact), then the pending state", async () => {
    seedSession("old");
    const bodies: unknown[] = [];
    backend.mockImplementation(async (url: string, init?: FetchInit) => {
      if (url === `${API}/auth/refresh`) return json(200, { accessToken: "new" });
      bodies.push(init?.body);
      return bearer(init) === "Bearer new" ? json(201, { avatar: PENDING }) : json(401, { message: "Unauthorized" });
    });
    renderAvatar("old");
    choose();
    expect(await screen.findByRole("progressbar", { name: /Checking/ })).not.toBeNull();
    expect(getStoredAccessToken()).toBe("new");
    expect(bodies).toHaveLength(2);
    expect(bodies.every((b) => b instanceof FormData && (b.get("file") as File).name === "me.jpg")).toBe(true);
  });
});

describe("every way the request can end leaves the uploading state", () => {
  it.each([
    [403, "Forbidden"],
    [413, "Too large"],
    [500, "Server error"],
  ])("a replay answering %i shows the server's message", async (status, message) => {
    seedSession("old");
    backend.mockImplementation(async (url: string, init?: FetchInit) =>
      url === `${API}/auth/refresh` ? json(200, { accessToken: "new" }) : bearer(init) === "Bearer new" ? json(status, { message }) : json(401),
    );
    renderAvatar("old");
    choose();
    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(alertText()).toBe(message);
    expect(uploadingBar()).toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).not.toBeNull();
  });

  it("a 401 that survives the refresh (replay 401) says the session ended and offers Sign in again", async () => {
    seedSession("old");
    backend.mockImplementation(async (url: string) =>
      url === `${API}/auth/refresh` ? json(200, { accessToken: "new" }) : json(401, { message: "Unauthorized" }),
    );
    renderAvatar("old");
    choose();
    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(alertText()).toMatch(/session ended/i);
    expect(alertText()).not.toBe("Unauthorized");
    expect(uploadingBar()).toBeNull();
    expect(screen.getByRole("link", { name: "Sign in again" }).getAttribute("href")).toBe("/login");
    expect(screen.getByRole("button", { name: "Try again" })).not.toBeNull();
    // one refresh, one replay: the wrapper's rules are untouched
    expect(backend.mock.calls.filter(([u]) => u === `${API}/auth/refresh`)).toHaveLength(1);
    expect(backend.mock.calls.filter(([u]) => u !== `${API}/auth/refresh`)).toHaveLength(2);
  });

  it("a rejected refresh returns the original 401: same message, session dropped", async () => {
    seedSession("old");
    backend.mockImplementation(async (url: string) =>
      url === `${API}/auth/refresh` ? json(401, { message: "No refresh cookie" }) : json(401, { message: "Unauthorized" }),
    );
    renderAvatar("old");
    choose();
    expect(await screen.findByRole("link", { name: "Sign in again" })).not.toBeNull();
    expect(getStoredAccessToken()).toBeNull();
    expect(uploadingBar()).toBeNull();
  });

  it("a network error shows the existing message and Try again", async () => {
    seedSession("good");
    backend.mockRejectedValue(new TypeError("Failed to fetch"));
    renderAvatar("good");
    choose();
    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(alertText()).toMatch(/reach the Soccernity server/);
    expect(uploadingBar()).toBeNull();
  });
});

describe("the 60 second safety net", () => {
  it("is 60 seconds", () => {
    expect(PROFILE_IMAGE_UPLOAD_TIMEOUT_MS).toBe(60_000);
  });

  it("a request that never answers: after 60 s the person sees the plain message, the request is aborted, and Try again works", async () => {
    vi.useFakeTimers();
    seedSession("good");
    let signal: AbortSignal | undefined;
    backend.mockImplementation((_url: string, init?: FetchInit) => {
      signal = init?.signal ?? undefined;
      return never(init);
    });
    renderAvatar("good");
    choose();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PROFILE_IMAGE_UPLOAD_TIMEOUT_MS - 1);
    });
    expect(uploadingBar()).not.toBeNull();
    expect(signal?.aborted).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2);
    });
    expect(uploadingBar()).toBeNull();
    expect(alertText()).toBe(UPLOAD_TIMEOUT_MESSAGE);
    expect(UPLOAD_TIMEOUT_MESSAGE).toBe("That took too long. Check your connection and try again.");
    expect(signal?.aborted).toBe(true);
    // the control is usable again: Try again opens the chooser, and a second upload goes through
    expect(screen.getByRole("button", { name: "Try again" })).not.toBeNull();
    backend.mockReset();
    backend.mockResolvedValue(json(201, { avatar: PENDING }));
    choose();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(screen.getByRole("progressbar", { name: /Checking/ })).not.toBeNull();
  });

  it("the founder's trace: 401, refresh, then a replay that never answers -> times out, no endless bar", async () => {
    vi.useFakeTimers();
    seedSession("old");
    const seen: string[] = [];
    backend.mockImplementation((url: string, init?: FetchInit) => {
      if (url === `${API}/auth/refresh`) return Promise.resolve(json(200, { accessToken: "new" }));
      seen.push(String(bearer(init)));
      return bearer(init) === "Bearer new" ? never(init) : Promise.resolve(json(401));
    });
    renderAvatar("old");
    choose();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PROFILE_IMAGE_UPLOAD_TIMEOUT_MS + 10);
    });
    expect(seen).toEqual(["Bearer old", "Bearer new"]);
    expect(uploadingBar()).toBeNull();
    expect(alertText()).toBe(UPLOAD_TIMEOUT_MESSAGE);
  });

  it("a refresh that never answers (the lock wait) also times out, and nothing is replayed after", async () => {
    vi.useFakeTimers();
    seedSession("old");
    let uploadPosts = 0;
    backend.mockImplementation((url: string, init?: FetchInit) => {
      if (url === `${API}/auth/refresh`) return never(init); // the wrapper's refresh has no signal of its own
      uploadPosts += 1;
      return Promise.resolve(json(401));
    });
    renderAvatar("old");
    choose();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PROFILE_IMAGE_UPLOAD_TIMEOUT_MS + 10);
    });
    expect(uploadingBar()).toBeNull();
    expect(alertText()).toBe(UPLOAD_TIMEOUT_MESSAGE);
    expect(uploadPosts).toBe(1);
  });
});

describe("Cancel still works", () => {
  it("cancels a request that is in flight: back to idle, no error, request aborted", async () => {
    seedSession("good");
    let signal: AbortSignal | undefined;
    backend.mockImplementation((_u: string, init?: FetchInit) => {
      signal = init?.signal ?? undefined;
      return never(init);
    });
    renderAvatar("good");
    choose();
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await screen.findByRole("button", { name: "Choose a picture" });
    expect(alertText()).toBeNull();
    expect(signal?.aborted).toBe(true);
  });

  it("cancels while the silent refresh is still waiting (the wrapper itself ignores the signal there)", async () => {
    seedSession("old");
    backend.mockImplementation((url: string, init?: FetchInit) =>
      url === `${API}/auth/refresh` ? never(init) : Promise.resolve(json(401)),
    );
    renderAvatar("old");
    choose();
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await screen.findByRole("button", { name: "Choose a picture" });
    expect(alertText()).toBeNull();
  });
});
