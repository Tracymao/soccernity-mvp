// Decision Log #711: the tray's two presentational motions that need a mounted component to check.
//   - The first rows ease in once per page load (class msg-panel__list--enter), and the class is dropped
//     again after it has played, so searching or coming back never replays it.
//   - Closing a chat keeps the window mounted for its fade-out (class chat-window--closing), then removes
//     it; with reduced motion it is removed at once.
//   - Delete chat (Decision Log #721) takes the same exit after the confirm and a successful delete call.
// The CSS side (durations, keyframes, reduced-motion rules) is in pages/messages/messagesPremium.test.ts.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import CommunityMessages from "./CommunityMessages";
import type { Conversation } from "../../../api/messaging";

vi.mock("../../../api/messaging", async () => {
  const actual = await vi.importActual<typeof import("../../../api/messaging")>("../../../api/messaging");
  return {
    ...actual,
    listConversations: vi.fn(),
    getMessages: vi.fn(),
    sendMessage: vi.fn(),
    markConversationRead: vi.fn(),
    deleteConversation: vi.fn(),
  };
});

import { listConversations, getMessages, markConversationRead, deleteConversation, MessagingApiError } from "../../../api/messaging";

const HOUR = 3_600_000;
const ME = "user-me";

function conversation(id: string, name: string): Conversation {
  const at = new Date(Date.now() - 5 * HOUR).toISOString();
  return {
    id,
    otherParticipant: { id: `u-${id}`, publicName: name },
    lastMessageAt: at,
    createdAt: at,
    lastMessage: { contentText: "Morning", senderId: ME, sentAt: at },
    unreadCount: 0,
  };
}

// The window is collapsed by default (Decision Log #886), so these tests open it from the bar first, unless
// asked to leave it collapsed.
function renderDock(options: { open?: boolean } = {}) {
  const view = render(
    <MemoryRouter>
      <CommunityMessages accessToken="token-1" currentUserId={ME} />
    </MemoryRouter>,
  );
  if (options.open !== false) fireEvent.click(screen.getByRole("button", { name: /^Messages/ }));
  return view;
}

const originalWidth = window.innerWidth;
const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1280 });
  vi.mocked(listConversations).mockResolvedValue({
    items: [conversation("c1", "Kingsley Chukwudi"), conversation("c2", "Emeka Hassan")],
    nextCursor: null,
  });
  vi.mocked(getMessages).mockResolvedValue({ items: [], nextCursor: null });
  vi.mocked(markConversationRead).mockResolvedValue({ conversationId: "c1", markedRead: 0 });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: originalWidth });
  window.matchMedia = originalMatchMedia;
});

const list = () => document.querySelector(".msg-panel__list") as HTMLElement;
const rowOf = async (name: string) => (await screen.findByText(name)).closest("button") as HTMLElement;

describe("tray row entrance", () => {
  // One test on purpose: the "played" flag lives for the page load, so the order matters.
  it("plays once on the first load, is dropped after it has played, and does not return on a remount", async () => {
    const first = renderDock();
    await screen.findByText("Kingsley Chukwudi");
    expect(list().className).toContain("msg-panel__list--enter");

    // Searching in the meantime does not matter; once the entrance has played the class is gone.
    await waitFor(() => expect(list().className).not.toContain("msg-panel__list--enter"), { timeout: 2000 });

    first.unmount();
    renderDock();
    await screen.findByText("Kingsley Chukwudi");
    expect(list().className).not.toContain("msg-panel__list--enter");
  });
});

describe("closing a chat window", () => {
  it("keeps the window mounted with the closing class, then removes it", async () => {
    renderDock();
    fireEvent.click(await rowOf("Kingsley Chukwudi"));
    const chat = await screen.findByRole("region", { name: "Chat with Kingsley Chukwudi" });

    fireEvent.click(within(chat).getByRole("button", { name: "Close chat" }));
    const leaving = screen.getByRole("region", { name: "Chat with Kingsley Chukwudi" });
    expect(leaving.className).toContain("chat-window--closing");

    await waitFor(() => expect(screen.queryByRole("region", { name: /Chat with Kingsley Chukwudi/ })).toBeNull());
  });

  it("ignores a second press of Close while the window is leaving", async () => {
    renderDock();
    fireEvent.click(await rowOf("Kingsley Chukwudi"));
    const chat = await screen.findByRole("region", { name: "Chat with Kingsley Chukwudi" });
    const close = within(chat).getByRole("button", { name: "Close chat" });
    fireEvent.click(close);
    fireEvent.click(close);
    await waitFor(() => expect(screen.queryByRole("region", { name: /Chat with Kingsley Chukwudi/ })).toBeNull());
  });

  it("removes the window at once when the person prefers reduced motion", async () => {
    window.matchMedia = ((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;

    renderDock();
    fireEvent.click(await rowOf("Kingsley Chukwudi"));
    const chat = await screen.findByRole("region", { name: "Chat with Kingsley Chukwudi" });
    fireEvent.click(within(chat).getByRole("button", { name: "Close chat" }));
    expect(screen.queryByRole("region", { name: /Chat with Kingsley Chukwudi/ })).toBeNull();
  });

  it("opening another chat while one is leaving drops the leaving one at once and keeps the rest", async () => {
    renderDock();
    fireEvent.click(await rowOf("Kingsley Chukwudi"));
    const chat = await screen.findByRole("region", { name: "Chat with Kingsley Chukwudi" });
    fireEvent.click(within(chat).getByRole("button", { name: "Close chat" }));

    fireEvent.click(await rowOf("Emeka Hassan"));
    expect(screen.queryByRole("region", { name: /Chat with Kingsley Chukwudi/ })).toBeNull();
    expect(await screen.findByRole("region", { name: "Chat with Emeka Hassan" })).toBeTruthy();
  });

  it("reopening the chat that is leaving keeps it, without the closing class, and the old timer removes nothing", async () => {
    renderDock();
    fireEvent.click(await rowOf("Kingsley Chukwudi"));
    const chat = await screen.findByRole("region", { name: "Chat with Kingsley Chukwudi" });
    fireEvent.click(within(chat).getByRole("button", { name: "Close chat" }));

    fireEvent.click(await rowOf("Kingsley Chukwudi"));
    const again = screen.getByRole("region", { name: "Chat with Kingsley Chukwudi" });
    expect(again.className).not.toContain("chat-window--closing");

    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.getByRole("region", { name: "Chat with Kingsley Chukwudi" })).toBeTruthy();
  });
});

describe("Delete chat fade (Decision Log #721)", () => {
  async function askToDelete() {
    fireEvent.click(await rowOf("Kingsley Chukwudi"));
    const chat = await screen.findByRole("region", { name: "Chat with Kingsley Chukwudi" });
    fireEvent.click(within(chat).getByRole("button", { name: "Conversation options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Delete Chat/ }));
    return within(screen.getByRole("dialog")).getByRole("button", { name: "Delete chat" });
  }

  it("keeps the window mounted with the closing class after a successful delete, drops the row at once, then removes the window", async () => {
    vi.mocked(deleteConversation).mockResolvedValue(undefined);
    renderDock();
    fireEvent.click(await askToDelete());

    // The window is still there, fading out; the conversation has already left the list.
    const leaving = await screen.findByRole("region", { name: "Chat with Kingsley Chukwudi" });
    await waitFor(() => expect(screen.queryByRole("button", { name: /Kingsley Chukwudi/ })).toBeNull());
    expect(leaving.className).toContain("chat-window--closing");
    expect(deleteConversation).toHaveBeenCalledWith("token-1", "c1");

    await waitFor(() => expect(screen.queryByRole("region", { name: /Chat with Kingsley Chukwudi/ })).toBeNull());
    expect(screen.getByText("Emeka Hassan")).toBeTruthy();
  });

  it("removes the window at once under reduced motion", async () => {
    window.matchMedia = ((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    vi.mocked(deleteConversation).mockResolvedValue(undefined);
    renderDock();
    fireEvent.click(await askToDelete());
    await waitFor(() => expect(screen.queryByRole("region", { name: /Chat with Kingsley Chukwudi/ })).toBeNull());
  });

  it("keeps the window and shows the existing error when the delete fails", async () => {
    vi.mocked(deleteConversation).mockRejectedValue(new MessagingApiError("x"));
    renderDock();
    fireEvent.click(await askToDelete());
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Couldn’t delete the chat. Check your connection and try again.",
    );
    const chat = screen.getByRole("region", { name: "Chat with Kingsley Chukwudi" });
    expect(chat.className).not.toContain("chat-window--closing");
    // Long past the 160ms exit: the window is still there and the row is still in the list.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.getByRole("region", { name: "Chat with Kingsley Chukwudi" })).toBeTruthy();
    expect(list().textContent).toContain("Kingsley Chukwudi");
  });
});
