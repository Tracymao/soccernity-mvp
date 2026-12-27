import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/adminUsers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminUsers")>();
  return {
    ...actual,
    listUsers: vi.fn(),
    updateUserStatus: vi.fn(),
  };
});

import { listUsers, updateUserStatus, type AdminUserListItem } from "../../api/adminUsers";
import UsersPage from "./UsersPage";

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(listUsers).mockReset();
  vi.mocked(updateUserStatus).mockReset();
});

function user(overrides: Partial<AdminUserListItem> = {}): AdminUserListItem {
  return {
    id: "user-1",
    displayName: "Ada Player",
    username: null,
    email: "ada@example.com",
    accountStatus: "active",
    createdAt: "2026-09-14T10:00:00.000Z",
    ...overrides,
  };
}

describe("UsersPage", () => {
  it("shows the working admin search bar (B-114), as the Users frame draws it", async () => {
    vi.mocked(listUsers).mockResolvedValue({ items: [], nextCursor: null });
    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );
    const bar = screen.getByRole("textbox", { name: "Search Soccernity" }) as HTMLInputElement;
    expect(bar.disabled).toBe(false);
    expect(screen.queryByText(/not available/i)).toBeNull();
    await waitFor(() => expect(listUsers).toHaveBeenCalled());
  });

  it("loads real users and renders name/date/status", async () => {
    vi.mocked(listUsers).mockResolvedValue({ items: [user()], nextCursor: null });

    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );

    await waitFor(() => expect(listUsers).toHaveBeenCalledWith({ status: undefined, limit: 50 }));
    expect(await screen.findByText("Ada Player")).not.toBeNull();
    expect(document.querySelector(".us-pill")?.textContent).toBe("Active");
  });

  it("filters by status when a tab is clicked", async () => {
    vi.mocked(listUsers).mockResolvedValue({ items: [], nextCursor: null });

    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );

    await waitFor(() => expect(listUsers).toHaveBeenCalledWith({ status: undefined, limit: 50 }));
    fireEvent.click(screen.getByRole("button", { name: "Suspended" }));

    await waitFor(() => expect(listUsers).toHaveBeenLastCalledWith({ status: "suspended", limit: 50 }));
  });

  it("shows an empty state with no users", async () => {
    vi.mocked(listUsers).mockResolvedValue({ items: [], nextCursor: null });

    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText("No users")).not.toBeNull();
  });

  it("surfaces a real backend error with a retry", async () => {
    vi.mocked(listUsers).mockRejectedValueOnce(new AdminApiError(500, "Server error"));
    vi.mocked(listUsers).mockResolvedValueOnce({ items: [user()], nextCursor: null });

    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Server error")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ada Player")).not.toBeNull();
  });

  it("A33-A: shows the status in people's words in the list, and keeps the raw value for the filter and the API", async () => {
    vi.mocked(listUsers).mockResolvedValue({
      items: [
        user({ id: "u-1", displayName: "Ada Player", accountStatus: "active" }),
        user({ id: "u-2", displayName: "Ben Player", accountStatus: "deactivated" }),
        user({ id: "u-3", displayName: "Cat Player", accountStatus: "pending_deletion" }),
        user({ id: "u-4", displayName: "Dan Player", accountStatus: "suspended" }),
      ],
      nextCursor: null,
    });
    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );
    await screen.findByText("Ada Player");
    const pills = Array.from(document.querySelectorAll(".us-pill")).map((el) => el.textContent);
    expect(pills).toEqual(["Active", "Deactivated", "Waiting for deletion", "Suspended"]);
    expect(document.body.textContent).not.toContain("pending_deletion");
    // The filter still asks the API with the raw word.
    fireEvent.click(screen.getByRole("button", { name: "Suspended" }));
    await waitFor(() => expect(listUsers).toHaveBeenCalledWith({ status: "suspended", limit: 50 }));
  });

  it('renders "Block" for an active user and "Unblock" for a suspended one', async () => {
    vi.mocked(listUsers).mockResolvedValue({
      items: [
        user({ id: "user-1", displayName: "Ada Player", accountStatus: "active" }),
        user({ id: "user-2", displayName: "Ben Player", accountStatus: "suspended" }),
      ],
      nextCursor: null,
    });

    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );

    await screen.findByText("Ada Player");
    expect(screen.getAllByRole("button", { name: "Block" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Unblock" })).toHaveLength(1);
  });

  it("blocks (suspends) a user and reflects the new status without a refetch", async () => {
    vi.mocked(listUsers).mockResolvedValue({ items: [user()], nextCursor: null });
    vi.mocked(updateUserStatus).mockResolvedValue({
      deleted: false,
      user: user({ accountStatus: "suspended" }),
    });

    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Block" }));
    // B-295: blocking is a suspension and the API needs a reason category, so the dialog asks for one first.
    fireEvent.click(await screen.findByRole("radio", { name: "Harassment or bullying" }));
    fireEvent.click(screen.getByRole("button", { name: "Suspend account" }));

    await waitFor(() => expect(updateUserStatus).toHaveBeenCalledWith("user-1", "suspended", "harassment_or_bullying"));
    await waitFor(() => expect(document.querySelector(".us-pill")?.textContent).toBe("Suspended"));
    expect(screen.getByRole("button", { name: "Unblock" })).not.toBeNull();
    expect(listUsers).toHaveBeenCalledTimes(1);
  });

  it("surfaces a real backend error on block without changing the row's status", async () => {
    vi.mocked(listUsers).mockResolvedValue({ items: [user()], nextCursor: null });
    vi.mocked(updateUserStatus).mockRejectedValue(new AdminApiError(500, "Server error"));

    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Block" }));
    fireEvent.click(await screen.findByRole("radio", { name: "Harassment or bullying" }));
    fireEvent.click(screen.getByRole("button", { name: "Suspend account" }));

    // A 500 shows the dialog's fixed line (only a 4xx shows the server's own message); the row is unchanged.
    expect(await screen.findByText("Couldn’t suspend this account. Please try again.")).not.toBeNull();
    expect(document.querySelector(".us-pill")?.textContent).toBe("Active");
  });

  it("deletes a user only after an explicit confirm step, then removes the row", async () => {
    vi.mocked(listUsers).mockResolvedValue({ items: [user()], nextCursor: null });
    vi.mocked(updateUserStatus).mockResolvedValue({ deleted: true, id: "user-1" });

    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    // Not deleted yet — the click above only opens the inline confirm.
    expect(updateUserStatus).not.toHaveBeenCalled();
    expect(screen.getByText("Ada Player")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));

    await waitFor(() => expect(updateUserStatus).toHaveBeenCalledWith("user-1", "deleted"));
    await waitFor(() => expect(screen.queryByText("Ada Player")).toBeNull());
  });

  it("cancelling the delete confirm leaves the user in place, never calls the API", async () => {
    vi.mocked(listUsers).mockResolvedValue({ items: [user()], nextCursor: null });

    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(updateUserStatus).not.toHaveBeenCalled();
    expect(screen.getByText("Ada Player")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Delete" })).not.toBeNull();
  });

  it('the disabled "Add Member" stub is now an "Invite members" link to /users/invite (Decision Log #865)', async () => {
    vi.mocked(listUsers).mockResolvedValue({ items: [], nextCursor: null });

    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );

    const invite = await screen.findByRole("link", { name: "Invite members" });
    expect(invite.getAttribute("href")).toBe("/users/invite");
    expect(screen.queryByRole("button", { name: "Add Member" })).toBeNull();
  });

  it("loads more users via cursor pagination", async () => {
    vi.mocked(listUsers).mockResolvedValueOnce({ items: [user()], nextCursor: "cursor-1" });
    vi.mocked(listUsers).mockResolvedValueOnce({
      items: [user({ id: "user-2", displayName: "Second Player" })],
      nextCursor: null,
    });

    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));

    await waitFor(() =>
      expect(listUsers).toHaveBeenLastCalledWith({ status: undefined, cursor: "cursor-1", limit: 50 }),
    );
    expect(await screen.findByText("Second Player")).not.toBeNull();
  });
});

describe("UsersPage: Block asks for a reason category (B-295)", () => {
  it("opens the dialog, sends nothing until a category is chosen, and never sends one for Unblock", async () => {
    vi.mocked(updateUserStatus).mockReset();
    vi.mocked(listUsers).mockResolvedValue({
      items: [user(), user({ id: "user-2", displayName: "Sam Blocked", accountStatus: "suspended" })],
      nextCursor: null,
    });
    vi.mocked(updateUserStatus).mockResolvedValue({ deleted: false, user: user({ id: "user-2" }) });

    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Block" }));
    fireEvent.click(await screen.findByRole("button", { name: "Suspend account" }));
    expect(await screen.findByText("Choose a reason category.")).not.toBeNull();
    expect(updateUserStatus).not.toHaveBeenCalled();

    // Cancel leaves the row alone.
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(updateUserStatus).not.toHaveBeenCalled();

    // Unblock needs no dialog and no category.
    fireEvent.click(screen.getByRole("button", { name: "Unblock" }));
    await waitFor(() => expect(updateUserStatus).toHaveBeenCalledWith("user-2", "active"));
  });
});
