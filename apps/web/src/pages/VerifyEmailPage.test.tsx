// Following GuardianConsentConfirmPage.test.tsx's established pattern --
// plain DOM assertions only, no @testing-library/jest-dom (not a
// devDependency here). Mocks ../api/auth's verifyEmail rather than hitting
// a real network call.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import VerifyEmailPage from "./VerifyEmailPage";

vi.mock("../api/auth", async () => {
  const actual = await vi.importActual<typeof import("../api/auth")>("../api/auth");
  return {
    ...actual,
    verifyEmail: vi.fn(),
  };
});

import { AuthApiError, verifyEmail } from "../api/auth";

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(verifyEmail).mockReset();
});

function renderVerifyPage(suffix = "?token=real-token-123") {
  render(
    <MemoryRouter initialEntries={[`/verify-email${suffix}`]}>
      <VerifyEmailPage />
    </MemoryRouter>,
  );
}

describe("VerifyEmailPage", () => {
  it("auto-fires POST /auth/verify-email on mount when a token is present", () => {
    vi.mocked(verifyEmail).mockResolvedValueOnce({
      verified: true,
      userId: "user-1",
      guardianConsentStatus: "not_applicable",
    });

    renderVerifyPage();

    expect(verifyEmail).toHaveBeenCalledWith("real-token-123");
    expect(screen.getByText(/verifying your email/i)).not.toBeNull();
  });

  // QA D-16: the token is single-use. React StrictMode runs effects twice in
  // dev; the old code cancelled the first (successful) response and the second
  // call found the token already used, so the screen could say "no longer
  // valid" for a link that had worked.
  it("submits a single-use token exactly once under StrictMode and shows the first result", async () => {
    vi.mocked(verifyEmail)
      .mockResolvedValueOnce({ verified: true, userId: "user-1", guardianConsentStatus: "not_applicable" })
      .mockRejectedValue(new AuthApiError("This verification link is invalid or has expired."));

    render(
      <StrictMode>
        <MemoryRouter initialEntries={["/verify-email?token=real-token-123"]}>
          <VerifyEmailPage />
        </MemoryRouter>
      </StrictMode>,
    );

    expect(await screen.findByText("Email verified")).not.toBeNull();
    expect(verifyEmail).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/invalid or has expired/i)).toBeNull();
  });

  it("shows the missing-token state and never calls the API when ?token= is absent", () => {
    renderVerifyPage("");

    expect(screen.getByText(/missing its verification token/i)).not.toBeNull();
    expect(verifyEmail).not.toHaveBeenCalled();
  });

  it("renders the Verified state after a successful POST /auth/verify-email for a non-minor (guardianConsentStatus: not_applicable)", async () => {
    vi.mocked(verifyEmail).mockResolvedValueOnce({
      verified: true,
      userId: "user-1",
      guardianConsentStatus: "not_applicable",
    });

    renderVerifyPage();

    const heading = await screen.findByText("Email verified");
    expect(heading).not.toBeNull();
    const cta = screen.getByRole("link", { name: /continue to soccernity/i }) as HTMLAnchorElement;
    expect(cta.getAttribute("href")).toBe("/continue");
    // Never the distinct pending-consent copy.
    expect(screen.queryByText(/approval still pending/i)).toBeNull();
  });

  it("renders the Verified state after a successful POST /auth/verify-email for a minor whose guardian already confirmed", async () => {
    vi.mocked(verifyEmail).mockResolvedValueOnce({
      verified: true,
      userId: "user-1",
      guardianConsentStatus: "confirmed",
    });

    renderVerifyPage();

    expect(await screen.findByText("Email verified")).not.toBeNull();
    expect(screen.queryByText(/approval still pending/i)).toBeNull();
  });

  it("renders a genuinely distinct state -- not the ordinary Verified state -- for a minor whose guardian consent is still pending (Decision Log #38)", async () => {
    vi.mocked(verifyEmail).mockResolvedValueOnce({
      verified: true,
      userId: "user-1",
      guardianConsentStatus: "pending",
    });

    renderVerifyPage();

    expect(await screen.findByText(/approval still pending/i)).not.toBeNull();
    // Founder-approved wording (2026-11-24), exact strings.
    expect(
      screen.getByText("Your email address is confirmed. Your account stays restricted until your guardian approves it."),
    ).not.toBeNull();
    expect(screen.getByText("You won’t be asked to verify it again.")).not.toBeNull();
    expect(
      screen.getByText("Profile, direct messages and posting stay switched off until your guardian approves."),
    ).not.toBeNull();
    expect(screen.queryByText(/Some features stay switched off/i)).toBeNull();
    // Never claims full/ordinary access.
    expect(screen.queryByText("Email verified")).toBeNull();
    expect(screen.queryByRole("link", { name: /continue to soccernity/i })).toBeNull();

    const cta = screen.getByRole("link", { name: /check my guardian consent status/i }) as HTMLAnchorElement;
    expect(cta.getAttribute("href")).toBe("/guardian-consent");
  });

  it("renders a generic error state on a rejected/failed verification call, without leaking which reason", async () => {
    vi.mocked(verifyEmail).mockRejectedValueOnce(
      new AuthApiError("This verification link is invalid or has expired."),
    );

    renderVerifyPage();

    expect(await screen.findByText(/no longer valid/i)).not.toBeNull();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toMatch(/invalid or has expired/i);
  });

  it("renders a real, enabled mailto: support link on the error state, not a disabled button (Decision Log #37)", async () => {
    vi.mocked(verifyEmail).mockRejectedValueOnce(
      new AuthApiError("This verification link is invalid or has expired."),
    );

    renderVerifyPage();

    const supportLink = (await screen.findByRole("link", {
      name: /contact support/i,
    })) as HTMLAnchorElement;
    expect(supportLink.getAttribute("href")).toBe("mailto:support@soccernity.com?subject=Email%20verification%20help");
    expect(supportLink.hasAttribute("disabled")).toBe(false);
  });

  it("renders a real, enabled mailto: support link on the missing-token state, not a disabled button (Decision Log #37)", () => {
    renderVerifyPage("");

    const supportLink = screen.getByRole("link", { name: /contact support/i }) as HTMLAnchorElement;
    expect(supportLink.getAttribute("href")).toBe("mailto:support@soccernity.com?subject=Email%20verification%20help");
    expect(supportLink.hasAttribute("disabled")).toBe(false);
  });

  // W2-A: the emailed link carries the token after "#"; a link sent earlier carries it after "?token=" and still works.
  describe("sign-up confirmation link (W2-A)", () => {
    it("reads the token from the URL fragment", () => {
      vi.mocked(verifyEmail).mockResolvedValueOnce({ verified: true, nextStep: "sign_in" });
      renderVerifyPage("#token=fragment-token-9");
      expect(verifyEmail).toHaveBeenCalledWith("fragment-token-9");
    });

    it("still reads a legacy ?token= link, and takes the token out of the address bar", () => {
      vi.mocked(verifyEmail).mockResolvedValueOnce({ verified: true, nextStep: "sign_in" });
      window.history.replaceState(null, "", "/verify-email?token=real-token-123");
      renderVerifyPage("?token=real-token-123");
      expect(verifyEmail).toHaveBeenCalledWith("real-token-123");
      expect(window.location.search).not.toContain("token");
    });

    it("after a sign-up confirmation it says the email is confirmed and offers Sign in, with no session started", async () => {
      vi.mocked(verifyEmail).mockResolvedValueOnce({ verified: true, nextStep: "sign_in" });
      renderVerifyPage("#token=fragment-token-9");

      expect(await screen.findByText("Your email is confirmed")).not.toBeNull();
      expect(screen.getByText("Sign in to continue.")).not.toBeNull();
      const signIn = screen.getByRole("link", { name: "Sign in" });
      expect(signIn.getAttribute("href")).toBe("/login");
      expect(screen.queryByRole("link", { name: /continue to soccernity/i })).toBeNull();
    });

    it("CH-H58: says the picked club is gone when the server reports clubUnavailable, and offers Sign in as before", async () => {
      vi.mocked(verifyEmail).mockResolvedValueOnce({ verified: true, nextStep: "sign_in", clubUnavailable: true });
      renderVerifyPage("#token=fragment-token-9");

      expect(await screen.findByText("Your email is confirmed")).not.toBeNull();
      expect(screen.getByTestId("signup-club-unavailable").textContent).toBe(
        "The club you picked isn\u2019t available any more, so your account was made without one. You can choose a club in Settings.",
      );
      expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    });

    it("CH-H58: shows no club line when clubUnavailable is false or absent", async () => {
      vi.mocked(verifyEmail).mockResolvedValueOnce({ verified: true, nextStep: "sign_in", clubUnavailable: false });
      renderVerifyPage("#token=fragment-token-9");
      expect(await screen.findByText("Your email is confirmed")).not.toBeNull();
      expect(screen.queryByTestId("signup-club-unavailable")).toBeNull();
    });

    it("an invalid or used sign-up link shows the same invalid-link state", async () => {
      vi.mocked(verifyEmail).mockRejectedValueOnce(new AuthApiError("This verification link is invalid or has expired.", { status: 400 }));
      renderVerifyPage("#token=used-already");
      expect(await screen.findByText(/no longer valid/i)).not.toBeNull();
    });
  });
});
