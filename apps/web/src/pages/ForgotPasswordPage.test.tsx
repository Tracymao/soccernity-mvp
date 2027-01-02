import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import ForgotPasswordPage from "./ForgotPasswordPage";
import { forgotPassword } from "../lib/authApi";
import { ApiError } from "../lib/apiClient";

vi.mock("../lib/authApi", () => ({ forgotPassword: vi.fn() }));
vi.mock("../components/auth/AuthLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

afterEach(() => {
  cleanup();
  vi.mocked(forgotPassword).mockReset();
});

describe("ForgotPasswordPage", () => {
  it.each(["", "not-an-email", "a@b"])("asks for a valid address, and sends nothing, for %j", (value) => {
    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("Email"), { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(screen.getByRole("alert").textContent).toBe("Enter a valid email address.");
    expect(forgotPassword).not.toHaveBeenCalled();
  });

  it("says the same when the server refuses the address (400)", async () => {
    vi.mocked(forgotPassword).mockRejectedValue(new ApiError(400, "email must be an email"));
    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@b.c" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Enter a valid email address.");
  });

  it("swaps the heading and drops the subtitle once the link is sent", async () => {
    vi.mocked(forgotPassword).mockResolvedValue(undefined as never);
    const { container } = render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "Forgot your password?" })).toBeDefined();
    expect(container.querySelector(".sn-auth__subtitle")).not.toBeNull();

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

    expect(await screen.findByRole("heading", { name: "Check your email" })).toBeDefined();
    expect(container.querySelector(".sn-auth__subtitle")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe(
      "If an account exists for that email, we've sent instructions to reset your password.",
    );
    expect(screen.getByRole("link", { name: "Back to log in" })).toBeDefined();
  });
});
