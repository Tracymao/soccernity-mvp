// Which screens each role may open (TRN-4D and the founder default of 2026-12-23): the coordinator's short list, what every other
// role is kept from, what happens at the address of a screen the role cannot use, and that the sidebar agrees.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, type RouteObject } from "react-router";
import RequireRoleAccess from "./RequireRoleAccess";
import { COORDINATOR_LANDING, gateForPath, isHomePath, mayOpenPath } from "./routeAccess";
import { roleMeetsGate } from "./adminRoles";
import { ADMIN_NAV_ALL } from "../layout/adminNav";
import { adminRoutes } from "../app/routes";
import { useAdminAuth } from "./AdminAuthContext";

vi.mock("./AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);

const ALLOWED = [
  "/tournaments",
  "/tournaments/t1",
  "/tournaments/t1/entries",
  "/tournaments/t1/matches",
  "/tournaments/t1/matches/new",
  "/tournaments/t1/matches/m1",
  "/tournaments/t1/matches/m1/edit",
  "/tournaments/t1/generate",
  "/tournaments/t1/schedule",
  "/tournaments/t1/standings",
  "/tournaments/t1/progression",
  "/clubs",
  "/clubs/",
  "/profile",
];
const REFUSED = [
  "/users",
  "/users/u1",
  "/moderation",
  "/articles",
  "/media",
  "/contest",
  "/competitions",
  "/talents",
  "/categories",
  "/activity",
  "/settings",
  "/settings/roles/new",
  "/search",
  "/username-reviews",
  "/tournaments/new",
  "/tournaments/age-proofs",
  "/tournaments/age-proofs/p1",
  "/tournaments/t1/entries/e1/players",
  "/clubs/c1",
  "/clubs/new",
  "/anything-else",
];

describe("mayOpenPath", () => {
  it.each(ALLOWED)("a coordinator may open %s", (p) => expect(mayOpenPath("tournament_coordinator", p)).toBe(true));
  it.each(REFUSED)("a coordinator may not open %s", (p) => expect(mayOpenPath("tournament_coordinator", p)).toBe(false));
  it.each([
    ["editor", ["/dashboard", "/articles/new", "/categories", "/media/preview/m1", "/competitions/new", "/competitions/c1", "/contest/cycles/new", "/talents/2026-12-21", "/tournaments/new", "/tournaments/t1/entries/e1/players", "/clubs", "/activity", "/search", "/profile", "/anything-else"],
      ["/users", "/users/u1", "/moderation", "/moderation/reports/r1", "/username-reviews", "/settings", "/settings/roles/new", "/tournaments/age-proofs", "/tournaments/t1/matches", "/tournaments/t1/standings", "/USERS"]],
    ["moderator", ["/dashboard", "/users", "/users/invite", "/moderation/media/f1", "/username-reviews/r1", "/competitions", "/contest", "/talents", "/tournaments/age-proofs/p1", "/tournaments/t1", "/clubs", "/activity", "/anything-else"],
      ["/articles", "/articles/new", "/categories/new", "/media", "/media/upload", "/competitions/new", "/tournaments/new", "/tournaments/t1/matches/m1", "/tournaments/t1/progression", "/settings", "/settings/points-caps"]],
    ["superadmin", ["/users", "/articles", "/media", "/settings/points-caps", "/tournaments/t1/matches", "/tournaments/new", "/competitions/new"], []],
    ["admin", ["/users", "/articles", "/media", "/settings/points-caps", "/tournaments/t1/matches", "/tournaments/new", "/competitions/new"], []],
  ] as Array<[string, string[], string[]]>)("a %s opens its own screens and no other", (role, allowed, refused) => {
    for (const p of allowed) expect(mayOpenPath(role, p), p).toBe(true);
    for (const p of refused) expect(mayOpenPath(role, p), p).toBe(false);
  });

  it.each(["editor", "moderator", "superadmin", "admin", "tournament_coordinator"])("the sidebar and the screens agree for a %s", (role) => {
    for (const item of ADMIN_NAV_ALL) expect(mayOpenPath(role, item.path), item.path).toBe(roleMeetsGate(role, item.gate));
  });

  it("every screen inside the shell has a gate", () => {
    const paths: string[] = [];
    const walk = (list: RouteObject[]) => {
      for (const route of list) {
        if (route.path && route.path !== "*" && !["/login", "/reset-password"].includes(route.path)) paths.push(`/${route.path.replace(/:[^/]+/g, "x1")}`);
        if (route.children) walk(route.children);
      }
    };
    walk(adminRoutes);
    expect(paths.length).toBeGreaterThan(40);
    expect(paths.filter((p) => !gateForPath(p))).toEqual([]);
  });

  it("nothing is held back before the role is known", () => {
    expect(mayOpenPath(undefined, "/users")).toBe(true);
  });
  it("the Console's home paths", () => {
    expect(["/", "/dashboard", "/dashboard/", "/users"].map(isHomePath)).toEqual([true, true, true, false]);
  });
});

const routes: RouteObject[] = [
  {
    element: <RequireRoleAccess />,
    children: [
      { index: true, element: <div>HOME</div> },
      { path: "dashboard", element: <div>DASHBOARD</div> },
      { path: "users", element: <div>USERS PAGE</div> },
      { path: "tournaments", element: <div>TOURNAMENT LIST</div> },
      { path: "tournaments/:id/matches", element: <div>MATCHES PAGE</div> },
      { path: "tournaments/new", element: <div>CREATE TOURNAMENT</div> },
    ],
  },
];
const open = (path: string) => render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);

afterEach(cleanup);

describe("RequireRoleAccess", () => {
  it.each(["/", "/dashboard"])("sends a coordinator from %s to the landing page", (path) => {
    as("tournament_coordinator");
    open(path);
    expect(screen.getByText("TOURNAMENT LIST")).not.toBeNull();
    expect(COORDINATOR_LANDING).toBe("/tournaments");
  });

  it.each(["/users", "/tournaments/new"])("shows a coordinator the no-access page at a direct URL to %s, and not the page", (path) => {
    as("tournament_coordinator");
    open(path);
    expect(screen.getByTestId("no-access")).not.toBeNull();
    expect(screen.getByText("You don’t have access to this page.")).not.toBeNull();
    expect(screen.queryByText("USERS PAGE")).toBeNull();
    expect(screen.queryByText("CREATE TOURNAMENT")).toBeNull();
    expect(screen.getByRole("link", { name: "Go to Tournaments" }).getAttribute("href")).toBe("/tournaments");
  });

  it("lets a coordinator into the matches", () => {
    as("tournament_coordinator");
    open("/tournaments/t1/matches");
    expect(screen.getByText("MATCHES PAGE")).not.toBeNull();
  });

  it.each(["moderator", "superadmin", "admin"])("lets a %s into Users and the home page", (role) => {
    as(role);
    open("/users");
    expect(screen.getByText("USERS PAGE")).not.toBeNull();
    cleanup();
    open("/");
    expect(screen.getByText("HOME")).not.toBeNull();
  });

  it("shows an editor the no-access page at a direct URL to Users, with a way to the Dashboard and no Try again", () => {
    as("editor");
    open("/users");
    expect(screen.getByTestId("no-access")).not.toBeNull();
    expect(screen.getByText("You don’t have access to this page.")).not.toBeNull();
    expect(screen.queryByText("USERS PAGE")).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("link", { name: "Go to the Dashboard" }).getAttribute("href")).toBe("/dashboard");
  });
});
