// The per-person list on the Muted accounts leaf (sprint-6/muted-accounts-list): every state, and that the page
// keeps the three switches above it. api/users and api/notificationSettings are mocked.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import MutedAccountsPage from "./MutedAccountsPage";
import { seedSession, clearSession } from "../../test/session";

vi.mock("../../api/users", async () => {
  const actual = await vi.importActual<typeof import("../../api/users")>("../../api/users");
  return { ...actual, getMutedUsers: vi.fn(), unmuteUser: vi.fn() };
});
vi.mock("../../api/notificationSettings", async () => {
  const actual = await vi.importActual<typeof import("../../api/notificationSettings")>("../../api/notificationSettings");
  return {
    ...actual,
    getNotificationSettings: vi.fn().mockResolvedValue({
      qualityFilter: false,
      muteNonFollowing: false,
      muteNonFollowers: false,
      muteNewAccounts: false,
    }),
    updateNotificationSettings: vi.fn(),
  };
});
import { getMutedUsers, unmuteUser } from "../../api/users";

function b64(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const TOKEN = `${b64({ alg: "none" })}.${b64({ sub: "me", role: "fan" })}.sig`;

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  seedSession(TOKEN);
  vi.mocked(getMutedUsers).mockReset();
  vi.mocked(unmuteUser).mockReset();
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <MutedAccountsPage />
    </MemoryRouter>,
  );

describe("Muted accounts list", () => {
  it("keeps the three switches and lists people: name once, default avatar, Unmute, no @ line, no date", async () => {
    vi.mocked(getMutedUsers).mockResolvedValue({ items: [{ id: "u2", publicName: "tobi_9" }], nextCursor: null });
    renderPage();
    expect(await screen.findAllByRole("switch")).toHaveLength(3);
    const name = await screen.findByText("tobi_9");
    const row = name.closest("li") as HTMLElement;
    expect(row.textContent).toBe("tobi_9Unmute");
    expect(row.querySelector("svg.sn-default-avatar")).not.toBeNull();
    expect(getMutedUsers).toHaveBeenCalledWith(expect.any(String), "me", undefined);
  });

  it("shows the loading state, then the empty line", async () => {
    let resolve!: (v: { items: []; nextCursor: null }) => void;
    vi.mocked(getMutedUsers).mockReturnValue(new Promise((r) => (resolve = r)));
    renderPage();
    expect(await screen.findByText("Loading the people you’ve muted…")).not.toBeNull();
    resolve({ items: [], nextCursor: null });
    expect(await screen.findByText("You haven’t muted anyone.")).not.toBeNull();
  });

  it("load failed: one line and Try again, which repeats the request", async () => {
    vi.mocked(getMutedUsers).mockRejectedValueOnce(new Error("boom"));
    renderPage();
    expect((await screen.findByRole("alert")).textContent).toBe("Couldn’t load the people you’ve muted.");
    vi.mocked(getMutedUsers).mockResolvedValueOnce({ items: [{ id: "u2", publicName: "tobi_9" }], nextCursor: null });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("tobi_9");
    expect(getMutedUsers).toHaveBeenCalledTimes(2);
  });

  it("Unmute is immediate (no confirmation) and the row leaves", async () => {
    vi.mocked(getMutedUsers).mockResolvedValue({
      items: [
        { id: "u2", publicName: "tobi_9" },
        { id: "u3", publicName: "ada_1" },
      ],
      nextCursor: null,
    });
    vi.mocked(unmuteUser).mockResolvedValue(undefined);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Unmute tobi_9" }));
    await waitFor(() => expect(screen.queryByText("tobi_9")).toBeNull());
    expect(unmuteUser).toHaveBeenCalledWith(expect.any(String), "u2");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("ada_1")).not.toBeNull();
  });

  it("unmute failed: the row stays and one line says so", async () => {
    vi.mocked(getMutedUsers).mockResolvedValue({ items: [{ id: "u2", publicName: "tobi_9" }], nextCursor: null });
    vi.mocked(unmuteUser).mockRejectedValue(new Error("nope"));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Unmute tobi_9" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Couldn’t unmute tobi_9. Try again.");
    expect(screen.getByText("tobi_9")).not.toBeNull();
  });

  it("Load more appends the next page by cursor and disappears at the end", async () => {
    vi.mocked(getMutedUsers)
      .mockResolvedValueOnce({ items: [{ id: "u2", publicName: "tobi_9" }], nextCursor: "c1" })
      .mockResolvedValueOnce({ items: [{ id: "u3", publicName: "ada_1" }], nextCursor: null });
    renderPage();
    await screen.findByText("tobi_9");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("ada_1");
    expect(getMutedUsers).toHaveBeenLastCalledWith(expect.any(String), "me", "c1");
    expect(screen.getByText("tobi_9")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });
  describe("Load more, two pages (sprint-6/muted-load-more-shots)", () => {
    const PAGE_ONE = { items: [{ id: "u2", publicName: "tobi_9" }, { id: "u3", publicName: "ada_1" }], nextCursor: "c1" };
    const PAGE_TWO = { items: [{ id: "u4", publicName: "kemi_gk" }, { id: "u5", publicName: "chi_m" }], nextCursor: null };
    const names = () => Array.from(document.querySelectorAll(".blocked-users__row .blocked-users__name")).map((n) => n.textContent);

    it("page one shows its rows and Load more; pressing it appends page two and keeps page one; the button goes at the end", async () => {
      vi.mocked(getMutedUsers).mockResolvedValueOnce(PAGE_ONE).mockResolvedValueOnce(PAGE_TWO);
      renderPage();
      await screen.findByText("tobi_9");
      expect(names()).toEqual(["tobi_9", "ada_1"]);
      expect(screen.getByRole("button", { name: "Load more" })).not.toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Load more" }));
      await screen.findByText("kemi_gk");
      expect(names()).toEqual(["tobi_9", "ada_1", "kemi_gk", "chi_m"]);
      expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
      expect(getMutedUsers).toHaveBeenCalledTimes(2);
    });

    it("page two fails: page one stays, one line and Try again; Try again asks for page two (not page one)", async () => {
      vi.mocked(getMutedUsers).mockResolvedValueOnce(PAGE_ONE).mockRejectedValueOnce(new Error("boom"));
      renderPage();
      await screen.findByText("tobi_9");
      fireEvent.click(screen.getByRole("button", { name: "Load more" }));
      expect((await screen.findByRole("alert")).textContent).toBe("Couldn’t load the people you’ve muted.");
      expect(names()).toEqual(["tobi_9", "ada_1"]);
      expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
      vi.mocked(getMutedUsers).mockResolvedValueOnce(PAGE_TWO);
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      await screen.findByText("chi_m");
      expect(getMutedUsers).toHaveBeenCalledTimes(3);
      expect(getMutedUsers).toHaveBeenNthCalledWith(2, expect.any(String), "me", "c1");
      expect(getMutedUsers).toHaveBeenNthCalledWith(3, expect.any(String), "me", "c1");
      expect(names()).toEqual(["tobi_9", "ada_1", "kemi_gk", "chi_m"]);
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("Unmute works on a row from page one and on a row from page two", async () => {
      vi.mocked(getMutedUsers).mockResolvedValueOnce(PAGE_ONE).mockResolvedValueOnce(PAGE_TWO);
      vi.mocked(unmuteUser).mockResolvedValue(undefined);
      renderPage();
      await screen.findByText("tobi_9");
      fireEvent.click(screen.getByRole("button", { name: "Load more" }));
      await screen.findByText("kemi_gk");
      fireEvent.click(screen.getByRole("button", { name: "Unmute tobi_9" }));
      await waitFor(() => expect(screen.queryByText("tobi_9")).toBeNull());
      fireEvent.click(screen.getByRole("button", { name: "Unmute chi_m" }));
      await waitFor(() => expect(screen.queryByText("chi_m")).toBeNull());
      expect(unmuteUser).toHaveBeenCalledWith(expect.any(String), "u2");
      expect(unmuteUser).toHaveBeenCalledWith(expect.any(String), "u5");
      expect(names()).toEqual(["ada_1", "kemi_gk"]);
    });
  });
});
