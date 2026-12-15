// B-230 (Decision Log #417 item 2, #468; Decision Log #932): the signed-in header avatar shows the
// default avatar (the person silhouette, components/DefaultAvatar) when there is no approved picture,
// desktop and mobile. It used to show the owner's initials; the Figma "Avatar - Initials" frames
// (6959:46000, 6961:45993, 6961:46102, 6962:45997) are out of date and need a Figma follow-up.
//
// Kept apart from Header.test.tsx (which covers navigation, the drawer and the
// dropdown) so this file only has to describe the avatar face.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import Header from "./Header";
import type { UserProfile } from "../api/users";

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
import { getUser } from "../api/users";
import { getUnreadCount } from "../api/notifications";
import { seedSession, clearSession } from "../test/session";

function base64Url(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
// A decodable { sub, role } token so Header's profile fetch fires.
const TOKEN = `${base64Url({ alg: "none" })}.${base64Url({ sub: "user-1", role: "fan" })}.sig`;

const BASE_PROFILE: UserProfile = {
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
  avatar: null,
  cover: null,
};

function profileWith(over: Partial<UserProfile>): UserProfile {
  return { ...BASE_PROFILE, ...over };
}

function setViewport(width: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
}

function renderHeader() {
  return render(
    <MemoryRouter initialEntries={["/community"]}>
      <Header />
    </MemoryRouter>,
  );
}

// The avatar's name is "Account menu", or "Account menu, N unread notification(s)" when there are unread ones
// (Decision Log #772), so the helper matches the start of the name.
function accountButton(): HTMLElement {
  return screen.getByRole("button", { name: /^Account menu/ });
}

const DEFAULT = "svg.sn-default-avatar";

// Waits until the avatar button holds the default avatar and no text at all (never initials).
async function expectDefaultAvatar() {
  await waitFor(() => expect(accountButton().querySelector(DEFAULT)).not.toBeNull());
  expect(accountButton().textContent).toBe("");
  expect(accountButton().querySelector("img")).toBeNull();
}

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  window.localStorage.clear();
  vi.mocked(getUser).mockReset();
  vi.mocked(getUnreadCount).mockReset();
  vi.mocked(getUnreadCount).mockResolvedValue(0);
});

// The same cases on both layouts: the Figma frame is one component for desktop
// and mobile (the mobile variant only differs in the navbar around it).
describe.each([
  ["desktop", 1200],
  ["mobile", 390],
])("header default avatar -- %s", (_label, width) => {
  beforeEach(() => {
    setViewport(width);
    seedSession(TOKEN);
  });

  it("shows the default avatar when there is no picture, whatever the name is", async () => {
    for (const displayName of ["Adeniyi Christiana", "Adeniyi", "", "   \t ", "Иван Петров", "李 小龙", "𠮷野 家"]) {
      vi.mocked(getUser).mockResolvedValueOnce(profileWith({ displayName }));
      renderHeader();
      await expectDefaultAvatar();
      cleanup();
    }
  });

  it("is the same figure for two different people (no per-person letters)", async () => {
    vi.mocked(getUser).mockResolvedValueOnce(profileWith({ displayName: "Adeniyi Christiana" }));
    renderHeader();
    await expectDefaultAvatar();
    const first = accountButton().querySelector(DEFAULT)!.outerHTML;
    cleanup();

    vi.mocked(getUser).mockResolvedValueOnce(profileWith({ displayName: "Olu Bello", publicName: "olu_b" }));
    renderHeader();
    await expectDefaultAvatar();
    expect(accountButton().querySelector(DEFAULT)!.outerHTML).toBe(first);
  });

  it("is decoration only: the button keeps its accessible name and the figure is hidden from it", async () => {
    vi.mocked(getUser).mockResolvedValueOnce(profileWith({}));
    renderHeader();
    await expectDefaultAvatar();
    expect(accountButton().getAttribute("aria-label")).toBe("Account menu");
    expect(accountButton().querySelector(DEFAULT)?.getAttribute("aria-hidden")).toBe("true");
  });

  it("shows an approved picture instead of the default avatar", async () => {
    vi.mocked(getUser).mockResolvedValueOnce(
      profileWith({ avatar: { url: "https://cdn.example.test/a.jpg", status: "approved" } }),
    );
    renderHeader();
    await waitFor(() => expect(accountButton().querySelector("img")).not.toBeNull());
    const img = accountButton().querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("https://cdn.example.test/a.jpg");
    expect(accountButton().textContent).toBe("");
    expect(accountButton().querySelector(DEFAULT)).toBeNull();
  });

  it.each(["pending", "rejected"] as const)(
    "a %s picture is not shown in the header: the owner sees the default avatar",
    async (status) => {
      vi.mocked(getUser).mockResolvedValueOnce(
        profileWith({ avatar: { url: "https://cdn.example.test/a.jpg", status } }),
      );
      renderHeader();
      await expectDefaultAvatar();
    },
  );

  it("an approved picture that cannot be loaded falls back to the default avatar", async () => {
    vi.mocked(getUser).mockResolvedValueOnce(
      profileWith({ avatar: { url: "https://cdn.example.test/broken.jpg", status: "approved" } }),
    );
    renderHeader();
    await waitFor(() => expect(accountButton().querySelector("img")).not.toBeNull());
    fireEvent.error(accountButton().querySelector("img")!);
    await expectDefaultAvatar();
  });

  it("shows nothing (the plain circle) while the profile is loading, so the figure does not flash", async () => {
    vi.mocked(getUser).mockReturnValueOnce(new Promise<never>(() => {}));
    renderHeader();
    expect(accountButton().textContent).toBe("");
    expect(accountButton().querySelector("img")).toBeNull();
    expect(accountButton().querySelector(DEFAULT)).toBeNull();
  });

  it("shows nothing if the profile fetch fails -- the header still works", async () => {
    vi.mocked(getUser).mockRejectedValueOnce(new Error("network"));
    renderHeader();
    await waitFor(() => expect(getUser).toHaveBeenCalledTimes(1));
    expect(accountButton().textContent).toBe("");
    expect(accountButton().querySelector(DEFAULT)).toBeNull();
  });

  it("keeps the unread dot next to the default avatar", async () => {
    vi.mocked(getUnreadCount).mockResolvedValue(3);
    vi.mocked(getUser).mockResolvedValueOnce(profileWith({}));
    renderHeader();
    await expectDefaultAvatar();
    await waitFor(() => expect(accountButton().querySelector(".sn-header__avatar-dot")).not.toBeNull());
  });

  it("logged out: there is no avatar and no default avatar", () => {
    clearSession();
    renderHeader();
    expect(screen.queryByRole("button", { name: /^Account menu/ })).toBeNull();
    expect(document.querySelector(DEFAULT)).toBeNull();
    expect(getUser).not.toHaveBeenCalled();
  });
});

// The account dropdown and the drawer identity block draw the same default avatar as the header
// (#932), so a person with a username sees the one figure in all three; the names stay as they were.
describe("the drawer and the dropdown use the same default avatar", () => {
  beforeEach(() => seedSession(TOKEN));

  it("mobile: the drawer identity block shows the public name and the default avatar, no letters", async () => {
    setViewport(390);
    vi.mocked(getUser).mockResolvedValueOnce(
      profileWith({ displayName: "Adeniyi Christiana", username: "nelson_iheagwam", publicName: "nelson_iheagwam" }),
    );
    renderHeader();
    await expectDefaultAvatar();

    fireEvent.click(accountButton());
    const drawer = screen.getByRole("dialog", { name: "Navigation" });
    expect(within(drawer).getByText("nelson_iheagwam")).not.toBeNull();
    expect(drawer.querySelector(`.sn-drawer__identity ${DEFAULT}`)).not.toBeNull();
    expect(within(drawer).queryByText("N")).toBeNull();
    expect(within(drawer).queryByText("AC")).toBeNull();
    // The header and the drawer draw the very same figure for the same person.
    expect(drawer.querySelector(`.sn-drawer__identity ${DEFAULT}`)!.outerHTML).toBe(
      accountButton().querySelector(DEFAULT)!.outerHTML,
    );
  });

  it("desktop: the account dropdown has no avatar letters or name added", async () => {
    setViewport(1200);
    vi.mocked(getUser).mockResolvedValueOnce(profileWith({}));
    renderHeader();
    await expectDefaultAvatar();
    fireEvent.click(accountButton());
    const menu = screen.getByRole("navigation", { name: "Account" });
    expect(within(menu).queryByText("AC")).toBeNull();
    expect(within(menu).queryByText("Adeniyi Christiana")).toBeNull();
  });
});
