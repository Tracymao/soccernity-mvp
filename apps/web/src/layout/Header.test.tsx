// Following AgeGateStep.test.tsx / ProfilePage.test.tsx's established
// pattern -- plain DOM assertions, no @testing-library/jest-dom. Session
// seeded directly into sessionStorage; viewport width set on
// window.innerWidth (jsdom lets useIsMobile read it directly -- see
// useIsMobile.ts).
//
// Header.tsx / navigation.ts had NO test file before this (Phase 2 of the
// navbar correction, Decision Log #161).
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import Header from "./Header";
import { primaryNavItems, drawerNavItems, accountMenuItems, loggedOutDrawerNavItems } from "./navigation";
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
import { logoutSession } from "../api/auth";
import { getUnreadCount } from "../api/notifications";
import { seedSession, clearSession, heldAccessToken } from "../test/session";

// A real, decodable { sub, role } access token (base64url), matching
// ProfilePage.test.tsx's helper. The other tests deliberately use a
// non-decodable string so Header's profile fetch never fires there.
function base64Url(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodableToken(sub = "user-1"): string {
  return `${base64Url({ alg: "none" })}.${base64Url({ sub, role: "fan" })}.sig`;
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

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="pathname">{location.pathname}</div>;
}

function renderHeader(path = "/community") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Header />
      <LocationProbe />
    </MemoryRouter>,
  );
}

function setViewport(width: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
}

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  window.localStorage.clear();
  setViewport(1200);
  vi.mocked(getUser).mockReset();
  vi.mocked(getUnreadCount).mockReset();
  // Default to 0 unless a test overrides it -- keeps every pre-existing
  // test's assertions (no badge, no dot) true without having to touch
  // each one individually.
  vi.mocked(getUnreadCount).mockResolvedValue(0);
});

describe("navigation config", () => {
  it("is the canonical Figma icon order: Sports Hub, Blog, Community, Leaderboard, Bants, Clubs, Grassroots, Scouting, Academy", () => {
    expect(primaryNavItems.map((i) => i.label)).toEqual([
      "Sports Hub",
      "Blog",
      "Community",
      "Leaderboard",
      "Bants",
      "Clubs",
      "Grassroots",
      "Scouting",
      "Academy",
    ]);
    expect(primaryNavItems.find((i) => i.label === "Blog")?.to).toBe("/blog");
    expect(primaryNavItems.find((i) => i.label === "Clubs")?.to).toBe("/clubs");
  });

  it("adds Scouting and Academy as the last two desktop icon-nav items, tinted, pointing at /scouting and /academy (Decision Log #284)", () => {
    const scouting = primaryNavItems[primaryNavItems.length - 2];
    const academy = primaryNavItems[primaryNavItems.length - 1];
    expect(scouting.label).toBe("Scouting");
    expect(scouting.to).toBe("/scouting");
    expect(scouting.tinted).toBe(true);
    expect(academy.label).toBe("Academy");
    expect(academy.to).toBe("/academy");
    expect(academy.tinted).toBe(true);
  });

  it("does NOT add Scouting or Academy to the mobile drawer or account dropdown (navbar only, Decision Log #284)", () => {
    expect(drawerNavItems.some((i) => i.label === "Scouting" || i.label === "Academy")).toBe(false);
    expect(accountMenuItems.some((i) => i.label === "Scouting" || i.label === "Academy")).toBe(false);
  });

  it("labels the news/blog pillar 'Blog', never 'News' (Decision Log #165)", () => {
    expect(primaryNavItems.some((i) => i.label === "News")).toBe(false);
    expect(drawerNavItems.some((i) => i.label === "News")).toBe(false);
  });

  it("drawer order matches the live Figma Navigation Drawer (Decision Log #162/#266/#282/#287/#288)", () => {
    expect(drawerNavItems.map((i) => i.label)).toEqual([
      "Community",
      "Notifications",
      "Sports Hub",
      "Blog",
      "Bants",
      "Leaderboard",
      "Contest",
      "Clubs",
      "Groups",
      "Grassroots",
      "Settings",
    ]);
  });

  it("does NOT have a Profile row -- folded into the identity block instead (Decision Log #287/#288)", () => {
    expect(drawerNavItems.some((i) => i.label === "Profile")).toBe(false);
  });

  it("does NOT have a Home row (Decision Log #282 -- the header logo already links home)", () => {
    expect(drawerNavItems.some((i) => i.label === "Home")).toBe(false);
    expect(drawerNavItems.some((i) => i.to === "/")).toBe(false);
  });

  it("the Groups drawer item points at /groups and is available (Decision Log #1/#281/#282, sprint-3/community-groups-frontend)", () => {
    const groups = drawerNavItems.find((i) => i.label === "Groups");
    expect(groups?.to).toBe("/groups");
    // `available` omitted => defaults to true (route exists in router.tsx).
    expect(groups?.available).toBeUndefined();
  });

  it("the Groups account-dropdown item points at /groups and is available (Decision Log #1/#281/#282, sprint-3/community-groups-frontend)", () => {
    const groups = accountMenuItems.find((i) => i.label === "Groups");
    expect(groups?.to).toBe("/groups");
    expect(groups?.available).toBeUndefined();
  });

  it("the Grassroots drawer item points at /grassroots and is available", () => {
    const grassroots = drawerNavItems.find((i) => i.label === "Grassroots");
    expect(grassroots?.to).toBe("/grassroots");
    // `available` omitted => defaults to true (route exists in router.tsx).
    expect(grassroots?.available).toBeUndefined();
  });

  it("adds Grassroots as a tinted desktop icon-nav item, -> /grassroots (Decision Log #272), before Scouting/Academy (Decision Log #284)", () => {
    const grassroots = primaryNavItems[primaryNavItems.length - 3];
    expect(grassroots.label).toBe("Grassroots");
    expect(grassroots.to).toBe("/grassroots");
    expect(grassroots.tinted).toBe(true);
  });
});

describe("Header -- logged out", () => {
  it("renders the nine icon nav links and a Login button, no avatar", () => {
    renderHeader();

    for (const item of primaryNavItems) {
      expect(screen.getByRole("link", { name: item.label })).not.toBeNull();
    }
    expect(screen.getByRole("link", { name: "Login" }).getAttribute("href")).toBe("/login");
    expect(screen.queryByRole("button", { name: "Account menu" })).toBeNull();
  });

  it("renders a 'Blog' nav link and no 'News' link", () => {
    renderHeader();
    expect(screen.getByRole("link", { name: "Blog" }).getAttribute("href")).toBe("/blog");
    expect(screen.queryByRole("link", { name: "News" })).toBeNull();
  });

  it("points the Clubs nav link at /clubs", () => {
    renderHeader();
    expect(screen.getByRole("link", { name: "Clubs" }).getAttribute("href")).toBe("/clubs");
  });
});

describe("Header -- logged in (desktop)", () => {
  beforeEach(() => {
    seedSession("header.payload.sig");
  });

  it("renders the avatar and no Login button", () => {
    renderHeader();
    expect(screen.getByRole("button", { name: "Account menu" })).not.toBeNull();
    expect(screen.queryByRole("link", { name: "Login" })).toBeNull();
  });

  it("the top-bar messages icon is a real, enabled link to /messages (Decision Log #277)", () => {
    renderHeader();
    const messages = screen.getByRole("link", { name: "Messages" });
    expect(messages.getAttribute("href")).toBe("/messages");
    expect(messages.getAttribute("aria-disabled")).toBeNull();
  });

  it("opens the account dropdown (not the drawer) with Profile / Notification / Settings / Groups / Log out", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));

    const menu = screen.getByRole("navigation", { name: "Account" });
    // The rows are plain links and one button in a labelled navigation region (Decision Log #772: it no longer
    // declares role="menu" / "menuitem"); Profile is the one real link.
    expect(within(menu).getByRole("link", { name: "Profile" }).getAttribute("href")).toBe(
      "/profile",
    );
    // Notification now resolves (sprint-3/notification-centre-to-code,
    // Decision Log #291).
    expect(within(menu).getByRole("link", { name: "Notification" }).getAttribute("href")).toBe(
      "/notifications",
    );
    // Settings resolves as of sprint-2/privacy-settings-to-code (-> /settings).
    expect(within(menu).getByRole("link", { name: "Settings" }).getAttribute("href")).toBe(
      "/settings",
    );
    // Groups now resolves (sprint-3/community-groups-frontend, Decision
    // Log #1/#281/#282) -> a real link.
    expect(within(menu).getByRole("link", { name: "Groups" }).getAttribute("href")).toBe("/groups");
    // CH-H52: the Contest link, signed-in only (the account dropdown is not rendered when logged out).
    expect(within(menu).getByRole("link", { name: "Contest" }).getAttribute("href")).toBe("/contest");
    expect(within(menu).getByRole("button", { name: "Log out" })).not.toBeNull();
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
  });

  it("shows no unread badge or avatar dot when the unread count is 0 (Decision Log #291)", async () => {
    renderHeader();
    await waitFor(() => expect(getUnreadCount).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));

    expect(screen.getByRole("link", { name: "Notification" }).textContent).toBe("Notification");
    expect(document.querySelector(".sn-header__avatar-dot")).toBeNull();
  });

  it("calls getUnreadCount with the caller's own access token", async () => {
    renderHeader();
    await waitFor(() => expect(getUnreadCount).toHaveBeenCalledWith("header.payload.sig"));
  });

  it("shows a real unread badge on the account dropdown's Notification row, and the avatar dot, when the count is > 0 (Decision Log #291)", async () => {
    vi.mocked(getUnreadCount).mockResolvedValue(3);
    renderHeader();
    await waitFor(() => expect(document.querySelector(".sn-header__avatar-dot")).not.toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Account menu, 3 unread notifications" }));

    const row = screen.getByRole("link", { name: /Notification/ });
    expect(within(row).getByText("3")).not.toBeNull();
  });

  it("logs out: clears the session and navigates to /", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Log out" }));

    expect(heldAccessToken()).toBeNull();
    expect(screen.getByTestId("pathname").textContent).toBe("/");
    expect(screen.getByRole("link", { name: "Login" })).not.toBeNull();
  });

  // B-017 / B-246: logout revokes the refresh COOKIE server-side (POST /auth/logout;
  // script never holds the refresh token, so nothing is passed) and clears the
  // in-memory access token.
  it("logs out: calls POST /auth/logout (cookie) with no token from script, then clears the in-memory token", () => {
    vi.mocked(logoutSession).mockClear();
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Log out" }));

    expect(logoutSession).toHaveBeenCalledTimes(1);
    expect(vi.mocked(logoutSession).mock.calls[0]).toEqual([]);
    expect(heldAccessToken()).toBeNull();
  });

  it("signs the header out when ANOTHER tab signs out (the session store changes, no navigation)", () => {
    renderHeader();
    expect(screen.queryByRole("link", { name: "Login" })).toBeNull();

    act(() => clearSession());

    expect(screen.getByRole("link", { name: "Login" })).not.toBeNull();
  });

  it("a mousedown inside the open menu does not close it before the item's own click fires", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const profile = screen.getByRole("link", { name: "Profile" });

    fireEvent.mouseDown(profile);
    expect(screen.getByRole("navigation", { name: "Account" })).not.toBeNull();

    fireEvent.click(profile);
    expect(screen.queryByRole("navigation", { name: "Account" })).toBeNull();
    expect(screen.getByTestId("pathname").textContent).toBe("/profile");
  });

  it("a mousedown elsewhere on the page closes the open account menu", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(screen.getByRole("navigation", { name: "Account" })).not.toBeNull();

    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("navigation", { name: "Account" })).toBeNull();
  });

  it("CH-H52: the Contest row is the active one on /contest", () => {
    renderHeader("/contest");
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const menu = screen.getByRole("navigation", { name: "Account" });
    expect(within(menu).getByRole("link", { name: "Contest" }).getAttribute("aria-current")).toBe("page");
    expect(within(menu).getByRole("link", { name: "Settings" }).getAttribute("aria-current")).toBeNull();
  });
});

describe("Header -- logged in (mobile)", () => {
  beforeEach(() => {
    seedSession("header.payload.sig");
    setViewport(500);
  });

  it("opens the Navigation Drawer (not the dropdown) from the avatar", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));

    const drawer = screen.getByRole("dialog", { name: "Navigation" });
    expect(screen.queryByRole("navigation", { name: "Account" })).toBeNull();

    const nav = within(drawer).getByRole("navigation", { name: "Primary" });
    const rowLabels = Array.from(nav.children).map((el) => el.textContent);
    expect(rowLabels).toEqual(drawerNavItems.map((i) => i.label));

    expect(within(nav).getByRole("link", { name: "Clubs" }).getAttribute("href")).toBe("/clubs");
    expect(within(nav).getByRole("link", { name: "Blog" }).getAttribute("href")).toBe("/blog");
    // Messages is no longer a drawer row (founder edit in Figma); the
    // avatar-adjacent messages icon in the header is its entry point.
    expect(within(nav).queryByRole("link", { name: "Messages" })).toBeNull();
    // Notifications (Decision Log #291) resolves.
    expect(within(nav).getByRole("link", { name: "Notifications" }).getAttribute("href")).toBe(
      "/notifications",
    );
    // Settings resolves as of sprint-2/privacy-settings-to-code (-> /settings).
    expect(within(nav).getByRole("link", { name: "Settings" }).getAttribute("href")).toBe("/settings");
    // Groups now resolves (sprint-3/community-groups-frontend, Decision
    // Log #1/#281/#282) -> a real link.
    expect(within(nav).getByRole("link", { name: "Groups" }).getAttribute("href")).toBe("/groups");
    // CH-H52: the Contest row sits after Leaderboard.
    expect(within(nav).getByRole("link", { name: "Contest" }).getAttribute("href")).toBe("/contest");
    expect(within(drawer).getByRole("button", { name: "Log out" })).not.toBeNull();
  });

  it("CH-H52: the Contest link is not in the logged-out drawer list", () => {
    expect(loggedOutDrawerNavItems.some((i) => i.to === "/contest")).toBe(false);
    expect(primaryNavItems.some((i) => i.to === "/contest")).toBe(false);
  });


  it("shows a real unread badge on the drawer's Notifications row when the count is > 0 (Decision Log #291)", async () => {
    vi.mocked(getUnreadCount).mockResolvedValue(2);
    renderHeader();
    await waitFor(() => expect(getUnreadCount).toHaveBeenCalled());
    // The avatar's name carries the count (Decision Log #772): "Account menu, 2 unread notifications".
    fireEvent.click(await screen.findByRole("button", { name: "Account menu, 2 unread notifications" }));

    const drawer = screen.getByRole("dialog", { name: "Navigation" });
    const row = await within(drawer).findByRole("link", { name: /Notifications/ });
    expect(within(row).getByText("2")).not.toBeNull();
  });

  it("closes the drawer when the scrim is clicked", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(screen.getByRole("dialog", { name: "Navigation" })).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Close navigation" }));
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
  });

  it("logs out from the drawer: clears the session and navigates to /", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Log out" }));

    expect(heldAccessToken()).toBeNull();
    expect(screen.getByTestId("pathname").textContent).toBe("/");
  });
});

// Decision Log #168 -- the drawer identity block wired to a real
// getUser(accessToken, sub) fetch owned by Header.
describe("Header -- drawer identity block (Decision Log #168)", () => {
  beforeEach(() => {
    seedSession(decodableToken("user-1"));
    setViewport(500);
  });

  function openDrawer() {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    return screen.getByRole("dialog", { name: "Navigation" });
  }

  it("fetches the signed-in user's profile once, keyed on the token", async () => {
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);
    const drawer = openDrawer();
    await within(drawer).findByText("Adeniyi Christiana");

    expect(getUser).toHaveBeenCalledTimes(1);
    expect(getUser).toHaveBeenCalledWith(decodableToken("user-1"), "user-1");

    // A plain navigation (same token) must not refetch.
    fireEvent.click(within(drawer).getByRole("navigation", { name: "Primary" }).querySelector("a")!);
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("shows the real displayName (and the default avatar, no initials) when the fetch succeeds", async () => {
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);
    const drawer = openDrawer();

    expect(await within(drawer).findByText("Adeniyi Christiana")).not.toBeNull();
    expect(within(drawer).queryByText("AC")).toBeNull();
    expect(drawer.querySelector(".sn-drawer__identity svg.sn-default-avatar")).not.toBeNull();
    expect(within(drawer).queryByText("Signed in")).toBeNull();
  });

  it("still opens and navigates while the fetch is pending", () => {
    vi.mocked(getUser).mockReturnValueOnce(new Promise<never>(() => {}));
    const drawer = openDrawer();

    // Generic fallback shown, drawer fully functional.
    expect(within(drawer).getByText("Signed in")).not.toBeNull();
    expect(within(drawer).queryByText("Adeniyi Christiana")).toBeNull();

    const nav = within(drawer).getByRole("navigation", { name: "Primary" });
    fireEvent.click(within(nav).getByRole("link", { name: "Clubs" }));
    expect(screen.getByTestId("pathname").textContent).toBe("/clubs");
  });

  it("falls back to the generic 'Signed in' row if the fetch fails, without breaking navigation", async () => {
    vi.mocked(getUser).mockRejectedValueOnce(new Error("network"));
    const drawer = openDrawer();

    await waitFor(() => expect(getUser).toHaveBeenCalled());
    expect(within(drawer).getByText("Signed in")).not.toBeNull();
    expect(within(drawer).queryByText("Adeniyi Christiana")).toBeNull();

    fireEvent.click(within(drawer).getByRole("button", { name: "Log out" }));
    expect(heldAccessToken()).toBeNull();
    expect(screen.getByTestId("pathname").textContent).toBe("/");
  });

  it("never renders a handle / username row (no real data for one -- Decision Log #58)", async () => {
    vi.mocked(getUser).mockResolvedValueOnce({ ...BASE_PROFILE, displayName: "Adeniyi Christiana", publicName: "Adeniyi Christiana" });
    const drawer = openDrawer();

    await within(drawer).findByText("Adeniyi Christiana");
    expect(within(drawer).queryByText((content) => content.includes("@"))).toBeNull();
  });

  it("wraps the identity block in a link to /profile, whether the fetch succeeded or is still pending (Decision Log #287/#288)", async () => {
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);
    const drawer = openDrawer();
    await within(drawer).findByText("Adeniyi Christiana");

    expect(within(drawer).getByRole("link", { name: "Adeniyi Christiana" }).getAttribute("href")).toBe(
      "/profile",
    );
  });

  it("navigates to /profile and closes the drawer when the identity block is clicked", async () => {
    vi.mocked(getUser).mockResolvedValueOnce(BASE_PROFILE);
    const drawer = openDrawer();
    await within(drawer).findByText("Adeniyi Christiana");

    fireEvent.click(within(drawer).getByRole("link", { name: "Adeniyi Christiana" }));

    expect(screen.getByTestId("pathname").textContent).toBe("/profile");
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
  });

  it("the identity block still links to /profile in the generic fallback state (fetch pending)", () => {
    vi.mocked(getUser).mockReturnValueOnce(new Promise<never>(() => {}));
    const drawer = openDrawer();

    expect(within(drawer).getByRole("link", { name: "Signed in" }).getAttribute("href")).toBe(
      "/profile",
    );
  });
});

// FC4 (Decision Log #408 item 8, B-178): the mobile header follows the Figma header 4 / header 7
// -- mobile frames (K4): logo, a search icon, then the account controls (signed in) or Login and
// a menu control (logged out). The nine-icon row stays on desktop only.
describe("Header -- mobile (FC4, B-178)", () => {
  beforeEach(() => setViewport(390));

  it("signed in: no nine-icon row and no search box, a search icon, messages and the avatar", () => {
    seedSession("not-a-real-jwt");
    renderHeader();
    expect(screen.queryByRole("navigation", { name: "Primary" })).toBeNull();
    for (const item of primaryNavItems) expect(screen.queryByRole("link", { name: item.label })).toBeNull();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.getByRole("link", { name: "Search" }).getAttribute("href")).toBe("/search");
    expect(screen.getByRole("link", { name: "Messages" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Account menu" })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Open menu" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Login" })).toBeNull();
  });

  it("signed in: the avatar opens the existing Navigation Drawer (with Log out)", () => {
    seedSession("not-a-real-jwt");
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const drawer = screen.getByRole("dialog", { name: "Navigation" });
    expect(within(drawer).getByRole("button", { name: "Log out" })).not.toBeNull();
    expect(within(drawer).queryByRole("link", { name: "Sign up" })).toBeNull();
  });

  it("logged out: no icon row; Login, a search icon and a menu control", () => {
    renderHeader("/");
    expect(screen.queryByRole("navigation", { name: "Primary" })).toBeNull();
    expect(screen.getByRole("link", { name: "Login" }).getAttribute("href")).toBe("/login");
    expect(screen.getByRole("link", { name: "Search" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Open menu" })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Account menu" })).toBeNull();
  });

  it("logged out: the menu opens the visitor drawer with only the public sections, Login and Sign up", () => {
    renderHeader("/");
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const drawer = screen.getByRole("dialog", { name: "Navigation" });
    const rows = within(within(drawer).getByRole("navigation", { name: "Primary" })).getAllByRole("link");
    expect(rows.map((r) => r.textContent)).toEqual(loggedOutDrawerNavItems.map((i) => i.label));
    expect(rows.map((r) => r.textContent)).toEqual(["Sports Hub", "Blog", "Scouting", "Academy"]);
    expect(within(drawer).getByRole("link", { name: "Login" }).getAttribute("href")).toBe("/login");
    expect(within(drawer).getByRole("link", { name: "Sign up" }).getAttribute("href")).toBe("/signup");
    // No identity block and no Log out for a visitor; no gated section is listed.
    expect(within(drawer).queryByRole("button", { name: "Log out" })).toBeNull();
    for (const gated of ["Community", "Notifications", "Bants", "Leaderboard", "Clubs", "Groups", "Grassroots", "Settings"]) {
      expect(within(drawer).queryByText(gated)).toBeNull();
    }
  });

  it("logged out: choosing a section navigates and closes the drawer; Escape and the scrim close it too", () => {
    renderHeader("/");
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Navigation" })).getByRole("link", { name: "Sports Hub" }));
    expect(screen.getByTestId("pathname").textContent).toBe("/sports-hub");
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    // Decision Log #772: the drawer's one Escape listener is on the document (it was on the window), so the key
    // is sent to the document, where a real key press arrives.
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Close navigation" }));
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
  });

  it("desktop keeps the icon row and the search box and has no menu control (the search icon link is rendered at every width; Header.css shows it only up to 1100px)", () => {
    setViewport(1200);
    renderHeader("/");
    expect(screen.getByRole("navigation", { name: "Primary" })).not.toBeNull();
    expect(screen.getByRole("searchbox")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Open menu" })).toBeNull();
    // Decision Log #772 (this assertion was `toBeNull()` before): from 821 to 1100px the search box does not fit
    // beside nine 44px icons, so the same /search icon link the phone uses takes its place; jsdom has no CSS.
    expect(screen.getByRole("link", { name: "Search" }).getAttribute("href")).toBe("/search");
  });
});

// Decision Log #566: desktop name labels under the nav icons, Messages and the avatar. The label
// is a single aria-hidden element (HeaderTip.tsx); fireEvent has no real pointer, so hover is
// mouseEnter/mouseLeave and keyboard focus is a real element.focus().
describe("Header -- icon name labels (Decision Log #566)", () => {
  const tipEl = () => document.querySelector(".sn-header-tip");
  async function expectTip(text: string) {
    await waitFor(() => expect(tipEl()?.textContent).toBe(text));
  }
  async function expectNoTip() {
    // Longer than the 150 ms show delay, so a pending label would have appeared.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 250));
    });
    expect(tipEl()).toBeNull();
  }

  it("logged out: hovering each nav link shows exactly that item's label (from navigation.ts) and unhover hides it", async () => {
    renderHeader();
    for (const item of primaryNavItems) {
      const link = screen.getByRole("link", { name: item.label });
      fireEvent.mouseEnter(link);
      await expectTip(item.label);
      fireEvent.mouseLeave(link);
      expect(tipEl()).toBeNull();
    }
  });

  it("keyboard focus shows the label and Escape hides it", async () => {
    renderHeader();
    const link = screen.getByRole("link", { name: "Blog" });
    act(() => link.focus());
    await expectTip("Blog");
    // The Escape listener is attached in an effect that can run just after the label appears.
    await act(async () => {});
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(tipEl()).toBeNull();
  });

  it("the label is aria-hidden and the accessible names are unchanged", async () => {
    renderHeader();
    expect(screen.getAllByRole("link", { name: "Blog" })).toHaveLength(1);
    fireEvent.mouseEnter(screen.getByRole("link", { name: "Blog" }));
    await expectTip("Blog");
    expect(tipEl()?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getAllByRole("link", { name: "Blog" })).toHaveLength(1);
  });

  it("logged in: Messages shows 'Messages', the avatar shows 'Account', and no label while the account menu is open", async () => {
    seedSession("header.payload.sig");
    renderHeader();
    fireEvent.mouseEnter(screen.getByRole("link", { name: "Messages" }));
    await expectTip("Messages");
    fireEvent.mouseLeave(screen.getByRole("link", { name: "Messages" }));

    const avatar = screen.getByRole("button", { name: "Account menu" });
    fireEvent.mouseEnter(avatar);
    await expectTip("Account");
    fireEvent.click(avatar);
    expect(tipEl()).toBeNull();
    expect(avatar.getAttribute("aria-expanded")).toBe("true");
    fireEvent.mouseEnter(avatar);
    await expectNoTip();
  });

  it("mobile: hovering or focusing the header controls renders no label", async () => {
    setViewport(390);
    seedSession("not-a-real-jwt");
    renderHeader();
    const messages = screen.getByRole("link", { name: "Messages" });
    fireEvent.mouseEnter(messages);
    act(() => messages.focus());
    fireEvent.mouseEnter(screen.getByRole("button", { name: "Account menu" }));
    await expectNoTip();
  });
});

// Decision Log #568 (code-only): the desktop search box is live. Enter (2+ characters after trim)
// goes to /search?q=...; signed-in and logged-out visitors alike (/search decides what to show).
describe("Header -- desktop search box (Decision Log #568)", () => {
  function FullLocationProbe() {
    const location = useLocation();
    return <div data-testid="where">{location.pathname + location.search}</div>;
  }
  function renderAt(path = "/community") {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Header />
        <FullLocationProbe />
      </MemoryRouter>,
    );
  }
  const where = () => screen.getByTestId("where").textContent;
  function submit(text: string) {
    const box = screen.getByRole("searchbox", { name: "Search Soccernity" });
    fireEvent.change(box, { target: { value: text } });
    fireEvent.submit(box.closest("form")!);
  }

  describe.each([
    ["signed out", false],
    ["signed in", true],
  ])("%s", (_label, signedIn) => {
    beforeEach(() => {
      setViewport(1200);
      if (signedIn) {
        seedSession(decodableToken());
        vi.mocked(getUser).mockResolvedValue(BASE_PROFILE);
        vi.mocked(getUnreadCount).mockResolvedValue(0);
      }
    });

    it("is enabled and Enter with 2+ characters goes to /search?q=", () => {
      renderAt();
      const box = screen.getByRole("searchbox", { name: "Search Soccernity" }) as HTMLInputElement;
      expect(box.disabled).toBe(false);
      submit("ab");
      expect(where()).toBe("/search?q=ab");
    });

    it("does nothing for one character, or whitespace", () => {
      renderAt();
      submit("a");
      expect(where()).toBe("/community");
      submit("   ");
      expect(where()).toBe("/community");
    });

    it("trims and encodes the query", () => {
      renderAt();
      submit("  man utd & co  ");
      expect(where()).toBe("/search?q=man%20utd%20%26%20co");
    });
  });

  it("shows the q of /search in the box and is empty on other routes", async () => {
    renderAt("/search?q=salah");
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("salah");
    cleanup();
    renderAt("/community");
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("");
  });

  it("mobile still has no search box, only the search icon link", () => {
    setViewport(600);
    renderAt("/");
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.getByRole("link", { name: "Search" }).getAttribute("href")).toBe("/search");
  });
});

// APPSHELL (Decision Log #772): the avatar's name carries the unread count, the account menu is a plain list
// (not an ARIA menu), Escape closes it and returns focus to the avatar, and moving away from it closes it.
describe("Header -- avatar name and account menu behaviour (Decision Log #772)", () => {
  beforeEach(() => {
    seedSession("header.payload.sig");
  });

  async function avatarWithUnread(count: number) {
    vi.mocked(getUnreadCount).mockResolvedValue(count);
    renderHeader();
    await waitFor(() => expect(getUnreadCount).toHaveBeenCalled());
    return screen.findByRole("button", {
      name: count === 0 ? "Account menu" : new RegExp(`^Account menu, ${count} unread notification`),
    });
  }

  it("names the avatar 'Account menu' with no unread, and carries the count otherwise", async () => {
    expect((await avatarWithUnread(0)).getAttribute("aria-label")).toBe("Account menu");
    cleanup();
    expect((await avatarWithUnread(1)).getAttribute("aria-label")).toBe("Account menu, 1 unread notification");
    cleanup();
    expect((await avatarWithUnread(3)).getAttribute("aria-label")).toBe("Account menu, 3 unread notifications");
  });

  it("keeps the unread dot out of the accessibility tree and in the alert colour class", async () => {
    const avatar = await avatarWithUnread(3);
    const dot = avatar.querySelector(".sn-header__avatar-dot");
    expect(dot?.getAttribute("aria-hidden")).toBe("true");
    expect(dot?.parentElement?.classList.contains("sn-header__avatar-circle")).toBe(true);
  });

  it("is not an ARIA menu: no role=menu, no role=menuitem, a labelled navigation of links and one button", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.queryAllByRole("menuitem")).toHaveLength(0);
    expect(document.querySelector('[role="menu"], [role="menuitem"]')).toBeNull();
    const nav = screen.getByRole("navigation", { name: "Account" });
    expect(within(nav).getAllByRole("link").length).toBeGreaterThan(0);
    expect(within(nav).getAllByRole("button")).toHaveLength(1);
  });

  it("points the avatar at the menu with aria-controls and aria-expanded, and declares no menu popup", () => {
    renderHeader();
    const avatar = screen.getByRole("button", { name: "Account menu" });
    expect(avatar.getAttribute("aria-expanded")).toBe("false");
    expect(avatar.getAttribute("aria-controls")).toBeNull();
    fireEvent.click(avatar);
    expect(avatar.getAttribute("aria-expanded")).toBe("true");
    const nav = screen.getByRole("navigation", { name: "Account" });
    expect(avatar.getAttribute("aria-controls")).toBe(nav.id);
    expect(avatar.getAttribute("aria-haspopup")).toBeNull();
  });

  it("closes on Escape and puts focus back on the avatar, from a row or from the avatar", () => {
    renderHeader();
    const avatar = screen.getByRole("button", { name: "Account menu" });
    fireEvent.click(avatar);
    const nav = screen.getByRole("navigation", { name: "Account" });
    within(nav).getByRole("link", { name: "Profile" }).focus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: "Account" })).toBeNull();
    expect(document.activeElement).toBe(avatar);

    avatar.focus();
    fireEvent.click(avatar);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: "Account" })).toBeNull();
    expect(document.activeElement).toBe(avatar);
  });

  it("listens for Escape only while the menu is open", () => {
    const add = vi.spyOn(document, "addEventListener");
    renderHeader();
    const before = add.mock.calls.filter(([type]) => type === "keydown").length;
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(add.mock.calls.filter(([type]) => type === "keydown").length).toBeGreaterThan(before);
    add.mockRestore();
  });

  it("closes on a pointer press outside (pointerdown), and not on one inside", () => {
    renderHeader();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const nav = screen.getByRole("navigation", { name: "Account" });
    fireEvent.pointerDown(within(nav).getByRole("link", { name: "Profile" }));
    expect(screen.queryByRole("navigation", { name: "Account" })).not.toBeNull();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("navigation", { name: "Account" })).toBeNull();
  });

  it("closes when focus moves from the menu to somewhere else on the page, but not within the menu or to the avatar", () => {
    renderHeader();
    const avatar = screen.getByRole("button", { name: "Account menu" });
    fireEvent.click(avatar);
    const nav = screen.getByRole("navigation", { name: "Account" });
    const profile = within(nav).getByRole("link", { name: "Profile" });
    const logout = within(nav).getByRole("button", { name: "Log out" });

    fireEvent.focusOut(profile, { relatedTarget: logout });
    expect(screen.queryByRole("navigation", { name: "Account" })).not.toBeNull();
    fireEvent.focusOut(profile, { relatedTarget: avatar });
    expect(screen.queryByRole("navigation", { name: "Account" })).not.toBeNull();
    // A press on the panel's own padding blurs with no destination: it must not close the menu.
    fireEvent.focusOut(profile, { relatedTarget: null });
    expect(screen.queryByRole("navigation", { name: "Account" })).not.toBeNull();

    fireEvent.focusOut(logout, { relatedTarget: screen.getByRole("link", { name: "Messages" }).ownerDocument.body });
    expect(screen.queryByRole("navigation", { name: "Account" })).toBeNull();
  });

  it("opening by keyboard leaves focus on the avatar (Tab then goes to the first row)", () => {
    renderHeader();
    const avatar = screen.getByRole("button", { name: "Account menu" });
    avatar.focus();
    fireEvent.click(avatar); // Enter and Space on a button are a click
    expect(document.activeElement).toBe(avatar);
    const nav = screen.getByRole("navigation", { name: "Account" });
    // The first row follows the avatar in the DOM, so the browser's Tab lands on it.
    const stops = Array.from(document.querySelectorAll<HTMLElement>("a[href], button"));
    expect(stops[stops.indexOf(avatar) + 1]).toBe(within(nav).getAllByRole("link")[0]);
  });
});

describe("Header -- the phone and tablet controls (Decision Log #772)", () => {
  it("gives the search link, the menu button and the avatar their own classes for the 44px hit areas", () => {
    setViewport(390);
    seedSession("header.payload.sig");
    renderHeader();
    expect(screen.getByRole("link", { name: "Search" }).classList.contains("sn-header__search-link")).toBe(true);
    expect(screen.getByRole("button", { name: "Account menu" }).classList.contains("sn-header__avatar")).toBe(true);
    expect(screen.getByRole("button", { name: "Account menu" }).getAttribute("aria-haspopup")).toBe("dialog");
  });

  it("marks a signed-out header so a very narrow phone can drop the word and keep the mark", () => {
    setViewport(390);
    clearSession();
    renderHeader();
    expect(document.querySelector("header")?.classList.contains("sn-header--guest")).toBe(true);
    expect(screen.getByRole("link", { name: "Soccernity home" })).not.toBeNull();
  });
});
