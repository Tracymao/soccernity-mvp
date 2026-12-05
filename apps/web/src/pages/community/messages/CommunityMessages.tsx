// Message sidebar + chat pop-ups for the Community page (B-066, Decision
// Log #378). Figma: frame "Community homepage with message sidebar and chat
// pop up" (1306:354) -- the "Messages Window" panel replaces the right rail,
// and "Chat Window" (1456:8885) / its minimised bar (1456:8930) float over
// the page.
//
// This file owns the state: the conversation list (GET /conversations,
// api/messaging.ts) and the open chats. Opening a conversation expands its
// chat and minimises any other open one; at most two chats are open (the
// frame shows one expanded and one minimised), so opening a third closes the
// oldest. Reading or sending in a chat updates the sidebar row (unread dot,
// preview, order) without refetching.
//
// DESKTOP ONLY. The Figma frame has no mobile variant, so on a phone-width
// viewport (useIsMobile, 820px, the point where CommunityPage.css already
// drops its side rails) nothing is rendered and nothing is fetched: the
// existing /messages pages (MessagesPage.tsx, ConversationPage.tsx) remain
// the mobile experience, reached from the header's messages icon.
//
// The safeguarding rules are the server's and are not re-derived here: a
// refused list (under-16) or send (guardian consent, a block, a minor
// recipient) shows the server's message as it came.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  listConversations,
  MessagingApiError,
  type Conversation,
  type Message,
  type LastMessage,
} from "../../../api/messaging";
import { isUnder16Restricted, UNDER_16_MESSAGE } from "../../../lib/under16";
import { useIsMobile } from "../../../layout/useIsMobile";
import ChatWindow from "./ChatWindow";
import MessagesSidebar, { type ListState } from "./MessagesSidebar";
import "../../../styles/socialControls.css";
import "./CommunityMessages.css";

const MAX_OPEN_CHATS = 2;

// How long a closing chat window stays mounted so its fade-out can play. Matches --social-fast (150ms)
// in styles/socialControls.css, plus a frame. With reduced motion the window is removed at once.
const CLOSE_MS = 160;

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

interface OpenChat {
  conversation: Conversation;
  minimised: boolean;
}

export interface CommunityMessagesProps {
  accessToken: string;
  currentUserId: string;
}

export default function CommunityMessages(props: CommunityMessagesProps) {
  const isMobile = useIsMobile();
  if (isMobile) return null;
  return <DesktopMessages {...props} />;
}

function DesktopMessages({ accessToken, currentUserId }: CommunityMessagesProps) {
  const [state, setState] = useState<ListState>("loading");
  const [restrictedMessage, setRestrictedMessage] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [openChats, setOpenChats] = useState<OpenChat[]>([]);
  // Chats whose close button was pressed and whose fade-out is playing; they leave openChats when it ends.
  const [closing, setClosing] = useState<ReadonlySet<string>>(() => new Set());
  const closeTimers = useRef(new Map<string, number>());

  useEffect(() => {
    const timers = closeTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  // Opening a chat while another is still fading out drops that one at once, so it neither takes a
  // slot nor waits (a reopen of the same chat keeps it).
  function dropClosing() {
    for (const timer of closeTimers.current.values()) window.clearTimeout(timer);
    closeTimers.current.clear();
    setClosing(new Set());
  }

  const load = useCallback(async () => {
    setState("loading");
    setRestrictedMessage(null);
    try {
      const page = await listConversations(accessToken);
      setConversations(page.items);
      setCursor(page.nextCursor);
      setState("loaded");
    } catch (err) {
      setRestrictedMessage(isUnder16Restricted(err) ? UNDER_16_MESSAGE : null);
      setState("error");
    }
  }, [accessToken]);

  useEffect(() => {
    load();
  }, [load]);

  async function loadMore() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await listConversations(accessToken, cursor);
      setConversations((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      setLoadMoreError(err instanceof MessagingApiError ? err.message : "Couldn’t load more conversations.");
    } finally {
      setLoadingMore(false);
    }
  }

  function openChat(conversation: Conversation) {
    const leaving = [...closing];
    if (leaving.length > 0) dropClosing();
    setOpenChats((prev) => {
      const rest = prev
        .filter((c) => c.conversation.id !== conversation.id && !leaving.includes(c.conversation.id))
        .map((c) => ({ ...c, minimised: true }));
      const opened: OpenChat = {
        conversation: prev.find((c) => c.conversation.id === conversation.id)?.conversation ?? conversation,
        minimised: false,
      };
      // Oldest first, newest last; past the limit the oldest is closed.
      return [...rest, opened].slice(-MAX_OPEN_CHATS);
    });
  }

  function setMinimised(id: string, minimised: boolean) {
    setOpenChats((prev) =>
      prev.map((c) => {
        if (c.conversation.id === id) return { ...c, minimised };
        // Expanding one chat minimises the other, as when opening from the list.
        return minimised ? c : { ...c, minimised: true };
      }),
    );
  }

  function closeChat(id: string) {
    if (closeTimers.current.has(id)) return; // already fading out
    if (prefersReducedMotion()) {
      setOpenChats((prev) => prev.filter((c) => c.conversation.id !== id));
      return;
    }
    setClosing((prev) => new Set(prev).add(id));
    closeTimers.current.set(
      id,
      window.setTimeout(() => {
        closeTimers.current.delete(id);
        setClosing((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setOpenChats((prev) => prev.filter((c) => c.conversation.id !== id));
      }, CLOSE_MS),
    );
  }

  const markRead = useCallback((id: string) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)));
  }, []);

  function recordSent(id: string, message: Message) {
    setConversations((prev) => {
      const target = prev.find((c) => c.id === id);
      if (!target) return prev;
      const updated: Conversation = {
        ...target,
        lastMessageAt: message.sentAt,
        lastMessage: { contentText: message.contentText, senderId: message.senderId, sentAt: message.sentAt },
      };
      return [updated, ...prev.filter((c) => c.id !== id)];
    });
  }

  // After an edit or delete inside a chat: the row's preview follows, and the
  // row keeps its place in the list.
  const setPreview = useCallback((id: string, preview: LastMessage | null) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, lastMessage: preview } : c)));
  }, []);

  // "Delete chat" (after the confirmation and a successful delete call): the conversation leaves the list at once,
  // as before, and the chat window fades out the same way the Close button does (150ms, opacity and the drop),
  // then is removed. Reduced motion removes it immediately. A failed delete never gets here: the window stays and
  // shows the existing error.
  function chatDeleted(id: string) {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    closeChat(id);
  }

  return (
    <>
      <MessagesSidebar
        currentUserId={currentUserId}
        state={state}
        restrictedMessage={restrictedMessage}
        conversations={conversations}
        search={search}
        onSearchChange={setSearch}
        hasMore={cursor !== null}
        loadingMore={loadingMore}
        loadMoreError={loadMoreError}
        onLoadMore={loadMore}
        onRetry={load}
        openIds={openChats.filter((c) => !closing.has(c.conversation.id)).map((c) => c.conversation.id)}
        onOpen={openChat}
      />

      {openChats.length > 0 && (
        <div className="chat-tray">
          {/* The expanded chat sits above the minimised bar, as in the frame. */}
          {[...openChats]
            .sort((a, b) => Number(a.minimised) - Number(b.minimised))
            .map((chat) => (
            <ChatWindow
              key={chat.conversation.id}
              accessToken={accessToken}
              currentUserId={currentUserId}
              conversation={chat.conversation}
              minimised={chat.minimised}
              closing={closing.has(chat.conversation.id)}
              onMinimise={() => setMinimised(chat.conversation.id, true)}
              onExpand={() => setMinimised(chat.conversation.id, false)}
              onClose={() => closeChat(chat.conversation.id)}
              onRead={markRead}
              onSent={recordSent}
              onPreviewChange={setPreview}
              onChatDeleted={chatDeleted}
            />
          ))}
        </div>
      )}
    </>
  );
}
