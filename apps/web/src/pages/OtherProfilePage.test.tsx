import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import OtherProfilePage from "./OtherProfilePage";
import NotFoundPage from "./NotFoundPage";
import { UsersApiError, type PublicProfile } from "../api/users";

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return {
    ...actual,
    getPublicProfile: vi.fn(),
    followUser: vi.fn(),
    unfollowUser: vi.fn(),
    blockUser: vi.fn(),
    unblockUser: vi.fn(),
    muteUser: vi.fn(),
    unmuteUser: vi.fn(),
  };
});
vi.mock("../api/moderation", async () => {
  const actual = await vi.importActual<typeof import("../api/moderation")>("../api/moderation");
  return { ...actual, createReport: vi.fn() };
});
vi.mock("../api/messaging", async () => {
  const actual = await vi.importActual<typeof import("../api/messaging")>("../api/messaging");
  return { ...actual, startConversation: vi.fn() };
});
import { MessagingApiError, startConversation } from "../api/messaging";
// The tabs' own states are covered by profile/ProfilePostsTab.test.tsx; here only the wiring.
vi.mock("./profile/ProfilePostsTab", () => ({
  default: (props: { kind: string; userId: string }) => (
    <div data-testid="profile-posts-stub">{`${props.kind}:${props.userId}`}</div>
  ),
}));

// The pinned contest entry is covered by community/PinnedEntry.test.tsx; here only the wiring.
vi.mock("./community/PinnedEntry", () => ({
  default: (props: { userId: string; currentUserId: string }) => (
    <div data-testid="pinned-entry-stub">{`${props.userId}|${props.currentUserId}`}</div>
  ),
}));
import { getPublicProfile, followUser, unfollowUser, blockUser, unblockUser, muteUser, unmuteUser } from "../api/users";
import { createReport } from "../api/moderation";
import { seedSession, clearSession } from "../test/session";

function b64(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const TOKEN = `${b64({ alg: "none" })}.${b64({ sub: "me", role: "fan" })}.sig`;

function profile(over: Partial<PublicProfile> = {}): PublicProfile {
  return {
    id: "u2",
    publicName: "tobi_9",
    guardianContact: null,
    bio: "Winger from Lagos",
    country: null,
    avatarUrl: null,
    coverUrl: null,
    isFollowing: false,
    followRequested: false,
    viewerHasBlocked: false,
    viewerHasMuted: false,
    isPrivate: false,
    viewerFollows: false,
    ...over,
  };
}

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  seedSession(TOKEN);
  vi.mocked(getPublicProfile).mockReset();
  vi.mocked(followUser).mockReset();
  vi.mocked(unfollowUser).mockReset();
  vi.mocked(blockUser).mockReset();
  vi.mocked(unblockUser).mockReset();
  vi.mocked(createReport).mockReset();
});

function renderAt(path = "/users/u2") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/users/:userId" element={<OtherProfilePage />} />
        <Route path="/profile" element={<p>own profile page</p>} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("OtherProfilePage follow requests", () => {
  it("shows Requested after asking to follow someone under 18, and pressing it again cancels the request", async () => {
    // The page reads the profile again after a follow that did not end up following; the server now says "requested".
    vi.mocked(getPublicProfile)
      .mockResolvedValueOnce(profile())
      .mockResolvedValueOnce(profile({ followRequested: true }))
      .mockResolvedValue(profile());
    vi.mocked(followUser).mockResolvedValue({ following: false, requested: true });
    vi.mocked(unfollowUser).mockResolvedValue({ following: false });
    renderAt();
    fireEvent.click(await screen.findByRole("button", { name: "Follow" }));
    const requested = await screen.findByRole("button", { name: "Requested" });
    expect(requested.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(requested);
    await screen.findByRole("button", { name: "Follow" });
    expect(unfollowUser).toHaveBeenCalledTimes(1);
  });

  it("starts as Requested when the server says a request is waiting", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile({ followRequested: true }));
    renderAt();
    await screen.findByRole("button", { name: "Requested" });
  });

  it("A33-A: says '{name} needs to approve your request first.' only while the button reads Requested", async () => {
    vi.mocked(getPublicProfile)
      .mockResolvedValueOnce(profile())
      .mockResolvedValueOnce(profile({ followRequested: true }))
      .mockResolvedValue(profile());
    vi.mocked(followUser).mockResolvedValue({ following: false, requested: true });
    vi.mocked(unfollowUser).mockResolvedValue({ following: false });
    renderAt();

    // Not shown while the button reads Follow.
    fireEvent.click(await screen.findByRole("button", { name: "Follow" }));
    expect(screen.queryByText(/needs to approve your request first/)).toBeNull();

    const line = await screen.findByText("tobi_9 needs to approve your request first.");
    expect(line.tagName).toBe("P");
    expect(line.className).toBe("other-profile__request-note");

    // Cancelling the request takes the line away with the "Requested" label.
    fireEvent.click(screen.getByRole("button", { name: "Requested" }));
    await screen.findByRole("button", { name: "Follow" });
    expect(screen.queryByText(/needs to approve your request first/)).toBeNull();
  });

  it("A33-A: the line is also shown when the page opens already Requested, and not for Following", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile({ followRequested: true }));
    renderAt();
    await screen.findByText("tobi_9 needs to approve your request first.");
    cleanup();

    vi.mocked(getPublicProfile).mockResolvedValue(profile({ isFollowing: true }));
    renderAt();
    await screen.findByRole("button", { name: "Following" });
    expect(screen.queryByText(/needs to approve your request first/)).toBeNull();
  });

  it("shows the server's plain 429 words when following too quickly", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    vi.mocked(followUser).mockRejectedValue(
      new UsersApiError("You're following people too quickly. Please wait a little and try again.", { status: 429 }),
    );
    renderAt();
    fireEvent.click(await screen.findByRole("button", { name: "Follow" }));
    await screen.findByText("You're following people too quickly. Please wait a little and try again.");
    await screen.findByRole("button", { name: "Follow" });
  });
});

describe("OtherProfilePage", () => {
  it.each([
    ["the server's line", new MessagingApiError("We couldn't start a message with this person.", { status: 404 })],
    ["an odd 404 message", new MessagingApiError("User not found", { status: 404 })],
    ["no message", new MessagingApiError("", { status: 400 })],
  ])("keeps the Message button and shows the one neutral line when they cannot be messaged (%s)", async (_name, failure) => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    vi.mocked(startConversation).mockRejectedValue(failure);
    renderAt();
    fireEvent.click(await screen.findByRole("button", { name: "Message" }));
    await screen.findByText("We couldn't start a message with this person.");
    expect(screen.queryByText("User not found")).toBeNull();
    expect(screen.getByRole("button", { name: "Message" })).not.toBeNull();
  });

  it("shows the public name, bio, and the country only when filled in", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile({ country: "NG" }));
    renderAt();
    await screen.findByRole("heading", { name: "tobi_9" });
    expect(screen.getByText("Winger from Lagos")).not.toBeNull();
    expect(screen.getByText("Nigeria")).not.toBeNull();
  });

  it("has no Saved tab on someone else's profile (saved posts are private, Decision Log #22)", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    renderAt();
    await screen.findByRole("heading", { name: "tobi_9" });
    expect(screen.queryByRole("button", { name: "Saved" })).toBeNull();
    expect(screen.queryByText(/^Saved$/)).toBeNull();
  });

  it("offers Posts and Media tabs, no Saved tab and no placeholder", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    renderAt();
    expect((await screen.findByTestId("profile-posts-stub")).textContent).toBe("posts:u2");
    fireEvent.click(screen.getByRole("button", { name: "Media" }));
    expect(screen.getByTestId("profile-posts-stub").textContent).toBe("media:u2");
    expect(screen.queryByRole("button", { name: "Saved" })).toBeNull();
    expect(screen.queryByText(/available yet/i)).toBeNull();
  });

  it("draws no post tabs for someone the viewer blocked", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile({ viewerHasBlocked: true }));
    renderAt();
    await screen.findByRole("button", { name: "Unblock tobi_9" });
    expect(screen.queryByTestId("profile-posts-stub")).toBeNull();
    expect(screen.queryByRole("button", { name: "Posts" })).toBeNull();
  });

  it("shows the person's pinned contest entry (the server decides whether this viewer may see it)", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    renderAt();
    expect((await screen.findByTestId("pinned-entry-stub")).textContent).toBe("u2|me");
  });

  it("draws no country line when none is set", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    renderAt();
    await screen.findByRole("heading", { name: "tobi_9" });
    expect(screen.queryByText("Nigeria")).toBeNull();
  });

  it("a person who has blocked the viewer sees the SAME generic not-found page as a missing profile", async () => {
    vi.mocked(getPublicProfile).mockRejectedValue(new UsersApiError("User not found", { status: 404 }));
    renderAt("/users/blocker");
    await screen.findByRole("heading", { name: "We can’t find that page" });
    const blockedView = document.body.innerHTML;
    cleanup();

    vi.mocked(getPublicProfile).mockRejectedValue(new UsersApiError("User not found", { status: 404 }));
    renderAt("/users/no-such-user");
    await screen.findByRole("heading", { name: "We can’t find that page" });
    expect(document.body.innerHTML).toBe(blockedView);
    expect(document.body.textContent).not.toMatch(/block/i);
  });

  it("redirects your own id to /profile", async () => {
    renderAt("/users/me");
    expect(await screen.findByText("own profile page")).not.toBeNull();
    expect(getPublicProfile).not.toHaveBeenCalled();
  });

  it("follow toggles", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    vi.mocked(followUser).mockResolvedValue({ following: true } as Awaited<ReturnType<typeof followUser>>);
    renderAt();
    fireEvent.click(await screen.findByRole("button", { name: "Follow" }));
    await screen.findByRole("button", { name: "Following" });
    expect(followUser).toHaveBeenCalledWith(expect.any(String), "u2");
  });

  it("shows the server's own message for a follow refusal", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    vi.mocked(followUser).mockRejectedValue(
      new UsersApiError("You blocked this user.", { status: 403, code: "you_blocked_this_user" }),
    );
    renderAt();
    fireEvent.click(await screen.findByRole("button", { name: "Follow" }));
    expect((await screen.findByRole("alert")).textContent).toBe("You blocked this user.");
  });

  it("mute: the menu offers Mute; it calls the API at once with no confirmation, and then offers Unmute", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    vi.mocked(muteUser).mockResolvedValue(undefined);
    vi.mocked(unmuteUser).mockResolvedValue(undefined);
    renderAt("/users/u2");
    fireEvent.click(await screen.findByRole("button", { name: "More options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Mute tobi_9" }));
    await waitFor(() => expect(muteUser).toHaveBeenCalledWith(expect.any(String), "u2"));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "More options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Unmute tobi_9" }));
    await waitFor(() => expect(unmuteUser).toHaveBeenCalledWith(expect.any(String), "u2"));
  });

  it("mute: a person you already muted shows Unmute, and Block stays in the same menu", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile({ viewerHasMuted: true }));
    renderAt("/users/u2");
    fireEvent.click(await screen.findByRole("button", { name: "More options" }));
    expect(screen.getByRole("menuitem", { name: "Unmute tobi_9" })).not.toBeNull();
    expect(screen.getByRole("menuitem", { name: "Block tobi_9" })).not.toBeNull();
  });

  it("mute: a failed mute shows one line and the menu still says Mute", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    vi.mocked(muteUser).mockRejectedValue(new UsersApiError("Couldn't mute that person (500).", { status: 500 }));
    renderAt("/users/u2");
    fireEvent.click(await screen.findByRole("button", { name: "More options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Mute tobi_9" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't mute that person");
    fireEvent.click(screen.getByRole("button", { name: "More options" }));
    expect(screen.getByRole("menuitem", { name: "Mute tobi_9" })).not.toBeNull();
  });

  it("report: the menu's Report user opens the dialog for this person, sends a user report, and focus returns", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    vi.mocked(createReport).mockResolvedValue({ id: "r1" } as Awaited<ReturnType<typeof createReport>>);
    renderAt();
    const more = await screen.findByRole("button", { name: "More options" });
    fireEvent.click(more);
    fireEvent.click(screen.getByRole("menuitem", { name: "Report user" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Report this user")).not.toBeNull();
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.click(within(dialog).getByRole("radio", { name: /spam/i }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Submit report" }));
    await waitFor(() => expect(createReport).toHaveBeenCalledTimes(1));
    expect(vi.mocked(createReport).mock.calls[0][1]).toMatchObject({ targetType: "user", targetId: "u2" });
    fireEvent.click(await screen.findByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(more);
  });

  it.each(["Escape", "Cancel"])("report: %s closes the dialog, sends nothing and returns focus to the menu button", async (how) => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    renderAt();
    const more = await screen.findByRole("button", { name: "More options" });
    fireEvent.click(more);
    fireEvent.click(screen.getByRole("menuitem", { name: "Report user" }));
    if (how === "Escape") fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    else fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(createReport).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(more);
  });

  it("block: the menu opens a confirmation; only the Block button calls the API; the private note is sent", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    vi.mocked(blockUser).mockResolvedValue(undefined);
    renderAt();
    fireEvent.click(await screen.findByRole("button", { name: "More options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Block tobi_9" }));
    expect(screen.getByRole("dialog")).not.toBeNull();
    expect(blockUser).not.toHaveBeenCalled();
    expect(screen.getByText(/They are not told/)).not.toBeNull();

    fireEvent.change(screen.getByLabelText("Reason (optional)"), { target: { value: "spam" } });
    fireEvent.click(screen.getByRole("button", { name: "Block" }));
    await waitFor(() => expect(blockUser).toHaveBeenCalledWith(expect.any(String), "u2", "spam"));
    expect(await screen.findByText("You blocked tobi_9")).not.toBeNull();
    // Follow and Message are no longer offered.
    expect(screen.queryByRole("button", { name: "Follow" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Message" })).toBeNull();
  });

  it("Block labels match the Figma frames word for word (pass N, B-218): menu item, dialog, blocked notice", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    vi.mocked(blockUser).mockResolvedValue(undefined);
    renderAt();
    fireEvent.click(await screen.findByRole("button", { name: "More options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Block tobi_9" }));
    // Dialog 6655:29600 / 6655:27355.
    expect(screen.getByRole("heading", { name: "Block tobi_9?" })).not.toBeNull();
    expect(screen.getByText("Blocking tobi_9:")).not.toBeNull();
    expect(screen.getByText("hides their posts, comments, likes and search results from you, and yours from them")).not.toBeNull();
    expect(screen.getByText("stops messages in both directions")).not.toBeNull();
    expect(screen.getByText("removes follows in both directions")).not.toBeNull();
    expect(screen.getByText(/You can undo it at any time in Settings; unblocking does not restore follows\. They are not told\./)).not.toBeNull();
    expect(screen.getByLabelText("Reason (optional)").getAttribute("placeholder")).toBe("Add a note for yourself");
    fireEvent.click(screen.getByRole("button", { name: "Block" }));
    // Blocked notice 6706:26750 / 6707:26595.
    expect(await screen.findByText("You blocked tobi_9")).not.toBeNull();
    expect(
      screen.getByText("You can’t follow or message them, and you won’t see their posts. Unblocking does not restore follows."),
    ).not.toBeNull();
    expect(screen.getByRole("button", { name: "Unblock tobi_9" }).textContent).toBe("Unblock tobi_9");
  });

  it("Cancel closes the block dialog without calling the API", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    renderAt();
    fireEvent.click(await screen.findByRole("button", { name: "More options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Block tobi_9" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(blockUser).not.toHaveBeenCalled();
  });

  it("when the viewer has blocked them, shows Unblock and no Follow/Message", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile({ viewerHasBlocked: true }));
    vi.mocked(unblockUser).mockResolvedValue(undefined);
    renderAt();
    expect(await screen.findByText("You blocked tobi_9")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Follow" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Unblock tobi_9" }));
    await waitFor(() => expect(unblockUser).toHaveBeenCalledWith(expect.any(String), "u2"));
    await screen.findByRole("button", { name: "Follow" });
  });

  it("shows a minor's guardian contact when the server returns it", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(
      profile({ guardianContact: { label: "Guardian contact", email: "parent@example.com" } }),
    );
    renderAt();
    expect(await screen.findByRole("link", { name: "parent@example.com" })).not.toBeNull();
  });
});

describe("OtherProfilePage: the Block dialog and a failed read", () => {
  it("closing the Block dialog with Escape returns focus to More options", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue(profile());
    renderAt();
    const more = await screen.findByRole("button", { name: "More options" });
    fireEvent.click(more);
    fireEvent.click(screen.getByRole("menuitem", { name: /^Block / }));
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(blockUser).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "More options" }));
  });

  it('a failed read offers "Try again", which reads the profile again', async () => {
    vi.mocked(getPublicProfile)
      .mockRejectedValueOnce(new UsersApiError("boom", { status: 500 }))
      .mockResolvedValueOnce(profile({ bio: "Read on the second try" }));
    renderAt();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Read on the second try")).not.toBeNull();
    expect(getPublicProfile).toHaveBeenCalledTimes(2);
  });
});
