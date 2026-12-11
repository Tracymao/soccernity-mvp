// Messages window + chat pop-ups for the Community page (B-066, Decision Log #378; layout reversed by
// Decision Log #886). Figma: frame "Community homepage with message sidebar and chat pop up" (1306:354) --
// "Messages Window" (1306:2548), "Chat Window" (1456:8885) and its minimised bar (1456:8930).
//
// The Messages window is FLOATING, not a grid column (#886 reverses #378's "docked as the right rail"; the right
// rail is now Fixtures then Suggested, see CommunityPage.tsx). It is position: fixed, 270 wide, right edge 38
// from the viewport edge, top 96 (below the header), scrolling inside. Width and right offset are the CSS custom
// properties --msg-window-width and --msg-window-right (Decision Log #894: narrowed from 360 / right 40 so that at
// 1440 the window sits exactly over the right rail and never covers the centre column or the Post button).
//
// The default state is COLLAPSED: a Messages bar sits bottom-right (270 x 56, right 38, flush with the bottom),
// with the title, a chevron and a small dot if any conversation is unread. The bar (aria-expanded) is the ONLY
// control for the window (Decision Log #892): the header's messages icon is always the link to /messages, on
// Community too, and never toggles it. The state is shared through messagesWindow.ts. Escape collapses the window
// and returns focus to the bar; focus is not trapped. While the window is open the bar is hidden (the window covers its place) and the
// window's own Collapse button does the same as the bar.
//
// This file owns the state: the conversation list (GET /conversations, api/messaging.ts) and the open chats.
// The list loads whether or not the window is open (the bar's dot needs it). Opening a conversation expands its
// chat and minimises any other open one; at most two chats are open (the frame shows one expanded and one
// minimised), so opening a third closes the oldest. Collapsing the window does NOT close or minimise an open
// chat: the chat windows (388 wide, 20px to the left of the window's position) stay where they are. Reading or sending
// in a chat updates the list row (unread dot, preview, order) without refetching.
//
// DESKTOP ONLY (821px and wider). The Figma frame has no mobile variant, so on a phone-width viewport
// (useIsMobile, 820px) nothing is rendered and nothing is fetched: the existing /messages pages
// (MessagesPage.tsx, ConversationPage.tsx) remain the mobile experience, reached from the header's messages
// icon, which is the link to /messages on every page.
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
import {
  collapseMessagesWindow,
  registerMessagesHost,
  toggleMessagesWindow,
  useMessagesWindow,
} from "./messagesWindow";
import { prefersReducedMotionNow as prefersReducedMotion } from "../../../lib/accessibilityPrefs";

const MAX_OPEN_CHATS = 2;
const WINDOW_ID = "community-messages-window";

// How long a closing chat window stays mounted so its fade-out can play. Matches --social-fast (150ms)
// in styles/socialControls.css, plus a frame. With reduced motion the window is removed at once.
const CLOSE_MS = 160;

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
  const { open } = useMessagesWindow();
  const barRef = useRef<HTMLButtonElement>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  // Set when Escape or the Collapse button closes the window: focus then goes back to the bar.
  const restoreFocus = useRef(false);

  useEffect(() => registerMessagesHost(), []);

  // Opened from the bar: the bar is hidden while the window is open, so focus moves to the window's search field
  // (not trapped). Collapsed by Escape or the Collapse button: focus goes back to the bar (shown again in the same commit).
  useEffect(() => {
    if (open) {
      windowRef.current?.querySelector<HTMLElement>(".msg-panel__search")?.focus();
      return;
    }
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    barRef.current?.focus();
  }, [open]);

  function collapse() {
    restoreFocus.current = true;
    collapseMessagesWindow();
  }

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Escape inside a chat window, or while a menu or dialog opened from one is up (those listen on the document
      // and render outside the tray), belongs to that surface, not to the list window.
      if (event.target instanceof Element && event.target.closest(".chat-tray")) return;
      if (document.querySelector("[role='menu'], [role='dialog'], [role='alertdialog']")) return;
      restoreFocus.current = true;
      collapseMessagesWindow();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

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

  const anyUnread = conversations.some((c) => c.unreadCount > 0);

  return (
    <>
      <button
        ref={barRef}
        type="button"
        className={open ? "msg-bar msg-bar--open" : "msg-bar"}
        aria-expanded={open}
        aria-controls={WINDOW_ID}
        aria-label={anyUnread ? "Messages, unread messages" : "Messages"}
        onClick={() => toggleMessagesWindow()}
      >
        <span className="msg-bar__title">Messages</span>
        {anyUnread && <span className="msg-bar__dot" aria-hidden="true" />}
        <svg className="msg-bar__chevron" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <path d="M3.5 10 8 5.5 12.5 10" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div id={WINDOW_ID} ref={windowRef} className="msg-window">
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
            onCollapse={collapse}
          />
        </div>
      )}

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
