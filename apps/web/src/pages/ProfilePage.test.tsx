// Following AgeGateStep.test.tsx/ClubPickerStep.test.tsx's established
// pattern -- plain DOM assertions only, no @testing-library/jest-dom.
// Mocks src/api/users.ts and src/api/auth.ts rather than hitting a real
// network call. Session seeded directly into the in-memory session store, same
// approach as GuardianConsentPage.test.tsx.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import ProfilePage from "./ProfilePage";
import { UsersApiError } from "../api/users";
import type { UserProfile } from "../api/users";

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return {
    ...actual,
    getUser: vi.fn(),
    updateUser: vi.fn(),
    getFollowers: vi.fn(),
    getFollowing: vi.fn(),
  };
});

vi.mock("../api/auth", async () => {
  const actual = await vi.importActual<typeof import("../api/auth")>("../api/auth");
  return {
    ...actual,
    changePassword: vi.fn(),
    deactivateAccount: vi.fn(),
    deleteAccount: vi.fn(),
  };
});

// The pinned contest entry is covered by community/PinnedEntry.test.tsx; here only the wiring.
vi.mock("./community/PinnedEntry", () => ({
  default: (props: { userId: string; currentUserId: string }) => (
    <div data-testid="pinned-entry-stub">{`${props.userId}|${props.currentUserId}`}</div>
  ),
}));

// The tabs' own states are covered by profile/ProfilePostsTab.test.tsx; here only the wiring.
vi.mock("./profile/ProfilePostsTab", () => ({
  default: (props: { kind: string; userId: string }) => (
    <div data-testid="profile-posts-stub">{`${props.kind}:${props.userId}`}</div>
  ),
}));

// The tab's own states are covered by profile/SavedPostsTab.test.tsx; here only the wiring.
vi.mock("./profile/SavedPostsTab", () => ({
  default: (props: { userId: string }) => <div data-testid="saved-tab-stub">{props.userId}</div>,
}));

// The own-profile private line (B-060) is covered by profile/PrivateProfileNote.test.tsx; here only the wiring.
vi.mock("./profile/PrivateProfileNote", () => ({
  default: (props: { isMinor: boolean }) => <div data-testid="private-note-stub">{String(props.isMinor)}</div>,
}));

import { getUser, updateUser, getFollowers, getFollowing } from "../api/users";
import { seedSession, clearSession } from "../test/session";

function base64UrlEncode(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fakeAccessToken(sub = "user-1"): string {
  const header = base64UrlEncode({ alg: "none", typ: "JWT" });
  const payload = base64UrlEncode({ sub, role: "fan" });
  return `${header}.${payload}.signature`;
}

const BASE_PROFILE: UserProfile = {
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
  avatar: null,
  cover: null,
};

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getUser).mockReset();
  vi.mocked(updateUser).mockReset();
  vi.mocked(getFollowers).mockReset();
  vi.mocked(getFollowing).mockReset();
});

function LocationProbe() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <div>
      <p data-testid="location">{`${location.pathname}${location.search}`}</p>
      {/* Stands in for the browser Back button: MemoryRouter has no window.history. */}
      <button type="button" data-testid="history-back" onClick={() => navigate(-1)} />
    </div>
  );
}

function renderProfilePage(entry: string | string[] = "/profile") {
  const entries = Array.isArray(entry) ? entry : [entry];
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <ProfilePage />
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe("ProfilePage", () => {
  it("shows a log-in prompt and never calls GET /users/:id when no session exists", () => {
    renderProfilePage();

    expect(screen.getByText(/log in to view your profile/i)).not.toBeNull();
    expect(getUser).not.toHaveBeenCalled();
  });

  it("loads and renders the caller's own profile via GET /users/:id, using the id from the decoded access token", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);

    renderProfilePage();

    expect(await screen.findByText("Adeniyi Christiana")).not.toBeNull();
    expect(screen.getByText("Adeniyi")).not.toBeNull();
    expect(screen.queryByText("adeniyi@example.com")).toBeNull();
    expect(getUser).toHaveBeenCalledWith(expect.any(String), "user-1");
  });

  it("renders no empty meta line when the display name is empty (Decision Log #576)", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce({ ...BASE_PROFILE, displayName: "" });
    renderProfilePage();
    await screen.findByText("Adeniyi Christiana");
    const metas = Array.from(document.querySelectorAll(".profile-header__meta"));
    expect(metas.every((m) => (m.textContent ?? "").trim() !== "")).toBe(true);
    expect(metas).toHaveLength(1); // only "Member since"
  });

  it("mounts the own-profile private line with the account's age flag (B-060)", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce({ ...BASE_PROFILE, isMinor: true });
    renderProfilePage();
    expect((await screen.findByTestId("private-note-stub")).textContent).toBe("true");
  });

  it("shows the pinned contest entry for the owner on the Posts tab, and not on the Media tab", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);

    renderProfilePage();

    expect((await screen.findByTestId("pinned-entry-stub")).textContent).toBe("user-1|user-1");
    fireEvent.click(screen.getByRole("button", { name: "Media" }));
    expect(screen.queryByTestId("pinned-entry-stub")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Posts" }));
    expect(screen.getByTestId("pinned-entry-stub")).not.toBeNull();
  });

  it("offers a Saved tab that mounts the saved list only once it is opened", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);

    renderProfilePage();

    await screen.findByText("Adeniyi Christiana");
    expect(screen.getByRole("button", { name: "Saved" })).not.toBeNull();
    expect(screen.queryByTestId("saved-tab-stub")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Saved" }));
    expect((await screen.findByTestId("saved-tab-stub")).textContent).toBe("user-1");
    // Leaving the tab removes the saved list again.
    fireEvent.click(screen.getByRole("button", { name: "Media" }));
    expect(screen.queryByTestId("saved-tab-stub")).toBeNull();
  });

  it("lists the owner's own posts on the Posts tab and media on the Media tab, with no placeholder", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);

    renderProfilePage();

    expect((await screen.findByTestId("profile-posts-stub")).textContent).toBe("posts:user-1");
    expect(screen.queryByText(/available yet/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Media" }));
    expect(screen.getByTestId("profile-posts-stub").textContent).toBe("media:user-1");
    fireEvent.click(screen.getByRole("button", { name: "Saved" }));
    expect(screen.queryByTestId("profile-posts-stub")).toBeNull();
  });

  it("/profile?edit=1 opens the edit form straight away (the image-decision notification row lands here)", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce({
      ...BASE_PROFILE,
      avatar: { url: "u", status: "rejected", rejectionReason: "Not a clear photo of you" },
    });

    renderProfilePage("/profile?edit=1");

    expect(await screen.findByTestId("profile-image-avatar")).not.toBeNull();
    // The owner sees the moderator's reason on the rejected picture.
    expect(await screen.findByText(/Reason: Not a clear photo of you/)).not.toBeNull();
  });

  it("without ?edit=1 the edit form stays closed", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);

    renderProfilePage();

    await screen.findByRole("button", { name: "Edit Profile" });
    expect(screen.queryByTestId("profile-image-avatar")).toBeNull();
  });

  it("shows a guardian consent status link when the profile is a minor", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce({ ...BASE_PROFILE, isMinor: true });

    renderProfilePage();

    const link = await screen.findByRole("link", { name: /guardian consent status/i });
    expect(link.getAttribute("href")).toBe("/guardian-consent");
  });

  it("shows the guardian contact line, with a mail link, on a minor's own profile", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce({
      ...BASE_PROFILE,
      isMinor: true,
      guardianContact: { label: "Guardian contact", email: "guardian@example.com" },
    });

    renderProfilePage();

    const link = await screen.findByRole("link", { name: "guardian@example.com" });
    expect(link.getAttribute("href")).toBe("mailto:guardian@example.com");
    expect(link.closest("p")?.textContent).toBe("Guardian contact: guardian@example.com");
  });

  it("shows no guardian contact line on an adult's own profile", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce({ ...BASE_PROFILE, guardianContact: null });

    renderProfilePage();

    await screen.findByText("Adeniyi Christiana");
    expect(screen.queryByText(/guardian contact/i)).toBeNull();
  });

  it("loads followers via GET /users/:id/followers when the Followers link is clicked, and supports Load more", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);
    vi.mocked(getFollowers).mockResolvedValueOnce({
      items: [{ id: "f1", publicName: "Emeka John" }],
      nextCursor: "cursor-1",
    });
    vi.mocked(getFollowers).mockResolvedValueOnce({
      items: [{ id: "f2", publicName: "Abdul Yusuf" }],
      nextCursor: null,
    });

    renderProfilePage();
    await screen.findByText("Adeniyi Christiana");

    fireEvent.click(screen.getByRole("link", { name: "Followers" }));
    expect(await screen.findByText("Emeka John")).not.toBeNull();
    expect(getFollowers).toHaveBeenCalledWith(expect.any(String), "user-1");

    fireEvent.click(screen.getByRole("button", { name: /load more/i }));
    await waitFor(() => expect(screen.getByText("Abdul Yusuf")).not.toBeNull());
    expect(getFollowers).toHaveBeenLastCalledWith(expect.any(String), "user-1", "cursor-1");
  });

  it.each(["followers", "following"] as const)(
    "links each name in the %s list to that person's profile, and the viewer's own row is plain text",
    async (list) => {
      seedSession(fakeAccessToken("user-1"));
      vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);
      vi.mocked(list === "followers" ? getFollowers : getFollowing).mockResolvedValueOnce({
        items: [
          { id: "f1", publicName: "emeka_j" },
          { id: "user-1", publicName: "myself" },
        ],
        nextCursor: null,
      });

      renderProfilePage(`/profile?list=${list}`);

      const link = await screen.findByRole("link", { name: "emeka_j" });
      expect(link.getAttribute("href")).toBe("/users/f1");
      expect(screen.queryByRole("link", { name: "myself" })).toBeNull();
      expect(screen.getByText("myself")).not.toBeNull();
    },
  );

  it("renders Followers and Following as links to /profile?list=..., with no \"(view)\" text", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);

    renderProfilePage();
    await screen.findByText("Adeniyi Christiana");

    expect(screen.getByRole("link", { name: "Followers" }).getAttribute("href")).toBe("/profile?list=followers");
    expect(screen.getByRole("link", { name: "Following" }).getAttribute("href")).toBe("/profile?list=following");
    expect(screen.queryByText(/\(view\)/)).toBeNull();
  });

  it("opens the Following panel on load from ?list=following, and Close clears the query string and returns focus to the link", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);
    vi.mocked(getFollowing).mockResolvedValueOnce({ items: [{ id: "g1", publicName: "Tunde Bello" }], nextCursor: null });

    renderProfilePage("/profile?list=following");
    expect(await screen.findByText("Tunde Bello")).not.toBeNull();
    expect(getFollowing).toHaveBeenCalledWith(expect.any(String), "user-1");
    expect(getFollowers).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByText("Tunde Bello")).toBeNull());
    expect(screen.getByTestId("location").textContent).toBe("/profile");
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Following" }));
  });

  it("ignores an unknown ?list= value", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);

    renderProfilePage("/profile?list=bogus");
    await screen.findByText("Adeniyi Christiana");

    expect(getFollowers).not.toHaveBeenCalled();
    expect(getFollowing).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("closes the panel when the browser Back button is used", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);
    vi.mocked(getFollowers).mockResolvedValueOnce({ items: [{ id: "f1", publicName: "Emeka John" }], nextCursor: null });

    renderProfilePage();
    await screen.findByText("Adeniyi Christiana");

    fireEvent.click(screen.getByRole("link", { name: "Followers" }));
    expect(await screen.findByText("Emeka John")).not.toBeNull();
    expect(screen.getByTestId("location").textContent).toBe("/profile?list=followers");

    fireEvent.click(screen.getByTestId("history-back"));
    await waitFor(() => expect(screen.queryByText("Emeka John")).toBeNull());
    expect(screen.getByTestId("location").textContent).toBe("/profile");
  });

  it("opens Edit Profile with Bio, Country and Preferred Club editable and Date of Birth read-only, and saves only what changed via PATCH /users/:id", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);
    vi.mocked(updateUser).mockResolvedValueOnce({ ...BASE_PROFILE, publicName: "Adeniyi Okafor" });

    renderProfilePage();
    await screen.findByText("Adeniyi Christiana");

    fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }));

    expect((screen.getByLabelText(/Bio/) as HTMLTextAreaElement).disabled).toBe(false);
    expect((screen.getByLabelText(/Country/) as HTMLSelectElement).disabled).toBe(false);
    // Preferred Club is a catalogue picker now (Decision Log #904), not a text box.
    expect((screen.getByRole("button", { name: "Choose a club" }) as HTMLButtonElement).disabled).toBe(false);
    const dobField = screen.getByLabelText(/Date of Birth/) as HTMLInputElement;
    expect(dobField.readOnly).toBe(true);

    fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Okafor" } });
    fireEvent.click(screen.getByRole("button", { name: "Update Profile" }));

    await waitFor(() =>
      expect(updateUser).toHaveBeenCalledWith(expect.any(String), "user-1", { displayName: "Adeniyi Okafor" }),
    );
    expect(await screen.findByText("Adeniyi Okafor")).not.toBeNull();
  });

  it("shows an error message when saving fails, without closing the modal", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);
    vi.mocked(updateUser).mockRejectedValueOnce(new UsersApiError("Couldn't save those changes (500)."));

    renderProfilePage();
    await screen.findByText("Adeniyi Christiana");
    fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }));
    fireEvent.click(screen.getByRole("button", { name: "Update Profile" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/couldn.t save those changes/i);
  });
});
