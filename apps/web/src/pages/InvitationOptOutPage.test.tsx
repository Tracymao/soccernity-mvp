import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import InvitationOptOutPage from "./InvitationOptOutPage";

function mount(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <InvitationOptOutPage />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("InvitationOptOutPage", () => {
  it("asks first, and only the button opts out", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ valid: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ optedOut: true }), { status: 200 }));
    mount("/invitations/opt-out#token=abc");
    const button = await screen.findByRole("button", { name: "Stop invitations" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/auth\/invitations\/opt-out$/);
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get("X-Invitation-Token")).toBe("abc");
    fireEvent.click(button);
    expect(await screen.findByText("You won't get invitations from Soccernity")).toBeTruthy();
    expect(fetchMock.mock.calls[1][1]?.method).toBe("POST");
    expect(fetchMock.mock.calls[1][1]?.body).toBe(JSON.stringify({ token: "abc" }));
  });

  it.each([
    ["the link as it is sent now", "/invitations/opt-out#token=code-new", "code-new"],
    ["a link already sent", "/invitations/opt-out?token=code-old", "code-old"],
  ])("%s works, and the code leaves the address bar", async (_name, url, code) => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    window.history.replaceState(null, "", url);
    mount(url);
    expect(window.location.pathname).toBe("/invitations/opt-out");
    expect(window.location.href).not.toContain(code);
    fireEvent.click(await screen.findByRole("button", { name: "Stop invitations" }));
    expect(await screen.findByText("You won't get invitations from Soccernity")).toBeTruthy();
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get("X-Invitation-Token")).toBe(code);
    expect(fetchMock.mock.calls[1][1]?.body).toBe(JSON.stringify({ token: code }));
    window.history.replaceState(null, "", "/");
  });

  it("shows one plain message for a link that is not valid", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 404 }));
    mount("/invitations/opt-out?token=bad");
    expect(await screen.findByText("This link is not valid")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says so when there is no token, without calling the server", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    mount("/invitations/opt-out");
    await waitFor(() => expect(screen.getByText("This link is not valid")).toBeTruthy());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("offers a retry when saving fails", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 500 }));
    mount("/invitations/opt-out?token=abc");
    fireEvent.click(await screen.findByRole("button", { name: "Stop invitations" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Stop invitations" })).toBeTruthy();
  });
});
