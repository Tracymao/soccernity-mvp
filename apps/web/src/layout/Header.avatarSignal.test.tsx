// Decision Log #928: the header avatar follows the signed-in person's own picture when the profile page reports
// a change (lib/ownAvatarSignal.ts), without a reload and without another request. The drawing rule is the one
// HeaderAvatarFace already had: only an APPROVED picture is drawn; anything else shows what no picture shows.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import Header from "./Header";
import type { ProfileImage, UserProfile } from "../api/users";

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return { ...actual, getUser: vi.fn() };
});
vi.mock("../api/notifications", async () => {
  const actual = await vi.importActual<typeof import("../api/notifications")>("../api/notifications");
  return { ...actual, getUnreadCount: vi.fn() };
});
vi.mock("../api/auth", async () => {
  const actual = await vi.importActual<typeof import("../api/auth")>("../api/auth");
  return { ...actual, logoutSession: vi.fn().mockResolvedValue(undefined) };
});
// The real signal, with each unsubscribe function recorded so "unsubscribes on unmount" can be seen directly.
const unsubscribes: Array<ReturnType<typeof vi.fn>> = [];
vi.mock("../lib/ownAvatarSignal", async () => {
  const actual = await vi.importActual<typeof import("../lib/ownAvatarSignal")>("../lib/ownAvatarSignal");
  return {
    ...actual,
    subscribeOwnAvatar: (listener: Parameters<typeof actual.subscribeOwnAvatar>[0]) => {
      const off = actual.subscribeOwnAvatar(listener);
      const spy = vi.fn(off);
      unsubscribes.push(spy);
      return spy;
    },
  };
});
import { getUser } from "../api/users";
import { getUnreadCount } from "../api/notifications";
import { emitOwnAvatar } from "../lib/ownAvatarSignal";
import { seedSession, clearSession } from "../test/session";

function base64Url(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const TOKEN = `${base64Url({ alg: "none" })}.${base64Url({ sub: "user-1", role: "fan" })}.sig`;

const OLD: ProfileImage = { url: "https://cdn.example.test/old.jpg", status: "approved" };
const NEW_APPROVED: ProfileImage = { url: "https://cdn.example.test/new.jpg", status: "approved" };
const NEW_PENDING: ProfileImage = { url: "https://signed.example.test/new.jpg", status: "pending" };
const NEW_REJECTED: ProfileImage = {
  url: "https://signed.example.test/new.jpg",
  status: "rejected",
  rejectionReason: "Not a clear photo of you",
};

const PROFILE: UserProfile = {
  id: "user-1",
  email: "adeniyi@example.com",
  phone: null,
  displayName: "Adeniyi Christiana",
  username: null,
  publicName: "Soccernity member",
  dateOfBirth: "1997-11-08",
  isMinor: false,
  role: "fan",
  verificationStatus: "verified",
  profileComplete: true,
  guardianConsentStatus: "not_applicable",
  nextStep: "none",
  createdAt: "2026-01-15T00:00:00.000Z",
  clubAffiliationId: null,
  isTeamOrganiser: false,
  representedClub: null,
  bio: null,
  preferredClub: null,
  profileCountry: null,
  avatar: OLD,
  cover: null,
};

function renderHeader() {
  return render(
    <MemoryRouter initialEntries={["/community"]}>
      <Header />
    </MemoryRouter>,
  );
}
const accountButton = () => screen.getByRole("button", { name: /^Account menu/ });
const avatarSrc = () => accountButton().querySelector("img")?.getAttribute("src") ?? null;
// The default avatar (Decision Log #932): the silhouette that replaced the owner's initials.
const hasDefaultAvatar = () => accountButton().querySelector("svg.sn-default-avatar") !== null;

async function renderLoadedHeader() {
  renderHeader();
  await waitFor(() => expect(avatarSrc()).toBe(OLD.url));
}

beforeEach(() => {
  clearSession();
  seedSession(TOKEN);
  unsubscribes.length = 0;
  vi.mocked(getUser).mockReset();
  vi.mocked(getUser).mockResolvedValue(PROFILE);
  vi.mocked(getUnreadCount).mockReset();
  vi.mocked(getUnreadCount).mockResolvedValue(0);
});
afterEach(cleanup);

describe("header avatar follows the person's own picture change", () => {
  it("an approved change shows the new picture, with no reload and no extra request", async () => {
    await renderLoadedHeader();
    expect(getUser).toHaveBeenCalledTimes(1);

    act(() => emitOwnAvatar(NEW_APPROVED));

    expect(avatarSrc()).toBe(NEW_APPROVED.url);
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("a replacement that is still pending draws no picture (the default avatar, as a reload would show)", async () => {
    await renderLoadedHeader();
    act(() => emitOwnAvatar(NEW_PENDING));
    expect(avatarSrc()).toBeNull();
    expect(hasDefaultAvatar()).toBe(true);
  });

  it("removal clears the picture", async () => {
    await renderLoadedHeader();
    act(() => emitOwnAvatar(null));
    expect(avatarSrc()).toBeNull();
    expect(hasDefaultAvatar()).toBe(true);
  });

  it("a rejected result clears the picture", async () => {
    await renderLoadedHeader();
    act(() => emitOwnAvatar(NEW_PENDING));
    act(() => emitOwnAvatar(NEW_REJECTED));
    expect(avatarSrc()).toBeNull();
    expect(hasDefaultAvatar()).toBe(true);
  });

  it("pending, then approved by the check, shows the approved picture", async () => {
    await renderLoadedHeader();
    act(() => emitOwnAvatar(NEW_PENDING));
    expect(avatarSrc()).toBeNull();
    act(() => emitOwnAvatar(NEW_APPROVED));
    expect(avatarSrc()).toBe(NEW_APPROVED.url);
  });

  it("changes only the avatar: the default avatar and the unread dot are as they were", async () => {
    vi.mocked(getUnreadCount).mockResolvedValue(3);
    await renderLoadedHeader();
    await waitFor(() => expect(accountButton().getAttribute("aria-label")).toBe("Account menu, 3 unread notifications"));
    act(() => emitOwnAvatar(null));
    expect(hasDefaultAvatar()).toBe(true);
    expect(accountButton().getAttribute("aria-label")).toBe("Account menu, 3 unread notifications");
    expect(accountButton().querySelector(".sn-header__avatar-dot")).not.toBeNull();
  });

  it("is silent: no alert or status message", async () => {
    await renderLoadedHeader();
    act(() => emitOwnAvatar(NEW_APPROVED));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("what the header ignores or survives", () => {
  it("ignores a signal that arrives before the profile has loaded (no half-empty copy)", async () => {
    let resolve!: (p: UserProfile) => void;
    vi.mocked(getUser).mockReturnValue(new Promise<UserProfile>((r) => (resolve = r)));
    renderHeader();
    // Still loading: the plain circle, nothing drawn.
    expect(accountButton().querySelector("img, svg.sn-default-avatar")).toBeNull();

    act(() => emitOwnAvatar(NEW_APPROVED));
    expect(accountButton().querySelector("img, svg.sn-default-avatar")).toBeNull();

    // The load that follows is what is shown: the early signal left nothing behind, and no default avatar flashes early.
    await act(async () => resolve({ ...PROFILE, avatar: null }));
    expect(avatarSrc()).toBeNull();
    expect(hasDefaultAvatar()).toBe(true);
  });

  it("unsubscribes on unmount, and a later signal does nothing", async () => {
    renderHeader();
    await waitFor(() => expect(avatarSrc()).toBe(OLD.url));
    expect(unsubscribes.length).toBeGreaterThan(0);
    const active = unsubscribes.slice();
    expect(active.every((off) => off.mock.calls.length === 0)).toBe(true);

    cleanup();

    expect(active.every((off) => off.mock.calls.length === 1)).toBe(true);
    expect(() => emitOwnAvatar(NEW_APPROVED)).not.toThrow();
    expect(document.querySelector(".sn-header__avatar-img")).toBeNull();
  });

  it("a signal with no Header mounted causes no error", () => {
    cleanup();
    expect(() => emitOwnAvatar(NEW_APPROVED)).not.toThrow();
    expect(() => emitOwnAvatar(null)).not.toThrow();
  });
});
