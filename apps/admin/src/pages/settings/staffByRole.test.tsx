// The staff screens by viewer (TRN-4D, founder decision 2026-12-06): only a super admin creates or manages an admin or super admin
// account. The admin sees the full console but is offered neither role, and change role, deactivate account and reset two-factor are
// off on those rows; the vetting control is the super admin's alone. The per-row `actionsAllowed` hint from the API wins.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/adminStaff", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/adminStaff")>()),
  listStaff: vi.fn(),
  createStaff: vi.fn(),
  updateAdminRole: vi.fn(),
  updateAdminStatus: vi.fn(),
  findStaffById: vi.fn(),
}));
vi.mock("../../api/adminStaffVetting", async (importOriginal) => ({ ...(await importOriginal<typeof import("../../api/adminStaffVetting")>()), setChildSafetyVetting: vi.fn() }));
vi.mock("../../auth/AdminAuthContext", () => ({ useOptionalAdminAuth: vi.fn(), useAdminAuth: vi.fn() }));

import { createStaff, listStaff, updateAdminRole, type AdminStaffListItem, ADMIN_ROLE_DETAILS } from "../../api/adminStaff";
import { useAdminAuth, useOptionalAdminAuth } from "../../auth/AdminAuthContext";
import SettingsRolesPage from "./SettingsRolesPage";
import AddRolePage from "./AddRolePage";
import { EditRolePage } from "./RoleFormPages";

const as = (role: string | null) => {
  const value = role === null ? null : ({ status: "authenticated", admin: { id: "me", email: "me@soccernity.com", fullName: "Me", role } } as never);
  vi.mocked(useOptionalAdminAuth).mockReturnValue(value);
  vi.mocked(useAdminAuth).mockReturnValue((value ?? { admin: undefined }) as never);
};

const person = (role: AdminStaffListItem["role"], over: Partial<AdminStaffListItem> = {}): AdminStaffListItem => ({
  id: `id-${role}`,
  email: `${role}@example.com`,
  fullName: `Person ${role}`,
  role,
  accountStatus: "active",
  createdAt: "2026-09-01T10:00:00.000Z",
  childSafetyVetted: false,
  vettedAt: null,
  vettedByAdminId: null,
  twoFactorEnabled: true,
  ...over,
});
const ALL: AdminStaffListItem["role"][] = ["editor", "moderator", "tournament_coordinator", "admin", "superadmin"];

beforeEach(() => as("superadmin"));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Roles list", () => {
  const open = () => render(<MemoryRouter><SettingsRolesPage /></MemoryRouter>);
  const removable = () => screen.queryAllByRole("button", { name: /^Deactivate account: / }).map((b) => b.getAttribute("aria-label")?.replace("Deactivate account: Person ", ""));

  it.each([
    ["superadmin", ["editor", "moderator", "tournament_coordinator", "admin", "superadmin"]],
    ["admin", ["editor", "moderator", "tournament_coordinator"]],
  ])("a %s sees Deactivate account on exactly these rows", async (viewer, expected) => {
    as(viewer);
    vi.mocked(listStaff).mockResolvedValue({ items: ALL.map((r) => person(r)), nextCursor: null });
    open();
    await screen.findByText("Person editor");
    expect(removable()).toEqual(expected);
  });

  it("shows each role by the API's label", async () => {
    vi.mocked(listStaff).mockResolvedValue({ items: ALL.map((r) => person(r)), nextCursor: null });
    open();
    await screen.findByText("Person editor");
    for (const label of ["Editor", "Moderator", "Tournament coordinator", "Admin", "Super admin"]) expect(screen.getAllByText(label).length).toBeGreaterThan(0);
  });

  it("follows the API's per-row hint over the role rule", async () => {
    as("superadmin");
    vi.mocked(listStaff).mockResolvedValue({
      items: [person("editor", { actionsAllowed: { changeRole: true, assignableRoles: ["editor"], deactivate: false, resetTwoFactor: true } }), person("moderator")],
      nextCursor: null,
    });
    open();
    await screen.findByText("Person editor");
    expect(removable()).toEqual(["moderator"]);
  });

  it("says a role change applies at the next sign-in, and who may manage admin accounts", async () => {
    vi.mocked(listStaff).mockResolvedValue({ items: [person("editor")], nextCursor: null });
    open();
    expect((await screen.findByText(/A role change applies at the person’s next sign-in\./)).textContent).toContain("Only a super admin can create, change or deactivate an admin or super admin account.");
  });
});

describe("Add a role", () => {
  const open = () => render(<MemoryRouter><AddRolePage /></MemoryRouter>);
  const options = () => Array.from((screen.getByLabelText("Role") as HTMLSelectElement).options).map((o) => o.textContent);

  it("a super admin is offered all five roles", () => {
    as("superadmin");
    open();
    expect(options()).toEqual(["Choose a role", "Editor", "Moderator", "Tournament coordinator", "Admin", "Super admin"]);
  });

  it("an admin is offered neither admin nor super admin", () => {
    as("admin");
    open();
    expect(options()).toEqual(["Choose a role", "Editor", "Moderator", "Tournament coordinator"]);
  });

  it.each(["editor", "moderator", "tournament_coordinator"])("a %s is told only a super admin can add accounts, with no form", (viewer) => {
    as(viewer);
    open();
    expect(screen.getByText("You aren't allowed to add accounts. Only a Super Admin can.")).not.toBeNull();
    expect(screen.queryByLabelText("Role")).toBeNull();
  });

  it("shows the API's sentence for the chosen role", () => {
    as("superadmin");
    open();
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "tournament_coordinator" } });
    expect(screen.getByTestId("role-sentence").textContent).toBe(ADMIN_ROLE_DETAILS.tournament_coordinator.sentence);
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "admin" } });
    expect(screen.getByTestId("role-sentence").textContent).toBe(ADMIN_ROLE_DETAILS.admin.sentence);
  });

  it("shows the Console's own sentence for a superadmin_only refusal", async () => {
    as("superadmin");
    vi.mocked(createStaff).mockRejectedValue(new AdminApiError(403, "Forbidden", { code: "superadmin_only" }));
    open();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "New Person" } });
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "admin" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Only a super admin can create, change or deactivate an admin or super admin account.");
  });
});

describe("Edit a role", () => {
  const open = (a: AdminStaffListItem) =>
    render(
      <MemoryRouter initialEntries={[{ pathname: `/settings/roles/edit/${a.id}`, state: { admin: a } }]}>
        <Routes>
          <Route path="/settings/roles/edit/:id" element={<EditRolePage />} />
        </Routes>
      </MemoryRouter>,
    );
  const select = () => screen.getByRole("combobox") as HTMLSelectElement;
  const deactivate = () => screen.getByRole("button", { name: /^(Deactivate|Reactivate) account$/ }) as HTMLButtonElement;

  it("an admin editing an admin row: role fixed, the reason shown, no deactivate, no two-factor reset, no vetting", () => {
    as("admin");
    open(person("admin"));
    expect(select().disabled).toBe(true);
    expect(screen.getByTestId("superadmin-only-note").textContent).toBe("Only a super admin can create, change or deactivate an admin or super admin account.");
    expect((screen.getByRole("button", { name: "Submit" }) as HTMLButtonElement).disabled).toBe(true);
    expect(deactivate().disabled).toBe(true);
    expect(screen.queryByRole("heading", { name: /two-factor/i })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Child safety vetting" })).toBeNull();
  });

  it("an admin editing a super admin row is held the same way", () => {
    as("admin");
    open(person("superadmin"));
    expect(select().disabled).toBe(true);
    expect(deactivate().disabled).toBe(true);
  });

  it("an admin editing an editor row: can change the role (never to admin or super admin) and deactivate; still no vetting", () => {
    as("admin");
    open(person("editor"));
    expect(select().disabled).toBe(false);
    expect(Array.from(select().options).map((o) => o.value)).toEqual(["editor", "moderator", "tournament_coordinator"]);
    expect(deactivate().disabled).toBe(false);
    expect(screen.getByText("A role change applies at the person’s next sign-in.")).not.toBeNull();
    expect(screen.queryByRole("heading", { name: "Child safety vetting" })).toBeNull();
    expect(screen.getByRole("heading", { name: /two-factor/i })).not.toBeNull();
  });

  it("a super admin editing an admin row can do everything, including vetting", () => {
    as("superadmin");
    open(person("admin"));
    expect(select().disabled).toBe(false);
    expect(Array.from(select().options).map((o) => o.value)).toEqual(["admin", "editor", "moderator", "tournament_coordinator", "superadmin"]);
    expect(deactivate().disabled).toBe(false);
    expect(screen.getByRole("heading", { name: "Child safety vetting" })).not.toBeNull();
  });

  it("the API's hint wins: a row it says cannot be changed is fixed for a super admin too", () => {
    as("superadmin");
    open(person("editor", { actionsAllowed: { changeRole: false, assignableRoles: [], deactivate: false, resetTwoFactor: false } }));
    expect(select().disabled).toBe(true);
    expect(deactivate().disabled).toBe(true);
    expect(screen.queryByRole("heading", { name: /two-factor/i })).toBeNull();
  });

  it("saving says the change applies at the person's next sign-in", async () => {
    as("admin");
    vi.mocked(updateAdminRole).mockResolvedValue(person("moderator"));
    open(person("editor"));
    fireEvent.change(select(), { target: { value: "moderator" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(updateAdminRole).toHaveBeenCalledWith("id-editor", "moderator"));
    expect((await screen.findByText(/Role updated\./)).textContent).toBe("Role updated. It applies at Person moderator’s next sign-in.");
  });

  it("a superadmin_only refusal from the API is shown in the Console's words", async () => {
    as("admin");
    vi.mocked(updateAdminRole).mockRejectedValue(new AdminApiError(403, "Forbidden", { code: "superadmin_only" }));
    open(person("editor"));
    fireEvent.change(select(), { target: { value: "moderator" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect((await within(document.body).findByRole("alert")).textContent).toBe("Only a super admin can create, change or deactivate an admin or super admin account.");
  });
});
