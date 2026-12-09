// The coordinator route fence (TRN-4D): where a tournament coordinator may go, what happens at every other URL, and that no other role
// is held by it. Every allowed path is a screen whose API routes the coordinator passes (see adminRolesParity.test.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, type RouteObject } from "react-router";
import RequireRoleAccess from "./RequireRoleAccess";
import { COORDINATOR_LANDING, isHomePath, mayOpenPath } from "./coordinatorFence";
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
  it.each(["editor", "moderator", "superadmin", "admin"])("the fence does not apply to a %s", (role) => {
    for (const p of [...ALLOWED, ...REFUSED]) expect(mayOpenPath(role, p)).toBe(true);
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
    expect(screen.getByText("You don’t have access to this page")).not.toBeNull();
    expect(screen.queryByText("USERS PAGE")).toBeNull();
    expect(screen.queryByText("CREATE TOURNAMENT")).toBeNull();
    expect(screen.getByRole("link", { name: "Go to Tournaments" }).getAttribute("href")).toBe("/tournaments");
  });

  it("lets a coordinator into the matches", () => {
    as("tournament_coordinator");
    open("/tournaments/t1/matches");
    expect(screen.getByText("MATCHES PAGE")).not.toBeNull();
  });

  it.each(["editor", "moderator", "superadmin", "admin"])("leaves a %s alone", (role) => {
    as(role);
    open("/users");
    expect(screen.getByText("USERS PAGE")).not.toBeNull();
    cleanup();
    open("/");
    expect(screen.getByText("HOME")).not.toBeNull();
  });
});
