// Decision Log #926: a picture or cover changed in Edit profile shows on the profile page behind it straight
// away, without "Update Profile" being pressed. Uploads, replaces and removals are already saved on the server,
// and the automatic approved / rejected result arrives later; ProfileImageControl reports each through
// onChange, EditProfileModal passes it up as onImageChange(kind, image), and ProfilePage merges it into its
// own profile. The API module is mocked at its network edge; page, modal and controls are the real ones.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import ProfilePage from "./ProfilePage";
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
vi.mock("./community/PinnedEntry", () => ({ default: () => null }));
vi.mock("./profile/ProfilePostsTab", () => ({ default: () => null }));
vi.mock("./profile/SavedPostsTab", () => ({ default: () => null }));

import { getUser, updateUser, uploadProfileImage, deleteProfileImage } from "../api/users";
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

// The browser's image loader, so an approved picture "loads" on demand (jsdom does not load images).
class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_url: string) {
    queueMicrotask(() => this.onload?.());
  }
}

const pageAvatar = () => document.querySelector(".profile-header__avatar-image")?.getAttribute("src") ?? null;
const pageCover = () => document.querySelector(".profile-cover")?.getAttribute("src") ?? null;
const controlPreview = (kind: "avatar" | "cover") =>
  screen.getByTestId(`profile-image-${kind}`).querySelector(".profile-image__preview")?.getAttribute("src") ?? null;

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/profile"]}>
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

beforeEach(() => {
  clearSession();
  seedSession(TOKEN);
  for (const fn of [getUser, updateUser, uploadProfileImage, deleteProfileImage]) vi.mocked(fn).mockReset();
  vi.mocked(getUser).mockResolvedValue(PROFILE);
  vi.stubGlobal("Image", FakeImage);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a change reported by the picture control reaches the profile page at once", () => {
  it("a new picture shows on the page without Update Profile being pressed", async () => {
    vi.mocked(uploadProfileImage).mockResolvedValue(NEW_AVATAR_PENDING);
    renderPage();
    await openEditor();
    expect(pageAvatar()).toBe(OLD_AVATAR.url);

    uploadAvatar();

    await waitFor(() => expect(pageAvatar()).toBe(NEW_AVATAR_PENDING.url));
    expect(pageCover()).toBe(OLD_COVER.url); // the other image is untouched
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("removing the cover takes it off the page at once", async () => {
    vi.mocked(deleteProfileImage).mockResolvedValue(undefined);
    renderPage();
    await openEditor();
    expect(pageCover()).toBe(OLD_COVER.url);

    fireEvent.click(screen.getByRole("button", { name: "Remove cover photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove cover photo" })); // the confirm step

    await waitFor(() => expect(pageCover()).toBeNull());
    expect(pageAvatar()).toBe(OLD_AVATAR.url);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("makes no sound and shows no message for it (the silent rule)", async () => {
    vi.mocked(uploadProfileImage).mockResolvedValue(NEW_AVATAR_PENDING);
    renderPage();
    await openEditor();
    uploadAvatar();
    await waitFor(() => expect(pageAvatar()).toBe(NEW_AVATAR_PENDING.url));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("Edit profile reopened shows the current images", () => {
  it("closing and reopening shows the new picture and the removed cover, not the first ones loaded", async () => {
    vi.mocked(uploadProfileImage).mockResolvedValue(NEW_AVATAR_PENDING);
    vi.mocked(deleteProfileImage).mockResolvedValue(undefined);
    renderPage();
    await openEditor();
    expect(controlPreview("cover")).toBe(OLD_COVER.url);

    uploadAvatar();
    await waitFor(() => expect(pageAvatar()).toBe(NEW_AVATAR_PENDING.url));
    fireEvent.click(screen.getByRole("button", { name: "Remove cover photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove cover photo" }));
    await waitFor(() => expect(pageCover()).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("heading", { name: "Edit Profile" })).toBeNull();
    await openEditor();

    expect(controlPreview("avatar")).toBe(NEW_AVATAR_PENDING.url);
    expect(screen.getByTestId("profile-image-cover").querySelector(".profile-image__preview")).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove cover photo" })).toBeNull();
  });
});

describe("unsaved text edits in the modal survive an image change", () => {
  it("a typed bio is still there after a picture upload, and is what Update Profile then sends", async () => {
    vi.mocked(uploadProfileImage).mockResolvedValue(NEW_AVATAR_PENDING);
    vi.mocked(updateUser).mockResolvedValue({ ...PROFILE, bio: "Left back, Sunday league", avatar: NEW_AVATAR_PENDING });
    renderPage();
    await openEditor();
    fireEvent.change(screen.getByLabelText("Bio"), { target: { value: "Left back, Sunday league" } });

    uploadAvatar();
    await waitFor(() => expect(pageAvatar()).toBe(NEW_AVATAR_PENDING.url));

    expect((screen.getByLabelText("Bio") as HTMLTextAreaElement).value).toBe("Left back, Sunday league");
    expect(updateUser).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Update Profile" }));
    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateUser).mock.calls[0][2]).toMatchObject({ bio: "Left back, Sunday league" });
  });
});

describe("the automatic result of the check reaches the page", () => {
  async function flush() {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
  }

  it("approved: the page swaps to the approved picture by itself", async () => {
    vi.useFakeTimers();
    vi.mocked(getUser)
      .mockResolvedValueOnce({ ...PROFILE, avatar: NEW_AVATAR_PENDING }) // the page load
      .mockResolvedValue({ ...PROFILE, avatar: NEW_AVATAR_APPROVED }); // the control's check
    renderPage();
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }));
    await flush();
    expect(pageAvatar()).toBe(NEW_AVATAR_PENDING.url);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    await flush();

    expect(pageAvatar()).toBe(NEW_AVATAR_APPROVED.url);
    expect(updateUser).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("rejected: the page holds the same picture record as the control, and the modal shows the reason", async () => {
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

    // The page holds the same picture record the control holds (status rejected), as a reload would give it.
    expect(screen.getByTestId("profile-image-avatar-reason").textContent).toContain("Not a clear photo of you");
    expect(pageAvatar()).toBe(NEW_AVATAR_REJECTED.url);
  });
});
