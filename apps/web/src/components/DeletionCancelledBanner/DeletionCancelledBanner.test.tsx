// A33-A: "Welcome back. Your account deletion is cancelled and everything is as you left it."
// Both sign-in paths (password only, and the two-factor code step) end in LoginPage's finishSignIn, which sets the notice from
// the answer's `deletionCancelled`. The banner is drawn by AppShell / AuthChrome. The notice is held in memory only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import AppShell from "../../layout/AppShell";
import LoginPage from "../../pages/LoginPage";
import type { LoginResponse } from "../../api/auth";
import { __resetDeletionCancelledNoticeForTests, setDeletionCancelledNotice } from "../../lib/deletionCancelledNotice";
import { clearStoredSession } from "../../lib/session";
import { clearSession } from "../../test/session";
import { DELETION_CANCELLED_MESSAGE } from "./DeletionCancelledBanner";

vi.mock("../../api/auth", async () => {
  const actual = await vi.importActual<typeof import("../../api/auth")>("../../api/auth");
  return { ...actual, login: vi.fn(), completeTwoFactorLogin: vi.fn() };
});
vi.mock("../../api/users", async () => {
  const actual = await vi.importActual<typeof import("../../api/users")>("../../api/users");
  return { ...actual, getUser: vi.fn().mockRejectedValue(new Error("not under test")) };
});
vi.mock("../../api/notifications", async () => {
  const actual = await vi.importActual<typeof import("../../api/notifications")>("../../api/notifications");
  return { ...actual, getUnreadCount: vi.fn().mockResolvedValue(0) };
});
import { completeTwoFactorLogin, login } from "../../api/auth";

const MESSAGE = "Welcome back. Your account deletion is cancelled and everything is as you left it.";
const CHALLENGE = { twoFactorRequired: true as const, challengeToken: "chal-9", challengeExpiresInSeconds: 300 };

function session(extra: Record<string, unknown> = {}): LoginResponse {
  return {
    accessToken: "acc",
    accessTokenExpiresIn: 900,
    refreshTokenExpiresAt: "2026-12-01T00:00:00.000Z",
    user: { id: "u1", nextStep: "none", guardianConsentStatus: "not_applicable" },
    ...extra,
  } as unknown as LoginResponse;
}

beforeEach(() => {
  clearSession();
  __resetDeletionCancelledNoticeForTests();
  vi.mocked(login).mockReset();
  vi.mocked(completeTwoFactorLogin).mockReset();
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1200 });
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

// The real LoginPage, and the real AppShell (the layout the first screen after sign-in sits in).
function renderApp() {
  const router = createMemoryRouter(
    [
      { path: "/login", element: <LoginPage /> },
      { element: <AppShell />, children: [{ path: "/community", element: <h1>Community page</h1> }] },
    ],
    { initialEntries: ["/login"] },
  );
  return render(<RouterProvider router={router} />);
}

function submitPassword() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "tobi@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "longenough1" } });
  fireEvent.click(screen.getByRole("button", { name: "Log in" }));
}

describe("deletion-cancelled banner", () => {
  it("says the agreed words", () => {
    expect(DELETION_CANCELLED_MESSAGE).toBe(MESSAGE);
  });

  it("is not on a page nobody signed in to", () => {
    renderApp();
    expect(screen.queryByTestId("deletion-cancelled-banner")).toBeNull();
  });

  it("password-only sign-in that cancelled the wait: one banner on the first screen, role=status, with a visible Close button", async () => {
    vi.mocked(login).mockResolvedValue(session({ deletionCancelled: true }));
    renderApp();
    submitPassword();

    expect(await screen.findByRole("heading", { name: "Community page" })).not.toBeNull();
    const banners = screen.getAllByTestId("deletion-cancelled-banner");
    expect(banners).toHaveLength(1);
    expect(banners[0].getAttribute("role")).toBe("status");
    expect(banners[0].textContent).toContain(MESSAGE);
    expect(screen.getByRole("button", { name: "Close" })).not.toBeNull();
  });

  it("two-factor sign-in that cancelled the wait shows the same banner after the code step", async () => {
    vi.mocked(login).mockResolvedValue(CHALLENGE);
    vi.mocked(completeTwoFactorLogin).mockResolvedValue(session({ deletionCancelled: true }));
    renderApp();
    submitPassword();
    await screen.findByRole("heading", { name: "Enter the 6-digit code" });
    expect(screen.queryByTestId("deletion-cancelled-banner")).toBeNull();

    fireEvent.change(screen.getByLabelText("Digit 1 of 6"), { target: { value: "482017" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    await screen.findByRole("heading", { name: "Community page" });
    expect(screen.getAllByTestId("deletion-cancelled-banner")).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toContain(MESSAGE);
  });

  it("an ordinary sign-in (flag absent, or false) shows no banner", async () => {
    vi.mocked(login).mockResolvedValue(session());
    renderApp();
    submitPassword();
    await screen.findByRole("heading", { name: "Community page" });
    expect(screen.queryByTestId("deletion-cancelled-banner")).toBeNull();
    cleanup();

    vi.mocked(login).mockResolvedValue(session({ deletionCancelled: false }));
    renderApp();
    submitPassword();
    await screen.findByRole("heading", { name: "Community page" });
    expect(screen.queryByTestId("deletion-cancelled-banner")).toBeNull();
  });

  it("Close takes it away", async () => {
    vi.mocked(login).mockResolvedValue(session({ deletionCancelled: true }));
    renderApp();
    submitPassword();
    await screen.findByTestId("deletion-cancelled-banner");

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    // Waited for: the click can land before the banner has subscribed to the notice, and it then redraws a tick later.
    await waitFor(() => expect(screen.queryByTestId("deletion-cancelled-banner")).toBeNull());
    expect(screen.getByRole("heading", { name: "Community page" })).not.toBeNull();
  });

  it("does not come back after a reload (the notice is held in memory only: nothing is written to any storage)", async () => {
    const local = vi.spyOn(Storage.prototype, "setItem");
    vi.mocked(login).mockResolvedValue(session({ deletionCancelled: true }));
    renderApp();
    submitPassword();
    await screen.findByTestId("deletion-cancelled-banner");
    expect(local).not.toHaveBeenCalled();
    expect(document.cookie).not.toContain("deletion");
    local.mockRestore();

    // A reload starts the page from scratch: module memory is gone, and the restored session is not a sign-in.
    cleanup();
    __resetDeletionCancelledNoticeForTests();
    const router = createMemoryRouter([{ element: <AppShell />, children: [{ path: "/community", element: <h1>Community page</h1> }] }], {
      initialEntries: ["/community"],
    });
    render(<RouterProvider router={router} />);
    await screen.findByRole("heading", { name: "Community page" });
    expect(screen.queryByTestId("deletion-cancelled-banner")).toBeNull();
  });

  it("does not return for the next sign-in, and a later ordinary sign-in clears a left-over one", async () => {
    // First sign-in cancelled the wait; the banner is closed.
    setDeletionCancelledNotice(true);
    clearStoredSession(); // signing out ends the session, and with it the notice
    vi.mocked(login).mockResolvedValue(session());
    renderApp();
    submitPassword();
    await screen.findByRole("heading", { name: "Community page" });
    expect(screen.queryByTestId("deletion-cancelled-banner")).toBeNull();
  });

  it("a notice left over when the page is reached without signing out is cleared by an ordinary sign-in", async () => {
    setDeletionCancelledNotice(true);
    vi.mocked(login).mockResolvedValue(session());
    renderApp();
    submitPassword();
    await screen.findByRole("heading", { name: "Community page" });
    await waitFor(() => expect(screen.queryByTestId("deletion-cancelled-banner")).toBeNull());
  });

  it("signing out clears it", async () => {
    vi.mocked(login).mockResolvedValue(session({ deletionCancelled: true }));
    renderApp();
    submitPassword();
    await screen.findByTestId("deletion-cancelled-banner");

    clearStoredSession();

    await waitFor(() => expect(screen.queryByTestId("deletion-cancelled-banner")).toBeNull());
  });
});
