// TRN-4O3 (Decision Log #875): "Send password reset link" on the Roles list. Shown only when the API's per-row hint allows it; the
// confirm dialog; the sent, could-not-send and refused results; the double-click guard; nothing about the reset is stored.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/adminStaff", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminStaff")>();
  return { ...actual, listStaff: vi.fn(), sendStaffPasswordReset: vi.fn() };
});
vi.mock("../../auth/AdminAuthContext", () => ({ useOptionalAdminAuth: vi.fn(), useAdminAuth: vi.fn() }));

import { listStaff, sendStaffPasswordReset, type AdminStaffListItem } from "../../api/adminStaff";
import { useOptionalAdminAuth } from "../../auth/AdminAuthContext";
import SettingsRolesPage from "./SettingsRolesPage";

const list = vi.mocked(listStaff);
const send = vi.mocked(sendStaffPasswordReset);
const auth = vi.mocked(useOptionalAdminAuth);

const allowed = { changeRole: true, assignableRoles: [], deactivate: true, resetTwoFactor: true, sendPasswordReset: true };

function row(over: Partial<AdminStaffListItem> = {}): AdminStaffListItem {
  return {
    id: "a1",
    email: "amara@soccernity.com",
    fullName: "Amara Okafor",
    role: "moderator",
    accountStatus: "active",
    createdAt: "2026-11-01T10:00:00.000Z",
    childSafetyVetted: false,
    vettedAt: null,
    vettedByAdminId: null,
    twoFactorEnabled: true,
    actionsAllowed: allowed,
    ...over,
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <SettingsRolesPage />
    </MemoryRouter>,
  );
}

const sendBtn = (name: string) => screen.findByRole("button", { name: `Send password reset link: ${name}` });
const apiError = (status: number, code?: string, message = "nope") => new AdminApiError(status, message, code ? { code, message } : { message });

beforeEach(() => {
  list.mockReset();
  send.mockReset();
  auth.mockReset();
  auth.mockReturnValue({ status: "authenticated", admin: { id: "me", email: "me@x.com", fullName: "Me", role: "superadmin" } } as never);
  list.mockResolvedValue({
    items: [
      row({ id: "me", fullName: "Kuponiyi Abraham", role: "superadmin", actionsAllowed: { ...allowed, sendPasswordReset: false } }),
      row(),
      row({ id: "a2", fullName: "Ngozi Bello", role: "admin", actionsAllowed: { ...allowed, sendPasswordReset: false } }),
      row({ id: "a3", fullName: "Old Hand", accountStatus: "deactivated", actionsAllowed: { ...allowed, sendPasswordReset: false } }),
      row({ id: "a4", fullName: "No Hint", actionsAllowed: undefined }),
    ],
    nextCursor: null,
  });
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(cleanup);

describe("Send password reset link — row action", () => {
  it("is offered only on rows whose actionsAllowed.sendPasswordReset is true", async () => {
    renderPage();
    await sendBtn("Amara Okafor");
    const buttons = screen.getAllByRole("button", { name: /^Send password reset link:/ });
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["Send password reset link: Amara Okafor"]);
    expect(screen.getAllByText("Send password reset link")).toHaveLength(1);
  });

  it("is not offered on the caller's own row even if a hint said so", async () => {
    list.mockResolvedValue({ items: [row({ id: "me", fullName: "Kuponiyi Abraham", role: "superadmin" })], nextCursor: null });
    renderPage();
    await screen.findByText("Kuponiyi Abraham");
    expect(screen.queryByRole("button", { name: /Send password reset link/ })).toBeNull();
  });
});

describe("Send password reset link — dialog and results", () => {
  it("opens the drawn confirm dialog; Cancel closes it and calls nothing", async () => {
    renderPage();
    fireEvent.click(await sendBtn("Amara Okafor"));
    const dialog = screen.getByRole("dialog", { name: "Send a password reset link to Amara Okafor?" });
    expect(dialog.textContent).toContain("The link goes to their email, lasts a short time, and signs them out everywhere when used.");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it("Send link calls POST for that row, closes the dialog and shows the sent line", async () => {
    send.mockResolvedValue({ sent: true });
    renderPage();
    fireEvent.click(await sendBtn("Amara Okafor"));
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    const line = await screen.findByText("We've emailed a link to Amara Okafor.");
    expect(line.getAttribute("role")).toBe("status");
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith("a1");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a mail the provider did not accept (503) shows the could-not-send line", async () => {
    send.mockRejectedValue(apiError(503, "staff_reset_email_failed"));
    renderPage();
    fireEvent.click(await sendBtn("Amara Okafor"));
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    const line = await screen.findByText("We couldn't send the email. Try again later.");
    expect(line.getAttribute("role")).toBe("alert");
    expect(line.className).toContain("rl-notice--alert");
  });

  it("no answer at all also shows the could-not-send line", async () => {
    send.mockRejectedValue(new TypeError("Failed to fetch"));
    renderPage();
    fireEvent.click(await sendBtn("Amara Okafor"));
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    expect(await screen.findByText("We couldn't send the email. Try again later.")).not.toBeNull();
  });

  it("a deactivated account (409 staff_account_not_active) shows the refused line", async () => {
    send.mockRejectedValue(apiError(409, "staff_account_not_active"));
    renderPage();
    fireEvent.click(await sendBtn("Amara Okafor"));
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    const line = await screen.findByText("This account is suspended, so a reset link can't be sent.");
    expect(line.className).toContain("rl-notice--alert");
  });

  it("another refusal (429) keeps the API's own words in the alert style", async () => {
    send.mockRejectedValue(apiError(429, undefined, "Too many reset links for this account. Try again in an hour."));
    renderPage();
    fireEvent.click(await sendBtn("Amara Okafor"));
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    expect(await screen.findByText("Too many reset links for this account. Try again in an hour.")).not.toBeNull();
  });

  it("a new attempt clears the previous result line", async () => {
    send.mockRejectedValueOnce(apiError(503, "staff_reset_email_failed"));
    renderPage();
    fireEvent.click(await sendBtn("Amara Okafor"));
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    await screen.findByText("We couldn't send the email. Try again later.");
    fireEvent.click(screen.getByRole("button", { name: "Send password reset link: Amara Okafor" }));
    expect(screen.queryByText("We couldn't send the email. Try again later.")).toBeNull();
  });
});

describe("Send password reset link — one send per press", () => {
  it("while sending, a double click sends once and every control is disabled", async () => {
    let resolveSend!: (v: { sent: true }) => void;
    send.mockReturnValue(new Promise((r) => (resolveSend = r)));
    renderPage();
    fireEvent.click(await sendBtn("Amara Okafor"));
    const sendLink = screen.getByRole("button", { name: "Send link" });
    fireEvent.click(sendLink);
    fireEvent.click(sendLink);
    fireEvent.doubleClick(sendLink);

    const sending = screen.getByRole("button", { name: "Sending…" }) as HTMLButtonElement;
    expect(sending.disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Close" }) as HTMLButtonElement).disabled).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);

    // Escape does not close it mid-send either.
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeNull();

    resolveSend({ sent: true });
    await screen.findByText("We've emailed a link to Amara Okafor.");
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("Send password reset link — nothing is shown or stored", () => {
  it("writes nothing to local or session storage and shows no link or password", async () => {
    // Even if a server wrongly returned one, the page reads only the status code.
    send.mockResolvedValue({
      sent: true,
      resetLink: "https://admin/reset-password#token=SECRET",
      oldResetLink: "https://admin/reset-password?token=SECRET",
      temporaryPassword: "pw-123456",
    } as never);
    renderPage();
    fireEvent.click(await sendBtn("Amara Okafor"));
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    await screen.findByText("We've emailed a link to Amara Okafor.");
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(document.body.textContent).not.toContain("SECRET");
    expect(document.body.textContent).not.toContain("pw-123456");
    expect(document.body.textContent).not.toContain("reset-password?token=");
    expect(document.body.textContent).not.toContain("reset-password#token=");
  });
});
