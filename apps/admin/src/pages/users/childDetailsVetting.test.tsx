// A child's private details are for a child-safety-vetted admin only. The server leaves the fields out and says so; the
// screens show "Needs child-safety vetting" instead of a blank or a guess. Also the correction that waits for a second
// approver, and the list of those waiting.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/adminUsers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminUsers")>();
  return {
    ...actual,
    getUserDetail: vi.fn(),
    getUserSummary: vi.fn(),
    correctDateOfBirth: vi.fn(),
    listIncorrectDetailsReports: vi.fn(),
    listDobCorrectionRequests: vi.fn(),
    approveDobCorrectionRequest: vi.fn(),
    declineDobCorrectionRequest: vi.fn(),
  };
});

vi.mock("../../auth/AdminAuthContext", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../auth/AdminAuthContext")>()),
  useOptionalAdminAuth: vi.fn(),
}));

import { useOptionalAdminAuth } from "../../auth/AdminAuthContext";
import {
  approveDobCorrectionRequest,
  correctDateOfBirth,
  declineDobCorrectionRequest,
  getUserDetail,
  getUserSummary,
  listDobCorrectionRequests,
  listIncorrectDetailsReports,
  type AdminUserDetail,
  type AdminUserSummary,
  type DobCorrectionRequestItem,
} from "../../api/adminUsers";
import UserDetailPage from "./UserDetailPage";
import CorrectDobPage from "./CorrectDobPage";
import IncorrectDetailsReportsPage from "./IncorrectDetailsReportsPage";
import DobCorrectionRequestsPage from "./DobCorrectionRequestsPage";

const VETTING_403 = () =>
  new AdminApiError(403, "This action requires a child-safety-vetted admin.", {
    code: "child_safety_vetting_required",
  });

const signedInAs = (role: string) =>
  vi.mocked(useOptionalAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useOptionalAdminAuth>);

afterEach(cleanup);
beforeEach(() => {
  signedInAs("superadmin");
  vi.mocked(getUserDetail).mockReset();
  vi.mocked(getUserSummary).mockReset();
  vi.mocked(correctDateOfBirth).mockReset();
  vi.mocked(listIncorrectDetailsReports).mockReset();
  vi.mocked(listDobCorrectionRequests).mockReset();
  vi.mocked(approveDobCorrectionRequest).mockReset();
  vi.mocked(declineDobCorrectionRequest).mockReset();
});

function summary(overrides: Partial<AdminUserSummary> = {}): AdminUserSummary {
  return {
    id: "user-1",
    email: "ada.bello@example.com",
    displayName: "Ada Bello",
    username: "adab",
    role: "fan",
    accountStatus: "active",
    verificationStatus: "verified",
    isMinor: true,
    isUnder16: true,
    createdAt: "2026-09-03T10:00:00.000Z",
    pendingDeletionAt: null,
    childDetailsRestricted: true,
    safeguardingCountry: { declared: "GB", derived: "GB", method: "geoip", derivedAt: null },
    guardian: null,
    usernameRevocations: [],
    ...overrides,
  };
}

function detail(overrides: Partial<AdminUserDetail> = {}): AdminUserDetail {
  return {
    id: "user-1",
    email: "ada.bello@example.com",
    displayName: "Ada Bello",
    username: "adab",
    role: "fan",
    accountStatus: "active",
    verificationStatus: "verified",
    isMinor: true,
    isUnder16: true,
    dateOfBirth: null,
    ageTier: null,
    childDetailsRestricted: true,
    createdAt: "2026-09-03T10:00:00.000Z",
    pendingDeletionAt: null,
    guardian: null,
    ...overrides,
  };
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/users" element={<p>users list</p>} />
        <Route path="/users/incorrect-details-reports" element={<IncorrectDetailsReportsPage />} />
        <Route path="/users/dob-correction-requests" element={<DobCorrectionRequestsPage />} />
        <Route path="/users/:id" element={<UserDetailPage />} />
        <Route path="/users/:id/dob-correction" element={<CorrectDobPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("User detail for an admin who is not child-safety vetted", () => {
  it("says the guardian record needs vetting instead of 'None confirmed'", async () => {
    vi.mocked(getUserSummary).mockResolvedValue(summary());
    renderAt("/users/user-1");
    const account = await screen.findByRole("region", { name: "Account" });
    expect(within(account).getByText("Needs child-safety vetting")).not.toBeNull();
    expect(within(account).queryByText("None confirmed")).toBeNull();
  });

  it("still shows 'None confirmed' when the admin may see the record and there is none", async () => {
    vi.mocked(getUserSummary).mockResolvedValue(summary({ childDetailsRestricted: false }));
    renderAt("/users/user-1");
    const account = await screen.findByRole("region", { name: "Account" });
    expect(within(account).getByText("None confirmed")).not.toBeNull();
  });
});

describe("Correct date of birth for an admin who is not child-safety vetted", () => {
  it("shows no date and asks for no guardian details for a restricted minor", async () => {
    vi.mocked(getUserDetail).mockResolvedValue(detail());
    renderAt("/users/user-1/dob-correction");
    const current = (await screen.findByLabelText("Current date of birth")) as HTMLInputElement;
    expect(current.value).toBe("Needs child-safety vetting");
    fireEvent.change(screen.getByLabelText("New date of birth (required)"), { target: { value: "2012-01-01" } });
    expect(screen.queryByTestId("guardian-fields")).toBeNull();
  });

  it("shows the plain notice when the server refuses a correction across an age line", async () => {
    vi.mocked(getUserDetail).mockResolvedValue(detail({ isMinor: false, childDetailsRestricted: false, dateOfBirth: "1990-01-01", ageTier: "adult" }));
    vi.mocked(correctDateOfBirth).mockRejectedValue(VETTING_403());
    renderAt("/users/user-1/dob-correction");
    await screen.findByLabelText("Current date of birth");
    fireEvent.change(screen.getByLabelText("New date of birth (required)"), { target: { value: "2020-01-01" } });
    fireEvent.change(screen.getByLabelText("Reason (required)"), { target: { value: "Confirmed through the support ticket" } });
    fireEvent.click(screen.getByRole("button", { name: "Review correction" }));
    fireEvent.change(screen.getByLabelText("Guardian’s full name"), { target: { value: "G Parent" } });
    fireEvent.change(screen.getByLabelText("Guardian’s email"), { target: { value: "g@example.com" } });
    fireEvent.change(screen.getByLabelText("Relationship"), { target: { value: "Parent" } });
    fireEvent.click(screen.getByRole("button", { name: "Review correction" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm correction" }));
    expect(await screen.findByText(/Restricted: child-safety vetting required/)).not.toBeNull();
  });
});

describe("a correction across an age line", () => {
  it("shows that it is waiting for a second approver and that nothing changed yet", async () => {
    vi.mocked(getUserDetail).mockResolvedValue(
      detail({ isMinor: false, isUnder16: false, childDetailsRestricted: false, dateOfBirth: "1990-01-01", ageTier: "adult", guardian: null }),
    );
    vi.mocked(correctDateOfBirth).mockResolvedValue({
      status: "approval_required",
      requestId: "req-1",
      expiresAt: "2026-12-25T10:00:00.000Z",
      approverRole: "superadmin",
    });
    renderAt("/users/user-1/dob-correction");
    await screen.findByLabelText("Current date of birth");
    fireEvent.change(screen.getByLabelText("New date of birth (required)"), { target: { value: "2020-01-01" } });
    fireEvent.change(screen.getByLabelText("Reason (required)"), { target: { value: "Confirmed through the support ticket" } });
    fireEvent.change(screen.getByLabelText("Guardian’s full name"), { target: { value: "G Parent" } });
    fireEvent.change(screen.getByLabelText("Guardian’s email"), { target: { value: "g@example.com" } });
    fireEvent.change(screen.getByLabelText("Relationship"), { target: { value: "Parent" } });
    fireEvent.click(screen.getByRole("button", { name: "Review correction" }));
    const dialog = await screen.findByRole("dialog");
    // Neither step promises that a guardian is told: that depends on the account.
    expect(dialog.textContent?.replace(/\s+/g, " ")).toContain(
      "A different child-safety-vetted admin or superadmin has to approve it. Whether a guardian is emailed depends on the account.",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm correction" }));

    expect(await screen.findByText("Waiting for a second approver")).not.toBeNull();
    const waiting = screen.getByTestId("dob-waiting").textContent?.replace(/\s+/g, " ");
    expect(waiting).toContain("A different child-safety-vetted admin or superadmin has to approve it.");
    expect(waiting).toContain("Whether a guardian is emailed when it is approved depends on the account.");
    expect(waiting).not.toContain("guardian is told");
    expect(screen.queryByText("Correction applied")).toBeNull();
    expect(screen.getByText("Pending")).not.toBeNull();
  });
});

describe("Incorrect-details reports for an admin who is not child-safety vetted", () => {
  it("shows 'Needs child-safety vetting' instead of the generic load error", async () => {
    vi.mocked(listIncorrectDetailsReports).mockRejectedValue(VETTING_403());
    renderAt("/users/incorrect-details-reports");
    expect(await screen.findByText("Needs child-safety vetting")).not.toBeNull();
    expect(screen.queryByText(/could not be loaded/i)).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("Pending date-of-birth corrections", () => {
  function item(overrides: Partial<DobCorrectionRequestItem> = {}): DobCorrectionRequestItem {
    return {
      id: "req-1",
      userId: "user-1",
      userDisplayName: "Ada Bello",
      requestedBy: { id: "admin-2", fullName: "Sam Support" },
      requestedByYou: false,
      reason: "Confirmed through the support ticket",
      ageTierBefore: "under_18",
      ageTierAfter: "adult",
      createdAt: "2026-12-17T10:00:00.000Z",
      expiresAt: "2026-12-24T10:00:00.000Z",
      ...overrides,
    };
  }

  it("shows needs-vetting for an admin who is not vetted", async () => {
    vi.mocked(listDobCorrectionRequests).mockRejectedValue(VETTING_403());
    renderAt("/users/dob-correction-requests");
    expect(await screen.findByText("Needs child-safety vetting")).not.toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("lists the requests with the age groups and no date of birth, and approves one", async () => {
    vi.mocked(listDobCorrectionRequests).mockResolvedValue({ items: [item()], nextCursor: null });
    vi.mocked(approveDobCorrectionRequest).mockResolvedValue({} as never);
    renderAt("/users/dob-correction-requests");
    expect(await screen.findByText("Ada Bello")).not.toBeNull();
    expect(screen.getByText("Under 18 → Adult")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(approveDobCorrectionRequest).toHaveBeenCalledWith("req-1"));
    expect(await screen.findByText(/Correction approved and applied/)).not.toBeNull();
    expect(screen.queryByText("Ada Bello")).toBeNull();
  });

  it("offers Try again when the list fails to load, and it loads the list", async () => {
    vi.mocked(listDobCorrectionRequests)
      .mockRejectedValueOnce(new AdminApiError(500, "Server error"))
      .mockResolvedValue({ items: [item()], nextCursor: null });
    renderAt("/users/dob-correction-requests");
    expect((await screen.findByRole("alert")).textContent).toBe("Server error");
    expect(screen.queryByText("No corrections are waiting for approval.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ada Bello")).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("asks for the same page again when Load more fails", async () => {
    vi.mocked(listDobCorrectionRequests).mockReset();
    vi.mocked(listDobCorrectionRequests)
      .mockResolvedValueOnce({ items: [item()], nextCursor: "next-1" })
      .mockRejectedValueOnce(new AdminApiError(500, "Server error"))
      .mockResolvedValue({ items: [item({ id: "req-2", userDisplayName: "Ben Eze" })], nextCursor: null });
    renderAt("/users/dob-correction-requests");
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ben Eze")).not.toBeNull();
    expect(screen.getByText("Ada Bello")).not.toBeNull();
    expect(listDobCorrectionRequests).toHaveBeenLastCalledWith({ cursor: "next-1", limit: 20 });
  });

  it("says a different child-safety-vetted admin or superadmin approves", async () => {
    vi.mocked(listDobCorrectionRequests).mockResolvedValue({ items: [item()], nextCursor: null });
    renderAt("/users/dob-correction-requests");
    await screen.findByText("Ada Bello");
    expect(screen.getByRole("note").textContent).toContain("needs a second approver: a different child-safety-vetted admin or superadmin.");
  });

  it.each(["superadmin", "admin"])("offers Approve and Decline on someone else's request to the %s role", async (role) => {
    signedInAs(role);
    vi.mocked(listDobCorrectionRequests).mockResolvedValue({ items: [item()], nextCursor: null });
    renderAt("/users/dob-correction-requests");
    await screen.findByText("Ada Bello");
    expect(screen.getByRole("button", { name: "Approve" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Decline" })).not.toBeNull();
  });

  it("offers a moderator neither Approve nor Decline on someone else's request, and keeps Withdraw on their own", async () => {
    signedInAs("moderator");
    vi.mocked(listDobCorrectionRequests).mockResolvedValue({
      items: [item(), item({ id: "req-2", userDisplayName: "Ben Eze", requestedByYou: true })],
      nextCursor: null,
    });
    renderAt("/users/dob-correction-requests");
    await screen.findByText("Ada Bello");
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Decline" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Withdraw" })).toHaveLength(1);
  });

  it("offers only Withdraw, not Approve, on a request the admin asked for", async () => {
    vi.mocked(listDobCorrectionRequests).mockResolvedValue({ items: [item({ requestedByYou: true })], nextCursor: null });
    vi.mocked(declineDobCorrectionRequest).mockResolvedValue({ requestId: "req-1", status: "declined" });
    renderAt("/users/dob-correction-requests");
    await screen.findByText("Ada Bello");
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Withdraw" }));
    await waitFor(() => expect(declineDobCorrectionRequest).toHaveBeenCalledWith("req-1"));
  });
});
