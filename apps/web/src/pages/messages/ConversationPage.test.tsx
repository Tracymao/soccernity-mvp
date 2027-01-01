// Plain DOM assertions, mocks src/api/messaging.ts, session seeded into
// the in-memory session store. GET/POST /conversations/:id/messages and
// PATCH /conversations/:id/read are real merged endpoints
// (sprint-3/messaging-direct-messaging + sprint-3/banter-messaging-to-
// code's markConversationRead fix) -- exercising them live is services/
// api's e2e layer's job.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import ConversationPage from "./ConversationPage";
import { MessagingApiError, type Message } from "../../api/messaging";

vi.mock("../../api/messaging", async () => {
  const actual = await vi.importActual<typeof import("../../api/messaging")>("../../api/messaging");
  return {
    ...actual,
    getMessages: vi.fn(),
    sendMessage: vi.fn(),
    markConversationRead: vi.fn(),
    listConversations: vi.fn(),
  };
});

import { getMessages, sendMessage, markConversationRead, listConversations } from "../../api/messaging";
import { seedSession, clearSession } from "../../test/session";

function base64UrlEncode(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fakeAccessToken(sub = "user-1"): string {
  return `${base64UrlEncode({ alg: "none" })}.${base64UrlEncode({ sub, role: "fan" })}.sig`;
}

function message(overrides: Partial<Message> = {}): Message {
  return {
    id: "m-1",
    conversationId: "convo-1",
    senderId: "user-2",
    contentText: "Hey!",
    sentAt: "2026-09-13T10:00:00.000Z",
    readAt: null,
    ...overrides,
  };
}

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getMessages).mockReset();
  vi.mocked(sendMessage).mockReset();
  vi.mocked(listConversations).mockReset().mockResolvedValue({ items: [], nextCursor: null });
  vi.mocked(markConversationRead).mockReset().mockResolvedValue({ conversationId: "convo-1", markedRead: 0 });
});

function renderPage(state?: { otherParticipant: { id: string; publicName: string | null } }) {
  render(
    <MemoryRouter initialEntries={[{ pathname: "/messages/convo-1", state }]}>
      <Routes>
        <Route path="/messages/:conversationId" element={<ConversationPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ConversationPage", () => {
  it("shows a log-in prompt and never calls GET /conversations/:id/messages with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to view this conversation/i)).not.toBeNull();
    expect(getMessages).not.toHaveBeenCalled();
  });

  it("renders the header name from router state, and messages oldest-first even though the API returns newest-first", async () => {
    seedSession(fakeAccessToken());
    // GET /conversations/:id/messages returns newest-first (sentAt desc).
    vi.mocked(getMessages).mockResolvedValueOnce({
      items: [
        message({ id: "m-2", contentText: "Second", sentAt: "2026-09-13T10:05:00.000Z" }),
        message({ id: "m-1", contentText: "First", sentAt: "2026-09-13T10:00:00.000Z" }),
      ],
      nextCursor: null,
    });

    renderPage({ otherParticipant: { id: "user-2", publicName: "Ada Obi" } });

    expect(await screen.findByRole("heading", { name: "Ada Obi" })).not.toBeNull();
    const bubbles = await screen.findAllByText(/first|second/i);
    expect(bubbles[0].textContent).toBe("First");
    expect(bubbles[1].textContent).toBe("Second");
  });

  it("falls back to a generic 'Conversation' header with no router state (a direct visit)", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getMessages).mockResolvedValueOnce({ items: [], nextCursor: null });

    renderPage();

    expect(await screen.findByRole("heading", { name: "Conversation" })).not.toBeNull();
  });

  it("looks the other person up in the conversation list on a direct visit, past the first page", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getMessages).mockResolvedValueOnce({ items: [], nextCursor: null });
    const row = (id: string, publicName: string) => ({ id, otherParticipant: { id: `u-${id}`, publicName } }) as never;
    vi.mocked(listConversations)
      .mockResolvedValueOnce({ items: [row("other", "Someone Else")], nextCursor: "c2" })
      .mockResolvedValueOnce({ items: [row("convo-1", "Ada Obi")], nextCursor: null });

    renderPage();

    expect(await screen.findByRole("heading", { name: "Ada Obi" })).not.toBeNull();
    expect(listConversations).toHaveBeenLastCalledWith(expect.any(String), "c2");
  });

  it("renders an honest 'Conversation not found' state on a 404", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getMessages).mockRejectedValueOnce(new MessagingApiError("not found", { status: 404 }));

    renderPage();

    expect(await screen.findByText(/conversation not found/i)).not.toBeNull();
  });

  it("marks the conversation read exactly once after the thread loads (closing the collapsed-notification gap)", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getMessages).mockResolvedValueOnce({ items: [message()], nextCursor: null });

    renderPage({ otherParticipant: { id: "user-2", publicName: "Ada Obi" } });
    await screen.findByText("Hey!");

    await waitFor(() => expect(markConversationRead).toHaveBeenCalledWith(expect.any(String), "convo-1"));
    expect(markConversationRead).toHaveBeenCalledTimes(1);
  });

  it("sends a message via the real POST endpoint and appends it to the thread", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getMessages).mockResolvedValueOnce({ items: [], nextCursor: null });
    vi.mocked(sendMessage).mockResolvedValueOnce(
      message({ id: "m-3", senderId: "user-1", contentText: "On my way" }),
    );

    renderPage({ otherParticipant: { id: "user-2", publicName: "Ada Obi" } });
    await screen.findByRole("heading", { name: "Ada Obi" });

    fireEvent.change(screen.getByLabelText("Write a message"), { target: { value: "On my way" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() =>
      expect(sendMessage).toHaveBeenCalledWith(expect.any(String), "convo-1", { contentText: "On my way" }),
    );
    expect(await screen.findByText("On my way")).not.toBeNull();
  });

  it("surfaces a guardian-consent 403 with a link to /guardian-consent, not a generic failure", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getMessages).mockResolvedValueOnce({ items: [], nextCursor: null });
    vi.mocked(sendMessage).mockRejectedValueOnce(
      new MessagingApiError("Your account is awaiting guardian consent", { status: 403, code: "guardian_consent_pending" }),
    );

    renderPage({ otherParticipant: { id: "user-2", publicName: "Ada Obi" } });
    await screen.findByRole("heading", { name: "Ada Obi" });

    fireEvent.change(screen.getByLabelText("Write a message"), { target: { value: "Hi" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText(/guardian consent, so you can/i)).not.toBeNull();
    expect(screen.getByRole("link", { name: "Check your consent status" }).getAttribute("href")).toBe("/guardian-consent");
  });

  it("loads earlier messages and prepends them, keeping ascending order", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getMessages)
      .mockResolvedValueOnce({
        items: [message({ id: "m-2", contentText: "Recent", sentAt: "2026-09-13T10:05:00.000Z" })],
        nextCursor: "older-cursor",
      })
      .mockResolvedValueOnce({
        items: [message({ id: "m-1", contentText: "Older", sentAt: "2026-09-13T09:00:00.000Z" })],
        nextCursor: null,
      });

    renderPage({ otherParticipant: { id: "user-2", publicName: "Ada Obi" } });
    await screen.findByText("Recent");

    fireEvent.click(screen.getByRole("button", { name: "Load earlier messages" }));

    await waitFor(() => expect(getMessages).toHaveBeenCalledWith(expect.any(String), "convo-1", "older-cursor"));
    const bubbles = await screen.findAllByText(/older|recent/i);
    expect(bubbles[0].textContent).toBe("Older");
    expect(bubbles[1].textContent).toBe("Recent");
  });
});

describe("ConversationPage load error: Try again (Decision Log #721)", () => {
  it("repeats GET /conversations/:id/messages, keeps the error while it runs, and shows the thread when it succeeds", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getMessages).mockRejectedValueOnce(new Error("boom"));
    let release: (v: { items: Message[]; nextCursor: string | null }) => void = () => {};
    vi.mocked(getMessages).mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    renderPage({ otherParticipant: { id: "user-2", publicName: "Ada Obi" } });
    expect((await screen.findByRole("alert")).textContent).toMatch(/Couldn.t load this conversation/);
    expect(getMessages).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(getMessages).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("alert").textContent).toMatch(/Couldn.t load this conversation/);
    expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(true);

    release({ items: [message({ contentText: "Back again" })], nextCursor: null });
    expect(await screen.findByText("Back again")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.queryByText(/Couldn.t load this conversation/)).toBeNull();
  });

  it("keeps the error and the button when the second try fails too", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(getMessages).mockRejectedValue(new Error("boom"));
    renderPage({ otherParticipant: { id: "user-2", publicName: "Ada Obi" } });
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(getMessages).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Try again" }) as HTMLButtonElement).disabled).toBe(false),
    );
    expect(screen.getByRole("alert").textContent).toMatch(/Couldn.t load this conversation/);
  });
});
