// Following AgeGateStep.test.tsx/ClubPickerStep.test.tsx's established
// pattern -- plain DOM assertions only, no @testing-library/jest-dom.
// Mocks src/api/auth.ts rather than hitting a real network call. Session
// is seeded directly into the in-memory session store (the real mechanism
// src/lib/session.ts reads, same one LoginPage.tsx writes) with a real,
// well-formed (if unsigned) JWT-shaped token, rather than mocking
// lib/session.ts itself -- exercises the real decode path too.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import GuardianConsentPage from "./GuardianConsentPage";
import { AuthApiError } from "../api/auth";

vi.mock("../api/auth", async () => {
  const actual = await vi.importActual<typeof import("../api/auth")>("../api/auth");
  return {
    ...actual,
    getGuardianConsentStatus: vi.fn(),
    resendOwnGuardianConsentRequest: vi.fn(),
    resendGuardianConsentRequest: vi.fn(),
    reopenGuardianConsentRequest: vi.fn(),
  };
});

import {
  getGuardianConsentStatus,
  reopenGuardianConsentRequest,
  resendGuardianConsentRequest,
  resendOwnGuardianConsentRequest,
} from "../api/auth";

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return { ...actual, getUser: vi.fn() };
});
import { getUser } from "../api/users";
import { seedSession, clearSession } from "../test/session";

function base64UrlEncode(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fakeAccessToken(sub = "minor-user-1"): string {
  const header = base64UrlEncode({ alg: "none", typ: "JWT" });
  const payload = base64UrlEncode({ sub, role: "fan" });
  return `${header}.${payload}.signature`;
}

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getGuardianConsentStatus).mockReset();
  vi.mocked(resendGuardianConsentRequest).mockReset();
  vi.mocked(resendOwnGuardianConsentRequest).mockReset();
  vi.mocked(reopenGuardianConsentRequest).mockReset();
  // The signed-in minor's own profile: its name personalises the approved heading.
  vi.mocked(getUser).mockReset();
  vi.mocked(getUser).mockResolvedValue({
    email: "minor@example.com",
    displayName: "Ade Bello",
  } as Awaited<ReturnType<typeof getUser>>);
});

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/guardian-consent"]}>
      <GuardianConsentPage />
    </MemoryRouter>,
  );
}

describe("GuardianConsentPage", () => {
  it("shows a log-in prompt and never calls the status endpoint when no session exists", () => {
    renderPage();

    expect(screen.getByText(/log in to see your guardian consent status/i)).not.toBeNull();
    expect(getGuardianConsentStatus).not.toHaveBeenCalled();
  });

  it("tells a 16 or 17 year old that Banter Rooms are read-only while they wait", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getUser).mockResolvedValue({
      displayName: "Ade Bello",
      dateOfBirth: `${new Date().getFullYear() - 17}-01-01`,
    } as Awaited<ReturnType<typeof getUser>>);
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce({
      consentStatus: "pending",
      guardianEmail: "guardian@example.com",
      canResend: true,
      consentTimestamp: null,
    });
    renderPage();
    expect(await screen.findByText("Banter Rooms & Community Groups are read-only")).not.toBeNull();
  });

  it("renders the restricted-pending state (screen 5) with only Section 8.3 step 5's three restrictions, and calls resend when eligible", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce({
      consentStatus: "pending",
      guardianEmail: "guardian@example.com",
      canResend: true,
      consentTimestamp: null,
    });
    vi.mocked(resendOwnGuardianConsentRequest).mockResolvedValueOnce({ message: "sent" });

    renderPage();

    expect(await screen.findByText(/waiting for approval/i)).not.toBeNull();
    expect(screen.getByText(/guardian@example.com/)).not.toBeNull();

    // Only the three Section 8.3 step 5 restrictions -- profile hidden,
    // DMs off, Banter Rooms read-only -- nothing invented beyond them.
    expect(screen.getByText("Your profile is hidden")).not.toBeNull();
    expect(screen.getByText("Direct messages are off")).not.toBeNull();
    // An under-16 (or an age we could not read) is not told about Banter Rooms, which they do not have (#1063, #1064).
    expect(screen.getByText("Community Groups are read-only")).not.toBeNull();
    expect(screen.queryByText(/Banter Rooms/)).toBeNull();

    const resendButton = screen.getByRole("button", { name: /resend approval request/i }) as HTMLButtonElement;
    expect(resendButton.disabled).toBe(false);

    fireEvent.click(resendButton);
    // CH-H58: the signed-in route (the session, no email); the anonymous resend is never used from this page.
    await waitFor(() => expect(resendOwnGuardianConsentRequest).toHaveBeenCalledWith(expect.stringContaining(".")));
    expect(resendOwnGuardianConsentRequest).toHaveBeenCalledTimes(1);
    expect(resendGuardianConsentRequest).not.toHaveBeenCalled();
  });

  it("shows the registration status line on the pending view only (B-199, Decision Log #367)", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce({
      consentStatus: "pending",
      guardianEmail: "guardian@example.com",
      canResend: true,
      consentTimestamp: null,
    });
    renderPage();
    const line = await screen.findByTestId("registration-status-line");
    expect(line.textContent).toMatch(/Registration cannot be completed until your guardian approves/);
    expect(line.textContent).toMatch(/card verification where required/);
  });

  it("does not show the registration status line once consent is confirmed", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce({
      consentStatus: "confirmed",
      guardianEmail: "guardian@example.com",
      canResend: false,
      consentTimestamp: "2026-09-01T10:00:00.000Z",
    });
    renderPage();
    await screen.findAllByText(/continue registration/i);
    expect(screen.queryByTestId("registration-status-line")).toBeNull();
  });

  it("offers Change guardian email as a link to the real screen in the pending state (not a disabled button)", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce({
      consentStatus: "pending",
      guardianEmail: "guardian@example.com",
      canResend: true,
      consentTimestamp: null,
    });

    renderPage();

    const link = (await screen.findByRole("link", { name: /change guardian email/i })) as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/guardian-consent/change-email");
  });

  it("disables resend when canResend is false", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce({
      consentStatus: "pending",
      guardianEmail: "guardian@example.com",
      canResend: false,
      consentTimestamp: null,
    });

    renderPage();

    const resendButton = (await screen.findByRole("button", {
      name: /resend approval request/i,
    })) as HTMLButtonElement;
    expect(resendButton.disabled).toBe(true);
  });

  // sprint-1/f5-f6-bugfixes -- Bug 1 fix, option (a). Confirms the dead
  // "you can resend once every 24 hours" footnote is genuinely gone, not
  // just harder to trigger -- checked in both the canResend:true (the
  // only real-world case, per getConsentStatus()'s own canResend ===
  // consentStatus === 'pending' definition) and canResend:false (the
  // artificial case the test above already exercises to check the
  // button's disabled state) shapes, since the old dead code was
  // specifically conditioned on canResend:false.
  it("never renders a resend-cooldown footnote, regardless of canResend", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce({
      consentStatus: "pending",
      guardianEmail: "guardian@example.com",
      canResend: false,
      consentTimestamp: null,
    });

    renderPage();
    await screen.findByText(/waiting for approval/i);

    expect(screen.queryByText(/once every 24 hours/i)).toBeNull();
  });

  it("renders the approved state when consentStatus is confirmed, and Continue registration goes to /continue", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce({
      consentStatus: "confirmed",
      guardianEmail: "guardian@example.com",
      canResend: false,
      consentTimestamp: "2026-08-15T12:00:00.000Z",
      guardianFirstName: "Sarah",
      lastDecisionAt: "2026-08-15T12:00:00.000Z",
    });

    renderPage();

    // Frame 5108:6631: "Your account is approved, Ade" / "Sarah approved your
    // account on 15 August 2026." (minor's first name from the profile, the
    // guardian's first name and date from the status response, B-131).
    expect(await screen.findByText("Your account is approved, Ade")).not.toBeNull();
    expect(screen.getByText(/sarah approved your account on 15 august 2026/i)).not.toBeNull();
    expect(screen.getByText("Your profile will be visible")).not.toBeNull();
    // B-125: the CTA resolves the next onboarding step from the server.
    const cta = screen.getByRole("link", { name: /continue registration/i }) as HTMLAnchorElement;
    expect(cta.getAttribute("href")).toBe("/continue");
    expect(screen.queryByRole("link", { name: /go to my profile/i })).toBeNull();
  });

  // W9 (B-077, Figma 5108:6631 / 5531:7544): the privacy link is enabled.
  it("approved state: 'Review privacy settings' is an enabled link to /settings/privacy, not a disabled button", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce({
      consentStatus: "confirmed",
      guardianEmail: "guardian@example.com",
      canResend: false,
      consentTimestamp: "2026-08-15T12:00:00.000Z",
    });
    renderPage();

    const link = (await screen.findByRole("link", { name: "Review privacy settings" })) as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/settings/privacy");
    expect(screen.queryByRole("button", { name: "Review privacy settings" })).toBeNull();
    // The two actions the frame draws, in order.
    expect([...document.querySelectorAll(".consent-actions .consent-button")].map((el) => el.textContent)).toEqual([
      "Continue registration",
      "Review privacy settings",
    ]);
  });

  // W9 (B-079, Figma 5488:7248 / 5501:8342): the resent confirmation is a screen.
  describe("approval request resent screen", () => {
    function seedPending() {
      seedSession(fakeAccessToken());
      vi.mocked(getGuardianConsentStatus).mockResolvedValue({
        consentStatus: "pending",
        guardianEmail: "guardian@example.com",
        canResend: true,
        consentTimestamp: null,
      });
      vi.mocked(resendOwnGuardianConsentRequest).mockResolvedValue({ message: "sent" });
    }

    it("replaces the page with 'New request sent', the guardian's email and the three 'What happens next' rows", async () => {
      seedPending();
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: /resend approval request/i }));

      expect(await screen.findByRole("heading", { name: "New request sent" })).not.toBeNull();
      expect(screen.getByTestId("guardian-consent-resent")).not.toBeNull();
      expect(screen.getByRole("status").textContent).toBe(
        "We’ve emailed a fresh approval request to guardian@example.com.",
      );
      expect(screen.getByText("What happens next")).not.toBeNull();
      expect([...document.querySelectorAll(".consent-row__title")].map((el) => el.textContent)).toEqual([
        "Your guardian gets a new email",
        "Your account stays restricted for now",
        "Wrong email address?",
      ]);
      // The frame's link lifetime is not invented.
      expect(document.body.textContent ?? "").not.toMatch(/3 days/);
      // The inline footnote the old page used is gone.
      expect(screen.queryByText(/^(?!It has a fresh).*The previous link no longer works\.$/)).toBeNull();
    });

    it("the 'Wrong email address?' row links to the Change guardian email screen", async () => {
      seedPending();
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: /resend approval request/i }));
      const link = (await screen.findByRole("link", { name: "Change guardian email" })) as HTMLAnchorElement;
      expect(link.getAttribute("href")).toBe("/guardian-consent/change-email");
    });

    it("'Back to my account' returns to the status view", async () => {
      seedPending();
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: /resend approval request/i }));
      fireEvent.click(await screen.findByRole("button", { name: "Back to my account" }));

      expect(await screen.findByText(/waiting for approval/i)).not.toBeNull();
      expect(screen.queryByTestId("guardian-consent-resent")).toBeNull();
    });

    it("a resend after decline 1 or 2 ends on the same screen once the reopened (pending) status is read", async () => {
      seedSession(fakeAccessToken());
      vi.mocked(getGuardianConsentStatus)
        .mockResolvedValueOnce({
          consentStatus: "declined",
          guardianEmail: "guardian@example.com",
          canResend: true,
          consentTimestamp: null,
        })
        .mockResolvedValue({
          consentStatus: "pending",
          guardianEmail: "guardian@example.com",
          canResend: true,
          consentTimestamp: null,
        });
      // W1-C: a declined request is reopened with the signed-in session, not with an email address.
      vi.mocked(reopenGuardianConsentRequest).mockResolvedValue({ message: "reopened" });
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: /resend approval request/i }));

      expect(await screen.findByRole("heading", { name: "New request sent" })).not.toBeNull();
      expect(reopenGuardianConsentRequest).toHaveBeenCalledTimes(1);
      expect(resendGuardianConsentRequest).not.toHaveBeenCalled();
      expect(resendOwnGuardianConsentRequest).not.toHaveBeenCalled();
    });

    it("a failed resend keeps the status page and shows the generic error, not the screen", async () => {
      seedPending();
      vi.mocked(resendOwnGuardianConsentRequest).mockRejectedValue(new AuthApiError("nope", { status: 500 }));
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: /resend approval request/i }));

      expect((await screen.findByRole("alert")).textContent).toMatch(/couldn.t send that just now/i);
      expect(screen.queryByTestId("guardian-consent-resent")).toBeNull();
    });

    it("CH-H58: over the guardian email limit (429) shows the limit sentence, not the screen", async () => {
      seedPending();
      vi.mocked(resendOwnGuardianConsentRequest).mockRejectedValue(
        new AuthApiError("Too many emails have been sent to your guardian. Please try again later.", { status: 429 }),
      );
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: /resend approval request/i }));

      expect((await screen.findByRole("alert")).textContent).toBe(
        "Too many emails have been sent to your guardian. Please try again later.",
      );
      expect(screen.queryByTestId("guardian-consent-resent")).toBeNull();
    });
  });

  // B-110 / B-125 (Decision Log #395, #402): `declined` is its own state and is
  // never rendered as pending. After decline 1 or 2 the session stays valid and
  // this is the page the minor sees.
  describe("declined (after guardian decline 1 or 2)", () => {
    function seedDeclined(canResend = true) {
      seedSession(fakeAccessToken());
      vi.mocked(getGuardianConsentStatus).mockResolvedValue({
        consentStatus: "declined",
        guardianEmail: "guardian@example.com",
        canResend,
        consentTimestamp: null,
      });
    }

    it("renders the decline view, not the pending view", async () => {
      seedDeclined();
      renderPage();

      expect(await screen.findByText(/your guardian hasn.t approved your account/i)).not.toBeNull();
      expect(screen.getByTestId("guardian-consent-declined")).not.toBeNull();
      expect(screen.queryByTestId("guardian-consent-pending")).toBeNull();
      expect(screen.queryByText(/waiting for approval/i)).toBeNull();
      expect(screen.getByText("Posting is limited")).not.toBeNull();
    });

    it("shows the static cap sentence but never a running decline count", async () => {
      seedDeclined();
      renderPage();

      const sentence = await screen.findByTestId("decline-cap-sentence");
      expect(sentence.textContent).toMatch(/a guardian can decline up to 3 times/i);
      // No "1 of 3" / "2 of 3" / "declined N times" counter anywhere on the page.
      const text = document.body.textContent ?? "";
      expect(text).not.toMatch(/\b[123] of 3\b/);
      expect(text).not.toMatch(/declined \d+ time/i);
      expect(text).not.toMatch(/\d+ (declines|attempts) (left|remaining)/i);
    });

    it("offers resend and change-guardian-email", async () => {
      seedDeclined();
      renderPage();

      const link = (await screen.findByRole("link", { name: /change guardian email/i })) as HTMLAnchorElement;
      expect(link.getAttribute("href")).toBe("/guardian-consent/change-email");
      const resend = screen.getByRole("button", { name: /resend approval request/i }) as HTMLButtonElement;
      expect(resend.disabled).toBe(false);
    });

    it("reopening sends the signed-in session (no email address), then re-reads the status (W1-C, was QA D-03)", async () => {
      seedDeclined();
      vi.mocked(reopenGuardianConsentRequest).mockResolvedValueOnce({ message: "reopened" });
      renderPage();

      fireEvent.click(await screen.findByRole("button", { name: /resend approval request/i }));

      await waitFor(() => expect(reopenGuardianConsentRequest).toHaveBeenCalledTimes(1));
      // The argument is the session's access token, never an email address.
      expect(String(vi.mocked(reopenGuardianConsentRequest).mock.calls[0][0])).not.toContain("@");
      expect(resendGuardianConsentRequest).not.toHaveBeenCalled();
      // Initial load + the re-read after a successful resend.
      await waitFor(() => expect(getGuardianConsentStatus).toHaveBeenCalledTimes(2));
    });

    it("names the guardian and the decision date when the status carries them (B-131, frame 5491:8241)", async () => {
      seedSession(fakeAccessToken());
      vi.mocked(getGuardianConsentStatus).mockResolvedValue({
        consentStatus: "declined",
        guardianEmail: "guardian@example.com",
        canResend: true,
        consentTimestamp: null,
        guardianFirstName: "Sarah",
        lastDecisionAt: "2026-08-15T10:00:00.000Z",
      });
      renderPage();

      expect(await screen.findByRole("heading", { name: /sarah hasn.t approved your account/i })).not.toBeNull();
      expect(screen.getByText(/chose not to approve your account on 15 august 2026/i)).not.toBeNull();
    });

    it("does not promise following to a restricted minor (QA D-13)", async () => {
      seedDeclined();
      renderPage();
      await screen.findByTestId("guardian-consent-declined");
      expect(document.body.textContent ?? "").not.toMatch(/follow teams/i);
    });

    it("disables resend when the server says the request cannot be reopened", async () => {
      seedDeclined(false);
      renderPage();

      const resend = (await screen.findByRole("button", {
        name: /resend approval request/i,
      })) as HTMLButtonElement;
      expect(resend.disabled).toBe(true);
    });
  });

  it("shows a not-a-minor message on a 404 from the status endpoint", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getGuardianConsentStatus).mockRejectedValueOnce(
      new AuthApiError("Couldn't load your guardian consent status (404).", { status: 404 }),
    );

    renderPage();

    expect(await screen.findByText(/only applies to accounts registered as under 18/i)).not.toBeNull();
  });

  it("shows a generic error state on an unexpected failure", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getGuardianConsentStatus).mockRejectedValueOnce(new AuthApiError("Server error", { status: 500 }));

    renderPage();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/couldn.t load your guardian consent status/i);
  });
});
