// CommunityGroupPage (Community Group Page). Same conventions as
// ClubFanPage.test.tsx: plain DOM assertions, mocks
// src/api/community-groups.ts + src/api/users.ts, session seeded into
// the in-memory session store. GET /community-groups/:id, GET
// /community-groups/:id/members, POST/DELETE /community-groups/:id/join
// and POST/DELETE /users/:id/follow are all real merged endpoints --
// exercising them live is services/api's e2e layer's job
// (test/community-groups.e2e-spec.ts).
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import CommunityGroupPage from "./CommunityGroupPage";
import { CommunityGroupsApiError, type CommunityGroup, type CommunityGroupMember } from "../api/community-groups";

vi.mock("../api/community-groups", async () => {
  const actual = await vi.importActual<typeof import("../api/community-groups")>("../api/community-groups");
  return {
    ...actual,
    getCommunityGroupById: vi.fn(),
    getCommunityGroupMembers: vi.fn(),
    joinCommunityGroup: vi.fn(),
    leaveCommunityGroup: vi.fn(),
  };
});

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return { ...actual, followUser: vi.fn(), unfollowUser: vi.fn() };
});

import {
  getCommunityGroupById,
  getCommunityGroupMembers,
  joinCommunityGroup,
  leaveCommunityGroup,
} from "../api/community-groups";
import { followUser, unfollowUser } from "../api/users";
import { seedSession, clearSession } from "../test/session";

const BALLERS: CommunityGroup = {
  id: "group-1",
  name: "Lagos Mainland Ballers",
  city: "Lagos",
  positionPlayed: null,
  careerTrack: null,
  createdById: "user-1",
  memberCount: 1284,
  createdAt: "2026-09-01T00:00:00.000Z",
  joined: false,
};

const MEMBER: CommunityGroupMember = { id: "member-1", publicName: "Kemi Alabi" };

const EMPTY_MEMBER_PAGE = { items: [], nextCursor: null };

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getCommunityGroupById).mockReset();
  vi.mocked(getCommunityGroupMembers).mockReset().mockResolvedValue(EMPTY_MEMBER_PAGE);
  vi.mocked(joinCommunityGroup).mockReset();
  vi.mocked(leaveCommunityGroup).mockReset();
  vi.mocked(followUser).mockReset();
  vi.mocked(unfollowUser).mockReset();
});

function renderPage(id = "group-1") {
  render(
    <MemoryRouter initialEntries={[`/groups/${id}`]}>
      <Routes>
        <Route path="/groups/:groupId" element={<CommunityGroupPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("CommunityGroupPage", () => {
  it("shows a log-in prompt and never calls the API with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to view this group/i)).not.toBeNull();
    expect(getCommunityGroupById).not.toHaveBeenCalled();
    expect(getCommunityGroupMembers).not.toHaveBeenCalled();
  });

  it("renders a group's real header data, its dimension badge, and no feed section", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockResolvedValueOnce(BALLERS);

    renderPage();

    expect(await screen.findByRole("heading", { name: "Lagos Mainland Ballers" })).not.toBeNull();
    expect(screen.getByText("City · Lagos")).not.toBeNull();
    expect(screen.getAllByText("1,284 members").length).toBeGreaterThanOrEqual(1);
    expect(getCommunityGroupById).toHaveBeenCalledWith("test-token", "group-1");
    expect(getCommunityGroupMembers).toHaveBeenCalledWith("test-token", "group-1");
    // No group-feed / composer UI anywhere -- deliberately not built
    // (see this page's own header comment / this PR's Decision Log entry).
    expect(screen.queryByText(/group feed/i)).toBeNull();
    expect(screen.queryByRole("textbox", { name: /post|comment|write/i })).toBeNull();
  });

  it("renders a Join button (not joined) and no Joined pill when the group is not joined", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockResolvedValueOnce(BALLERS);

    renderPage();
    await screen.findByRole("heading", { name: "Lagos Mainland Ballers" });

    expect(screen.getByRole("button", { name: "Join group" })).not.toBeNull();
    expect(screen.queryByText(/✓ joined/i)).toBeNull();
  });

  it("joins a group via POST /community-groups/:id/join and flips to Leave + a Joined pill", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockResolvedValueOnce(BALLERS);
    vi.mocked(joinCommunityGroup).mockResolvedValueOnce({ groupId: "group-1", joined: true, memberCount: 1285 });

    renderPage();
    await screen.findByRole("heading", { name: "Lagos Mainland Ballers" });

    fireEvent.click(screen.getByRole("button", { name: "Join group" }));

    await waitFor(() => expect(joinCommunityGroup).toHaveBeenCalledWith("test-token", "group-1"));
    expect(await screen.findByRole("button", { name: "Leave group" })).not.toBeNull();
    expect(screen.getByText(/✓ joined/i)).not.toBeNull();
  });

  it("shows a guardian-consent message and a link to /guardian-consent on a 403 from GuardianConsentGuard", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockResolvedValueOnce(BALLERS);
    vi.mocked(joinCommunityGroup).mockRejectedValueOnce(
      new CommunityGroupsApiError(
        "This account is awaiting guardian consent and cannot access this feature yet.",
        { status: 403, code: "guardian_consent_pending" },
      ),
    );

    renderPage();
    await screen.findByRole("heading", { name: "Lagos Mainland Ballers" });

    fireEvent.click(screen.getByRole("button", { name: "Join group" }));

    expect(await screen.findByText(/awaiting guardian consent/i)).not.toBeNull();
    expect(screen.getByRole("link", { name: /check your consent status/i }).getAttribute("href")).toBe(
      "/guardian-consent",
    );
    // Still shows Join group -- the toggle did NOT succeed.
    expect(screen.getByRole("button", { name: "Join group" })).not.toBeNull();
  });

  it("renders the roster with a Follow button per member (no per-caller isFollowing field)", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockResolvedValueOnce(BALLERS);
    vi.mocked(getCommunityGroupMembers).mockReset().mockResolvedValueOnce({ items: [MEMBER], nextCursor: null });

    renderPage();

    expect(await screen.findByText("Kemi Alabi")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Follow" })).not.toBeNull();
  });

  it("follows a member via POST /users/:id/follow and flips the button to Following", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockResolvedValueOnce(BALLERS);
    vi.mocked(getCommunityGroupMembers).mockReset().mockResolvedValueOnce({ items: [MEMBER], nextCursor: null });
    vi.mocked(followUser).mockResolvedValueOnce({ following: true });

    renderPage();
    await screen.findByText("Kemi Alabi");

    fireEvent.click(screen.getByRole("button", { name: "Follow" }));

    await waitFor(() => expect(followUser).toHaveBeenCalledWith("test-token", "member-1"));
    expect(await screen.findByRole("button", { name: "Following" })).not.toBeNull();
  });

  it("fetches more members with the returned cursor when Load more members is clicked", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockResolvedValueOnce(BALLERS);
    vi.mocked(getCommunityGroupMembers)
      .mockReset()
      .mockResolvedValueOnce({ items: [MEMBER], nextCursor: "cursor-1" })
      .mockResolvedValueOnce({ items: [{ id: "member-2", publicName: "Seyi Bankole" }], nextCursor: null });

    renderPage();
    await screen.findByText("Kemi Alabi");

    fireEvent.click(screen.getByRole("button", { name: /load more members/i }));

    await waitFor(() =>
      expect(getCommunityGroupMembers).toHaveBeenCalledWith("test-token", "group-1", "cursor-1"),
    );
    expect(await screen.findByText("Seyi Bankole")).not.toBeNull();
  });

  it("shows an honest 'Group not found' state on a real 404, with a link back to /groups", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockRejectedValueOnce(
      new CommunityGroupsApiError("Couldn't load that group (404).", { status: 404 }),
    );

    renderPage("does-not-exist");

    expect(await screen.findByText(/group not found/i)).not.toBeNull();
    expect(screen.getByRole("link", { name: /back to all groups/i }).getAttribute("href")).toBe("/groups");
  });

  it("shows a generic load error (not 'not found') on a non-404 failure", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockRejectedValueOnce(
      new CommunityGroupsApiError("Couldn't load that group (500).", { status: 500 }),
    );

    renderPage();

    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(screen.queryByText(/group not found/i)).toBeNull();
  });
});

// Decision Log #722: "Try again" under the group error and under the members error.
describe("CommunityGroupPage: Try again", () => {
  it("group error: repeats GET /community-groups/:id, disabled while it runs, success replaces the error", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockRejectedValueOnce(new CommunityGroupsApiError("Couldn't load that group (500).", { status: 500 }));
    renderPage();
    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(getCommunityGroupById).toHaveBeenCalledTimes(1);

    let answer!: (g: CommunityGroup) => void;
    vi.mocked(getCommunityGroupById).mockReturnValueOnce(new Promise<CommunityGroup>((resolve) => (answer = resolve)));
    fireEvent.click(retry);

    await waitFor(() => expect(getCommunityGroupById).toHaveBeenCalledTimes(2));
    expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t load this group/i);

    await act(async () => answer(BALLERS));
    expect(await screen.findByRole("heading", { name: "Lagos Mainland Ballers" })).not.toBeNull();
    expect(screen.queryByText(/couldn.t load this group/i)).toBeNull();
  });

  it("group error: a failed repeat keeps the error", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockRejectedValue(new CommunityGroupsApiError("Couldn't load that group (500).", { status: 500 }));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(getCommunityGroupById).toHaveBeenCalledTimes(2));
    await waitFor(() => expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t load this group/i);
  });

  it("members error: repeats only GET /community-groups/:id/members, success replaces the error", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockResolvedValue(BALLERS);
    vi.mocked(getCommunityGroupMembers).mockRejectedValueOnce(new Error("boom"));
    renderPage();
    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(getCommunityGroupMembers).toHaveBeenCalledTimes(1);

    let answer!: (p: { items: CommunityGroupMember[]; nextCursor: string | null }) => void;
    vi.mocked(getCommunityGroupMembers).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    fireEvent.click(retry);

    await waitFor(() => expect(getCommunityGroupMembers).toHaveBeenCalledTimes(2));
    expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t load this group.s members/i);

    await act(async () => answer({ items: [MEMBER], nextCursor: null }));
    expect(await screen.findByText("Kemi Alabi")).not.toBeNull();
    expect(screen.queryByText(/couldn.t load this group.s members/i)).toBeNull();
    expect(getCommunityGroupById).toHaveBeenCalledTimes(1);
  });

  it("members error: a failed repeat keeps the error", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockResolvedValue(BALLERS);
    vi.mocked(getCommunityGroupMembers).mockRejectedValue(new Error("boom"));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(getCommunityGroupMembers).toHaveBeenCalledTimes(2));
    await waitFor(() => expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t load this group.s members/i);
  });
});

describe("CommunityGroupPage: the roster is for members", () => {
  const MEMBERS_ONLY = () =>
    new CommunityGroupsApiError("Join this group to see its members.", { status: 403, code: "group_members_only" });
  const LINE = "Join this group to see its members.";

  it("a 403 group_members_only shows one quiet line: no error styling, no alert, no retry button, and the member count stays", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockResolvedValueOnce(BALLERS);
    vi.mocked(getCommunityGroupMembers).mockReset().mockRejectedValueOnce(MEMBERS_ONLY());

    renderPage();

    const line = await screen.findByText(LINE);
    expect(line.getAttribute("role")).toBe("status");
    expect(line.className).not.toMatch(/error/);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: /try again|retry/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /load more members/i })).toBeNull();
    expect(screen.getAllByText("1,284 members").length).toBeGreaterThanOrEqual(1);
  });

  it("after Join the roster is read again and the list replaces the line", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockResolvedValueOnce(BALLERS);
    vi.mocked(getCommunityGroupMembers)
      .mockReset()
      .mockRejectedValueOnce(MEMBERS_ONLY())
      .mockResolvedValueOnce({ items: [MEMBER], nextCursor: null });
    vi.mocked(joinCommunityGroup).mockResolvedValueOnce({ groupId: "group-1", joined: true, memberCount: 1285 });

    renderPage();
    await screen.findByText(LINE);

    fireEvent.click(screen.getByRole("button", { name: "Join group" }));

    expect(await screen.findByText("Kemi Alabi")).not.toBeNull();
    expect(screen.queryByText(LINE)).toBeNull();
    expect(getCommunityGroupMembers).toHaveBeenCalledTimes(2);
    expect(vi.mocked(getCommunityGroupMembers).mock.calls[1]).toEqual(["test-token", "group-1"]);
  });

  it("after Leave the list is cleared (and its Load more gone) and the line returns", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockResolvedValueOnce({ ...BALLERS, joined: true });
    vi.mocked(getCommunityGroupMembers)
      .mockReset()
      .mockResolvedValueOnce({ items: [MEMBER], nextCursor: "cursor-1" })
      .mockRejectedValueOnce(MEMBERS_ONLY());
    vi.mocked(leaveCommunityGroup).mockResolvedValueOnce({ groupId: "group-1", joined: false, memberCount: 1283 });

    renderPage();
    await screen.findByText("Kemi Alabi");

    fireEvent.click(screen.getByRole("button", { name: "Leave group" }));

    expect(await screen.findByText(LINE)).not.toBeNull();
    expect(screen.queryByText("Kemi Alabi")).toBeNull();
    expect(screen.queryByRole("button", { name: /load more members/i })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("any other roster failure behaves as before: the error and Try again on first load, the roster kept on a failed refresh", async () => {
    seedSession("test-token");
    vi.mocked(getCommunityGroupById).mockResolvedValueOnce(BALLERS);
    vi.mocked(getCommunityGroupMembers).mockReset().mockRejectedValueOnce(new CommunityGroupsApiError("boom", { status: 500 }));
    renderPage();
    expect((await screen.findByRole("alert")).textContent).toMatch(/couldn.t load this group.s members/i);
    expect(screen.getByRole("button", { name: "Try again" })).not.toBeNull();
    expect(screen.queryByText(LINE)).toBeNull();
    cleanup();

    // a 403 with a different code is not the members-only answer
    vi.mocked(getCommunityGroupById).mockResolvedValueOnce(BALLERS);
    vi.mocked(getCommunityGroupMembers)
      .mockReset()
      .mockRejectedValueOnce(new CommunityGroupsApiError("nope", { status: 403, code: "guardian_consent_pending" }));
    renderPage();
    expect((await screen.findByRole("alert")).textContent).toMatch(/couldn.t load this group.s members/i);
    expect(screen.queryByText(LINE)).toBeNull();
    cleanup();

    vi.mocked(getCommunityGroupById).mockResolvedValueOnce({ ...BALLERS, joined: true });
    vi.mocked(getCommunityGroupMembers)
      .mockReset()
      .mockResolvedValueOnce({ items: [MEMBER], nextCursor: null })
      .mockRejectedValueOnce(new CommunityGroupsApiError("boom", { status: 500 }));
    vi.mocked(leaveCommunityGroup).mockResolvedValueOnce({ groupId: "group-1", joined: false, memberCount: 1283 });
    renderPage();
    await screen.findByText("Kemi Alabi");
    fireEvent.click(screen.getByRole("button", { name: "Leave group" }));
    await waitFor(() => expect(getCommunityGroupMembers).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Kemi Alabi")).not.toBeNull();
    expect(screen.queryByText(LINE)).toBeNull();
  });
});
