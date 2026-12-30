// Follows ClubsPage.test.tsx's pattern -- plain DOM assertions, mocks
// src/api/banter.ts + src/api/users.ts, session seeded directly into
// the in-memory session store. GET /banter-rooms, GET /banter-rooms/mine, POST
// /banter-rooms and POST/DELETE /banter-rooms/:id/join are all real
// merged endpoints (sprint-3/banter-rooms-backend) -- exercising them
// live is services/api's e2e layer's job. TRENDS/FIXTURES/SUGGESTED
// are the real search panels (Decision Log #879) -- no local dummy data remains for any
// of that.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import BanterPage from "./BanterPage";
import type { UserProfile } from "../api/users";
import type { BanterRoom, BanterRoomPage } from "../api/banter";

vi.mock("../api/banter", async () => {
  const actual = await vi.importActual<typeof import("../api/banter")>("../api/banter");
  return {
    ...actual,
    listRooms: vi.fn(),
    getMyRooms: vi.fn(),
    createRoom: vi.fn(),
    getRoomById: vi.fn(),
    joinRoom: vi.fn(),
    leaveRoom: vi.fn(),
  };
});

// Decision Log #879: the side rails are the Search page's real panels (they have their own tests and call
// their own APIs). Stubbed here so their unmocked requests cannot add alerts to the rooms-list assertions.
vi.mock("./search/TrendingNewsPanel", () => ({ default: () => <section data-testid="rail-news"><h2>Trending News</h2></section> }));
vi.mock("./search/FixturesPanel", () => ({ default: () => <section data-testid="rail-fixtures"><h2>Fixtures</h2></section> }));
vi.mock("./search/SuggestedPeoplePanel", () => ({ default: () => <section data-testid="rail-suggested"><h2>Suggested</h2></section> }));

vi.mock("../api/clubs", async () => {
  const actual = await vi.importActual<typeof import("../api/clubs")>("../api/clubs");
  return { ...actual, listJoinedClubs: vi.fn() };
});

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return { ...actual, getUser: vi.fn() };
});

import { BanterApiError } from "../api/banter";
import { listRooms, getMyRooms, createRoom, getRoomById, joinRoom, leaveRoom } from "../api/banter";
import { getUser } from "../api/users";
import { listJoinedClubs } from "../api/clubs";
import type { ClubSummary } from "../api/clubs";
import { seedSession, clearSession } from "../test/session";

function base64UrlEncode(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fakeAccessToken(sub = "user-1"): string {
  return `${base64UrlEncode({ alg: "none" })}.${base64UrlEncode({ sub, role: "fan" })}.sig`;
}

function profile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: "user-1",
    email: "temi@example.com",
    phone: null,
    displayName: "Temi Titiloye",
    username: null,
    publicName: "Temi Titiloye",
    dateOfBirth: "2000-01-01",
    isMinor: false,
    role: "fan",
    verificationStatus: "verified",
    profileComplete: true,
    guardianConsentStatus: "not_applicable",
    nextStep: "none",
    createdAt: new Date().toISOString(),
    clubAffiliationId: null,
    isTeamOrganiser: false,
    representedClub: null,
    bio: null,
    preferredClub: null,
    profileCountry: null,
    avatar: null,
    cover: null,
    ...overrides,
  };
}

function room(overrides: Partial<BanterRoom> = {}): BanterRoom {
  return {
    id: "room-1",
    name: "Chelsea vs Arsenal — Matchday Chat",
    scopeType: "club",
    createdBy: "someone-else",
    status: "active",
    createdAt: "2026-10-01T12:00:00.000Z",
    memberCount: 5230,
    joined: false,
    ...overrides,
  };
}

function club(overrides: Partial<ClubSummary> = {}): ClubSummary {
  return {
    id: "club-1",
    name: "Chelsea FC",
    league: "Premier League",
    country: "England",
    logoUrl: null,
    memberCount: 100,
    joined: true,
    ...overrides,
  };
}

function page(items: BanterRoom[], nextCursor: string | null = null): BanterRoomPage {
  return { items, nextCursor };
}

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getUser).mockReset();
  vi.mocked(listRooms).mockReset();
  vi.mocked(getMyRooms).mockReset();
  vi.mocked(createRoom).mockReset();
  vi.mocked(joinRoom).mockReset();
  vi.mocked(leaveRoom).mockReset();
  vi.mocked(listJoinedClubs).mockReset();
  vi.mocked(listJoinedClubs).mockResolvedValue([]);
});

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/banter"]}>
      <BanterPage />
    </MemoryRouter>,
  );
}

describe("BanterPage", () => {
  it("shows a log-in prompt and never calls GET /users/:id or GET /banter-rooms with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to join the conversation on bants/i)).not.toBeNull();
    expect(getUser).not.toHaveBeenCalled();
    expect(listRooms).not.toHaveBeenCalled();
  });

  it("shows each room's status dot (Decision Log #357) and a Report affordance on every room row", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValueOnce(profile());
    vi.mocked(listRooms).mockResolvedValueOnce(
      page([room({ id: "room-a", name: "Open Room", status: "active" }), room({ id: "room-b", name: "Shut Room", status: "inactive" })]),
    );

    renderPage();

    expect(await screen.findByLabelText("Active room")).not.toBeNull();
    expect(screen.getByLabelText("Inactive room")).not.toBeNull();
    expect(screen.getAllByRole("button", { name: "Report" })).toHaveLength(2);
  });

  it("offers no Report on a room the caller created, and offers it on the others", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValueOnce(profile());
    vi.mocked(listRooms).mockResolvedValueOnce(
      page([room({ id: "room-a", name: "Mine", createdBy: "user-1" }), room({ id: "room-b", name: "Theirs" })]),
    );

    renderPage();

    const mine = (await screen.findByText("Mine")).closest("li")!;
    const theirs = screen.getByText("Theirs").closest("li")!;
    expect(mine.textContent).not.toContain("Report");
    expect(theirs.textContent).toContain("Report");
  });

  it("says '1 member' for one and 'members' for any other number", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValueOnce(profile());
    vi.mocked(listRooms).mockResolvedValueOnce(
      page([room({ id: "a", name: "One", memberCount: 1 }), room({ id: "b", name: "None", memberCount: 0 })]),
    );

    renderPage();

    expect((await screen.findByText("One")).closest("li")!.textContent).toMatch(/· 1 member(?!s)/);
    expect(screen.getByText("None").closest("li")!.textContent).toMatch(/· 0 members/);
  });

  it("says 'No rooms yet.' when nothing was searched or filtered, and keeps the search message otherwise", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValueOnce(profile());
    vi.mocked(listRooms).mockResolvedValue(page([]));

    renderPage();

    expect(await screen.findByText("No rooms yet.")).not.toBeNull();
    expect(screen.queryByText("No rooms match that search.")).toBeNull();
    fireEvent.change(screen.getByLabelText("Search rooms by name"), { target: { value: "zzz" } });
    expect(await screen.findByText("No rooms match that search.")).not.toBeNull();
    expect(screen.queryByText("No rooms yet.")).toBeNull();
  });

  it("renders the caller's real display name in the profile card, and real rooms from GET /banter-rooms", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValueOnce(profile());
    vi.mocked(listRooms).mockResolvedValueOnce(page([room()]));

    renderPage();

    expect(await screen.findByText("Temi Titiloye")).not.toBeNull();
    expect(await screen.findByText("Chelsea vs Arsenal — Matchday Chat")).not.toBeNull();
    expect(getUser).toHaveBeenCalledWith(expect.any(String), "user-1");
    expect(listRooms).toHaveBeenCalledWith(expect.any(String), {});
  });

  it("shows a failed profile load as one line and Try again (never \"You\"), and the room list still renders", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockRejectedValueOnce(new Error("network down")).mockResolvedValueOnce(profile({ followerCount: 4, followingCount: 2 }));
    vi.mocked(listRooms).mockResolvedValueOnce(page([room()]));

    renderPage();

    expect(await screen.findByText("Chelsea vs Arsenal — Matchday Chat")).not.toBeNull();
    expect(await screen.findByText(/couldn.t load your profile/i)).not.toBeNull();
    expect(screen.queryByText("You", { selector: ".banter-profile__name" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Temi Titiloye", { selector: ".banter-profile__name" })).not.toBeNull();
    expect(screen.queryByText(/couldn.t load your profile/i)).toBeNull();
  });

  it("while the profile is still loading, the card is a skeleton and the Create a room composer never shows \"You\" or a made-up initial", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockReturnValue(new Promise(() => undefined)); // never answers
    vi.mocked(listRooms).mockResolvedValueOnce(page([room()]));

    renderPage();

    expect(await screen.findByText("Chelsea vs Arsenal — Matchday Chat")).not.toBeNull();
    expect(screen.getByText("Loading your profile")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Create a room" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog.querySelector(".sn-skeleton--circle")).not.toBeNull();
    expect(dialog.querySelector(".create-topic__avatar")).toBeNull();
    expect(screen.queryByText("You", { exact: true })).toBeNull();
    expect(screen.queryByText("Y", { exact: true })).toBeNull();
  });

  it("re-queries GET /banter-rooms?q= server-side (debounced) when searching 'All'", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue(profile());
    vi.mocked(listRooms)
      .mockResolvedValueOnce(page([room()]))
      .mockResolvedValueOnce(page([room({ id: "room-2", name: "NPFL Weekly Roundup" })]));

    renderPage();
    await screen.findByText("Chelsea vs Arsenal — Matchday Chat");

    fireEvent.change(screen.getByLabelText(/search rooms by name/i), { target: { value: "npfl" } });

    // The debounce (300ms) fires a real server round trip, not a local
    // filter -- GET /banter-rooms?q=npfl.
    await waitFor(() => expect(listRooms).toHaveBeenCalledWith(expect.any(String), { q: "npfl" }));
    expect(await screen.findByText("NPFL Weekly Roundup")).not.toBeNull();
  });

  it("'My Bants' calls GET /banter-rooms/mine and filters the result client-side", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue(profile());
    vi.mocked(listRooms).mockResolvedValueOnce(page([room()]));
    vi.mocked(getMyRooms).mockResolvedValueOnce(
      page([
        room({ id: "mine-1", name: "Lagos Derby Day", joined: true }),
        room({ id: "mine-2", name: "Transfer Window Watch", joined: true }),
      ]),
    );

    renderPage();
    await screen.findByText("Chelsea vs Arsenal — Matchday Chat");

    fireEvent.click(screen.getByRole("tab", { name: "My Bants" }));

    expect(await screen.findByText("Lagos Derby Day")).not.toBeNull();
    expect(getMyRooms).toHaveBeenCalledWith(expect.any(String));
    // GET /banter-rooms/mine has no q param -- filtering is client-side.
    fireEvent.change(screen.getByLabelText(/filter your rooms by name/i), { target: { value: "transfer" } });
    expect(screen.queryByText("Lagos Derby Day")).toBeNull();
    expect(screen.getByText("Transfer Window Watch")).not.toBeNull();
  });

  it("joins a room via the real POST /banter-rooms/:id/join and updates member count", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue(profile());
    vi.mocked(listRooms).mockResolvedValueOnce(page([room({ memberCount: 10, joined: false })]));
    vi.mocked(joinRoom).mockResolvedValueOnce({ roomId: "room-1", joined: true, memberCount: 11 });

    renderPage();
    await screen.findByText("Chelsea vs Arsenal — Matchday Chat");

    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(await screen.findByRole("button", { name: "Leave" })).not.toBeNull();
    expect(screen.getByText(/11 members/)).not.toBeNull();
  });

  it("creates a real room via POST /banter-rooms and navigates to it", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue(profile());
    vi.mocked(listRooms).mockResolvedValueOnce(page([]));
    vi.mocked(createRoom).mockResolvedValueOnce(room({ id: "new-room", name: "Sunday League Talk", joined: true }));

    renderPage();
    await screen.findByText(/no rooms yet/i);

    fireEvent.click(screen.getByRole("button", { name: "Create a room" }));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Sunday League Talk" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() =>
      expect(createRoom).toHaveBeenCalledWith(expect.any(String), { name: "Sunday League Talk", scopeType: "topic" }),
    );
  });

  it("shows the real GET /banter-rooms error state on a load failure", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue(profile());
    vi.mocked(listRooms).mockRejectedValueOnce(new Error("boom"));

    renderPage();

    expect(await screen.findByText(/couldn.t load rooms/i)).not.toBeNull();
  });

  it("shows a plain, threshold-free message when the account is under-16 restricted", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValueOnce(profile());
    vi.mocked(listRooms).mockRejectedValueOnce(
      new BanterApiError("This isn't available for your account yet.", { status: 403, code: "under_16_restricted" }),
    );
    renderPage();
    expect(await screen.findByText("This isn't available for your account yet.")).not.toBeNull();
    expect(screen.queryByText(/couldn.t load rooms/i)).toBeNull();
  });
  describe("club-scoped room creation", () => {
    function openCreateForm() {
      fireEvent.click(screen.getByRole("button", { name: "Create a room" }));
    }

    function scopeSelect(): HTMLSelectElement {
      return screen.getByLabelText("Scope") as HTMLSelectElement;
    }

    function clubOption(): HTMLOptionElement {
      return screen.getByRole("option", { name: "Club" }) as HTMLOptionElement;
    }

    beforeEach(() => {
      seedSession(fakeAccessToken());
      vi.mocked(getUser).mockResolvedValue(profile());
      vi.mocked(listRooms).mockResolvedValue(page([]));
    });

    it("creates a club room with scopeRef when the caller has a real club membership", async () => {
      vi.mocked(listJoinedClubs).mockResolvedValueOnce([club({ id: "club-1", name: "Chelsea FC" })]);
      vi.mocked(createRoom).mockResolvedValueOnce(room({ id: "new-room", scopeType: "club" }));

      renderPage();
      await screen.findByText(/no rooms yet/i);
      openCreateForm();

      await waitFor(() => expect(clubOption().disabled).toBe(false));
      fireEvent.change(scopeSelect(), { target: { value: "club" } });
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Stamford Bridge Talk" } });
      expect((screen.getByLabelText("Club") as HTMLSelectElement).value).toBe("club-1");
      fireEvent.click(screen.getByRole("button", { name: "Create" }));

      await waitFor(() =>
        expect(createRoom).toHaveBeenCalledWith(expect.any(String), {
          name: "Stamford Bridge Talk",
          scopeType: "club",
          scopeRef: "club-1",
        }),
      );
    });

    it("disables the Club option and explains why when the caller has no club memberships", async () => {
      vi.mocked(listJoinedClubs).mockResolvedValueOnce([]);

      renderPage();
      await screen.findByText(/no rooms yet/i);
      openCreateForm();

      expect(await screen.findByText(/join a club to create one/i)).not.toBeNull();
      expect(clubOption().disabled).toBe(true);
      expect(screen.queryByLabelText("Club")).toBeNull();
    });

    it("keeps the Club option disabled while memberships are still loading", async () => {
      vi.mocked(listJoinedClubs).mockReturnValueOnce(new Promise<ClubSummary[]>(() => {}));

      renderPage();
      await screen.findByText(/no rooms yet/i);
      openCreateForm();

      expect(await screen.findByText(/checking your club memberships/i)).not.toBeNull();
      expect(clubOption().disabled).toBe(true);
    });

    it("disables the Club option and offers a retry when the membership lookup fails", async () => {
      vi.mocked(listJoinedClubs).mockRejectedValueOnce(new Error("network down"));

      renderPage();
      await screen.findByText(/no rooms yet/i);
      openCreateForm();

      expect(await screen.findByText(/couldn.t check your club memberships/i)).not.toBeNull();
      expect(clubOption().disabled).toBe(true);

      vi.mocked(listJoinedClubs).mockResolvedValueOnce([club()]);
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      await waitFor(() => expect(clubOption().disabled).toBe(false));
    });

    it("never sends scopeRef for a non-club scope", async () => {
      vi.mocked(listJoinedClubs).mockResolvedValueOnce([club()]);
      vi.mocked(createRoom).mockResolvedValueOnce(room({ id: "new-room", scopeType: "league" }));

      renderPage();
      await screen.findByText(/no rooms yet/i);
      openCreateForm();
      await waitFor(() => expect(clubOption().disabled).toBe(false));

      fireEvent.change(scopeSelect(), { target: { value: "league" } });
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "NPFL Talk" } });
      fireEvent.click(screen.getByRole("button", { name: "Create" }));

      await waitFor(() =>
        expect(createRoom).toHaveBeenCalledWith(expect.any(String), { name: "NPFL Talk", scopeType: "league" }),
      );
    });

    it("shows the server's own message legibly when a club room is rejected, and re-reads memberships", async () => {
      vi.mocked(listJoinedClubs).mockResolvedValueOnce([club()]);
      vi.mocked(createRoom).mockRejectedValueOnce(
        new BanterApiError("You can only create a club-scoped Banter Room for a club you are a member of", {
          status: 403,
        }),
      );

      renderPage();
      await screen.findByText(/no rooms yet/i);
      openCreateForm();
      await waitFor(() => expect(clubOption().disabled).toBe(false));

      fireEvent.change(scopeSelect(), { target: { value: "club" } });
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Ghost Club Room" } });
      fireEvent.click(screen.getByRole("button", { name: "Create" }));

      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("You can only create a club-scoped Banter Room");
      await waitFor(() => expect(listJoinedClubs).toHaveBeenCalledTimes(2));
    });

    it("blocks submit with an explanation instead of sending a club room without a club", async () => {
      vi.mocked(listJoinedClubs).mockResolvedValueOnce([club()]);

      renderPage();
      await screen.findByText(/no rooms yet/i);
      openCreateForm();
      await waitFor(() => expect(clubOption().disabled).toBe(false));

      fireEvent.change(scopeSelect(), { target: { value: "club" } });
      fireEvent.change(screen.getByLabelText("Club"), { target: { value: "" } });
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "No Club Room" } });
      expect((screen.getByRole("button", { name: "Create" }) as HTMLButtonElement).disabled).toBe(true);
      expect(createRoom).not.toHaveBeenCalled();
    });
  });
});

// Decision Log #722: "Try again" under the rooms-list error. Click it: the same request is made again, the error
// stays up while it runs (the button is disabled), success replaces the error, failure keeps it.
describe("BanterPage: Try again on the rooms-list error", () => {
  it("repeats GET /banter-rooms, shows the disabled state while it runs, and success replaces the error", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue(profile());
    vi.mocked(listRooms).mockRejectedValueOnce(new Error("boom"));
    renderPage();
    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(listRooms).toHaveBeenCalledTimes(1);

    let answer!: (p: BanterRoomPage) => void;
    vi.mocked(listRooms).mockReturnValueOnce(new Promise<BanterRoomPage>((resolve) => (answer = resolve)));
    fireEvent.click(retry);

    await waitFor(() => expect(listRooms).toHaveBeenCalledTimes(2));
    expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t load rooms/i);

    await act(async () => answer(page([room()])));
    expect(await screen.findByText("Chelsea vs Arsenal — Matchday Chat")).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("a failed repeat keeps the error and the button comes back enabled", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue(profile());
    vi.mocked(listRooms).mockRejectedValue(new Error("boom"));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(listRooms).toHaveBeenCalledTimes(2));
    await waitFor(() => expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t load rooms/i);
  });

  it("repeats GET /banter-rooms/mine on the My Bants tab", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue(profile());
    vi.mocked(listRooms).mockResolvedValue(page([]));
    vi.mocked(getMyRooms).mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce(page([room({ name: "My own room" })]));
    renderPage();
    fireEvent.click(await screen.findByRole("tab", { name: "My Bants" }));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("My own room")).not.toBeNull();
    expect(getMyRooms).toHaveBeenCalledTimes(2);
  });

  it("shows no Try again under the under-16 restriction message (a rule, not a failed load)", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValueOnce(profile());
    vi.mocked(listRooms).mockRejectedValueOnce(
      new BanterApiError("This isn't available for your account yet.", { status: 403, code: "under_16_restricted" }),
    );
    renderPage();
    expect(await screen.findByText("This isn't available for your account yet.")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});

describe("BanterPage: tabs and page order", () => {
  it("the tab strip places its bar from the active tab (two variables) and switches the tab state", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue(profile());
    vi.mocked(listRooms).mockResolvedValue(page([room()]));
    vi.mocked(getMyRooms).mockResolvedValue(page([]));
    renderPage();
    const all = await screen.findByRole("tab", { name: "All" });
    const mine = screen.getByRole("tab", { name: "My Bants" });
    expect(all.getAttribute("aria-selected")).toBe("true");
    const strip = screen.getByRole("tablist", { name: "Bants categories" });
    expect(strip.style.getPropertyValue("--tab-x")).toBe("0px");
    fireEvent.click(mine);
    await waitFor(() => expect(mine.getAttribute("aria-selected")).toBe("true"));
    expect(all.getAttribute("aria-selected")).toBe("false");
    expect(strip.style.getPropertyValue("--tab-w")).not.toBe("");
  });

  it("the rooms come before the profile card and Trending News in the DOM (the phone order, and the tab order)", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue(profile());
    vi.mocked(listRooms).mockResolvedValue(page([room()]));
    renderPage();
    const heading = await screen.findByRole("heading", { name: "Banter Rooms" });
    const profileLink = screen.getByRole("link", { name: "View profile" });
    expect(heading.compareDocumentPosition(profileLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const trending = screen.getByText("Trending News");
    expect(profileLink.compareDocumentPosition(trending) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("BanterPage: the Filters dialog's keyboard handling", () => {
  async function openFilters() {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue(profile());
    vi.mocked(listRooms).mockResolvedValue(page([room()]));
    renderPage();
    await screen.findByRole("heading", { name: "Banter Rooms" });
    const opener = screen.getByRole("button", { name: /^Filters/ });
    opener.focus();
    fireEvent.click(opener);
    return { opener, dialog: await screen.findByRole("dialog", { name: "Filter" }) };
  }

  it("moves focus into the dialog when it opens", async () => {
    const { dialog } = await openFilters();
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
  });

  it("Escape closes the dialog and focus returns to the Filters button", async () => {
    const { opener } = await openFilters();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Filter" })).toBeNull());
    expect(document.activeElement).toBe(opener);
  });

  it("Tab on the last control wraps to the first, and Shift+Tab on the first wraps to the last", async () => {
    const { dialog } = await openFilters();
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>("button, input, select, textarea, [href], [tabindex]:not([tabindex='-1'])")).filter(
      (el) => !(el as HTMLButtonElement).disabled,
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });
});

describe("BanterPage: the side rails (Decision Log #879)", () => {
  afterEach(() => cleanup());
  it("shows the real Trending News, Fixtures and Suggested panels and no sample content", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue(profile());
    vi.mocked(listRooms).mockResolvedValue(page([room()]));
    renderPage();
    expect(await screen.findByTestId("rail-news")).not.toBeNull();
    expect(screen.getByTestId("rail-fixtures")).not.toBeNull();
    expect(screen.getByTestId("rail-suggested")).not.toBeNull();
    expect(screen.queryByText("Sample content")).toBeNull();
    expect(screen.queryByText("Emeka John")).toBeNull();
  });
});

// Founder decision 2026-12-30: a room that is not active offers nobody a Join button. Someone who joined can leave.
describe("BanterPage: a room that is not active", () => {
  const CLOSED = { id: "room-shut", name: "Shut Room", status: "inactive" as const };
  const row = () => screen.getByText("Shut Room").closest("li")!;
  const inRow = () => within(row());

  async function renderList(items: BanterRoom[]) {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue(profile());
    vi.mocked(listRooms).mockResolvedValueOnce(page(items));
    renderPage();
    await screen.findByText("Shut Room");
  }

  it("offers no Join to someone who has not joined, and keeps the dot, the link and Report", async () => {
    await renderList([room(CLOSED), room({ id: "room-open", name: "Open Room" })]);

    expect(inRow().queryByRole("button", { name: "Join" })).toBeNull();
    expect(row().querySelector(".banter-join")).toBeNull();
    expect(inRow().getByRole("img", { name: "Inactive room" })).not.toBeNull();
    expect(inRow().getByRole("link").getAttribute("href")).toBe("/banter/room-shut");
    expect(inRow().getByRole("button", { name: "Report" })).not.toBeNull();
    // The active room beside it is as it was.
    expect(within(screen.getByText("Open Room").closest("li")!).getByRole("button", { name: "Join" })).not.toBeNull();
  });

  it("still offers Leave to someone who joined, and after leaving no button comes back and focus stays in the row", async () => {
    vi.mocked(leaveRoom).mockResolvedValueOnce({ roomId: "room-shut", joined: false, memberCount: 9 });
    await renderList([room({ ...CLOSED, joined: true, memberCount: 10 })]);

    const leave = inRow().getByRole("button", { name: "Leave" });
    leave.focus();
    fireEvent.click(leave);

    await waitFor(() => expect(inRow().queryByRole("button", { name: /Leave|Join/ })).toBeNull());
    expect(leaveRoom).toHaveBeenCalledWith(expect.any(String), "room-shut");
    expect(row().textContent).toContain("9 members");
    expect(document.activeElement).toBe(inRow().getByRole("link"));
  });

  it("leaves focus alone when the person has moved on before the answer arrives", async () => {
    let answer: (value: { roomId: string; joined: boolean; memberCount: number }) => void = () => {};
    vi.mocked(leaveRoom).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await renderList([room({ ...CLOSED, joined: true })]);

    const leave = inRow().getByRole("button", { name: "Leave" });
    leave.focus();
    fireEvent.click(leave);
    const search = screen.getByLabelText("Search rooms by name");
    search.focus();
    await act(async () => answer({ roomId: "room-shut", joined: false, memberCount: 9 }));

    expect(inRow().queryByRole("button", { name: /Leave|Join/ })).toBeNull();
    expect(document.activeElement).toBe(search);
  });

  // A list loaded while the room was open: the join is refused, then the room is read again.
  async function joinRefused(refusal: unknown, again: BanterRoom | Error) {
    vi.mocked(joinRoom).mockReset().mockRejectedValueOnce(refusal);
    vi.mocked(getRoomById).mockReset();
    if (again instanceof Error) vi.mocked(getRoomById).mockRejectedValueOnce(again);
    else vi.mocked(getRoomById).mockResolvedValueOnce(again);
    await renderList([room({ ...CLOSED, status: "active" })]);
    const join = inRow().getByRole("button", { name: "Join" });
    join.focus();
    await act(async () => {
      fireEvent.click(join);
    });
  }

  const REFUSAL = "This Banter Room is not active right now. You can still read it, but posting, joining and changing topics are closed.";
  const inactiveRefusal = () => new BanterApiError(REFUSAL, { status: 403 });

  it("updates the card when the room was deactivated after the list loaded, and keeps the refusal in it", async () => {
    await joinRefused(inactiveRefusal(), room(CLOSED));

    expect(getRoomById).toHaveBeenCalledWith(expect.any(String), "room-shut");
    expect(inRow().queryByRole("button", { name: /Join|Leave/ })).toBeNull();
    expect(inRow().getByRole("img", { name: "Inactive room" })).not.toBeNull();
    expect(inRow().getByRole("alert").textContent).toBe(REFUSAL);
    expect(document.activeElement).toBe(inRow().getByRole("link"));
  });

  it("goes by the room's status, not by the wording of the refusal", async () => {
    await joinRefused(new BanterApiError("Some other wording.", { status: 403 }), room(CLOSED));

    expect(inRow().queryByRole("button", { name: "Join" })).toBeNull();
    expect(inRow().getByRole("alert").textContent).toBe("Some other wording.");
  });

  it.each([
    ["waiting for guardian consent", "guardian_consent_pending", /restricted pending guardian consent/],
    ["under 16", "under_16_restricted", /./],
  ])("keeps the button for a refusal about the account (%s) while the room is open", async (_name, code, text) => {
    await joinRefused(new BanterApiError("Refused.", { status: 403, code }), room({ ...CLOSED, status: "active" }));

    expect(inRow().getByRole("button", { name: "Join" })).not.toBeNull();
    expect(inRow().getByRole("img", { name: "Active room" })).not.toBeNull();
    expect(inRow().getByRole("alert").textContent).toMatch(text);
  });

  it("does not read the room again after a failed connection", async () => {
    await joinRefused(new BanterApiError("Couldn't reach the Soccernity server."), room(CLOSED));

    expect(getRoomById).not.toHaveBeenCalled();
    expect(inRow().getByRole("button", { name: "Join" })).not.toBeNull();
    expect(inRow().getByRole("alert").textContent).toBe("Couldn't reach the Soccernity server.");
  });

  it("leaves the card as it is when the second read fails", async () => {
    await joinRefused(inactiveRefusal(), new BanterApiError("Couldn't reach the Soccernity server."));

    expect(inRow().getByRole("button", { name: "Join" })).not.toBeNull();
    expect(inRow().getByRole("img", { name: "Active room" })).not.toBeNull();
    expect(inRow().getByRole("alert").textContent).toBe(REFUSAL);
  });

  it("leaves focus alone when the person has moved on before the room is read again", async () => {
    let answer: (value: BanterRoom) => void = () => {};
    vi.mocked(joinRoom).mockRejectedValueOnce(inactiveRefusal());
    vi.mocked(getRoomById).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await renderList([room({ ...CLOSED, status: "active" })]);
    const join = inRow().getByRole("button", { name: "Join" });
    join.focus();
    await act(async () => {
      fireEvent.click(join);
    });
    const search = screen.getByLabelText("Search rooms by name");
    search.focus();
    await act(async () => answer(room(CLOSED)));

    expect(inRow().queryByRole("button", { name: "Join" })).toBeNull();
    expect(document.activeElement).toBe(search);
  });
});
