// Plain DOM assertions, mocks src/api/search.ts + src/api/messaging.ts,
// session seeded into the in-memory session store. GET /search?scope=users and
// POST /conversations are real merged endpoints -- exercising them live
// is services/api's e2e layer's job.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import NewConversationPage from "./NewConversationPage";
import { MessagingApiError } from "../../api/messaging";
import { SearchApiError, type SearchUserResult } from "../../api/search";

vi.mock("../../api/messaging", async () => {
  const actual = await vi.importActual<typeof import("../../api/messaging")>("../../api/messaging");
  return { ...actual, startConversation: vi.fn() };
});

vi.mock("../../api/search", async () => {
  const actual = await vi.importActual<typeof import("../../api/search")>("../../api/search");
  return { ...actual, searchUsers: vi.fn() };
});

import { startConversation } from "../../api/messaging";
import { searchUsers } from "../../api/search";
import { seedSession, clearSession } from "../../test/session";

function base64UrlEncode(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fakeAccessToken(sub = "user-1"): string {
  return `${base64UrlEncode({ alg: "none" })}.${base64UrlEncode({ sub, role: "fan" })}.sig`;
}

function person(overrides: Partial<SearchUserResult> = {}): SearchUserResult {
  return { id: "user-2", publicName: "Ada Obi", ...overrides };
}

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(startConversation).mockReset();
  vi.mocked(searchUsers).mockReset();
});

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/messages/new"]}>
      <Routes>
        <Route path="/messages/new" element={<NewConversationPage />} />
        <Route path="/messages/:conversationId" element={<div data-testid="thread">thread</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("NewConversationPage", () => {
  it("shows a log-in prompt and never calls GET /search with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to message people/i)).not.toBeNull();
    expect(searchUsers).not.toHaveBeenCalled();
  });

  it("shows a search prompt and calls nothing before a query is typed", () => {
    seedSession(fakeAccessToken());
    renderPage();

    expect(screen.getByText(/search for someone to message/i)).not.toBeNull();
    expect(searchUsers).not.toHaveBeenCalled();
  });

  it("does not call GET /search for a query under 2 trimmed characters", async () => {
    seedSession(fakeAccessToken());
    renderPage();

    fireEvent.change(screen.getByLabelText(/search people/i), { target: { value: " a " } });

    await new Promise((r) => setTimeout(r, 350));
    expect(searchUsers).not.toHaveBeenCalled();
  });

  it("debounces (300ms) then calls the real GET /search?scope=users and renders the results", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchUsers).mockResolvedValueOnce({ items: [person()], nextCursor: null });

    renderPage();
    fireEvent.change(screen.getByLabelText(/search people/i), { target: { value: "ada" } });

    await waitFor(() => expect(searchUsers).toHaveBeenCalledWith("ada"));
    expect(await screen.findByText("Ada Obi")).not.toBeNull();
  });

  it("leaves the signed-in person out of their own results", async () => {
    seedSession(fakeAccessToken("user-1"));
    vi.mocked(searchUsers).mockResolvedValueOnce({
      items: [person({ id: "user-1", publicName: "Me Myself" }), person()],
      nextCursor: null,
    });

    renderPage();
    fireEvent.change(screen.getByLabelText(/search people/i), { target: { value: "ad" } });

    expect(await screen.findByText("Ada Obi")).not.toBeNull();
    expect(screen.queryByText("Me Myself")).toBeNull();
  });

  it("shows a 'no one matches' message when the search returns nothing", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchUsers).mockResolvedValueOnce({ items: [], nextCursor: null });

    renderPage();
    fireEvent.change(screen.getByLabelText(/search people/i), { target: { value: "zzzzz" } });

    expect(await screen.findByText(/no one matches/i)).not.toBeNull();
  });

  it("fetches the next page with the returned cursor when Load more is clicked", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchUsers).mockResolvedValueOnce({ items: [person()], nextCursor: "cursor-1" });
    vi.mocked(searchUsers).mockResolvedValueOnce({ items: [person({ id: "user-3", publicName: "Bola Ade" })], nextCursor: null });

    renderPage();
    fireEvent.change(screen.getByLabelText(/search people/i), { target: { value: "ada" } });
    await screen.findByText("Ada Obi");

    fireEvent.click(screen.getByRole("button", { name: /load more/i }));

    await waitFor(() => expect(searchUsers).toHaveBeenCalledWith("ada", "cursor-1"));
    expect(await screen.findByText("Bola Ade")).not.toBeNull();
  });

  it("starts a conversation via the real POST /conversations and navigates to the thread", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchUsers).mockResolvedValueOnce({ items: [person()], nextCursor: null });
    vi.mocked(startConversation).mockResolvedValueOnce({
      created: true,
      conversation: {
        id: "convo-1",
        otherParticipant: { id: "user-2", publicName: "Ada Obi" },
        lastMessageAt: "2026-09-13T00:00:00.000Z",
        createdAt: "2026-09-13T00:00:00.000Z",
        lastMessage: null,
        unreadCount: 0,
      },
    });

    renderPage();
    fireEvent.change(screen.getByLabelText(/search people/i), { target: { value: "ada" } });
    await screen.findByText("Ada Obi");

    fireEvent.click(screen.getByRole("button", { name: "Message" }));

    await waitFor(() => expect(startConversation).toHaveBeenCalledWith(expect.any(String), "user-2"));
    expect(await screen.findByTestId("thread")).not.toBeNull();
  });

  it.each([
    ["the server's line", new MessagingApiError("We couldn't start a message with this person.", { status: 404 })],
    ["an odd 404 message", new MessagingApiError("User not found", { status: 404 })],
    ["no message", new MessagingApiError("", { status: 400 })],
    ["an unexpected error", new Error("boom")],
  ])("shows the one neutral line when the person cannot be messaged (%s)", async (_name, failure) => {
    seedSession(fakeAccessToken());
    vi.mocked(searchUsers).mockResolvedValueOnce({ items: [person()], nextCursor: null });
    vi.mocked(startConversation).mockRejectedValueOnce(failure);

    renderPage();
    fireEvent.change(screen.getByLabelText(/search people/i), { target: { value: "ada" } });
    await screen.findByText("Ada Obi");

    fireEvent.click(screen.getByRole("button", { name: "Message" }));

    expect(await screen.findByText("We couldn't start a message with this person.")).not.toBeNull();
    expect(screen.queryByText("User not found")).toBeNull();
  });

  it("keeps the server's own message for a refusal about your own account or a rate limit", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchUsers).mockResolvedValueOnce({ items: [person()], nextCursor: null });
    vi.mocked(startConversation).mockRejectedValueOnce(new MessagingApiError("Please try again later.", { status: 429 }));

    renderPage();
    fireEvent.change(screen.getByLabelText(/search people/i), { target: { value: "ada" } });
    await screen.findByText("Ada Obi");

    fireEvent.click(screen.getByRole("button", { name: "Message" }));

    expect(await screen.findByText("Please try again later.")).not.toBeNull();
  });

  it("shows the server's own search error message rather than a generic failure", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchUsers).mockRejectedValueOnce(new SearchApiError("q must be at least 2 characters", { status: 400 }));

    renderPage();
    fireEvent.change(screen.getByLabelText(/search people/i), { target: { value: "ok" } });

    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(screen.getByRole("alert").textContent).toMatch(/q must be at least 2 characters/i);
  });
});

describe("NewConversationPage search error: Try again (Decision Log #721)", () => {
  it("repeats the same search, keeps the error while it runs, and shows the results when it succeeds", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchUsers).mockRejectedValueOnce(new Error("boom"));
    let release: (v: { items: SearchUserResult[]; nextCursor: string | null }) => void = () => {};
    vi.mocked(searchUsers).mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    renderPage();
    fireEvent.change(screen.getByLabelText(/search people/i), { target: { value: "ada" } });
    expect((await screen.findByRole("alert")).textContent).toMatch(/Couldn.t search right now/);
    expect(searchUsers).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(searchUsers).toHaveBeenCalledTimes(2));
    expect(searchUsers).toHaveBeenLastCalledWith("ada");
    expect(screen.getByRole("alert").textContent).toMatch(/Couldn.t search right now/);
    expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(true);

    release({ items: [person()], nextCursor: null });
    expect(await screen.findByText("Ada Obi")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.queryByText(/Couldn.t search right now/)).toBeNull();
  });

  it("keeps the error and the button when the second try fails too", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchUsers).mockRejectedValue(new Error("boom"));
    renderPage();
    fireEvent.change(screen.getByLabelText(/search people/i), { target: { value: "ada" } });
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(searchUsers).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(false),
    );
    expect(screen.getByRole("alert").textContent).toMatch(/Couldn.t search right now/);
  });
});
