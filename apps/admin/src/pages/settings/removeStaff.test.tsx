// sprint-6/admin-remove-staff-account (Decision Log #864): the Remove account button on Edit role, the Remove this staff account
// screen, its error state, the route redirect and the Roles list's quiet confirmation. Also reads the CSS this area uses.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import routesSrc from "../../app/routes.tsx?raw";
import roleFormSrc from "./RoleFormPages.tsx?raw";
import settingsCss from "./settings.css?raw";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/adminStaff", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminStaff")>();
  return { ...actual, listStaff: vi.fn(), findStaffById: vi.fn(), removeStaffAccount: vi.fn() };
});
vi.mock("../../auth/AdminAuthContext", () => ({ useOptionalAdminAuth: vi.fn(), useAdminAuth: vi.fn() }));
vi.mock("../../auth/adminRoles", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../auth/adminRoles")>();
  return { ...actual, useAdminRole: vi.fn() };
});
vi.mock("../two-factor/ResetTwoFactorCard", () => ({ default: () => null }));

import { findStaffById, listStaff, removeStaffAccount, type AdminStaffListItem } from "../../api/adminStaff";
import { useAdminRole } from "../../auth/adminRoles";
import { useOptionalAdminAuth } from "../../auth/AdminAuthContext";
import { DeleteRolePage, EditRolePage } from "./RoleFormPages";
import SettingsRolesPage from "./SettingsRolesPage";

const remove = vi.mocked(removeStaffAccount);

function person(over: Partial<AdminStaffListItem> = {}): AdminStaffListItem {
  return {
    id: "ed-1", email: "ed@soccernity.com", fullName: "Amaka Eze", role: "editor", accountStatus: "active",
    createdAt: "2026-11-01T10:00:00.000Z", childSafetyVetted: false, vettedAt: null, vettedByAdminId: null, twoFactorEnabled: false, ...over,
  };
}
function signIn(role: string | undefined, id = "me") {
  vi.mocked(useAdminRole).mockReturnValue(role as never);
  vi.mocked(useOptionalAdminAuth).mockReturnValue(role ? ({ admin: { id, role } } as never) : null);
}
function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}{(l.state as { accountRemoved?: boolean } | null)?.accountRemoved ? "?removed" : ""}</div>;
}
function renderEdit(p: AdminStaffListItem) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: `/settings/roles/edit/${p.id}`, state: { admin: p } }]}>
      <Routes><Route path="/settings/roles/edit/:id" element={<EditRolePage />} /><Route path="*" element={<Where />} /></Routes>
    </MemoryRouter>,
  );
}
function renderDelete(p: AdminStaffListItem | null) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: "/settings/roles/delete/ed-1", state: p ? { admin: p } : undefined }]}>
      <Routes><Route path="/settings/roles/delete/:id" element={<DeleteRolePage />} /><Route path="*" element={<Where />} /></Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  remove.mockReset();
  vi.mocked(findStaffById).mockReset().mockResolvedValue(null);
  vi.mocked(listStaff).mockReset();
  signIn("superadmin");
});
afterEach(cleanup);

describe("Deactivate account on your own Edit role page", () => {
  it("is not offered; a one-line reason is shown instead", () => {
    signIn("superadmin", "ed-1");
    renderEdit(person({ role: "superadmin" }));
    expect(screen.queryByRole("button", { name: "Deactivate account" })).toBeNull();
    expect(screen.getByTestId("deactivate-blocked-note").textContent).toBe(
      "You can’t deactivate your own account. Ask another super admin to deactivate it.",
    );
  });
  it("is offered for another person", () => {
    renderEdit(person());
    expect(screen.getByRole("button", { name: "Deactivate account" })).not.toBeNull();
    expect(screen.queryByTestId("deactivate-blocked-note")).toBeNull();
  });
});

describe("Remove account button on Edit role", () => {
  it("is shown to a super admin for another person", () => {
    renderEdit(person());
    expect(screen.getByRole("link", { name: "Remove account" }).getAttribute("href")).toBe("/settings/roles/delete/ed-1");
  });
  it("is hidden for yourself, with a one-line reason", () => {
    signIn("superadmin", "ed-1");
    renderEdit(person());
    expect(screen.queryByRole("link", { name: "Remove account" })).toBeNull();
    expect(screen.getByTestId("remove-blocked-note").textContent).toMatch(/your own account/);
  });
  it("is hidden for the last active super admin, with a reason", () => {
    renderEdit(person({ role: "superadmin", removeBlockedReason: "last_superadmin" }));
    expect(screen.queryByRole("link", { name: "Remove account" })).toBeNull();
    expect(screen.getByTestId("remove-blocked-note").textContent).toMatch(/last active super admin/);
  });
  it("is not shown at all to anyone but a super admin", () => {
    signIn("admin");
    renderEdit(person());
    expect(screen.queryByRole("link", { name: "Remove account" })).toBeNull();
    expect(screen.queryByTestId("remove-blocked-note")).toBeNull();
  });
});

describe("Remove this staff account screen", () => {
  it("says what will happen, uses the plain copy and has no stub banner", () => {
    renderDelete(person());
    expect(screen.getByRole("heading", { name: "Remove this staff account?" })).not.toBeNull();
    expect(screen.getByTestId("remove-body").textContent).toBe(
      "Amaka Eze will be signed out everywhere and lose all access. Their articles and past decisions stay, shown as “Former staff member”. This can’t be undone.",
    );
    expect(screen.queryByText(/Not available yet/i)).toBeNull();
    expect(screen.getByRole("button", { name: "Remove account" }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByRole("link", { name: "Cancel" })).not.toBeNull();
  });
  it("removes, shows the loading state, then returns to the Roles list with the confirmation flag", async () => {
    let done!: () => void;
    remove.mockReturnValue(new Promise((r) => { done = () => r({ id: "ed-1", removed: true }); }));
    renderDelete(person());
    fireEvent.click(screen.getByRole("button", { name: "Remove account" }));
    const busy = await screen.findByRole("button", { name: "Removing…" });
    expect(busy.hasAttribute("disabled")).toBe(true);
    expect(remove).toHaveBeenCalledWith("ed-1");
    done();
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/settings?removed"));
  });
  it("shows the API's plain message in the error line, with Try again that calls again", async () => {
    remove.mockRejectedValueOnce(new AdminApiError(409, "Cannot remove this account: it belongs to the last active super admin."));
    renderDelete(person());
    fireEvent.click(screen.getByRole("button", { name: "Remove account" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/last active super admin/);
    remove.mockResolvedValueOnce({ id: "ed-1", removed: true });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(2));
  });
  it("falls back to the list fetch for the name on a direct visit", async () => {
    vi.mocked(findStaffById).mockResolvedValue(person({ fullName: "Direct Visit" }));
    renderDelete(null);
    expect((await screen.findByTestId("remove-body")).textContent).toMatch(/^Direct Visit will be signed out/);
  });
});

describe("Roles list", () => {
  it("shows the quiet confirmation after a removal and keeps the old delete path redirecting", async () => {
    vi.mocked(listStaff).mockResolvedValue({ items: [person()], nextCursor: null });
    render(
      <MemoryRouter initialEntries={[{ pathname: "/settings", state: { accountRemoved: true } }]}>
        <SettingsRolesPage />
      </MemoryRouter>,
    );
    expect((await screen.findByText("Account removed.")).getAttribute("role")).toBe("status");
    const routes = routesSrc;
    expect(routes).toMatch(/path: "settings\/roles\/delete", element: <Navigate to="\/settings" replace \/>/);
    expect(routes).toMatch(/path: "settings\/roles\/delete\/:id"/);
  });
});

describe("the files this area changed use no stub parts", () => {
  it("RoleFormPages no longer imports the stub components", () => {
    const src = roleFormSrc;
    expect(src).not.toMatch(/StubShell|StubBanner|StubButton|components\/stub/);
  });
  it("adds no new CSS (the screens reuse settings.css classes), which uses no sub-12px size", () => {
    const css = settingsCss;
    expect(css).not.toMatch(/font-size:\s*(?:[0-9]|1[01])px/);
  });
});
