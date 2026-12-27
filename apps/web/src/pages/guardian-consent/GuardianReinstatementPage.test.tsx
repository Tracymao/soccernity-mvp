// CH-H34: the reinstatement page's states, and the consent screen in reinstatement mode.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import GuardianReinstatementPage from "./GuardianReinstatementPage";
import { AuthApiError } from "../../api/auth";

vi.mock("../../api/auth", async () => {
  const actual = await vi.importActual<typeof import("../../api/auth")>("../../api/auth");
  return {
    ...actual,
    requestGuardianReinstatement: vi.fn(),
    checkGuardianReinstatement: vi.fn(),
    getGuardianRequestSummary: vi.fn(),
    confirmGuardianConsent: vi.fn(),
    declineGuardianConsent: vi.fn(),
  };
});
vi.mock("./CardVerificationPanel", () => ({ default: () => null }));
import {
  checkGuardianReinstatement,
  confirmGuardianConsent,
  declineGuardianConsent,
  getGuardianRequestSummary,
  requestGuardianReinstatement,
} from "../../api/auth";

beforeEach(() => {
  vi.mocked(requestGuardianReinstatement).mockReset().mockResolvedValue({ message: "ok" });
  vi.mocked(checkGuardianReinstatement).mockReset().mockResolvedValue({ state: "ready" });
  vi.mocked(getGuardianRequestSummary).mockReset().mockRejectedValue(new Error("none"));
  vi.mocked(confirmGuardianConsent).mockReset().mockResolvedValue({ message: "ok" });
  vi.mocked(declineGuardianConsent).mockReset().mockResolvedValue({ message: "ok" });
});
afterEach(cleanup);

function renderPage(entry = "/guardian-consent/reinstate") {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <GuardianReinstatementPage />
    </MemoryRouter>,
  );
}
const linked = "/guardian-consent/reinstate?token=tok-1";

function send(value: string) {
  fireEvent.change(screen.getByLabelText("Email address of the Soccernity account"), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Send reinstatement link" }));
}

describe("GuardianReinstatementPage", () => {
  it("requests a link and shows the one fixed answer", async () => {
    renderPage();
    send("kid@example.com");
    expect(await screen.findByText(/If that account can be reinstated/)).not.toBeNull();
    expect(requestGuardianReinstatement).toHaveBeenCalledWith("kid@example.com");
  });

  it("rejects a malformed address without calling the API", () => {
    renderPage();
    send("nope");
    expect(screen.getByRole("alert")).not.toBeNull();
    expect(requestGuardianReinstatement).not.toHaveBeenCalled();
  });

  it("shows the throttle message", async () => {
    vi.mocked(requestGuardianReinstatement).mockRejectedValue(new AuthApiError("x", { status: 429 }));
    renderPage();
    send("kid@example.com");
    expect((await screen.findByRole("alert")).textContent).toBe("Too many attempts");
  });

  it.each([
    ["expired", "This link can’t be used"],
    ["window_closed", "This account can’t be reinstated"],
  ] as const)("shows the %s state and no consent form", async (state, heading) => {
    vi.mocked(checkGuardianReinstatement).mockResolvedValue({ state });
    renderPage(linked);
    expect(await screen.findByRole("heading", { name: heading })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "I consent" })).toBeNull();
  });

  it("gives consent through the same consent screen, then says reinstated", async () => {
    renderPage(linked);
    expect(await screen.findByRole("heading", { name: "What we collect" })).not.toBeNull();
    expect(screen.getByTestId("reinstatement-notice")).not.toBeNull();
    expect(screen.queryByText(/You can decline up to 3 times/)).toBeNull();
    const consent = screen.getByRole("button", { name: "I consent" }) as HTMLButtonElement;
    expect(consent.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(consent);
    expect(await screen.findByTestId("reinstated")).not.toBeNull();
    expect(confirmGuardianConsent).toHaveBeenCalledWith("tok-1");
  });

  it("says the account stays closed when consent is not given", async () => {
    renderPage(linked);
    fireEvent.click(await screen.findByRole("button", { name: "I do not consent" }));
    expect(await screen.findByText(/the account stays closed/)).not.toBeNull();
    expect(declineGuardianConsent).toHaveBeenCalledWith("tok-1");
  });
});

describe('GuardianReinstatementPage: "Request a new link" on a dead link', () => {
  it("opens the request form, and sending it shows the confirmation", async () => {
    vi.mocked(checkGuardianReinstatement).mockResolvedValue({ state: "expired" });
    renderPage(linked);
    fireEvent.click(await screen.findByRole("link", { name: "Request a new link" }));
    expect(screen.getByRole("heading", { name: "Reinstate an account" })).not.toBeNull();
    send("kid@example.com");
    expect(await screen.findByRole("heading", { name: "Check the guardian’s inbox" })).not.toBeNull();
    expect(requestGuardianReinstatement).toHaveBeenCalledWith("kid@example.com");
  });
});
