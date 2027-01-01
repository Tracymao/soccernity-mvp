// /reset-password: the emailed link carries the token after "#"; a link sent earlier carries it after "?token=" and
// still works. Either way the token is taken out of the address bar and sent with the new password.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { StrictMode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import ResetPasswordPage from "./ResetPasswordPage";

vi.mock("../lib/authApi", async () => {
  const actual = await vi.importActual<typeof import("../lib/authApi")>("../lib/authApi");
  return { ...actual, resetPassword: vi.fn() };
});
import { resetPassword } from "../lib/authApi";

function renderAt(url: string) {
  window.history.replaceState(null, "", url);
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[url]}>
        <ResetPasswordPage />
      </MemoryRouter>
    </StrictMode>,
  );
}

function submit() {
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: "longenough1" } });
  fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: "longenough1" } });
  fireEvent.submit(screen.getByLabelText(/confirm password/i).closest("form")!);
}

beforeEach(() => vi.mocked(resetPassword).mockReset());
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

describe("ResetPasswordPage link", () => {
  it.each([
    ["the link as it is sent now", "/reset-password#token=tok-new", "tok-new"],
    ["a link already sent", "/reset-password?token=tok-old", "tok-old"],
  ])("%s works, and the token leaves the address bar", async (_name, url, token) => {
    vi.mocked(resetPassword).mockResolvedValue(undefined as never);
    renderAt(url);
    expect(window.location.pathname).toBe("/reset-password");
    expect(window.location.href).not.toContain(token);
    submit();
    expect(await screen.findByText(/your password has been reset/i)).not.toBeNull();
    expect(resetPassword).toHaveBeenCalledTimes(1);
    expect(resetPassword).toHaveBeenCalledWith(token, "longenough1");
  });

  it("says the link is missing when there is no token", () => {
    renderAt("/reset-password");
    expect(screen.getByRole("alert").textContent).toContain("This reset link is missing or invalid.");
  });
});
