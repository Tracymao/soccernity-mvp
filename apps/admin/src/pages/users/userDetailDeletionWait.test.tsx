// A33-A: the User Detail page for an account in its deletion wait. The status reads in people's words, and one line under the title
// says since when and until when. Both dates come from the API (pendingDeletionAt and deletesOn); the page never counts the days.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

vi.mock("../../api/adminUsers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminUsers")>();
  return { ...actual, getUserDetail: vi.fn(), getUserSummary: vi.fn(), revokeUsername: vi.fn() };
});

import { getUserSummary, type AdminUserSummary } from "../../api/adminUsers";
import UserDetailPage from "./UserDetailPage";

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(getUserSummary).mockReset();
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
    isMinor: false,
    isUnder16: false,
    createdAt: "2026-09-03T10:00:00.000Z",
    pendingDeletionAt: null,
    deletesOn: null,
    childDetailsRestricted: false,
    safeguardingCountry: { declared: "GB", derived: "GB", method: "geoip", derivedAt: null },
    guardian: null,
    usernameRevocations: [],
    ...overrides,
  };
}

async function renderPage() {
  render(
    <MemoryRouter initialEntries={["/users/user-1"]}>
      <Routes>
        <Route path="/users/:id" element={<UserDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { name: "Ada Bello" });
}

describe("UserDetailPage: an account in its deletion wait", () => {
  it("says 'Waiting for deletion' in the pill and the Status row, and shows the one line with both dates", async () => {
    vi.mocked(getUserSummary).mockResolvedValue(
      summary({
        accountStatus: "pending_deletion",
        pendingDeletionAt: "2026-12-20T10:00:00.000Z",
        deletesOn: "2027-01-19T10:00:00.000Z",
      }),
    );
    await renderPage();

    expect(document.querySelector(".us-pill")?.textContent).toBe("Waiting for deletion");
    const account = screen.getByRole("region", { name: "Account" });
    expect(within(account).getByText("Status", { selector: "dt" }).nextElementSibling?.textContent).toBe("Waiting for deletion");
    expect(document.body.textContent).not.toContain("pending_deletion");

    const line = screen.getByTestId("deletion-wait-line");
    expect(line.textContent).toBe(
      "Waiting for deletion since 20 December 2026. It is deleted on 19 January 2027 unless the person signs in first.",
    );
  });

  it("shows no line for any other status, and the other statuses read in words too", async () => {
    for (const [status, label] of [
      ["active", "Active"],
      ["deactivated", "Deactivated"],
      ["suspended", "Suspended"],
    ] as const) {
      vi.mocked(getUserSummary).mockResolvedValue(summary({ accountStatus: status }));
      await renderPage();
      expect(screen.queryByTestId("deletion-wait-line")).toBeNull();
      expect(document.querySelector(".us-pill")?.textContent).toBe(label);
      cleanup();
    }
  });

  it("shows no line when the API did not give the deletion day (an older server), rather than counting it here", async () => {
    vi.mocked(getUserSummary).mockResolvedValue(
      summary({ accountStatus: "pending_deletion", pendingDeletionAt: "2026-12-20T10:00:00.000Z", deletesOn: undefined }),
    );
    await renderPage();
    expect(screen.queryByTestId("deletion-wait-line")).toBeNull();
    expect(document.querySelector(".us-pill")?.textContent).toBe("Waiting for deletion");
  });

  it("leaves the Account card actions as they were (Block, Delete)", async () => {
    vi.mocked(getUserSummary).mockResolvedValue(
      summary({ accountStatus: "pending_deletion", pendingDeletionAt: "2026-12-20T10:00:00.000Z", deletesOn: "2027-01-19T10:00:00.000Z" }),
    );
    await renderPage();
    const account = screen.getByRole("region", { name: "Account" });
    const labels = Array.from(account.querySelectorAll("button")).map((b) => b.textContent);
    vi.mocked(getUserSummary).mockResolvedValue(summary({ accountStatus: "active" }));
    cleanup();
    await renderPage();
    const activeLabels = Array.from(screen.getByRole("region", { name: "Account" }).querySelectorAll("button")).map((b) => b.textContent);
    expect(labels).toEqual(activeLabels);
  });
});
