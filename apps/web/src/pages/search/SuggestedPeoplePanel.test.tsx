// SuggestedPeoplePanel -- desktop "Suggested" card wired to GET
// /users/suggested, Follow via the existing POST/DELETE /users/:id/follow.
// Same conventions as TrendsForYou.test.tsx: mock the api client.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, useLocation } from "react-router";
import SuggestedPeoplePanel from "./SuggestedPeoplePanel";
import { UsersApiError } from "../../api/users";

vi.mock("../../api/users", async () => {
  const actual = await vi.importActual<typeof import("../../api/users")>("../../api/users");
  return { ...actual, getSuggestedUsers: vi.fn(), followUser: vi.fn(), unfollowUser: vi.fn() };
});

import { followUser, getSuggestedUsers, unfollowUser } from "../../api/users";

function users(n: number) {
  return Array.from({ length: n }, (_, i) => ({ id: `u${i + 1}`, publicName: `Person ${i + 1}` }));
}

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

// The rows link to a person's profile, so the panel needs a router; "where" shows the current path.
function renderPanel(ui: ReactElement) {
  return render(
    <MemoryRouter initialEntries={["/search"]}>
      <Where />
      {ui}
    </MemoryRouter>,
  );
}

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(getSuggestedUsers).mockReset();
  vi.mocked(followUser).mockReset();
  vi.mocked(unfollowUser).mockReset();
});

describe("SuggestedPeoplePanel", () => {
  it("requests the top 3 with the caller's token and renders each person with the default avatar and a Follow button", async () => {
    vi.mocked(getSuggestedUsers).mockResolvedValue({ items: [{ id: "u1", publicName: "Emeka John" }] });
    renderPanel(<SuggestedPeoplePanel accessToken="tok" currentUserId="me" />);

    expect(await screen.findByText("Emeka John")).not.toBeNull();
    expect(screen.queryByText("EJ")).toBeNull();
    expect(document.querySelector(".suggested-card__avatar svg.sn-default-avatar")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Follow Emeka John" })).not.toBeNull();
    expect(getSuggestedUsers).toHaveBeenCalledWith("tok", 3);
  });

  it("each row's avatar and name are one link to /users/<id>; clicking the name navigates, the avatar stays decorative", async () => {
    vi.mocked(getSuggestedUsers).mockResolvedValue({ items: [{ id: "u7", publicName: "Emeka John" }] });
    renderPanel(<SuggestedPeoplePanel accessToken="tok" currentUserId="me" />);

    const link = await screen.findByRole("link", { name: "Emeka John" });
    expect(link.getAttribute("href")).toBe("/users/u7");
    expect(link.className).toBe("suggested-card__link");
    // Avatar and name sit inside the one link; the avatar is hidden from the accessible name.
    expect(link.querySelector(".suggested-card__avatar[aria-hidden='true'] svg.sn-default-avatar")).not.toBeNull();
    // The Follow button is a sibling of the link, never nested inside it.
    expect(link.querySelector("button")).toBeNull();
    expect(screen.getByRole("button", { name: "Follow Emeka John" }).closest("a")).toBeNull();

    expect(screen.getByTestId("where").textContent).toBe("/search");
    fireEvent.click(screen.getByText("Emeka John"));
    expect(screen.getByTestId("where").textContent).toBe("/users/u7");
  });

  it("keyboard focus reaches the profile link", async () => {
    vi.mocked(getSuggestedUsers).mockResolvedValue({ items: users(1) });
    renderPanel(<SuggestedPeoplePanel accessToken="tok" />);

    const link = await screen.findByRole("link", { name: "Person 1" });
    link.focus();
    expect(document.activeElement).toBe(link);
  });

  it("Follow still toggles and does not navigate", async () => {
    vi.mocked(getSuggestedUsers).mockResolvedValue({ items: users(1) });
    vi.mocked(followUser).mockResolvedValue({ following: true });
    renderPanel(<SuggestedPeoplePanel accessToken="tok" />);

    fireEvent.click(await screen.findByRole("button", { name: "Follow Person 1" }));
    await waitFor(() => expect(screen.getByText("Following")).not.toBeNull());
    expect(followUser).toHaveBeenCalledWith("tok", "u1");
    expect(screen.getByTestId("where").textContent).toBe("/search");
  });

  it("the expanded list links every row too", async () => {
    vi.mocked(getSuggestedUsers).mockResolvedValueOnce({ items: users(3) });
    vi.mocked(getSuggestedUsers).mockResolvedValueOnce({ items: users(5) });
    renderPanel(<SuggestedPeoplePanel accessToken="tok" />);

    fireEvent.click(await screen.findByRole("button", { name: "See more" }));
    await screen.findByText("Person 5");
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["/users/u1", "/users/u2", "/users/u3", "/users/u4", "/users/u5"]);
  });

  it("Follow calls the existing followUser and flips to Following; clicking again unfollows", async () => {
    vi.mocked(getSuggestedUsers).mockResolvedValue({ items: users(1) });
    vi.mocked(followUser).mockResolvedValue({ following: true });
    vi.mocked(unfollowUser).mockResolvedValue({ following: false });
    renderPanel(<SuggestedPeoplePanel accessToken="tok" />);

    fireEvent.click(await screen.findByRole("button", { name: "Follow Person 1" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Unfollow Person 1" })).not.toBeNull());
    expect(followUser).toHaveBeenCalledWith("tok", "u1");
    expect(screen.getByText("Following")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Unfollow Person 1" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Follow Person 1" })).not.toBeNull());
    expect(unfollowUser).toHaveBeenCalledWith("tok", "u1");
  });

  it("shows an inline error and stays on Follow when the follow call fails", async () => {
    vi.mocked(getSuggestedUsers).mockResolvedValue({ items: users(1) });
    vi.mocked(followUser).mockRejectedValue(new UsersApiError("Couldn't follow that user (404).", { status: 404 }));
    renderPanel(<SuggestedPeoplePanel accessToken="tok" />);

    fireEvent.click(await screen.findByRole("button", { name: "Follow Person 1" }));
    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(screen.getByText("Couldn't follow that user (404).")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Follow Person 1" })).not.toBeNull();
  });

  it("never shows the caller's own account, defensively", async () => {
    vi.mocked(getSuggestedUsers).mockResolvedValue({ items: users(2) });
    renderPanel(<SuggestedPeoplePanel accessToken="tok" currentUserId="u1" />);

    expect(await screen.findByText("Person 2")).not.toBeNull();
    expect(screen.queryByText("Person 1")).toBeNull();
  });

  it("'See more' re-requests a larger top-N and only appears when a full first page came back", async () => {
    vi.mocked(getSuggestedUsers).mockResolvedValueOnce({ items: users(3) });
    vi.mocked(getSuggestedUsers).mockResolvedValueOnce({ items: users(8) });
    renderPanel(<SuggestedPeoplePanel accessToken="tok" />);

    fireEvent.click(await screen.findByRole("button", { name: "See more" }));
    await waitFor(() => expect(getSuggestedUsers).toHaveBeenCalledWith("tok", 10));
    await waitFor(() => expect(screen.getAllByRole("listitem").length).toBe(8));
    expect(screen.queryByRole("button", { name: "See more" })).toBeNull();
  });

  it("hides 'See more' when fewer than a full page came back", async () => {
    vi.mocked(getSuggestedUsers).mockResolvedValue({ items: users(2) });
    renderPanel(<SuggestedPeoplePanel accessToken="tok" />);

    await screen.findByText("Person 1");
    expect(screen.queryByRole("button", { name: "See more" })).toBeNull();
  });

  it("refresh re-fetches at the current limit", async () => {
    vi.mocked(getSuggestedUsers).mockResolvedValue({ items: users(2) });
    renderPanel(<SuggestedPeoplePanel accessToken="tok" />);

    await screen.findByText("Person 1");
    fireEvent.click(screen.getByRole("button", { name: "Refresh suggestions" }));
    await waitFor(() => expect(getSuggestedUsers).toHaveBeenCalledTimes(2));
    expect(getSuggestedUsers).toHaveBeenLastCalledWith("tok", 3);
  });

  it("renders empty and error states", async () => {
    vi.mocked(getSuggestedUsers).mockResolvedValueOnce({ items: [] });
    const { unmount } = renderPanel(<SuggestedPeoplePanel accessToken="tok" />);
    expect(await screen.findByText("No suggestions right now.")).not.toBeNull();
    unmount();

    vi.mocked(getSuggestedUsers).mockRejectedValueOnce(new UsersApiError("Couldn't load suggestions (500).", { status: 500 }));
    renderPanel(<SuggestedPeoplePanel accessToken="tok" />);
    expect(await screen.findByText("Couldn't load suggestions (500).")).not.toBeNull();
  });
});
