// The Messages window on the Community page (B-066; floating since Decision Log #886). Figma source:
// "Messages Window" (1306:2548) inside frame 1306:354, "Soccernity-MVP"
// file (weZWWqggy9j13eX8bhFgs6). Presentational: CommunityMessages.tsx owns
// the conversation list and the open chats; this renders the panel.
//
// What the frame draws and what is built:
//   - "Messages" title and the compose icon -> /messages/new (the existing
//     recipient picker).
//   - "Search Messages": a client-side filter over the conversations
//     already loaded, by the other person's name (there is no message
//     search endpoint).
//   - The "Inbox" chip: the only list there is, drawn as a static chip.
//   - Conversation rows: default avatar (no photo data), name, the last
//     message ("You: ..." for your own), a relative age, and a green dot for
//     an unread conversation. The hover "..." on the first row belongs to
//     the conversation actions menu (B-067) and is not built.
//
// FRAME COLOURS NOT COPIED, and why (flagged in the PR): the search bar and
// the Inbox chip are drawn as solid navy pills with navy text (unreadable),
// the unread preview text is off-palette amber #DBA111, the chip border is
// off-palette #041BF2 and the row hover is a grey. All four are drawn from
// the brand tokens instead (green tint 12%, navy, navy semibold).
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { isRemovedPreview, type Conversation } from "../../../api/messaging";
import { REMOVED_MESSAGE_TEXT } from "../../../components/removed/removedContent";
import msgCompose from "../../../assets/icons/msg-compose.svg";
import msgUnreadDot from "../../../assets/icons/msg-unread-dot.svg";
import { relativeShort } from "./time";
import LoadingState from "../../../components/loading/LoadingState";
import DefaultAvatar from "../../../components/DefaultAvatar/DefaultAvatar";
import { useOwnAccountLimits } from "../../../lib/ownAccountLimits";

export type ListState = "loading" | "loaded" | "error";

export interface MessagesSidebarProps {
  currentUserId: string;
  state: ListState;
  restrictedMessage: string | null;
  conversations: Conversation[];
  search: string;
  onSearchChange: (value: string) => void;
  hasMore: boolean;
  loadingMore: boolean;
  loadMoreError: string | null;
  onLoadMore: () => void;
  onRetry: () => void;
  openIds: string[];
  onOpen: (conversation: Conversation) => void;
  /** Collapses the floating window (Decision Log #886). Omitted where the panel is not floating. */
  onCollapse?: () => void;
}

// Set once the list has shown rows, so coming back to the page in the same session does not replay the
// entrance. ENTRANCE_MS covers 240ms plus the last 40ms stagger step (7 x 40ms) with a little to spare.
let trayEntrancePlayed = false;
const ENTRANCE_MS = 600;

function nameFor(c: Conversation): string {
  return c.otherParticipant?.publicName ?? "Deleted user";
}

export default function MessagesSidebar({
  currentUserId,
  state,
  restrictedMessage,
  conversations,
  search,
  onSearchChange,
  hasMore,
  loadingMore,
  loadMoreError,
  onLoadMore,
  onRetry,
  openIds,
  onOpen,
  onCollapse,
}: MessagesSidebarProps) {
  const { under16 } = useOwnAccountLimits();
  const term = search.trim().toLowerCase();
  const visible = term ? conversations.filter((c) => nameFor(c).toLowerCase().includes(term)) : conversations;

  // The first rows ease in once per page load (presentation only, see msg-panel__list--enter in
  // CommunityMessages.css). The class is dropped when it has played so searching never replays it.
  const [entering, setEntering] = useState(() => !trayEntrancePlayed);
  const hasRows = state === "loaded" && visible.length > 0;
  useEffect(() => {
    if (!entering || !hasRows) return;
    trayEntrancePlayed = true;
    const timer = window.setTimeout(() => setEntering(false), ENTRANCE_MS);
    return () => window.clearTimeout(timer);
  }, [entering, hasRows]);

  return (
    <aside className="msg-panel" aria-label="Messages">
      <header className="msg-panel__header">
        <h2 className="msg-panel__title">Messages</h2>
        <div className="msg-panel__actions">
          {!under16 && (
            <Link to="/messages/new" className="msg-panel__compose" aria-label="New message">
              <img className="sn-ink-icon" src={msgCompose} alt="" width={16.1959} height={16.1962} />
            </Link>
          )}
          {onCollapse && (
            <button type="button" className="msg-panel__compose msg-panel__collapse" aria-label="Collapse messages" onClick={onCollapse}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <path d="M3.5 6 8 10.5 12.5 6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>
      </header>

      <input
        type="search"
        className="msg-panel__search"
        placeholder="Search Messages"
        aria-label="Search messages"
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
      />

      <div className="msg-panel__chips">
        <span className="msg-panel__chip">Inbox</span>
      </div>

      {state === "loading" && (
        <LoadingState variant="section" className="msg-panel__status" label="Loading your messages…" />
      )}

      {state === "error" && (
        <p className="msg-panel__status msg-panel__status--error" role="alert">
          {restrictedMessage ?? "Couldn’t load your messages. Please try again shortly."}{" "}
          {!restrictedMessage && (
            <button type="button" className="msg-panel__link-button" onClick={onRetry}>
              Try again
            </button>
          )}
        </p>
      )}

      {state === "loaded" && conversations.length === 0 && (
        <div className="msg-panel__empty">
          <p className="msg-panel__empty-title">You don’t have any messages yet</p>
          <p className="msg-panel__empty-body">Send and receive messages with people you follow on Soccernity.</p>
          <Link to="/messages/new" className="msg-panel__empty-cta">
            Start a conversation
          </Link>
        </div>
      )}

      {state === "loaded" && conversations.length > 0 && visible.length === 0 && (
        <p className="msg-panel__status" role="status">
          No conversations match that name.
        </p>
      )}

      {state === "loaded" && visible.length > 0 && (
        <ul className={entering ? "msg-panel__list msg-panel__list--enter" : "msg-panel__list"}>
          {visible.map((c) => {
            const unread = c.unreadCount > 0;
            const last = c.lastMessage;
            // B-289: a last message a moderator removed has no text and no sender, so no "You: " prefix.
            const preview = last
              ? isRemovedPreview(last)
                ? REMOVED_MESSAGE_TEXT
                : `${last.senderId === currentUserId ? "You: " : ""}${last.contentText ?? "This message was deleted"}`
              : "No messages yet";
            const className = [
              "msg-row",
              unread ? "msg-row--unread" : "",
              openIds.includes(c.id) ? "msg-row--open" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <li key={c.id}>
                <button type="button" className={className} onClick={() => onOpen(c)}>
                  <span className="msg-row__avatar" aria-hidden="true">
                    <DefaultAvatar />
                  </span>
                  <span className="msg-row__text">
                    <span className="msg-row__head">
                      <span className="msg-row__name">{nameFor(c)}</span>
                      <span className="msg-row__time">{relativeShort(c.lastMessageAt)}</span>
                    </span>
                    <span className="msg-row__line">
                      <span className="msg-row__preview">{preview}</span>
                    </span>
                  </span>
                  {unread && (
                    <img
                      src={msgUnreadDot}
                      alt={`${c.unreadCount} unread`}
                      width={8}
                      height={8}
                      className="msg-row__unread"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {state === "loaded" && hasMore && (
        <button type="button" className="msg-panel__more" onClick={onLoadMore} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}

      {loadMoreError && (
        <p className="msg-panel__status msg-panel__status--error" role="alert">
          {loadMoreError}
        </p>
      )}
    </aside>
  );
}
