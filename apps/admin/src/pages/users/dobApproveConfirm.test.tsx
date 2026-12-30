// Founder decision 2026-12-30: approving a date of birth correction asks for confirmation before anything is sent.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AdminApiError } from "../../api/adminClient";
import { useOptionalAdminAuth } from "../../auth/AdminAuthContext";

vi.mock("../../api/adminUsers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminUsers")>();
  return {
    ...actual,
    listDobCorrectionRequests: vi.fn(),
    approveDobCorrectionRequest: vi.fn(),
    declineDobCorrectionRequest: vi.fn(),
  };
});
vi.mock("../../components/search/AdminSearchBar", () => ({ default: () => null }));
vi.mock("../../auth/AdminAuthContext", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../auth/AdminAuthContext")>()),
  useOptionalAdminAuth: vi.fn(),
}));

import {
  approveDobCorrectionRequest,
  declineDobCorrectionRequest,
  listDobCorrectionRequests,
  type AdminAgeTier,
  type DobCorrectionRequestItem,
  type DobCorrectionResult,
} from "../../api/adminUsers";
import { dobApproveText } from "./DobApproveConfirmDialog";
import DobCorrectionRequestsPage from "./DobCorrectionRequestsPage";

const TITLE = "Approve this date of birth correction?";

function request(overrides: Partial<DobCorrectionRequestItem> = {}): DobCorrectionRequestItem {
  return {
    id: "req-1",
    userId: "user-1",
    userDisplayName: "Ada Bello",
    requestedBy: { id: "admin-2", fullName: "Sam Admin" },
    requestedByYou: false,
    reason: "The guardian sent a birth certificate",
    ageTierBefore: "adult",
    ageTierAfter: "under_16",
    createdAt: "2026-09-14T10:00:00.000Z",
    expiresAt: "2026-09-21T10:00:00.000Z",
    ...overrides,
  };
}

async function renderPage(items: DobCorrectionRequestItem[] = [request()]) {
  vi.mocked(listDobCorrectionRequests).mockResolvedValue({ items, nextCursor: null });
  render(
    <MemoryRouter>
      <DobCorrectionRequestsPage />
    </MemoryRouter>,
  );
  await screen.findByText(items[0].userDisplayName);
}

const pageApprove = () => screen.getByRole("button", { name: "Approve" });
const confirmApprove = () => within(screen.getByRole("dialog")).getByRole("button", { name: "Approve" });

beforeEach(() => {
  // Approve is shown only to a role that passes the approval gate.
  vi.mocked(useOptionalAdminAuth).mockReturnValue({ admin: { role: "superadmin" } } as ReturnType<typeof useOptionalAdminAuth>);
  vi.mocked(listDobCorrectionRequests).mockReset();
  vi.mocked(approveDobCorrectionRequest).mockReset();
  vi.mocked(approveDobCorrectionRequest).mockResolvedValue({} as DobCorrectionResult);
  vi.mocked(declineDobCorrectionRequest).mockReset();
});
afterEach(cleanup);

describe(TITLE, () => {
  it("does not promise on the page that a guardian is told", async () => {
    await renderPage();
    const intro = screen.getByRole("note").textContent?.replace(/\s+/g, " ");
    expect(intro).toContain("Approving applies the correction. Whether a guardian is emailed depends on the account");
    expect(intro).not.toContain("tells the guardian");
  });

  it("opens a dialog that names the account and sends nothing", async () => {
    await renderPage();
    fireEvent.click(pageApprove());

    const dialog = screen.getByRole("dialog", { name: TITLE });
    expect(dialog.querySelector(".mod-dialog__text")?.textContent).toBe(dobApproveText("Ada Bello", "adult", "under_16"));
    expect(within(dialog).getAllByRole("button").map((b) => b.textContent)).toEqual(["Cancel", "Approve"]);
    expect(approveDobCorrectionRequest).not.toHaveBeenCalled();
  });

  it.each(["Cancel", "Escape"])("%s sends nothing and returns focus to Approve", async (way) => {
    await renderPage();
    const opener = pageApprove();
    fireEvent.click(opener);
    if (way === "Cancel") fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    else fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(approveDobCorrectionRequest).not.toHaveBeenCalled();
    expect(screen.getByText("Ada Bello")).not.toBeNull();
  });

  it("confirm sends the approval once, however often it is pressed", async () => {
    vi.mocked(approveDobCorrectionRequest).mockReturnValue(new Promise(() => {}));
    await renderPage();
    fireEvent.click(pageApprove());
    const confirm = confirmApprove();
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(approveDobCorrectionRequest).toHaveBeenCalledTimes(1);
    expect(approveDobCorrectionRequest).toHaveBeenCalledWith("req-1");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect((pageApprove() as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows the server's message after a failure and asks again on the next press", async () => {
    vi.mocked(approveDobCorrectionRequest).mockRejectedValueOnce(
      new AdminApiError(409, "This correction request is no longer open."),
    );
    await renderPage();
    fireEvent.click(pageApprove());
    fireEvent.click(confirmApprove());
    expect((await screen.findByRole("alert")).textContent).toBe("This correction request is no longer open.");

    fireEvent.click(pageApprove());
    expect(approveDobCorrectionRequest).toHaveBeenCalledTimes(1);
    fireEvent.click(confirmApprove());
    await waitFor(() => expect(approveDobCorrectionRequest).toHaveBeenCalledTimes(2));
    // The notice claims nothing about a guardian: what one is emailed depends on the account.
    await screen.findByText("Correction approved and applied.");
  });

  it("shows the vetting notice when the server refuses", async () => {
    vi.mocked(approveDobCorrectionRequest).mockRejectedValue(
      new AdminApiError(403, "This action requires a child-safety-vetted admin.", { code: "child_safety_vetting_required" }),
    );
    await renderPage();
    fireEvent.click(pageApprove());
    fireEvent.click(confirmApprove());
    await screen.findByText("Needs child-safety vetting");
  });

  it("leaves Decline as it was: sent on one press", async () => {
    vi.mocked(declineDobCorrectionRequest).mockResolvedValue({ requestId: "req-1", status: "declined" });
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Decline" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(declineDobCorrectionRequest).toHaveBeenCalledWith("req-1"));
  });
});

describe("what the dialog says", () => {
  const TIERS: AdminAgeTier[] = ["under_13", "under_16", "under_18", "adult"];
  const PAIRS = TIERS.flatMap((before) => TIERS.filter((after) => after !== before).map((after) => [before, after] as const));

  it.each(PAIRS)("%s to %s: names the account and both age groups, two sentences, nothing about undoing", (before, after) => {
    const label = { under_13: "Under 13", under_16: "Under 16", under_18: "Under 18", adult: "Adult" };
    const text = dobApproveText("Ada Bello", before, after);
    expect(text.startsWith(`The age group for Ada Bello changes from ${label[before]} to ${label[after]}`)).toBe(true);
    expect(text.split(/\. (?=[A-Z])/)).toHaveLength(2);
    expect(text).toContain("account holder is not told.");
    expect(text).not.toMatch(/undo|undone|—|–/);
  });

  it("says what follows when the new age is under 18, under 16 and under 13", () => {
    const under18 = dobApproveText("Ada", "adult", "under_18");
    expect(under18).toContain("a consent request is emailed to the guardian and the account is restricted until they approve");
    expect(under18).not.toContain("Banter Rooms");
    expect(under18).not.toContain("card");

    const under16 = dobApproveText("Ada", "adult", "under_16");
    expect(under16).toContain("direct messages and Banter Rooms close to them and Community Groups become read only");

    const under13 = dobApproveText("Ada", "adult", "under_13");
    expect(under13).toContain("Banter Rooms close");
    expect(under13).toContain("may also have to verify with a card");
    expect(dobApproveText("Ada", "under_16", "under_13")).toContain("if a card check is now needed");
    expect(dobApproveText("Ada", "under_16", "under_13")).not.toContain("Banter Rooms");
  });

  it("says what follows when the account stops being under 16 or under 18", () => {
    expect(dobApproveText("Ada", "under_16", "under_18")).toContain("the under 16 limits are lifted");
    const adult = dobApproveText("Ada", "under_13", "adult");
    expect(adult).toContain("the under 16 limits are lifted");
    expect(adult).toContain("any guardian consent request still waiting is cancelled");
  });
});
