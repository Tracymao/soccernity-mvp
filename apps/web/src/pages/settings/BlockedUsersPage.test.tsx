import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import BlockedUsersPage from "./BlockedUsersPage";
import { UsersApiError } from "../../api/users";

vi.mock("../../api/users", async () => {
  const actual = await vi.importActual<typeof import("../../api/users")>("../../api/users");
  return { ...actual, getBlockedUsers: vi.fn(), unblockUser: vi.fn() };
});
import { getBlockedUsers, unblockUser } from "../../api/users";
import { seedSession, clearSession } from "../../test/session";

function b64(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const TOKEN = `${b64({ alg: "none" })}.${b64({ sub: "me", role: "fan" })}.sig`;

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  seedSession(TOKEN);
  vi.mocked(getBlockedUsers).mockReset();
  vi.mocked(unblockUser).mockReset();
});

function renderPage() {
  render(
    <MemoryRouter>
      <BlockedUsersPage />
    </MemoryRouter>,
  );
}

describe("BlockedUsersPage", () => {
  it("prompts to log in and calls nothing with no session", () => {
    clearSession();
    renderPage();
    expect(screen.getByText(/log in to manage blocked users/i)).not.toBeNull();
    expect(getBlockedUsers).not.toHaveBeenCalled();
  });

  it("lists blocked users with their private reason and no date", async () => {
    vi.mocked(getBlockedUsers).mockResolvedValue({
      items: [{ id: "u2", publicName: "tobi_9", reason: "spam" }],
      nextCursor: null,
    });
    renderPage();
    await screen.findByText("tobi_9");
    expect(screen.getByText("Reason: spam")).not.toBeNull();
    expect(getBlockedUsers).toHaveBeenCalledWith(expect.any(String), "me", undefined);
  });

  it("each row shows the public name once, with the default avatar (no letter) and no @handle line (K10, Decision Log #415 item 3)", async () => {
    vi.mocked(getBlockedUsers).mockResolvedValue({
      items: [{ id: "u2", publicName: "tobi_9", reason: null }],
      nextCursor: null,
    });
    renderPage();
    const name = await screen.findByText("tobi_9");
    const row = name.closest("li") as HTMLElement;
    expect(row.textContent).toBe("tobi_9Unblock");
    expect(row.querySelector(".blocked-users__avatar svg.sn-default-avatar")).not.toBeNull();
    expect(row.textContent).not.toContain("@");
    expect(row.querySelectorAll(".blocked-users__name")).toHaveLength(1);
  });

  it("empty state", async () => {
    vi.mocked(getBlockedUsers).mockResolvedValue({ items: [], nextCursor: null });
    renderPage();
    await screen.findByText("No blocked users");
  });

  it("load error", async () => {
    vi.mocked(getBlockedUsers).mockRejectedValue(new UsersApiError("Couldn't load your blocked users (500)."));
    renderPage();
    expect((await screen.findByRole("alert")).textContent).toMatch(/blocked users/);
  });

  it("the load error has a Try again button that requests the list again (Decision Log #727)", async () => {
    vi.mocked(getBlockedUsers)
      .mockRejectedValueOnce(new UsersApiError("Couldn't load your blocked users (500)."))
      .mockResolvedValueOnce({ items: [{ id: "u2", publicName: "tobi_9", reason: null }], nextCursor: null });
    renderPage();
    await screen.findByRole("alert");
    expect(getBlockedUsers).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("tobi_9");
    expect(getBlockedUsers).toHaveBeenCalledTimes(2);
    expect(getBlockedUsers).toHaveBeenLastCalledWith(expect.any(String), "me", undefined);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("Try again after a failed Load more repeats that page's request, not the first page", async () => {
    vi.mocked(getBlockedUsers)
      .mockResolvedValueOnce({ items: [{ id: "u2", publicName: "one", reason: null }], nextCursor: "c1" })
      .mockRejectedValueOnce(new UsersApiError("Couldn't load your blocked users (500)."))
      .mockResolvedValueOnce({ items: [{ id: "u3", publicName: "two", reason: null }], nextCursor: null });
    renderPage();
    await screen.findByText("one");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("two");
    expect(getBlockedUsers).toHaveBeenLastCalledWith(expect.any(String), "me", "c1");
    expect(screen.getByText("one")).not.toBeNull();
  });

  it("Load more appends the next page by cursor", async () => {
    vi.mocked(getBlockedUsers)
      .mockResolvedValueOnce({ items: [{ id: "u2", publicName: "one", reason: null }], nextCursor: "c1" })
      .mockResolvedValueOnce({ items: [{ id: "u3", publicName: "two", reason: null }], nextCursor: null });
    renderPage();
    await screen.findByText("one");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("two");
    expect(screen.getByText("one")).not.toBeNull();
    expect(getBlockedUsers).toHaveBeenLastCalledWith(expect.any(String), "me", "c1");
  });

  it("Unblock needs a confirmation; Cancel does nothing, confirming removes the row", async () => {
    vi.mocked(getBlockedUsers).mockResolvedValue({
      items: [{ id: "u2", publicName: "tobi_9", reason: null }],
      nextCursor: null,
    });
    vi.mocked(unblockUser).mockResolvedValue(undefined);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Unblock tobi_9" }));
    expect(screen.getByRole("dialog")).not.toBeNull();
    expect(screen.getByText(/not restored/)).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(unblockUser).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Unblock tobi_9" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Unblock" }));
    await waitFor(() => expect(unblockUser).toHaveBeenCalledWith(expect.any(String), "u2"));
    await screen.findByText("No blocked users");
  });
});

describe("BlockedUsersPage: the Unblock dialog keeps focus (Decision Log #776)", () => {
  function deferred<T>() {
    let resolve!: (v: T) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }

  const TWO = {
    items: [
      { id: "u2", publicName: "tobi_9", reason: null },
      { id: "u3", publicName: "kai_t", reason: null },
    ],
    nextCursor: null,
  };

  async function openFor(name: string) {
    const opener = await screen.findByRole("button", { name: `Unblock ${name}` });
    opener.focus();
    fireEvent.click(opener);
    return opener;
  }

  it("has role=dialog, aria-modal, aria-labelledby (its title) and aria-describedby (its sentence)", async () => {
    vi.mocked(getBlockedUsers).mockResolvedValue(TWO);
    renderPage();
    await openFor("tobi_9");
    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.getElementById(dialog.getAttribute("aria-labelledby") as string)?.textContent).toBe("Unblock tobi_9?");
    expect(document.getElementById(dialog.getAttribute("aria-describedby") as string)?.textContent).toMatch(/not restored/);
  });

  it("moves focus to Cancel on open, and Tab and Shift+Tab stay inside the dialog", async () => {
    vi.mocked(getBlockedUsers).mockResolvedValue(TWO);
    renderPage();
    await openFor("tobi_9");
    const dialog = screen.getByRole("dialog");
    const cancel = within(dialog).getByRole("button", { name: "Cancel" });
    const confirm = within(dialog).getByRole("button", { name: "Unblock" });
    expect(document.activeElement).toBe(cancel);

    // The trap only acts at the edges (the browser moves focus between the two on its own, which jsdom
    // does not do): Tab on the last wraps to the first, Shift+Tab on the first wraps to the last.
    confirm.focus();
    expect(fireEvent.keyDown(confirm, { key: "Tab" })).toBe(false); // default prevented, focus moved by the trap
    expect(document.activeElement).toBe(cancel);
    expect(fireEvent.keyDown(cancel, { key: "Tab", shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(confirm);
    // Focus that has strayed outside (behind the scrim) is pulled back in.
    (document.querySelector(".blocked-users__back") as HTMLElement).focus();
    fireEvent.keyDown(document.activeElement as Element, { key: "Tab" });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("Escape closes it and focus returns to the Unblock button that opened it", async () => {
    vi.mocked(getBlockedUsers).mockResolvedValue(TWO);
    renderPage();
    const opener = await openFor("kai_t");
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(unblockUser).not.toHaveBeenCalled();
  });

  it("Cancel also returns focus to the opener", async () => {
    vi.mocked(getBlockedUsers).mockResolvedValue(TWO);
    renderPage();
    const opener = await openFor("tobi_9");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("while the request runs: Escape and the scrim do nothing, Cancel is disabled, focus stays in the dialog", async () => {
    vi.mocked(getBlockedUsers).mockResolvedValue(TWO);
    const d = deferred<undefined>();
    vi.mocked(unblockUser).mockReturnValueOnce(d.promise);
    renderPage();
    await openFor("tobi_9");
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Unblock" }));
    await within(dialog).findByRole("button", { name: "Unblocking…" });

    expect((within(dialog).getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(true);
    expect(document.activeElement).toBe(dialog); // not dropped to the body behind the scrim
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    expect(screen.getByRole("dialog")).not.toBeNull();
    fireEvent.click(document.querySelector(".blocked-users__scrim") as Element);
    expect(screen.getByRole("dialog")).not.toBeNull();
    fireEvent.keyDown(document.activeElement as Element, { key: "Tab" });
    expect(document.activeElement).toBe(dialog);

    d.resolve(undefined);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("after a successful unblock the row is gone, so focus goes to the page heading (tabIndex -1)", async () => {
    vi.mocked(getBlockedUsers).mockResolvedValue(TWO);
    vi.mocked(unblockUser).mockResolvedValue(undefined);
    renderPage();
    await openFor("tobi_9");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Unblock" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const heading = screen.getByRole("heading", { name: "Blocked users" });
    expect(heading.getAttribute("tabindex")).toBe("-1");
    await waitFor(() => expect(document.activeElement).toBe(heading));
    expect(screen.queryByText("tobi_9")).toBeNull();
    expect(screen.getByText("kai_t")).not.toBeNull();
  });

  it("a failed unblock keeps the dialog open, shows the error, and puts focus back on Cancel", async () => {
    vi.mocked(getBlockedUsers).mockResolvedValue(TWO);
    vi.mocked(unblockUser).mockRejectedValue(new UsersApiError("Couldn't unblock that user."));
    renderPage();
    await openFor("tobi_9");
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Unblock" }));
    await within(dialog).findByRole("alert");
    await waitFor(() => expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" })));
  });
});

