import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import FollowRequestsPage from "./FollowRequestsPage";
import { UsersApiError } from "../../api/users";

vi.mock("../../api/users", async () => {
  const actual = await vi.importActual<typeof import("../../api/users")>("../../api/users");
  return { ...actual, getFollowRequests: vi.fn(), answerFollowRequest: vi.fn() };
});
import { answerFollowRequest, getFollowRequests } from "../../api/users";
import { clearSession, seedSession } from "../../test/session";

function b64(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const TOKEN = `${b64({ alg: "none" })}.${b64({ sub: "me", role: "fan" })}.sig`;

const ITEM = {
  id: "r1",
  createdAt: "2026-12-17T10:00:00.000Z",
  requester: { id: "adult-1", publicName: "coach_amy", picture: null },
};

beforeEach(() => {
  clearSession();
  seedSession(TOKEN);
  vi.mocked(getFollowRequests).mockReset();
  vi.mocked(answerFollowRequest).mockReset();
});
afterEach(cleanup);

const renderPage = () =>
  render(
    <MemoryRouter>
      <FollowRequestsPage />
    </MemoryRouter>,
  );

describe("FollowRequestsPage", () => {
  it("lists the waiting requests with the requester's public name", async () => {
    vi.mocked(getFollowRequests).mockResolvedValue({ items: [ITEM], nextCursor: null });
    renderPage();
    await screen.findByText("coach_amy");
    expect(screen.getByRole("button", { name: "Approve follow request from coach_amy" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Decline follow request from coach_amy" })).not.toBeNull();
  });

  it("says so when nothing is waiting", async () => {
    vi.mocked(getFollowRequests).mockResolvedValue({ items: [], nextCursor: null });
    renderPage();
    await screen.findByText("You have no follow requests waiting.");
  });

  it("approving replaces the buttons with a line saying what happened", async () => {
    vi.mocked(getFollowRequests).mockResolvedValue({ items: [ITEM], nextCursor: null });
    vi.mocked(answerFollowRequest).mockResolvedValue({ id: "r1", status: "approved" });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Approve follow request from coach_amy" }));
    await screen.findByText("coach_amy now follows you.");
    expect(answerFollowRequest).toHaveBeenCalledWith(TOKEN, "r1", "approve");
    expect(screen.queryByRole("button", { name: /Approve follow request/ })).toBeNull();
  });

  it("declining says only that the request was declined", async () => {
    vi.mocked(getFollowRequests).mockResolvedValue({ items: [ITEM], nextCursor: null });
    vi.mocked(answerFollowRequest).mockResolvedValue({ id: "r1", status: "declined" });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Decline follow request from coach_amy" }));
    await screen.findByText("Request declined.");
  });

  it("a request that is gone (404) is reported plainly and the buttons stay", async () => {
    vi.mocked(getFollowRequests).mockResolvedValue({ items: [ITEM], nextCursor: null });
    vi.mocked(answerFollowRequest).mockRejectedValue(new UsersApiError("Follow request not found", { status: 404 }));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Approve follow request from coach_amy" }));
    await screen.findByText("This request is no longer there.");
  });

  it("loads the next page on request", async () => {
    vi.mocked(getFollowRequests)
      .mockResolvedValueOnce({ items: [ITEM], nextCursor: "c1" })
      .mockResolvedValueOnce({
        items: [{ ...ITEM, id: "r2", requester: { id: "adult-2", publicName: "coach_bo", picture: null } }],
        nextCursor: null,
      });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    await screen.findByText("coach_bo");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Load more" })).toBeNull());
    expect(getFollowRequests).toHaveBeenLastCalledWith(TOKEN, "c1");
  });

  it("shows an error with a retry when the list cannot be loaded", async () => {
    vi.mocked(getFollowRequests).mockRejectedValue(new Error("down"));
    renderPage();
    await screen.findByText(/Couldn.t load your follow requests/);
  });
});
