// The narrow Admin Shell (TRN-4F3; frames 22b to 22q, Decision Log #810 line 4). Below 1024 wide a Menu button in the top bar replaces
// the 260px sidebar, the signed-in name and role sit under the bar, and the nav opens as a panel under it. Same rows, same role rule.
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import AdminShell from "./AdminShell";
import { useAdminChrome } from "./adminChrome";
import { NARROW_SHELL_QUERY } from "./useNarrowShell";
import { ROLE_CASES } from "../auth/roleCases";

vi.mock("../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
import { useAdminAuth } from "../auth/AdminAuthContext";

const logout = vi.fn();

function Probe() {
  const { showSearch } = useAdminChrome();
  return (
    <div>
      <span data-testid="search">{showSearch ? "search" : "no search"}</span>
      <Link to="/tournaments">GO TOURNAMENTS</Link>
    </div>
  );
}

// A page with local state, like a list with a filter and an open dialog: used to prove the page is NOT rebuilt on a resize.
function StatefulPage() {
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <div>
      <input aria-label="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      {open ? <div role="dialog">A DIALOG</div> : null}
    </div>
  );
}

function renderShell(role: string, fullName = "Sam Taylor", page: "probe" | "stateful" = "probe") {
  (useAdminAuth as unknown as Mock).mockReturnValue({
    status: "authenticated",
    admin: { id: "a1", email: "a@b.com", phone: null, accountStatus: "active", createdAt: "", updatedAt: "", fullName, role },
    login: vi.fn(),
    logout,
  });
  return render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <Routes>
        <Route element={<AdminShell />}>
          <Route path="/dashboard" element={page === "stateful" ? <StatefulPage /> : <Probe />} />
          <Route path="/tournaments" element={<div>TOURNAMENTS PAGE</div>} />
        </Route>
        <Route path="/login" element={<div>BACK AT LOGIN</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

const widthIs = (narrow: boolean) => {
  const listeners = new Set<() => void>();
  const mq = {
    get matches() {
      return narrow;
    },
    media: NARROW_SHELL_QUERY,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  };
  vi.stubGlobal("matchMedia", (query: string) => {
    expect(query).toBe(NARROW_SHELL_QUERY);
    return mq;
  });
  return {
    resize: (next: boolean) => {
      narrow = next;
      listeners.forEach((fn) => fn());
    },
  };
};

beforeEach(() => logout.mockReset());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a wide window (1024 and over, or no matchMedia)", () => {
  it("draws the sidebar and no Menu button", () => {
    renderShell("superadmin");
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    expect(screen.getByRole("navigation", { name: "Admin sections" })).not.toBeNull();
    expect(screen.getByTestId("search").textContent).toBe("search");
  });

  it("the breakpoint is 1024: the query is max-width 1023", () => {
    expect(NARROW_SHELL_QUERY).toBe("(max-width: 1023px)");
    widthIs(false);
    renderShell("admin");
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
  });
});

describe("a narrow window", () => {
  it("draws a Menu button, the wordmark, Log Out, and the name and role under the bar; the nav is closed", () => {
    widthIs(true);
    renderShell("tournament_coordinator");
    const menu = screen.getByRole("button", { name: "Menu" });
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("Soccernity")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Log Out" })).not.toBeNull();
    const identity = screen.getByRole("link", { name: /Sam Taylor/ });
    expect(identity.getAttribute("href")).toBe("/profile");
    expect(within(identity).getByText("Tournament coordinator")).not.toBeNull();
    expect(screen.queryByRole("navigation", { name: "Admin sections" })).toBeNull();
    expect(screen.getByText("GO TOURNAMENTS")).not.toBeNull();
  });

  it("the search box is left out", () => {
    widthIs(true);
    renderShell("superadmin");
    expect(screen.getByTestId("search").textContent).toBe("no search");
  });

  it("Menu opens the nav as a panel and a second press closes it", () => {
    widthIs(true);
    renderShell("superadmin");
    const menu = screen.getByRole("button", { name: "Menu" });
    fireEvent.click(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    const nav = screen.getByRole("navigation", { name: "Admin sections" });
    expect(menu.getAttribute("aria-controls")).toBe(nav.id);
    expect(within(nav).getByRole("link", { name: "Tournaments" }).getAttribute("href")).toBe("/tournaments");
    fireEvent.click(menu);
    expect(screen.queryByRole("navigation", { name: "Admin sections" })).toBeNull();
  });

  it("Escape closes it, and following a row closes it and goes there", async () => {
    widthIs(true);
    renderShell("superadmin");
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: "Admin sections" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(within(screen.getByRole("navigation", { name: "Admin sections" })).getByRole("link", { name: "Tournaments" }));
    expect(await screen.findByText("TOURNAMENTS PAGE")).not.toBeNull();
    expect(screen.queryByRole("navigation", { name: "Admin sections" })).toBeNull();
  });

  it.each(ROLE_CASES)("%s: the panel lists the same rows as the sidebar does", (role, { nav }) => {
    widthIs(true);
    renderShell(role);
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    const panel = screen.getByRole("navigation", { name: "Admin sections" });
    expect(within(panel).getAllByRole("link").length).toBe(nav.length);
  });

  it("a coordinator's panel is the Tournaments and Clubs rows", () => {
    widthIs(true);
    renderShell("tournament_coordinator");
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    const links = within(screen.getByRole("navigation", { name: "Admin sections" })).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Tournaments", "Clubs"]);
  });

  it("Log Out signs out and goes to the sign-in page", async () => {
    widthIs(true);
    logout.mockResolvedValue(undefined);
    renderShell("moderator");
    fireEvent.click(screen.getByRole("button", { name: "Log Out" }));
    await waitFor(() => expect(logout).toHaveBeenCalled());
    expect(await screen.findByText("BACK AT LOGIN")).not.toBeNull();
  });

  it("follows a resize: narrow to wide gives the sidebar back, closed menu and all", () => {
    const width = widthIs(true);
    renderShell("superadmin");
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    width.resize(false);
    return waitFor(() => {
      expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
      expect(screen.getByRole("navigation", { name: "Admin sections" })).not.toBeNull();
    });
  });

  // CH-H58: resizing across 1023px used to rebuild the page (two different element trees): an open dialog closed and the
  // filters were reset. The page now keeps its place in one tree, so its own state survives, both ways.
  it.each([
    ["narrow to wide", true, false],
    ["wide to narrow", false, true],
  ])("%s: the page under the shell is not rebuilt (an open dialog stays open, a typed filter stays typed)", async (_label, from, to) => {
    const width = widthIs(from);
    renderShell("superadmin", "Sam Taylor", "stateful");
    fireEvent.change(screen.getByLabelText("Filter"), { target: { value: "lagos" } });
    fireEvent.click(screen.getByRole("button", { name: "Open dialog" }));
    const input = screen.getByLabelText("Filter");
    expect(screen.getByRole("dialog")).not.toBeNull();

    width.resize(to);

    await waitFor(() => expect(screen.queryByRole("button", { name: "Menu" }) !== null).toBe(to));
    expect(screen.getByRole("dialog").textContent).toBe("A DIALOG");
    expect((screen.getByLabelText("Filter") as HTMLInputElement).value).toBe("lagos");
    // The very same element, not a look-alike built again.
    expect(screen.getByLabelText("Filter")).toBe(input);
  });
});
