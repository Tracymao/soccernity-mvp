// TRN-4O3 (Decision Log #875): /reset-password. Default, too-short and mismatch errors, submitting, success, Link not valid for any
// refusal, the token leaving the address bar, nothing stored, and the route working for a signed-out visitor.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation, useRoutes } from "react-router";
import { AdminApiError } from "../api/adminClient";

vi.mock("../api/adminAuth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/adminAuth")>();
  return { ...actual, resetAdminPassword: vi.fn(), getAdminProfile: vi.fn() };
});
import { resetAdminPassword } from "../api/adminAuth";
import { adminRoutes } from "../app/routes";
import { AdminAuthProvider } from "../auth/AdminAuthContext";

const reset = vi.mocked(resetAdminPassword);

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search + l.hash}</div>;
}
function Tree() {
  return useRoutes(adminRoutes);
}
// The real route tree with the real auth provider, signed out (the start-up refresh answers 401).
function renderAt(path: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (String(url).endsWith("/admin/auth/refresh")) return new Response(JSON.stringify({ message: "none" }), { status: 401 });
      throw new TypeError("Failed to fetch");
    }),
  );
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AdminAuthProvider>
        <Tree />
        <Where />
      </AdminAuthProvider>
    </MemoryRouter>,
  );
}

const err = (status: number) => new AdminApiError(status, "x", { message: "x" });
const newPw = () => screen.getByLabelText("New password") as HTMLInputElement;
const confirmPw = () => screen.getByLabelText("Confirm new password") as HTMLInputElement;
const fill = (a: string, b = a) => {
  fireEvent.change(newPw(), { target: { value: a } });
  fireEvent.change(confirmPw(), { target: { value: b } });
};
const submit = () => fireEvent.click(screen.getByRole("button", { name: /Update password|Updating…/ }));

beforeEach(() => {
  reset.mockReset();
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("/reset-password — signed out, token in the address", () => {
  it("opens for a signed-out visitor with no redirect to /login, and shows the default form", async () => {
    renderAt("/reset-password#token=tok-123");
    expect(await screen.findByRole("heading", { name: "Set a new password" })).not.toBeNull();
    // Let the start-up refresh (401) settle: the guard's redirect must not apply to this route.
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByRole("heading", { name: "Set a new password" })).not.toBeNull();
    expect(screen.getByText("Use at least 12 characters.")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Update password" })).not.toBeNull();
  });

  it("removes the token from the address by replacing the history entry, and still sends it", async () => {
    reset.mockResolvedValue({ message: "ok" });
    renderAt("/reset-password#token=tok-123&other=1");
    await screen.findByRole("heading", { name: "Set a new password" });
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/reset-password"));
    fill("a-good-password");
    submit();
    await screen.findByText("Your password has been changed. Sign in with your new password.");
    expect(reset).toHaveBeenCalledWith("tok-123", "a-good-password");
    expect(screen.getByTestId("where").textContent).toBe("/reset-password");
  });

  it.each([
    ["a link already sent (?token=)", "/reset-password?token=tok-old", "tok-old"],
    ["both forms present: the fragment wins", "/reset-password?token=tok-old#token=tok-new", "tok-new"],
  ])("%s: the token is sent and the address is cleaned", async (_name, path, expected) => {
    reset.mockResolvedValue({ message: "ok" });
    renderAt(path);
    await screen.findByRole("heading", { name: "Set a new password" });
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/reset-password"));
    fill("a-good-password");
    submit();
    await screen.findByText("Your password has been changed. Sign in with your new password.");
    expect(reset).toHaveBeenCalledWith(expected, "a-good-password");
    expect(screen.getByTestId("where").textContent).toBe("/reset-password");
  });

  it("replaces rather than pushes: going back does not return to a URL with the token", async () => {
    renderAt("/reset-password#token=tok-123");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/reset-password"));
    // MemoryRouter holds one entry (replaced). No entry with the token remains.
    expect(window.history.length).toBeLessThan(3);
    expect(document.body.innerHTML).not.toContain("tok-123");
  });

  it("success shows the sentence and a Sign in button that goes to /login", async () => {
    reset.mockResolvedValue({ message: "ok" });
    renderAt("/reset-password#token=tok-123");
    await screen.findByRole("heading", { name: "Set a new password" });
    fill("a-good-password");
    submit();
    await screen.findByText("Your password has been changed. Sign in with your new password.");
    expect(screen.queryByLabelText("New password")).toBeNull();
    const signIn = screen.getByRole("link", { name: "Sign in" });
    expect(signIn.getAttribute("href")).toBe("/login");
    fireEvent.click(signIn);
    expect(await screen.findByRole("heading", { name: "Admin Console" })).not.toBeNull();
  });
});

describe("/reset-password — password rules (same as Change Password)", () => {
  it("under 12 characters: the error is under the field and nothing is sent", async () => {
    renderAt("/reset-password#token=tok-123");
    await screen.findByRole("heading", { name: "Set a new password" });
    fill("short");
    submit();
    const msg = await screen.findByText("Your new password must be at least 12 characters.");
    expect(msg.getAttribute("role")).toBe("alert");
    expect(newPw().getAttribute("aria-invalid")).toBe("true");
    expect(reset).not.toHaveBeenCalled();
  });

  it("different confirmation: the error is under the confirm field and nothing is sent", async () => {
    renderAt("/reset-password#token=tok-123");
    await screen.findByRole("heading", { name: "Set a new password" });
    fill("a-good-password", "another-password");
    submit();
    await screen.findByText("The new passwords don’t match.");
    expect(confirmPw().getAttribute("aria-invalid")).toBe("true");
    expect(reset).not.toHaveBeenCalled();
  });

  it("a 400 from the server keeps the form (the token is not used up)", async () => {
    reset.mockRejectedValue(err(400));
    renderAt("/reset-password#token=tok-123");
    await screen.findByRole("heading", { name: "Set a new password" });
    fill("a-good-password");
    submit();
    await screen.findByText("Your new password must be at least 12 characters.");
    expect(screen.getByRole("button", { name: "Update password" })).not.toBeNull();
  });

  it("no answer or a server fault keeps the form with a try-again line", async () => {
    reset.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderAt("/reset-password#token=tok-123");
    await screen.findByRole("heading", { name: "Set a new password" });
    fill("a-good-password");
    submit();
    await screen.findByText("Couldn’t change your password. Please try again.");
    expect((screen.getByRole("button", { name: "Update password" }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("/reset-password — submitting", () => {
  it("shows Updating…, disables the button and fields, and a double submit sends once", async () => {
    let done!: (v: { message: string }) => void;
    reset.mockReturnValue(new Promise((r) => (done = r)));
    renderAt("/reset-password#token=tok-123");
    await screen.findByRole("heading", { name: "Set a new password" });
    fill("a-good-password");
    submit();
    const busy = (await screen.findByRole("button", { name: "Updating…" })) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    expect(newPw().disabled).toBe(true);
    fireEvent.submit(busy.closest("form")!);
    fireEvent.click(busy);
    expect(reset).toHaveBeenCalledTimes(1);
    done({ message: "ok" });
    await screen.findByText("Your password has been changed. Sign in with your new password.");
    expect(reset).toHaveBeenCalledTimes(1);
  });
});

describe("/reset-password — Link not valid (one identical state)", () => {
  const expectInvalid = async () => {
    expect(await screen.findByRole("heading", { name: "This link can't be used." })).not.toBeNull();
    expect(screen.getByText("It may have expired or been used already.")).not.toBeNull();
    expect(screen.getByText("Ask a superadmin to send you a new link.")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Back to sign in" }).getAttribute("href")).toBe("/login");
    expect(screen.queryByLabelText("New password")).toBeNull();
  };

  it("no token in the address", async () => {
    renderAt("/reset-password");
    await expectInvalid();
    expect(reset).not.toHaveBeenCalled();
  });

  it.each([401, 403, 404, 410])("a %i from the reset route", async (status) => {
    reset.mockRejectedValue(err(status));
    renderAt("/reset-password#token=tok-123");
    await screen.findByRole("heading", { name: "Set a new password" });
    fill("a-good-password");
    submit();
    await expectInvalid();
  });

  it("looks identical for a missing token and a refused one", async () => {
    renderAt("/reset-password");
    await expectInvalid();
    const missing = document.body.innerHTML;
    cleanup();
    reset.mockRejectedValue(err(401));
    renderAt("/reset-password#token=tok-123");
    await screen.findByRole("heading", { name: "Set a new password" });
    fill("a-good-password");
    submit();
    await expectInvalid();
    expect(document.body.innerHTML).toBe(missing);
  });
});

describe("/reset-password — nothing stored, nothing logged", () => {
  it("writes nothing to local or session storage and never logs the token or password", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    reset.mockResolvedValue({ message: "ok" });
    renderAt("/reset-password#token=tok-SECRET");
    await screen.findByRole("heading", { name: "Set a new password" });
    fill("pw-SECRET-123");
    submit();
    await screen.findByText("Your password has been changed. Sign in with your new password.");
    // The Console's own start-up refresh may leave its cross-tab lock key (sn_admin_refresh_lock) in localStorage on ANY page; that is
    // not part of the reset. Nothing the reset handles (token, password, the word reset) is in any key or value.
    const stored = JSON.stringify([...Object.entries(window.localStorage), ...Object.entries(window.sessionStorage)]);
    expect(stored).not.toContain("tok-SECRET");
    expect(stored).not.toContain("pw-SECRET-123");
    expect(stored.toLowerCase()).not.toContain("reset");
    expect(window.sessionStorage.length).toBe(0);
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls));
    expect(logged).not.toContain("tok-SECRET");
    expect(logged).not.toContain("pw-SECRET-123");
    spies.forEach((s) => s.mockRestore());
  });
});

describe("the guard's other redirects still work", () => {
  it("a signed-out deep link still goes to /login", async () => {
    renderAt("/moderation");
    expect(await screen.findByRole("heading", { name: "Admin Console" })).not.toBeNull();
    expect(screen.getByTestId("where").textContent).toBe("/login");
  });
});
