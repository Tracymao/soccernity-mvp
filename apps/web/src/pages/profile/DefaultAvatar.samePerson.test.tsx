// Decision Log #932: for one person with no picture, the header, the profile page and the Edit profile
// dialog show the SAME default avatar (the staging check had the header say "OB" while the profile page and
// the dialog said "B"). The API module is mocked at its network edge; header, page, dialog and controls are real.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import ProfilePage from "../ProfilePage";
import Header from "../../layout/Header";
import type { UserProfile } from "../../api/users";

vi.mock("../../api/users", async () => {
  const actual = await vi.importActual<typeof import("../../api/users")>("../../api/users");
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
vi.mock("../../api/notifications", async () => {
  const actual = await vi.importActual<typeof import("../../api/notifications")>("../../api/notifications");
  return { ...actual, getUnreadCount: vi.fn().mockResolvedValue(0) };
});
vi.mock("../community/PinnedEntry", () => ({ default: () => null }));
vi.mock("./ProfilePostsTab", () => ({ default: () => null }));
vi.mock("./SavedPostsTab", () => ({ default: () => null }));

import { getUser } from "../../api/users";
import { seedSession, clearSession } from "../../test/session";

function b64(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const TOKEN = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: "user-1", role: "fan" })}.signature`;

// "Olu Bello": the header used to draw the displayName's "OB", the page and dialog the public name's "B".
const PROFILE: UserProfile = {
  id: "user-1",
  email: "olu@example.com",
  phone: null,
  displayName: "Olu Bello",
  username: "bello_10",
  publicName: "bello_10",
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

const DEFAULT = "svg.sn-default-avatar";

// The Edit profile dialog is a plain overlay (no dialog role): find it from its heading.
async function openedDialog(): Promise<HTMLElement> {
  const heading = await screen.findByRole("heading", { name: "Edit Profile" });
  return heading.closest(".edit-profile-modal") as HTMLElement;
}

function renderAll() {
  render(
    <MemoryRouter initialEntries={["/profile"]}>
      <Header />
      <ProfilePage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  clearSession();
  seedSession(TOKEN);
  vi.mocked(getUser).mockReset();
  vi.mocked(getUser).mockResolvedValue(PROFILE);
});
afterEach(cleanup);

describe("one default avatar for one person with no picture", () => {
  it("the header, the profile page and the Edit profile dialog draw the identical figure, with no letters", async () => {
    renderAll();
    const account = await screen.findByRole("button", { name: /^Account menu/ });
    await waitFor(() => expect(account.querySelector(DEFAULT)).not.toBeNull());
    const header = account.querySelector(DEFAULT)!.outerHTML;

    const pageAvatar = document.querySelector(".profile-header__avatar")!;
    expect(pageAvatar.querySelector(DEFAULT)!.outerHTML).toBe(header);
    expect(pageAvatar.textContent).toBe("");

    fireEvent.click(await screen.findByRole("button", { name: "Edit Profile" }));
    const dialog = await openedDialog();
    const frame = dialog.querySelector(".profile-image--avatar .profile-image__frame")!;
    expect(frame.querySelector(DEFAULT)!.outerHTML).toBe(header);
    expect(frame.textContent).toBe("");

    // Not one of the three draws the old initials.
    expect(account.textContent).toBe("");
    expect(within(dialog).queryByText("OB")).toBeNull();
    expect(within(dialog).queryByText("B")).toBeNull();
  });

  it("an approved picture still shows the picture, in all three places", async () => {
    vi.mocked(getUser).mockResolvedValue({
      ...PROFILE,
      avatar: { url: "https://cdn.example.test/me.jpg", status: "approved" },
    });
    renderAll();
    const account = await screen.findByRole("button", { name: /^Account menu/ });
    await waitFor(() => expect(account.querySelector("img")?.getAttribute("src")).toBe("https://cdn.example.test/me.jpg"));
    expect(document.querySelector(".profile-header__avatar img")?.getAttribute("src")).toBe("https://cdn.example.test/me.jpg");

    fireEvent.click(await screen.findByRole("button", { name: "Edit Profile" }));
    const dialog = await openedDialog();
    expect(dialog.querySelector(".profile-image--avatar .profile-image__frame img")?.getAttribute("src")).toBe(
      "https://cdn.example.test/me.jpg",
    );
    expect(account.querySelector(DEFAULT)).toBeNull();
    expect(document.querySelector(".profile-header__avatar svg")).toBeNull();
  });

  it("a broken picture falls back to the default avatar on the profile page and in the dialog", async () => {
    vi.mocked(getUser).mockResolvedValue({
      ...PROFILE,
      avatar: { url: "https://cdn.example.test/broken.jpg", status: "approved" },
    });
    renderAll();
    await waitFor(() => expect(document.querySelector(".profile-header__avatar img")).not.toBeNull());
    fireEvent.error(document.querySelector(".profile-header__avatar img")!);
    expect(document.querySelector(".profile-header__avatar img")).toBeNull();
    expect(document.querySelector(`.profile-header__avatar ${DEFAULT}`)).not.toBeNull();

    fireEvent.click(await screen.findByRole("button", { name: "Edit Profile" }));
    const dialog = await openedDialog();
    const img = dialog.querySelector(".profile-image--avatar .profile-image__frame img");
    expect(img).not.toBeNull();
    fireEvent.error(img!);
    expect(dialog.querySelector(`.profile-image--avatar .profile-image__frame ${DEFAULT}`)).not.toBeNull();
  });
});
