// The floating Messages window (Decision Log #886, reverses #378; corrected by #891): collapsed by default, the bar
// bottom-right is the only control for it (aria-expanded), the header icon is always the link to /messages,
// Escape collapses it and returns focus to the bar, and an open chat survives a collapse. Mocks src/api/messaging.ts; the header is the real Header.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import CommunityMessages from "./CommunityMessages";
import Header from "../../../layout/Header";
import type { Conversation } from "../../../api/messaging";

vi.mock("../../../api/messaging", async () => {
  const actual = await vi.importActual<typeof import("../../../api/messaging")>("../../../api/messaging");
  return {
    ...actual,
    listConversations: vi.fn(),
    getMessages: vi.fn(),
    sendMessage: vi.fn(),
    markConversationRead: vi.fn(),
  };
});
vi.mock("../../../api/users", async () => {
  const actual = await vi.importActual<typeof import("../../../api/users")>("../../../api/users");
  return { ...actual, getUser: vi.fn().mockResolvedValue({ publicName: "Ada Player" }) };
});
vi.mock("../../../api/notifications", async () => {
  const actual = await vi.importActual<typeof import("../../../api/notifications")>("../../../api/notifications");
  return { ...actual, getUnreadCount: vi.fn().mockResolvedValue(0) };
});

import { listConversations, getMessages, markConversationRead } from "../../../api/messaging";
import { seedSession, clearSession } from "../../../test/session";

const ME = "user-me";
const HOUR = 3_600_000;

function conversation(id: string, name: string, unreadCount = 0): Conversation {
  const at = new Date(Date.now() - 5 * HOUR).toISOString();
  return {
    id,
    otherParticipant: { id: `u-${id}`, publicName: name },
    lastMessageAt: at,
    createdAt: at,
    lastMessage: { contentText: "Morning", senderId: `u-${id}`, sentAt: at },
    unreadCount,
  };
}

function fakeToken(): string {
  const payload = btoa(JSON.stringify({ sub: ME, exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `h.${payload}.s`;
}

function setWidth(width: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
}

function renderCommunity() {
  return render(
    <MemoryRouter>
      <Header />
      <CommunityMessages accessToken="token-1" currentUserId={ME} />
    </MemoryRouter>,
  );
}

// The bar is the only button called "Messages"; the header icon is a link.
const bar = () => screen.getByRole("button", { name: /^Messages/ });
const headerIcon = () => screen.getByRole("link", { name: "Messages" });
const windowPanel = () => screen.queryByRole("complementary", { name: "Messages" });

const originalWidth = window.innerWidth;

beforeEach(() => {
  setWidth(1440);
  seedSession(fakeToken());
  vi.mocked(listConversations).mockResolvedValue({
    items: [conversation("c1", "Kingsley Chukwudi"), conversation("c2", "Emeka Hassan", 2)],
    nextCursor: null,
  });
  vi.mocked(getMessages).mockResolvedValue({ items: [], nextCursor: null });
  vi.mocked(markConversationRead).mockResolvedValue({ conversationId: "c1", markedRead: 0 });
});

afterEach(() => {
  cleanup();
  clearSession();
  vi.clearAllMocks();
  setWidth(originalWidth);
});

describe("collapsed by default", () => {
  it("shows the Messages bar with aria-expanded=false, no window, and the list still loads", async () => {
    renderCommunity();
    expect(bar().getAttribute("aria-expanded")).toBe("false");
    expect(windowPanel()).toBeNull();
    await waitFor(() => expect(listConversations).toHaveBeenCalledWith("token-1"));
  });

  it("shows the unread dot on the bar only when a conversation is unread", async () => {
    const view = renderCommunity();
    await waitFor(() => expect(document.querySelector(".msg-bar__dot")).not.toBeNull());
    expect(screen.getByRole("button", { name: "Messages, unread messages" })).toBeTruthy();
    view.unmount();

    vi.mocked(listConversations).mockResolvedValue({ items: [conversation("c1", "Kingsley Chukwudi")], nextCursor: null });
    renderCommunity();
    await waitFor(() => expect(listConversations).toHaveBeenCalledTimes(2));
    expect(document.querySelector(".msg-bar__dot")).toBeNull();
    expect(bar().getAttribute("aria-label")).toBe("Messages");
  });

  it("renders nothing at 820 and below, and the header icon stays a link to /messages", () => {
    setWidth(820);
    renderCommunity();
    expect(screen.queryByRole("button", { name: /^Messages/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Messages" }).getAttribute("href")).toBe("/messages");
    expect(listConversations).not.toHaveBeenCalled();
  });
});

describe("toggling", () => {
  it("opens from the bar, and the Collapse button closes it again", async () => {
    renderCommunity();
    fireEvent.click(bar());
    expect(await screen.findByText("Kingsley Chukwudi")).toBeTruthy();
    expect(windowPanel()).not.toBeNull();
    expect(bar().getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Collapse messages" }));
    expect(windowPanel()).toBeNull();
    expect(bar().getAttribute("aria-expanded")).toBe("false");
  });

  it("the header icon is a link to /messages on Community, never a toggle, and clicking it leaves the window alone", async () => {
    renderCommunity();
    const icon = headerIcon();
    expect(icon.getAttribute("href")).toBe("/messages");
    expect(icon.hasAttribute("aria-pressed")).toBe(false);
    expect(screen.getAllByRole("button", { name: /^Messages/ })).toHaveLength(1);

    fireEvent.click(bar());
    await screen.findByText("Kingsley Chukwudi");
    expect(icon.hasAttribute("aria-pressed")).toBe(false);
    fireEvent.click(icon);
    expect(windowPanel()).not.toBeNull();
  });

  it("the header icon is the same link to /messages where there is no Community window", () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );
    const icon = headerIcon();
    expect(icon.getAttribute("href")).toBe("/messages");
    expect(icon.hasAttribute("aria-pressed")).toBe(false);
  });

  it("starts collapsed on every visit, even after it was left open", async () => {
    const first = renderCommunity();
    fireEvent.click(bar());
    await screen.findByText("Kingsley Chukwudi");
    first.unmount();
    renderCommunity();
    expect(windowPanel()).toBeNull();
    expect(bar().getAttribute("aria-expanded")).toBe("false");
  });
});

describe("Escape", () => {
  it("collapses the window and returns focus to the bar that opened it", async () => {
    renderCommunity();
    bar().focus();
    fireEvent.click(bar());
    await screen.findByText("Kingsley Chukwudi");

    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(windowPanel()).toBeNull());
    expect(document.activeElement).toBe(bar());
  });

  it("returns focus to the bar when Escape is pressed from inside the window", async () => {
    renderCommunity();
    fireEvent.click(bar());
    await screen.findByText("Kingsley Chukwudi");
    // Focus is not trapped: put it inside the window, then press Escape from there.
    (screen.getByLabelText("Search messages") as HTMLElement).focus();

    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
    await waitFor(() => expect(windowPanel()).toBeNull());
    expect(document.activeElement).toBe(bar());
  });

  it("returns focus to the bar when the Collapse button closes the window", async () => {
    renderCommunity();
    fireEvent.click(bar());
    await screen.findByText("Kingsley Chukwudi");
    fireEvent.click(screen.getByRole("button", { name: "Collapse messages" }));
    await waitFor(() => expect(windowPanel()).toBeNull());
    expect(document.activeElement).toBe(bar());
  });

  it("does nothing while the window is collapsed", () => {
    renderCommunity();
    bar().focus();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(bar().getAttribute("aria-expanded")).toBe("false");
  });
});

describe("open chats", () => {
  async function openChatThenCollapse(collapse: () => void) {
    renderCommunity();
    fireEvent.click(bar());
    fireEvent.click((await screen.findByText("Kingsley Chukwudi")).closest("button") as HTMLElement);
    const chat = await screen.findByRole("region", { name: "Chat with Kingsley Chukwudi" });
    collapse();
    return chat;
  }

  it("survive collapsing with the Collapse button, with the chat still expanded", async () => {
    await openChatThenCollapse(() => fireEvent.click(screen.getByRole("button", { name: "Collapse messages" })));
    expect(windowPanel()).toBeNull();
    expect(screen.getByRole("region", { name: "Chat with Kingsley Chukwudi" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: /minimised/ })).toBeNull();
  });

  it("survive collapsing with Escape from the page, and can be typed in while collapsed", async () => {
    await openChatThenCollapse(() => fireEvent.keyDown(document.body, { key: "Escape" }));
    await waitFor(() => expect(windowPanel()).toBeNull());
    const chat = screen.getByRole("region", { name: "Chat with Kingsley Chukwudi" });
    expect(within(chat).getByLabelText("Write a message to Kingsley Chukwudi")).toBeTruthy();
  });

  it("do not collapse the window when Escape is pressed inside a chat", async () => {
    renderCommunity();
    fireEvent.click(bar());
    fireEvent.click((await screen.findByText("Kingsley Chukwudi")).closest("button") as HTMLElement);
    const chat = await screen.findByRole("region", { name: "Chat with Kingsley Chukwudi" });
    fireEvent.keyDown(within(chat).getByLabelText("Write a message to Kingsley Chukwudi"), { key: "Escape" });
    expect(windowPanel()).not.toBeNull();
  });
});
