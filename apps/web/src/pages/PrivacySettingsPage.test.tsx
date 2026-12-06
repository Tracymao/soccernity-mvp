// PrivacySettingsPage (Settings — Privacy). Follows
// ProfilePage.test.tsx / ClubsPage.test.tsx: plain DOM assertions, mocks
// src/api/users.ts + src/api/auth.ts, session seeded directly into
// the in-memory session store. GET /users/:id and GET /auth/guardian-consent/status
// are real merged endpoints — exercising them live is services/api's job.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import PrivacySettingsPage from "./PrivacySettingsPage";
import { AuthApiError } from "../api/auth";
import type { UserProfile } from "../api/users";

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return { ...actual, getUser: vi.fn() };
});

vi.mock("../api/userSettings", async () => {
  const actual = await vi.importActual<typeof import("../api/userSettings")>("../api/userSettings");
  return { ...actual, getUserSettings: vi.fn(), updateUserSettings: vi.fn() };
});
vi.mock("../api/auth", async () => {
  const actual = await vi.importActual<typeof import("../api/auth")>("../api/auth");
  return { ...actual, getGuardianConsentStatus: vi.fn() };
});

import { getUser } from "../api/users";
import { getUserSettings } from "../api/userSettings";
import { getGuardianConsentStatus } from "../api/auth";
import { seedSession, clearSession } from "../test/session";

function base64UrlEncode(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fakeAccessToken(sub = "user-1"): string {
  return `${base64UrlEncode({ alg: "none" })}.${base64UrlEncode({ sub, role: "fan" })}.sig`;
}

const ADULT: UserProfile = {
  id: "user-1",
  email: "adult@example.com",
  phone: null,
  displayName: "Adeniyi Christiana",
  username: null,
  publicName: "Adeniyi Christiana",
  dateOfBirth: "1997-11-08",
  isMinor: false,
  role: "fan",
  verificationStatus: "verified",
  profileComplete: true,
  guardianConsentStatus: "not_applicable",
  nextStep: "none",
  createdAt: "2026-01-15T00:00:00.000Z",
  clubAffiliationId: null,
  isTeamOrganiser: false,
  representedClub: null,
  bio: null,
  preferredClub: null,
  profileCountry: null,
  avatar: null,
  cover: null,
};

const MINOR: UserProfile = { ...ADULT, id: "user-2", email: "minor@example.com", isMinor: true };

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getUser).mockReset();
  vi.mocked(getGuardianConsentStatus).mockReset();
  vi.mocked(getUserSettings).mockReset();
  vi.mocked(getUserSettings).mockResolvedValue({
    dmPermission: "everyone",
    mediaSensitive: false,
    readReceipts: true,
    isProfilePublic: true,
  });
});

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/settings/privacy"]}>
      <PrivacySettingsPage />
    </MemoryRouter>,
  );
}

describe("PrivacySettingsPage", () => {
  it("shows a log-in prompt and never calls the API with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to manage your privacy settings/i)).not.toBeNull();
    expect(getUser).not.toHaveBeenCalled();
    expect(getGuardianConsentStatus).not.toHaveBeenCalled();
  });

  it("renders the core rows for a signed-in adult, with the guardian row hidden", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(ADULT);

    renderPage();

    expect(await screen.findByText("Public profile")).not.toBeNull();
    expect(screen.getByText("Your Post")).not.toBeNull();
    expect(screen.getByText("Direct Message")).not.toBeNull();
    expect(screen.getByText("Download my data")).not.toBeNull();
    expect(screen.getByText("Account status")).not.toBeNull();
    expect(screen.getByText("Marketing emails")).not.toBeNull();

    // Not a minor -> guardian row absent, and the endpoint is not called.
    expect(screen.queryByText("Guardian approval")).toBeNull();
    expect(getGuardianConsentStatus).not.toHaveBeenCalled();
  });

  it("links Account status actions to the deactivate / delete routes", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(ADULT);

    renderPage();

    const deactivate = await screen.findByRole("link", { name: /deactivate account/i });
    const del = screen.getByRole("link", { name: /delete account/i });
    expect(deactivate.getAttribute("href")).toBe("/settings/account/deactivate");
    expect(del.getAttribute("href")).toBe("/settings/account/delete");
  });

  it("has a real Blocked users row linking to the list (B-108)", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(ADULT);
    renderPage();
    await screen.findByText("Blocked users");
    expect(screen.getByRole("link", { name: /manage blocked users/i }).getAttribute("href")).toBe(
      "/settings/privacy/blocked",
    );
  });

  it("does not render any other live control: Marketing emails is a disabled switch; Public profile is the one live switch (B-060)", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockResolvedValueOnce(ADULT);

    renderPage();
    await screen.findByText("Public profile");

    // Nothing that looks interactive but silently does nothing (task brief: flag, don't fake): the
    // only live control is the Public profile switch (B-060). Marketing emails is the shared switch,
    // disabled (Decision Log #795: it used to be an image role with a "not adjustable yet" label).
    expect(screen.queryByRole("checkbox")).toBeNull();
    const publicProfile = await screen.findByRole("switch", { name: "Public profile" });
    expect((publicProfile as HTMLButtonElement).disabled).toBe(false);
    const all = screen.getAllByRole("switch") as HTMLButtonElement[];
    expect(all).toHaveLength(2);
    expect(all.filter((sw) => !sw.disabled)).toEqual([publicProfile]);
    const marketing = screen.getByRole("switch", { name: "Marketing emails" }) as HTMLButtonElement;
    expect(marketing.disabled).toBe(true);
    expect(marketing.getAttribute("aria-checked")).toBe("false");
    expect(marketing.getAttribute("aria-describedby")).toBe("marketing-emails-desc");
    expect(document.getElementById("marketing-emails-desc")?.textContent).toContain("essential account emails");
  });

  it("shows the guardian approval row with an 'Approved' pill for a minor with confirmed consent", async () => {
    seedSession(fakeAccessToken("user-2"));
    vi.mocked(getUser).mockResolvedValueOnce(MINOR);
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce({
      consentStatus: "confirmed",
      guardianEmail: "parent@example.com",
      canResend: false,
      consentTimestamp: "2026-02-01T00:00:00.000Z",
    });

    renderPage();

    expect(await screen.findByText("Guardian approval")).not.toBeNull();
    expect(screen.getByText("Approved")).not.toBeNull();
    expect(screen.getByRole("link", { name: /view consent status/i }).getAttribute("href")).toBe(
      "/guardian-consent",
    );
  });

  it("shows a 'Pending' guardian pill and the guardian email while consent is pending", async () => {
    seedSession(fakeAccessToken("user-2"));
    vi.mocked(getUser).mockResolvedValueOnce(MINOR);
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce({
      consentStatus: "pending",
      guardianEmail: "parent@example.com",
      canResend: true,
      consentTimestamp: null,
    });

    renderPage();

    expect(await screen.findByText("Pending")).not.toBeNull();
    expect(screen.getByText(/parent@example\.com/)).not.toBeNull();
  });

  it("hides the guardian row when the status endpoint 404s (not actually a minor)", async () => {
    seedSession(fakeAccessToken("user-2"));
    vi.mocked(getUser).mockResolvedValueOnce(MINOR);
    vi.mocked(getGuardianConsentStatus).mockRejectedValueOnce(
      new AuthApiError("not found", { status: 404 }),
    );

    renderPage();

    await screen.findByText("Public profile");
    expect(screen.queryByText("Guardian approval")).toBeNull();
  });

  it("shows a soft error in the guardian row when the status endpoint fails non-404", async () => {
    seedSession(fakeAccessToken("user-2"));
    vi.mocked(getUser).mockResolvedValueOnce(MINOR);
    vi.mocked(getGuardianConsentStatus).mockRejectedValueOnce(
      new AuthApiError("server error", { status: 500 }),
    );

    renderPage();

    expect(await screen.findByText("Guardian approval")).not.toBeNull();
    expect(screen.getByText(/couldn.t load your guardian approval status/i)).not.toBeNull();
  });

  it("shows an error state without crashing when GET /users/:id fails", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(getUser).mockRejectedValueOnce(new Error("boom"));

    renderPage();

    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t load your settings/i);
  });
});
