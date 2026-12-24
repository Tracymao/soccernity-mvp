// InactiveAccountPage (/account/inactive) — the login-time interstitial
// for a deactivated account. Conventions match the other page tests;
// the email arrives in react-router's location.state and the password in
// ./inactiveSignIn, as LoginPage passes them. POST /auth/reactivate-account and
// /auth/delete-inactive-account are real merged endpoints.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router";
import InactiveAccountPage from "./InactiveAccountPage";
import { dropSignInPassword, holdSignInPassword, readSignInPassword } from "./inactiveSignIn";
import { AuthApiError, type LoginResponse } from "../api/auth";

const navigateMock = vi.fn();
vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return { ...actual, useNavigate: () => navigateMock };
});

vi.mock("../api/auth", async () => {
  const actual = await vi.importActual<typeof import("../api/auth")>("../api/auth");
  return { ...actual, reactivateAccount: vi.fn(), deleteInactiveAccount: vi.fn() };
});

import { reactivateAccount, deleteInactiveAccount } from "../api/auth";
import { clearSession, heldAccessToken } from "../test/session";

const TOKENS: LoginResponse = {
  accessToken: "new-access",
  accessTokenExpiresIn: 900,
  refreshTokenExpiresAt: "2026-09-07T00:00:00.000Z",
  user: {
    id: "u1",
    email: "sam@example.com",
    phone: null,
    displayName: "Sam",
    username: null,
    publicName: "Sam",
    dateOfBirth: "1990-01-01",
    isMinor: false,
    role: "fan",
    verificationStatus: "verified",
    profileComplete: true,
    guardianConsentStatus: "not_applicable",
    nextStep: "none",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
};

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  navigateMock.mockReset();
  vi.mocked(reactivateAccount).mockReset();
  vi.mocked(deleteInactiveAccount).mockReset();
  dropSignInPassword();
});

function LoginStub() {
  return <p>login page {JSON.stringify(useLocation().state)}</p>;
}

// Arrives as LoginPage sends a person here. `password: null` is a visit with no sign-in behind it.
function renderWithCreds(
  state: unknown = { email: "sam@example.com" },
  password: string | null = "hunter2",
) {
  if (password !== null) holdSignInPassword(password);
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[{ pathname: "/account/inactive", state }]}>
        <Routes>
          <Route path="/account/inactive" element={<InactiveAccountPage />} />
          <Route path="/login" element={<LoginStub />} />
        </Routes>
      </MemoryRouter>
    </StrictMode>,
  );
}

describe("InactiveAccountPage", () => {
  it.each([
    ["opened directly", null, null],
    ["reloaded (the email is still in history, the password is gone)", { email: "sam@example.com" }, null],
    ["a password with no email", null, "hunter2"],
  ])("%s: goes to /login, asking to sign in again", (_name, state, password) => {
    renderWithCreds(state, password);
    expect(screen.getByText(/login page/).textContent).toContain('{"signInToReactivate":true}');
    expect(screen.queryByRole("heading", { name: "Hello!" })).toBeNull();
    expect(reactivateAccount).not.toHaveBeenCalled();
  });

  it("a password in history state alone is not used", () => {
    renderWithCreds({ email: "sam@example.com", password: "hunter2" }, null);
    expect(screen.queryByRole("heading", { name: "Hello!" })).toBeNull();
    expect(screen.getByText(/login page/)).not.toBeNull();
  });

  it("empties the held password on arrival, and leaving the page leaves nothing to act with", () => {
    const first = renderWithCreds();
    expect(screen.getByRole("heading", { name: "Hello!" })).not.toBeNull();
    expect(readSignInPassword()).toBe("");

    first.unmount();
    renderWithCreds({ email: "sam@example.com" }, null);
    expect(screen.queryByRole("heading", { name: "Hello!" })).toBeNull();
  });

  it("a failed activation can be tried again with the same sign-in", async () => {
    vi.mocked(reactivateAccount).mockRejectedValueOnce(new AuthApiError("Try later.")).mockResolvedValueOnce(TOKENS);
    renderWithCreds();

    fireEvent.click(screen.getByRole("button", { name: "Activate account" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Try later.");
    fireEvent.click(screen.getByRole("button", { name: "Activate account" }));

    await waitFor(() => expect(heldAccessToken()).toBe("new-access"));
    expect(vi.mocked(reactivateAccount).mock.calls).toEqual([
      ["sam@example.com", "hunter2"],
      ["sam@example.com", "hunter2"],
    ]);
  });

  it("renders the Activate / Delete choice for a carried-in inactive account", () => {
    renderWithCreds();
    expect(screen.getByRole("heading", { name: "Hello!" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Activate account" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Delete account" })).not.toBeNull();
    // No password field on the choice screen — the password is already
    // known from the login attempt.
    expect(screen.queryByLabelText(/password/i)).toBeNull();
  });

  it("reactivates with the carried credentials, stores the tokens, and lands on /community (server nextStep: none)", async () => {
    vi.mocked(reactivateAccount).mockResolvedValueOnce(TOKENS);
    renderWithCreds();

    fireEvent.click(screen.getByRole("button", { name: "Activate account" }));

    await waitFor(() => expect(reactivateAccount).toHaveBeenCalledWith("sam@example.com", "hunter2"));
    expect(heldAccessToken()).toBe("new-access");
    expect(navigateMock).toHaveBeenCalledWith("/community");
  });

  it("shows an inline error and does not navigate when reactivation is rejected", async () => {
    vi.mocked(reactivateAccount).mockRejectedValueOnce(
      new AuthApiError("We couldn't reactivate this account.", { status: 401 }),
    );
    renderWithCreds();

    fireEvent.click(screen.getByRole("button", { name: "Activate account" }));

    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(heldAccessToken()).toBeNull();
    expect(navigateMock).not.toHaveBeenCalledWith("/community");
  });

  it("Delete account → 30-day-grace confirm step with a required password re-entry", async () => {
    renderWithCreds();
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

    expect(screen.getByRole("heading", { name: "Delete your account?" })).not.toBeNull();
    expect(screen.getByText(/30-day grace period/i).textContent).toBe(
      "Deleting starts a 30-day grace period. After 30 days, your account and everything in it are permanently deleted and can’t be recovered.",
    );

    // Empty password → validation, no call.
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    expect(screen.getByRole("alert").textContent).toMatch(/enter your password/i);
    expect(deleteInactiveAccount).not.toHaveBeenCalled();
  });

  it.each([
    [
      true,
      "Your request has been received. You have 30 days to sign back in and cancel before your account is permanently deleted. Taking you to the login page…",
    ],
    [false, "Your account is scheduled for deletion in 30 days."],
  ])("delete-from-inactive with cancelBySignIn %s: the matching message, then the matching note", async (cancelBySignIn, message) => {
    vi.mocked(deleteInactiveAccount).mockResolvedValueOnce({ cancelBySignIn });
    renderWithCreds();

    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    fireEvent.change(screen.getByLabelText(/enter your password to confirm/i), {
      target: { value: "hunter2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

    await waitFor(() =>
      expect(deleteInactiveAccount).toHaveBeenCalledWith("sam@example.com", "hunter2"),
    );
    const status = await screen.findByRole("status");
    expect(status.textContent).toBe(message);
    await waitFor(
      () =>
        expect(navigateMock).toHaveBeenCalledWith("/login", { state: { deletionRequested: true, cancelBySignIn } }),
      { timeout: 3500 },
    );
  });

  it("Cancel on the delete step returns to the Activate / Delete choice", () => {
    renderWithCreds();
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("heading", { name: "Hello!" })).not.toBeNull();
  });
});
