// DeleteAccountPage (/settings/delete-account). Same conventions as
// DeactivateAccountPage.test.tsx. POST /auth/delete-account is a real
// merged endpoint.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import DeleteAccountPage from "./DeleteAccountPage";
import { AuthApiError } from "../../api/auth";

const navigateMock = vi.fn();
vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return { ...actual, useNavigate: () => navigateMock };
});

vi.mock("../../api/auth", async () => {
  const actual = await vi.importActual<typeof import("../../api/auth")>("../../api/auth");
  return { ...actual, deleteAccount: vi.fn() };
});

vi.mock("../../api/users", async () => {
  const actual = await vi.importActual<typeof import("../../api/users")>("../../api/users");
  return { ...actual, getUser: vi.fn() };
});

import { deleteAccount } from "../../api/auth";
import { getUser, type UserProfile } from "../../api/users";
import { seedSession, clearSession, heldAccessToken } from "../../test/session";

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  navigateMock.mockReset();
  vi.mocked(deleteAccount).mockReset();
  vi.mocked(getUser).mockReset();
});

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/settings/delete-account"]}>
      <DeleteAccountPage />
    </MemoryRouter>,
  );
}

// A token the page can read the user id from.
const adultToken = `${btoa(JSON.stringify({ alg: "none" }))}.${btoa(JSON.stringify({ sub: "u1", role: "fan" }))}.sig`;

describe("DeleteAccountPage", () => {
  it("shows a log-in prompt and never calls the API with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to manage your account/i)).not.toBeNull();
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("states the 30-day grace period and never implies instant deletion", async () => {
    seedSession(adultToken);
    vi.mocked(getUser).mockResolvedValue({ nextStep: "none" } as UserProfile);
    renderPage();
    expect(screen.getByText(/30-day grace period/i)).not.toBeNull();
    expect(await screen.findByText(/sign back in within 30 days to cancel/i)).not.toBeNull();
  });

  it("blocks with an empty password and does not call the API", () => {
    seedSession("token-abc");
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    expect(screen.getByRole("alert").textContent).toMatch(/enter your password/i);
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("submits, clears the session, shows grace-period copy, and redirects to /login", async () => {
    seedSession(adultToken);
    vi.mocked(getUser).mockResolvedValue({ nextStep: "none" } as UserProfile);
    vi.mocked(deleteAccount).mockResolvedValueOnce({ deletesOn: "2027-01-19T10:00:00.000Z" });
    renderPage();

    fireEvent.change(screen.getByLabelText(/enter your password to confirm/i), {
      target: { value: "hunter2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

    await waitFor(() => expect(deleteAccount).toHaveBeenCalledWith(adultToken, "hunter2"));
    expect(heldAccessToken()).toBeNull();
    const status = await screen.findByRole("status");
    // A33-A: the date comes from the server answer and is shown as written in full.
    expect(status.textContent).toContain(
      "Your account is scheduled for deletion. It will be permanently deleted on 19 January 2027 unless you sign back in before then.",
    );
    expect(status.textContent).toContain("Taking you to the login page");
    await waitFor(
      () => expect(navigateMock).toHaveBeenCalledWith("/login", { state: { deletionRequested: true } }),
      { timeout: 3500 },
    );
  });

  it("leaves the date out (and prints no invalid date) when the answer carries none", async () => {
    seedSession(adultToken);
    vi.mocked(getUser).mockResolvedValue({ nextStep: "none" } as UserProfile);
    vi.mocked(deleteAccount).mockResolvedValueOnce({ deletesOn: null });
    renderPage();

    fireEvent.change(screen.getByLabelText(/enter your password to confirm/i), { target: { value: "hunter2" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

    const status = await screen.findByRole("status");
    expect(status.textContent).toContain("Your account is scheduled for deletion.");
    expect(status.textContent).not.toMatch(/Invalid Date| on /);
    expect(status.textContent).toContain("unless you sign back in within 30 days.");
    await waitFor(() => expect(navigateMock).toHaveBeenCalled(), { timeout: 3500 });
  });

  it("shows an error and keeps the session on a wrong password", async () => {
    seedSession("token-abc");
    vi.mocked(deleteAccount).mockRejectedValueOnce(new AuthApiError("That password is incorrect.", { status: 401 }));
    renderPage();

    fireEvent.change(screen.getByLabelText(/enter your password to confirm/i), { target: { value: "wrong" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(heldAccessToken()).toBe("token-abc");
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("Cancel links back to /settings/account", () => {
    seedSession("token-abc");
    renderPage();
    expect(screen.getByRole("link", { name: "Cancel" }).getAttribute("href")).toBe("/settings/account");
  });
});

describe("DeleteAccountPage: the note on the sign-in page", () => {
  const token = adultToken;

  async function deleteAs(nextStep: UserProfile["nextStep"] | "read fails") {
    seedSession(token);
    if (nextStep === "read fails") vi.mocked(getUser).mockRejectedValueOnce(new Error("offline"));
    else vi.mocked(getUser).mockResolvedValueOnce({ nextStep } as UserProfile);
    vi.mocked(deleteAccount).mockResolvedValueOnce({ deletesOn: null });
    renderPage();
    fireEvent.change(screen.getByLabelText(/enter your password to confirm/i), { target: { value: "hunter2" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    await waitFor(() => expect(navigateMock).toHaveBeenCalled(), { timeout: 3500 });
  }

  it("asks the sign-in page for the note", async () => {
    await deleteAs("none");
    expect(getUser).toHaveBeenCalledWith(token, "u1");
    expect(navigateMock).toHaveBeenCalledWith("/login", { state: { deletionRequested: true } });
  });

  it.each(["restricted_pending", "read fails"] as const)("asks for no note: %s", async (nextStep) => {
    await deleteAs(nextStep);
    expect(navigateMock).toHaveBeenCalledWith("/login");
  });
});

describe("DeleteAccountPage: a child whose guardian has not approved", () => {
  it("says signing back in cancels only after approval, before and after the request", async () => {
    seedSession(adultToken);
    vi.mocked(getUser).mockResolvedValue({ nextStep: "restricted_pending" } as UserProfile);
    vi.mocked(deleteAccount).mockResolvedValueOnce({ deletesOn: "2027-01-19T10:00:00.000Z" });
    renderPage();

    expect(await screen.findByText(/your guardian has not approved your account yet/i)).not.toBeNull();
    expect(screen.queryByText(/sign back in within 30 days to cancel/i)).toBeNull();

    fireEvent.change(screen.getByLabelText(/enter your password to confirm/i), { target: { value: "hunter2" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    const status = await screen.findByRole("status");
    expect(status.textContent).toContain(
      "It will be permanently deleted on 19 January 2027. You can only cancel by signing in if your guardian approves your account before then.",
    );
    expect(status.textContent).not.toMatch(/unless you sign back in/);
  });

  it("makes no claim about signing in when the profile cannot be read", async () => {
    seedSession(adultToken);
    vi.mocked(getUser).mockRejectedValue(new Error("offline"));
    renderPage();
    await waitFor(() => expect(getUser).toHaveBeenCalled());
    expect(screen.getByText(/30-day grace period/i).textContent).not.toMatch(/sign(ing)? back in|guardian/i);
  });
});
