import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import AdminShell from "./AdminShell";
import { ADMIN_NAV_ALL } from "./adminNav";

vi.mock("../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
import { useAdminAuth } from "../auth/AdminAuthContext";

const logout = vi.fn();

function renderShell(admin: { fullName: string; role: string } | null) {
  (useAdminAuth as unknown as Mock).mockReturnValue({
    status: "authenticated",
    admin: admin
      ? {
          id: "a1",
          email: "a@b.com",
          phone: null,
          accountStatus: "active",
          createdAt: "",
          updatedAt: "",
          ...admin,
        }
      : null,
    login: vi.fn(),
    logout,
  });
  return render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <Routes>
        <Route element={<AdminShell />}>
          <Route path="/dashboard" element={<div>DASH OUTLET</div>} />
        </Route>
        <Route path="/login" element={<div>BACK AT LOGIN</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("AdminShell", () => {
  beforeEach(() => logout.mockReset());
  afterEach(cleanup);

  it("renders all 14 nav items for a superadmin, and the routed outlet", () => {
    renderShell({ fullName: "Ada Lovelace", role: "superadmin" });
    for (const item of ADMIN_NAV_ALL) {
      expect(screen.getByRole("link", { name: new RegExp(item.label) })).not.toBeNull();
    }
    expect(screen.getByText("DASH OUTLET")).not.toBeNull();
  });

  // B-139 part (c): the Username reviews row is limited to the roles the routes behind it allow. A display rule
  // only; the server answers an editor with a 403 on both routes.
  it.each(["moderator", "superadmin"])("shows the Username reviews row to a %s, linking to /username-reviews", (role) => {
    renderShell({ fullName: "Ada Lovelace", role });
    const link = screen.getByRole("link", { name: "Username reviews" });
    expect(link.getAttribute("href")).toBe("/username-reviews");
  });

  it("does not show the Username reviews row to an editor, or before the profile has hydrated", () => {
    renderShell({ fullName: "Ada Lovelace", role: "editor" });
    expect(screen.queryByRole("link", { name: "Username reviews" })).toBeNull();
    // An editor has the content rows and none of the moderation or staff rows.
    expect(screen.getByRole("link", { name: "Articles" })).not.toBeNull();
    for (const name of ["Users", "Moderation", "Settings"]) expect(screen.queryByRole("link", { name })).toBeNull();
    expect(screen.getByRole("link", { name: "Activity" })).not.toBeNull();
    cleanup();
    renderShell(null);
    expect(screen.queryByRole("link", { name: "Username reviews" })).toBeNull();
  });

  // R128: Talents has its own star glyph (it used to borrow the Media image icon).
  it("gives Talents its own icon, not the Media one", () => {
    const icon = (key: string) => ADMIN_NAV_ALL.find((item) => item.key === key)?.icon;
    expect(icon("talents")).toBeTruthy();
    expect(icon("media")).toBeTruthy();
    expect(icon("talents")).not.toBe(icon("media"));
    // Vitest inlines the SVGs as data: URIs, so identify each by its glyph id.
    expect(decodeURIComponent(icon("talents") ?? "")).toContain("carbon:star-filled");
    expect(decodeURIComponent(icon("media") ?? "")).toContain("carbon:image");
  });

  it("puts the Username reviews row directly after Moderation, as the Figma shell does", () => {
    renderShell({ fullName: "Ada Lovelace", role: "superadmin" });
    const labels = screen
      .getAllByRole("link")
      .map((link) => link.textContent)
      .filter((text) => text === "Moderation" || text === "Username reviews" || text === "Categories");
    expect(labels).toEqual(["Moderation", "Username reviews", "Categories"]);
  });

  // TRN-2C: the Tournaments row sits directly after Competitions, for every admin role, and has the decision-tree glyph (TRN-2D2).
  it.each(["editor", "superadmin"])("shows the Tournaments row to a %s, after Competitions and before Media", (role) => {
    renderShell({ fullName: "Ada Lovelace", role });
    const labels = screen
      .getAllByRole("link")
      .map((link) => link.textContent)
      .filter((text) => text === "Competitions" || text === "Tournaments" || text === "Media");
    expect(labels).toEqual(["Competitions", "Tournaments", "Media"]);
    expect(screen.getByRole("link", { name: "Tournaments" }).getAttribute("href")).toBe("/tournaments");
    const icon = ADMIN_NAV_ALL.find((item) => item.key === "tournaments")?.icon ?? "";
    expect(decodeURIComponent(icon)).toContain("carbon:decision-tree");
  });

  // R134: the Clubs row sits after Tournaments and before Media, with the carbon:badge glyph (R132).
  it("shows a moderator the Tournaments and Clubs rows after Competitions, and no Media row", () => {
    renderShell({ fullName: "Ada Lovelace", role: "moderator" });
    const labels = screen
      .getAllByRole("link")
      .map((link) => link.textContent)
      .filter((text) => ["Competitions", "Tournaments", "Clubs", "Media"].includes(text ?? ""));
    expect(labels).toEqual(["Competitions", "Tournaments", "Clubs"]);
  });

  it.each(["editor", "superadmin", "admin"])("shows the Clubs row to a %s, after Tournaments and before Media", (role) => {
    renderShell({ fullName: "Ada Lovelace", role });
    const labels = screen
      .getAllByRole("link")
      .map((link) => link.textContent)
      .filter((text) => text === "Tournaments" || text === "Clubs" || text === "Media");
    expect(labels).toEqual(["Tournaments", "Clubs", "Media"]);
    expect(screen.getByRole("link", { name: "Clubs" }).getAttribute("href")).toBe("/clubs");
    const icon = ADMIN_NAV_ALL.find((item) => item.key === "clubs")?.icon ?? "";
    expect(decodeURIComponent(icon)).toContain("carbon:badge");
  });

  it("shows the signed-in admin's name and title-cased role", () => {
    renderShell({ fullName: "Ada Lovelace", role: "moderator" });
    expect(screen.getByText("Ada Lovelace")).not.toBeNull();
    expect(screen.getByText("Moderator")).not.toBeNull();
  });

  it("falls back to a generic identity when the profile has not hydrated", () => {
    renderShell(null);
    expect(screen.getAllByText("Admin").length).toBeGreaterThan(0);
  });

  it("logs out and returns to /login", async () => {
    logout.mockResolvedValue(undefined);
    renderShell({ fullName: "Ada Lovelace", role: "moderator" });
    fireEvent.click(screen.getByRole("button", { name: "Log Out" }));
    await waitFor(() => expect(screen.queryByText("BACK AT LOGIN")).not.toBeNull());
    expect(logout).toHaveBeenCalledOnce();
  });

  it("marks only the active nav row with aria-current=page", () => {
    renderShell({ fullName: "Ada Lovelace", role: "moderator" });
    const links = screen.getAllByRole("link").filter((l) => l.classList.contains("admin-nav__item"));
    const current = links.filter((l) => l.getAttribute("aria-current") === "page");
    expect(current).toHaveLength(1);
    expect(current[0].getAttribute("href")).toBe("/dashboard");
    expect(links.length).toBeGreaterThan(1);
  });
});
