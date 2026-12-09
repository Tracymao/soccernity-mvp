// sprint-6/user-invitations (#865): /signup?invite=<token> pre-fills the invited address and sends the token.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import SignupFlow from "./SignupFlow";

vi.mock("../../api/auth", async () => {
  const actual = await vi.importActual<typeof import("../../api/auth")>("../../api/auth");
  return { ...actual, registerUser: vi.fn() };
});
vi.mock("../../api/invitations", () => ({ previewInvitation: vi.fn() }));
import { registerUser } from "../../api/auth";
import { previewInvitation } from "../../api/invitations";
import { clearSession } from "../../test/session";

beforeEach(() => {
  clearSession();
  vi.mocked(registerUser).mockReset();
  vi.mocked(previewInvitation).mockReset();
});
afterEach(cleanup);

function toRegister() {
  const y = new Date().getUTCFullYear() - 30;
  fireEvent.change(screen.getByLabelText("Day of birth"), { target: { value: "4" } });
  fireEvent.change(screen.getByLabelText("Month of birth"), { target: { value: "9" } });
  fireEvent.change(screen.getByLabelText("Year of birth"), { target: { value: String(y) } });
  fireEvent.change(screen.getByLabelText("Country you live in"), { target: { value: "GB" } });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
}

function mount(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <SignupFlow />
    </MemoryRouter>,
  );
}

describe("signup with an invitation link", () => {
  it("pre-fills the invited address, says so, and sends the token", async () => {
    vi.mocked(previewInvitation).mockResolvedValue({ email: "ada@example.com" });
    vi.mocked(registerUser).mockRejectedValue(new Error("stop"));
    mount("/signup?invite=tok123");
    toRegister();
    expect(await screen.findByText("You've been invited to join Soccernity.")).toBeTruthy();
    await waitFor(() => expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("ada@example.com"));
    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Ada" } });
    fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Lovelace" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "longenough1" } });
    fireEvent.submit(screen.getByLabelText("Email").closest("form")!);
    await waitFor(() => expect(registerUser).toHaveBeenCalled());
    expect(vi.mocked(registerUser).mock.calls[0][0].inviteToken).toBe("tok123");
  });

  it("an expired link says so, leaves the email empty and sends no token", async () => {
    vi.mocked(previewInvitation).mockResolvedValue(null);
    vi.mocked(registerUser).mockRejectedValue(new Error("stop"));
    mount("/signup?invite=old");
    toRegister();
    expect(await screen.findByText("This invitation link has expired. You can still sign up below.")).toBeTruthy();
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("");
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "x@example.com" } });
    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "A" } });
    fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "B" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "longenough1" } });
    fireEvent.submit(screen.getByLabelText("Email").closest("form")!);
    await waitFor(() => expect(registerUser).toHaveBeenCalled());
    expect(vi.mocked(registerUser).mock.calls[0][0].inviteToken).toBeUndefined();
  });

  it("without an invite parameter nothing changes", () => {
    mount("/signup");
    expect(previewInvitation).not.toHaveBeenCalled();
  });
});
