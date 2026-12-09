// The shell and nav for each of the five roles (TRN-4D). A coordinator sees only the Tournament coordinator shell: the Tournaments row,
// the name and the role chip, Log Out; no other row, no Settings, no search. The admin gets the full console.
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import AdminShell from "./AdminShell";
import AdminPageHeader from "./AdminPageHeader";
import { ADMIN_NAV_ALL, ADMIN_NAV_PRIMARY, navItemsFor } from "./adminNav";
import { ROLE_CASES } from "../auth/roleCases";

vi.mock("../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
import { useAdminAuth } from "../auth/AdminAuthContext";

function shellFor(role: string) {
  (useAdminAuth as unknown as Mock).mockReturnValue({
    status: "authenticated",
    admin: { id: "a1", email: "a@b.com", fullName: "Sam Rivers", role, phone: null, accountStatus: "active", createdAt: "", updatedAt: "" },
    login: vi.fn(),
    logout: vi.fn(),
  });
  return render(
    <MemoryRouter initialEntries={["/tournaments"]}>
      <Routes>
        <Route element={<AdminShell />}>
          <Route path="/tournaments" element={<AdminPageHeader title="Tournaments" />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe("the nav rows each role is shown (navItemsFor)", () => {
  it.each(ROLE_CASES)("%s", (role, expected) => {
    const shown = navItemsFor(role);
    expect([...shown.primary.map((i) => i.key), ...(shown.settings ? [shown.settings.key] : [])].sort()).toEqual([...expected.nav].sort());
  });

  it("an unknown or missing role sees nothing", () => {
    expect(navItemsFor(undefined)).toEqual({ primary: [], settings: null });
    expect(navItemsFor("guest")).toEqual({ primary: [], settings: null });
  });

  it("the admin sees every row the superadmin sees", () => {
    expect(navItemsFor("admin").primary.map((i) => i.key)).toEqual(navItemsFor("superadmin").primary.map((i) => i.key));
    expect(navItemsFor("admin").primary).toHaveLength(ADMIN_NAV_PRIMARY.length);
  });
});

describe("the drawn shell", () => {
  it("a coordinator sees the Tournaments and Clubs rows, the role chip and Log Out, and no other row, no Settings and no search", () => {
    shellFor("tournament_coordinator");
    // The signed-in identity links to the person's own profile (allowed); Tournaments and Clubs are the only nav rows.
    const links = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(links).toEqual(["/profile", "/tournaments", "/clubs"]);
    expect(screen.getByText("Tournament coordinator")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Log Out" })).not.toBeNull();
    expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
    expect(screen.queryByRole("search")).toBeNull();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it.each(["editor", "moderator", "superadmin", "admin"])("a %s sees the whole nav the role has always had, and the search bar", (role) => {
    shellFor(role);
    const expected = ROLE_CASES.find(([r]) => r === role)![1].nav;
    for (const item of ADMIN_NAV_ALL.filter((i) => expected.includes(i.key))) expect(screen.getByRole("link", { name: new RegExp(item.label) })).not.toBeNull();
    expect(screen.getByRole("link", { name: "Settings" })).not.toBeNull();
    expect(screen.queryByRole("searchbox") ?? screen.queryByRole("search") ?? screen.queryByPlaceholderText(/search/i)).not.toBeNull();
  });

  it("shows the admin's role as the API words it", () => {
    shellFor("admin");
    expect(screen.getByText("Admin")).not.toBeNull();
  });
});
