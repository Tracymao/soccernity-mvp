import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/adminStaff", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminStaff")>();
  return {
    ...actual,
    listStaff: vi.fn(),
    updateAdminRole: vi.fn(),
    updateAdminStatus: vi.fn(),
    findStaffById: vi.fn(),
    getStaffDisplayName: vi.fn(),
  };
});

vi.mock("../../api/adminStaffVetting", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminStaffVetting")>();
  return {
    ...actual,
    setChildSafetyVetting: vi.fn(),
  };
});

import {
  listStaff,
  updateAdminRole,
  updateAdminStatus,
  findStaffById,
  getStaffDisplayName,
  type AdminStaffListItem,
} from "../../api/adminStaff";
import { setChildSafetyVetting } from "../../api/adminStaffVetting";
import SettingsRolesPage from "./SettingsRolesPage";
import { AddRolePage, EditRolePage, DeleteRolePage } from "./RoleFormPages";

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(listStaff).mockReset();
  vi.mocked(updateAdminRole).mockReset();
  vi.mocked(updateAdminStatus).mockReset();
  vi.mocked(findStaffById).mockReset().mockResolvedValue(null);
  vi.mocked(getStaffDisplayName).mockReset().mockRejectedValue(new AdminApiError(404, "Staff account not found."));
  vi.mocked(setChildSafetyVetting).mockReset();
});

function Probe() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname}</div>;
}

function renderAt(
  ui: ReactNode,
  routePath: string,
  initialEntry: string | { pathname: string; state?: unknown },
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path={routePath} element={ui} />
        <Route path="*" element={<Probe />} />
      </Routes>
    </MemoryRouter>,
  );
}

// "Mark as vetted" asks first; this opens the dialog and presses the dialog's own Mark as vetted.
async function confirmMarkAsVetted() {
  fireEvent.click(await screen.findByRole("button", { name: "Mark as vetted" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Mark as vetted" }));
}

// "Deactivate account" asks first too, through the Roles list's own dialog.
async function confirmDeactivate() {
  fireEvent.click(await screen.findByRole("button", { name: "Deactivate account" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Deactivate account" }));
}

function admin(overrides: Partial<AdminStaffListItem> = {}): AdminStaffListItem {
  return {
    id: "admin-1",
    email: "mod@example.com",
    fullName: "A Moderator",
    role: "moderator",
    accountStatus: "active",
    createdAt: "2026-09-01T10:00:00.000Z",
    childSafetyVetted: false,
    vettedAt: null,
    vettedByAdminId: null,
    twoFactorEnabled: true,
    ...overrides,
  };
}

// ---- SettingsRolesPage ---------------------------------------------------

describe("SettingsRolesPage", () => {
  it("loads real staff accounts and renders name/role", async () => {
    vi.mocked(listStaff).mockResolvedValue({ items: [admin()], nextCursor: null });

    render(
      <MemoryRouter>
        <SettingsRolesPage />
      </MemoryRouter>,
    );

    await waitFor(() => expect(listStaff).toHaveBeenCalledWith({ limit: 50 }));
    expect(await screen.findByText("A Moderator")).not.toBeNull();
    expect(screen.getByText("Moderator")).not.toBeNull();
  });

  it("renders each row's real accountStatus as a Status pill", async () => {
    vi.mocked(listStaff).mockResolvedValue({
      items: [admin({ id: "a1", fullName: "Active Admin", accountStatus: "active" }), admin({ id: "a2", fullName: "Deactivated Admin", accountStatus: "deactivated" })],
      nextCursor: null,
    });

    render(
      <MemoryRouter>
        <SettingsRolesPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText("active")).not.toBeNull();
    expect(screen.getByText("deactivated")).not.toBeNull();
  });

  it("shows an empty state with no staff accounts", async () => {
    vi.mocked(listStaff).mockResolvedValue({ items: [], nextCursor: null });

    render(
      <MemoryRouter>
        <SettingsRolesPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText("No staff accounts")).not.toBeNull();
  });

  it("surfaces a real backend error with a retry", async () => {
    vi.mocked(listStaff).mockRejectedValueOnce(new AdminApiError(403, "You do not have permission to access this resource"));
    vi.mocked(listStaff).mockResolvedValueOnce({ items: [admin()], nextCursor: null });

    render(
      <MemoryRouter>
        <SettingsRolesPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText("You do not have permission to access this resource")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("A Moderator")).not.toBeNull();
  });

  it('"Add Role" is a real link to the Add Role page (B-057, POST /admin/staff)', async () => {
    vi.mocked(listStaff).mockResolvedValue({ items: [], nextCursor: null });

    render(
      <MemoryRouter>
        <SettingsRolesPage />
      </MemoryRouter>,
    );

    const addRole = await screen.findByRole("link", { name: "Add Role" });
    expect(addRole.getAttribute("href")).toBe("/settings/roles/new");
  });

  it("each row's Edit link points at the real edit route, carrying the admin via router state", async () => {
    const a = admin();
    vi.mocked(listStaff).mockResolvedValue({ items: [a], nextCursor: null });

    render(
      <MemoryRouter>
        <SettingsRolesPage />
      </MemoryRouter>,
    );

    const editLink = await screen.findByRole("link", { name: "Edit" });
    expect(editLink.getAttribute("href")).toBe(`/settings/roles/edit/${a.id}`);
  });

  it("each row's Delete link opens the Remove this staff account screen for that person (Decision Log #864)", async () => {
    vi.mocked(listStaff).mockResolvedValue({ items: [admin()], nextCursor: null });

    render(
      <MemoryRouter>
        <SettingsRolesPage />
      </MemoryRouter>,
    );

    const deleteLink = await screen.findByRole("link", { name: "Delete" });
    expect(deleteLink.getAttribute("href")).toBe(`/settings/roles/delete/${admin().id}`);
  });

  it("loads more staff accounts via cursor pagination", async () => {
    vi.mocked(listStaff).mockResolvedValueOnce({ items: [admin()], nextCursor: "cursor-1" });
    vi.mocked(listStaff).mockResolvedValueOnce({
      items: [admin({ id: "admin-2", fullName: "Second Admin" })],
      nextCursor: null,
    });

    render(
      <MemoryRouter>
        <SettingsRolesPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));

    await waitFor(() => expect(listStaff).toHaveBeenLastCalledWith({ cursor: "cursor-1", limit: 50 }));
    expect(await screen.findByText("Second Admin")).not.toBeNull();
  });
});

// ---- AddRolePage export (DeleteRolePage is covered in removeStaff.test.tsx) ----

describe("RoleFormPages exports", () => {
  it("AddRolePage and DeleteRolePage are still exported for the route table", () => {
    expect(typeof AddRolePage).toBe("function");
    expect(typeof DeleteRolePage).toBe("function");
  });
});

// ---- EditRolePage ---------------------------------------------------------

describe("EditRolePage", () => {
  it("renders the admin passed via router state — name, email, role select, not-vetted", async () => {
    const a = admin();
    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    expect(await screen.findByText("A Moderator")).not.toBeNull();
    expect(screen.getByText("mod@example.com")).not.toBeNull();
    expect((screen.getByRole("combobox") as HTMLSelectElement).value).toBe("moderator");
    expect(screen.getByText("Not vetted")).not.toBeNull();
    expect(findStaffById).not.toHaveBeenCalled();
  });

  it("saves a new role and shows a success confirmation without navigating away", async () => {
    const a = admin();
    vi.mocked(updateAdminRole).mockResolvedValueOnce(admin({ role: "superadmin" }));

    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    fireEvent.change(await screen.findByRole("combobox"), { target: { value: "superadmin" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(updateAdminRole).toHaveBeenCalledWith(a.id, "superadmin"));
    expect(await screen.findByText(/^Role updated\. It applies at .* next sign-in\.$/)).not.toBeNull();
  });

  it("surfaces the real 409 for a last-active-superadmin demotion", async () => {
    const a = admin({ role: "superadmin" });
    vi.mocked(updateAdminRole).mockRejectedValueOnce(
      new AdminApiError(409, "Cannot change this role: it belongs to the last active superadmin account."),
    );

    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    fireEvent.change(await screen.findByRole("combobox"), { target: { value: "editor" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    expect(
      await screen.findByText("Cannot change this role: it belongs to the last active superadmin account."),
    ).not.toBeNull();
  });

  it("discloses plainly that deactivating signs the account out of every existing session immediately", async () => {
    const a = admin();
    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    expect(
      await screen.findByText(/signs it out of every existing session immediately/i),
    ).not.toBeNull();
  });

  it('an active admin shows "Deactivate account"; confirming it sets accountStatus deactivated', async () => {
    const a = admin({ accountStatus: "active" });
    vi.mocked(updateAdminStatus).mockResolvedValueOnce(admin({ ...a, accountStatus: "deactivated" }));

    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    await confirmDeactivate();

    await waitFor(() => expect(updateAdminStatus).toHaveBeenCalledWith(a.id, "deactivated"));
    expect(await screen.findByRole("button", { name: "Reactivate account" })).not.toBeNull();
    expect(screen.getByText("deactivated")).not.toBeNull();
  });

  it('a deactivated admin shows "Reactivate account"; clicking it sets accountStatus active', async () => {
    const a = admin({ accountStatus: "deactivated" });
    vi.mocked(updateAdminStatus).mockResolvedValueOnce(admin({ ...a, accountStatus: "active" }));

    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    fireEvent.click(await screen.findByRole("button", { name: "Reactivate account" }));

    await waitFor(() => expect(updateAdminStatus).toHaveBeenCalledWith(a.id, "active"));
    expect(await screen.findByRole("button", { name: "Deactivate account" })).not.toBeNull();
    expect(screen.getByText("active")).not.toBeNull();
  });

  it("explains the 409 for a last-active-superadmin deactivation", async () => {
    const a = admin({ role: "superadmin", accountStatus: "active" });
    vi.mocked(updateAdminStatus).mockRejectedValueOnce(
      new AdminApiError(409, "Cannot deactivate this account: it belongs to the last active superadmin account."),
    );

    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    await confirmDeactivate();

    expect(await screen.findByRole("dialog", { name: "This is the last active super admin" })).not.toBeNull();
    // Displayed status is unchanged on a rejected write.
    expect(screen.getByText("active")).not.toBeNull();
  });

  it("surfaces a backend error on deactivating without changing the displayed state", async () => {
    const a = admin({ accountStatus: "active" });
    vi.mocked(updateAdminStatus).mockRejectedValueOnce(
      new AdminApiError(403, "You do not have permission to access this resource"),
    );

    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    await confirmDeactivate();

    expect(await screen.findByRole("dialog", { name: "Couldn’t deactivate the account" })).not.toBeNull();
    expect(screen.getByText("active")).not.toBeNull();
  });

  it("Deactivate account asks first: one press sends nothing, and Cancel leaves the account alone", async () => {
    const a = admin({ accountStatus: "active" });
    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    fireEvent.click(await screen.findByRole("button", { name: "Deactivate account" }));
    const dialog = screen.getByRole("dialog", { name: "Deactivate this account?" });
    expect(updateAdminStatus).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(updateAdminStatus).not.toHaveBeenCalled();
  });

  it("discloses plainly that the vetting toggle performs no verification of its own", async () => {
    const a = admin();
    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    expect(
      await screen.findByText(/toggling it performs no verification of its own/i),
    ).not.toBeNull();
  });

  it('a not-vetted admin shows "Mark as vetted"; clicking it sets childSafetyVetted true', async () => {
    const a = admin({ childSafetyVetted: false });
    vi.mocked(getStaffDisplayName).mockResolvedValue({ id: "superadmin-1", displayName: "Ada Lovelace" });
    vi.mocked(setChildSafetyVetting).mockResolvedValueOnce({
      id: a.id,
      email: a.email,
      fullName: a.fullName,
      role: a.role,
      childSafetyVetted: true,
      vettedAt: "2026-09-27T00:00:00.000Z",
      vettedByAdminId: "superadmin-1",
    });

    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    await confirmMarkAsVetted();

    await waitFor(() => expect(setChildSafetyVetting).toHaveBeenCalledWith(a.id, true));
    expect(await screen.findByText("Vetted")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Clear vetting record" })).not.toBeNull();
    // The record names the person, never the internal id (TRN-4J2). The name is read by id, not looked up in the staff list.
    expect(await screen.findByText(/by Ada Lovelace/)).not.toBeNull();
    expect(getStaffDisplayName).toHaveBeenCalledWith("superadmin-1");
    expect(document.body.textContent).not.toMatch(/superadmin-1/);
  });

  it('"Mark as vetted" asks first, with the name and the words; Cancel sends nothing; clearing the record has no extra step', async () => {
    const a = admin({ childSafetyVetted: false });
    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    fireEvent.click(await screen.findByRole("button", { name: "Mark as vetted" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Mark A Moderator as child-safety vetted?")).not.toBeNull();
    expect(
      within(dialog).getByText(
        "Only do this once Soccernity has completed its own checks on this person. This lets them see and act on children’s details.",
      ),
    ).not.toBeNull();
    expect(setChildSafetyVetting).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(setChildSafetyVetting).not.toHaveBeenCalled();
    expect(screen.getByText("Not vetted")).not.toBeNull();

    // Clearing a record is one press, as before.
    cleanup();
    const v = admin({ childSafetyVetted: true, vettedAt: "2026-09-20T00:00:00.000Z", vettedByAdminId: "superadmin-1" });
    vi.mocked(setChildSafetyVetting).mockResolvedValueOnce({
      id: v.id, email: v.email, fullName: v.fullName, role: v.role, childSafetyVetted: false, vettedAt: null, vettedByAdminId: null,
    });
    renderAt(<EditRolePage />, "/settings/roles/edit/:id", { pathname: `/settings/roles/edit/${v.id}`, state: { admin: v } });
    fireEvent.click(await screen.findByRole("button", { name: "Clear vetting record" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(setChildSafetyVetting).toHaveBeenCalledWith(v.id, false));
  });

  it('a vetted admin shows "Clear vetting record"; clicking it sets childSafetyVetted false', async () => {
    const a = admin({ childSafetyVetted: true, vettedAt: "2026-09-20T00:00:00.000Z", vettedByAdminId: "superadmin-1" });
    vi.mocked(setChildSafetyVetting).mockResolvedValueOnce({
      id: a.id,
      email: a.email,
      fullName: a.fullName,
      role: a.role,
      childSafetyVetted: false,
      vettedAt: null,
      vettedByAdminId: null,
    });

    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    fireEvent.click(await screen.findByRole("button", { name: "Clear vetting record" }));

    await waitFor(() => expect(setChildSafetyVetting).toHaveBeenCalledWith(a.id, false));
    expect(await screen.findByText("Not vetted")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Mark as vetted" })).not.toBeNull();
  });

  it("surfaces a real backend error on the vetting toggle without changing the displayed state", async () => {
    const a = admin({ childSafetyVetted: false });
    vi.mocked(setChildSafetyVetting).mockRejectedValueOnce(
      new AdminApiError(403, "You do not have permission to access this resource"),
    );

    renderAt(<EditRolePage />, "/settings/roles/edit/:id", {
      pathname: `/settings/roles/edit/${a.id}`,
      state: { admin: a },
    });

    await confirmMarkAsVetted();

    expect(await screen.findByText("You do not have permission to access this resource")).not.toBeNull();
    expect(screen.getByText("Not vetted")).not.toBeNull();
  });

  it("falls back to findStaffById when there is no router state (direct visit / refresh)", async () => {
    const a = admin({ id: "direct-visit-admin" });
    vi.mocked(findStaffById).mockResolvedValueOnce(a);

    renderAt(<EditRolePage />, "/settings/roles/edit/:id", `/settings/roles/edit/${a.id}`);

    await waitFor(() => expect(findStaffById).toHaveBeenCalledWith(a.id));
    expect(await screen.findByText("A Moderator")).not.toBeNull();
  });

  it("shows an honest not-found state when the fallback fetch can't find the admin", async () => {
    vi.mocked(findStaffById).mockResolvedValueOnce(null);

    renderAt(<EditRolePage />, "/settings/roles/edit/:id", "/settings/roles/edit/missing-id");

    expect(await screen.findByText("Admin account not found")).not.toBeNull();
  });
});
