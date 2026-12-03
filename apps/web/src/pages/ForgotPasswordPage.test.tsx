import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import ForgotPasswordPage from "./ForgotPasswordPage";
import { forgotPassword } from "../lib/authApi";

vi.mock("../lib/authApi", () => ({ forgotPassword: vi.fn() }));
vi.mock("../components/auth/AuthLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

afterEach(cleanup);

describe("ForgotPasswordPage", () => {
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
