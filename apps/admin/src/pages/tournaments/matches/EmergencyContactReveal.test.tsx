// The emergency-contact reveal: who sees the control, what it sends, and that the contact lives ONLY in component state: never in the
// URL, router state, the title, storage or an error message, and cleared on Hide, on timeout, on a route change and on unmount.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, Link, RouterProvider } from "react-router";
import EmergencyContactReveal, { REVEAL_SECONDS } from "./EmergencyContactReveal";
import { revealEmergencyContact } from "../../../api/tournamentMatches";
import { AdminApiError } from "../../../api/adminClient";
import { useAdminAuth } from "../../../auth/AdminAuthContext";

vi.mock("../../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../../api/tournamentMatches", async (original) => ({ ...(await original<typeof import("../../../api/tournamentMatches")>()), revealEmergencyContact: vi.fn() }));

const PHONE = "+44 7700 900123";
const NAME = "Pat Morgan";
const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const answer = { player: "Skipper_9", emergencyContact: { name: NAME, relationship: "Aunt", phone: PHONE } };

function mount(initial = "/tournaments/t1/matches/m1") {
  const router = createMemoryRouter(
    [
      { path: "/tournaments/:id/matches/:matchId", element: <div><EmergencyContactReveal tournamentId="t1" matchId="m1" playerId="p1" playerLabel="Skipper_9" /><Link to="/tournaments/t1/matches">Other tab</Link></div> },
      { path: "/tournaments/:id/matches", element: <div>MATCH LIST</div> },
    ],
    { initialEntries: [initial] },
  );
  const view = render(<RouterProvider router={router} />);
  return { router, view };
}
async function reveal() {
  fireEvent.click(screen.getByRole("button", { name: "Show emergency contact for Skipper_9" }));
  fireEvent.change(await screen.findByLabelText("Reason"), { target: { value: "Collapsed after a tackle" } });
  fireEvent.click(screen.getByRole("button", { name: "Show contact" }));
  await screen.findByTestId("emergency-contact");
}
const pageText = () => document.body.textContent ?? "";

beforeEach(() => {
  as("tournament_coordinator");
  vi.mocked(revealEmergencyContact).mockResolvedValue(answer);
  vi.spyOn(Storage.prototype, "setItem");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe("who sees the control", () => {
  it.each(["tournament_coordinator", "admin", "superadmin"])("a %s sees it", (role) => {
    as(role);
    mount();
    expect(screen.getByRole("button", { name: "Show emergency contact for Skipper_9" })).not.toBeNull();
  });
  it.each(["editor", "moderator"])("a %s does not", (role) => {
    as(role);
    mount();
    expect(screen.queryByRole("button", { name: /emergency contact/i })).toBeNull();
  });
});

describe("asking", () => {
  it("needs a reason of 5 to 300 characters and sends the player id, the match and the reason", async () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Show emergency contact for Skipper_9" }));
    const submit = screen.getByRole("button", { name: "Show contact" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "abcd" } });
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "abcde" } });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    await waitFor(() => expect(revealEmergencyContact).toHaveBeenCalledWith("t1", "m1", "p1", "abcde"));
  });

  it("shows the contact, then Hide removes it from the page", async () => {
    mount();
    await reveal();
    expect(pageText()).toContain(PHONE);
    expect(pageText()).toContain(NAME);
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(pageText()).not.toContain(PHONE);
    expect(pageText()).not.toContain(NAME);
    expect(screen.getByRole("button", { name: "Show emergency contact for Skipper_9" })).not.toBeNull();
  });

  it("shows the API's refusal and no contact; the reason box is kept", async () => {
    vi.mocked(revealEmergencyContact).mockRejectedValue(new AdminApiError(409, "This match is not on a day you can ask."));
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Show emergency contact for Skipper_9" }));
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Collapsed after a tackle" } });
    fireEvent.click(screen.getByRole("button", { name: "Show contact" }));
    expect(await screen.findByText("This match is not on a day you can ask.")).not.toBeNull();
    expect(screen.queryByTestId("emergency-contact")).toBeNull();
    expect((screen.getByLabelText("Reason") as HTMLTextAreaElement).value).toBe("Collapsed after a tackle");
  });
});

describe("where the contact lives", () => {
  it("never reaches the URL, the history state, the title or storage", async () => {
    const { router } = mount();
    await reveal();
    expect(router.state.location.pathname + router.state.location.search + router.state.location.hash).not.toContain("7700");
    expect(JSON.stringify(router.state.location.state ?? null)).not.toContain(PHONE);
    expect(JSON.stringify(window.history.state ?? null)).not.toContain(PHONE);
    expect(window.location.href).not.toContain(PHONE);
    expect(document.title).not.toContain(PHONE);
    expect(document.title).not.toContain(NAME);
    expect(Storage.prototype.setItem).not.toHaveBeenCalled();
    expect(JSON.stringify({ ...localStorage })).not.toContain(PHONE);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(PHONE);
  });

  it("is never written to the console", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    mount();
    await reveal();
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain(PHONE);
  });

  it("is cleared after the timeout", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mount();
    await reveal();
    expect(screen.getByText(new RegExp(`hidden again in ${REVEAL_SECONDS} seconds`))).not.toBeNull();
    await act(async () => { vi.advanceTimersByTime((REVEAL_SECONDS - 1) * 1000); });
    expect(pageText()).toContain(PHONE);
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(pageText()).not.toContain(PHONE);
    expect(screen.getByRole("button", { name: "Show emergency contact for Skipper_9" })).not.toBeNull();
  });

  it("is cleared when the route changes", async () => {
    const { router } = mount();
    await reveal();
    await act(async () => { await router.navigate("/tournaments/t1/matches"); });
    expect(pageText()).not.toContain(PHONE);
    await act(async () => { await router.navigate(-1); });
    // Back on the match page the contact is not there: the component is new and asks again.
    expect(pageText()).not.toContain(PHONE);
    expect(screen.queryByTestId("emergency-contact")).toBeNull();
  });

  it("is cleared when the component unmounts, and an answer that arrives after unmount is dropped", async () => {
    mount();
    await reveal();
    cleanup();
    expect(pageText()).not.toContain(PHONE);
    let release: (v: typeof answer) => void = () => {};
    vi.mocked(revealEmergencyContact).mockReturnValue(new Promise((r) => { release = r; }));
    const { view } = mount();
    fireEvent.click(screen.getByRole("button", { name: "Show emergency contact for Skipper_9" }));
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Collapsed after a tackle" } });
    fireEvent.click(screen.getByRole("button", { name: "Show contact" }));
    view.unmount();
    await act(async () => { release(answer); });
    expect(pageText()).not.toContain(PHONE);
  });
});
