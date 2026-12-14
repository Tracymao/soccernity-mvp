// Decision Log #928: every time the profile page is told a picture changed (EditProfileModal onImageChange ->
// ProfilePage handleImageChange), an AVATAR change is announced on the own-avatar signal so the app-shell header
// can follow; a cover change is not (the header does not show the cover). The API module is mocked at its
// network edge; page, modal, controls and (in the last test) Header are the real ones.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import ProfilePage from "./ProfilePage";
import Header from "../layout/Header";
import type { ProfileImage, UserProfile } from "../api/users";

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return {
    ...actual,
    getUser: vi.fn(),
    updateUser: vi.fn(),
    getFollowers: vi.fn(),
    getFollowing: vi.fn(),
    uploadProfileImage: vi.fn(),
    deleteProfileImage: vi.fn(),
  };
});
vi.mock("../api/notifications", async () => {
  const actual = await vi.importActual<typeof import("../api/notifications")>("../api/notifications");
  return { ...actual, getUnreadCount: vi.fn().mockResolvedValue(0) };
});
vi.mock("./community/PinnedEntry", () => ({ default: () => null }));
vi.mock("./profile/ProfilePostsTab", () => ({ default: () => null }));
vi.mock("./profile/SavedPostsTab", () => ({ default: () => null }));

import { getUser, uploadProfileImage, deleteProfileImage } from "../api/users";
import { subscribeOwnAvatar } from "../lib/ownAvatarSignal";
import { seedSession, clearSession } from "../test/session";

function b64(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const TOKEN = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: "user-1", role: "fan" })}.signature`;

const OLD_COVER: ProfileImage = { url: "https://public/old-cover.jpg", status: "approved" };
const OLD_AVATAR: ProfileImage = { url: "https://public/old-avatar.jpg", status: "approved" };
const NEW_AVATAR_PENDING: ProfileImage = { url: "https://signed/new-avatar.png", status: "pending" };
const NEW_AVATAR_APPROVED: ProfileImage = { url: "https://public/new-avatar.png", status: "approved" };
const NEW_AVATAR_REJECTED: ProfileImage = {
  url: "https://signed/new-avatar.png",
  status: "rejected",
  rejectionReason: "Not a clear photo of you",
};

const PROFILE: UserProfile = {
  id: "user-1",
  email: "adeniyi@example.com",
  phone: null,
  displayName: "Adeniyi Christiana",
  username: null,
  publicName: "Adeniyi Christiana",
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
  avatar: OLD_AVATAR,
  cover: OLD_COVER,
};

class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_url: string) {
    queueMicrotask(() => this.onload?.());
  }
}

const signal = vi.fn();
let unsubscribe: (() => void) | null = null;

function renderPage(withHeader = false) {
  render(
    <MemoryRouter initialEntries={["/profile"]}>
      {withHeader && <Header />}
      <ProfilePage />
    </MemoryRouter>,
  );
}
async function openEditor() {
  fireEvent.click(await screen.findByRole("button", { name: "Edit Profile" }));
  await screen.findByRole("heading", { name: "Edit Profile" });
}
function uploadAvatar() {
  const file = new File(["x"], "me.png", { type: "image/png" });
  fireEvent.change(screen.getByTestId("profile-image-avatar-input"), { target: { files: [file] } });
}
async function flush() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

beforeEach(() => {
  clearSession();
  seedSession(TOKEN);
  for (const fn of [getUser, uploadProfileImage, deleteProfileImage]) vi.mocked(fn).mockReset();
  vi.mocked(getUser).mockResolvedValue(PROFILE);
  vi.stubGlobal("Image", FakeImage);
  signal.mockReset();
  unsubscribe = subscribeOwnAvatar(signal);
});
afterEach(() => {
  unsubscribe?.();
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the profile page announces an avatar change", () => {
  it("upload: announces the new picture as the page now holds it (pending)", async () => {
    vi.mocked(uploadProfileImage).mockResolvedValue(NEW_AVATAR_PENDING);
    renderPage();
    await openEditor();
    expect(signal).not.toHaveBeenCalled();

    uploadAvatar();

    await waitFor(() => expect(signal).toHaveBeenCalledTimes(1));
    expect(signal).toHaveBeenCalledWith(NEW_AVATAR_PENDING);
  });

  it("removal: announces null", async () => {
    vi.mocked(deleteProfileImage).mockResolvedValue(undefined);
    renderPage();
    await openEditor();

    fireEvent.click(screen.getByRole("button", { name: "Remove picture" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove picture" })); // the confirm step

    await waitFor(() => expect(signal).toHaveBeenCalledTimes(1));
    expect(signal).toHaveBeenCalledWith(null);
  });

  it("the approved result of the check: announces the approved picture", async () => {
    vi.useFakeTimers();
    vi.mocked(getUser)
      .mockResolvedValueOnce({ ...PROFILE, avatar: NEW_AVATAR_PENDING }) // the page load
      .mockResolvedValue({ ...PROFILE, avatar: NEW_AVATAR_APPROVED }); // the control's check
    renderPage();
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }));
    await flush();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    await flush();

    expect(signal).toHaveBeenLastCalledWith(NEW_AVATAR_APPROVED);
  });

  it("the rejected result of the check: announces the rejected record (the header draws no picture for it)", async () => {
    vi.useFakeTimers();
    vi.mocked(getUser)
      .mockResolvedValueOnce({ ...PROFILE, avatar: NEW_AVATAR_PENDING })
      .mockResolvedValue({ ...PROFILE, avatar: NEW_AVATAR_REJECTED });
    renderPage();
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }));
    await flush();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    await flush();

    expect(signal).toHaveBeenLastCalledWith(NEW_AVATAR_REJECTED);
  });
});

describe("what the page does not announce", () => {
  it("a cover change emits nothing", async () => {
    vi.mocked(deleteProfileImage).mockResolvedValue(undefined);
    renderPage();
    await openEditor();

    fireEvent.click(screen.getByRole("button", { name: "Remove cover photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove cover photo" }));

    await waitFor(() => expect(document.querySelector(".profile-cover")).toBeNull());
    expect(signal).not.toHaveBeenCalled();
  });

  it("opening Edit profile and loading the page emit nothing", async () => {
    renderPage();
    await openEditor();
    expect(signal).not.toHaveBeenCalled();
  });
});

describe("page and header together (the real components)", () => {
  it("removing the picture on the profile page takes it off the header avatar, with no second profile request", async () => {
    vi.mocked(deleteProfileImage).mockResolvedValue(undefined);
    renderPage(true);
    const account = () => screen.getByRole("button", { name: /^Account menu/ });
    await waitFor(() => expect(account().querySelector("img")?.getAttribute("src")).toBe(OLD_AVATAR.url));
    const loads = vi.mocked(getUser).mock.calls.length; // header + page, once each

    await openEditor();
    fireEvent.click(screen.getByRole("button", { name: "Remove picture" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove picture" }));

    await waitFor(() => expect(account().querySelector("img")).toBeNull());
    expect(account().querySelector(".sn-header__avatar-initials")?.textContent).toBe("AC");
    expect(vi.mocked(getUser).mock.calls.length).toBe(loads);
  });
});
