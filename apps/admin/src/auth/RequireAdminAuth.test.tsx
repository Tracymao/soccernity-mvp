import { describe, it, expect, vi, afterEach, type Mock } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import RequireAdminAuth from "./RequireAdminAuth";

vi.mock("./AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
import { useAdminAuth } from "./AdminAuthContext";

function LoginProbe() {
  const state = useLocation().state as { from?: string } | null;
  return <div>LOGIN PAGE from={state?.from ?? "none"}</div>;
}

function renderGuard(status: "loading" | "authenticated" | "unauthenticated", signedOutDeliberately?: boolean) {
  (useAdminAuth as unknown as Mock).mockReturnValue({ status, admin: null, login: vi.fn(), logout: vi.fn(), signedOutDeliberately });
  return render(
    <MemoryRouter initialEntries={["/secret"]}>
      <Routes>
        <Route element={<RequireAdminAuth />}>
          <Route path="/secret" element={<div>SECRET AREA</div>} />
        </Route>
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("RequireAdminAuth", () => {
  afterEach(cleanup);

  it("shows a splash while the session is loading", () => {
    renderGuard("loading");
    expect(screen.getByText(/loading the admin console/i)).not.toBeNull();
    expect(screen.queryByText("SECRET AREA")).toBeNull();
  });

  it("redirects to /login when unauthenticated", () => {
    renderGuard("unauthenticated");
    expect(screen.getByText(/LOGIN PAGE/)).not.toBeNull();
    expect(screen.queryByText("SECRET AREA")).toBeNull();
  });

  it("remembers the page when the session simply expired", () => {
    renderGuard("unauthenticated", false);
    expect(screen.getByText("LOGIN PAGE from=/secret")).not.toBeNull();
  });

  it("leaves no return path after a deliberate sign-out, so the next person does not land on this page", () => {
    renderGuard("unauthenticated", true);
    expect(screen.getByText("LOGIN PAGE from=none")).not.toBeNull();
  });

  it("renders the protected outlet when authenticated", () => {
    renderGuard("authenticated");
    expect(screen.getByText("SECRET AREA")).not.toBeNull();
  });
});
