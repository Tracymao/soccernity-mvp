// Message — a single conversation thread. Figma source: "Message —
// Conversation — Desktop" (5706:8271) / "Message — Conversation — Mobile"
// (5709:8419) / component "Message — Conversation Actions Menu"
// (5706:8270), "Soccernity-MVP" file (weZWWqggy9j13eX8bhFgs6), from
// sprint-2/mobile-settings-community-message-rebuild (PR #116). Route:
// /messages/:conversationId.
//
// LOGIN REQUIRED, same family as MessagesPage.tsx / CommunityPage.tsx.
//
// Real data (Build Plan Section 4.7, MessagingModule):
//   - GET /conversations/:id/messages -- keyset-paginated NEWEST-first
//     (matching GET /clubs/:id/feed's own direction); each page is
//     reversed here so the on-screen list reads oldest-at-top,
//     newest-at-bottom (standard chat ordering), and "Load earlier
//     messages" PREPENDS the next (older) page rather than appending.
//   - POST /conversations/:id/messages -- send. A 403 means the caller is
//     a restricted-pending minor (Section 5.7's "messaging" is
//     safety-sensitive) -- surfaced as an inline link to /guardian-consent,
//     the same PostComposer.tsx convention.
//   - PATCH /conversations/:id/read -- fired once, non-blocking, right
//     after the thread's first page loads: "the user opened this thread".
//     This is also the ONLY place in the whole app that clears the
//     collapsed 'message' Notification server-side (messaging.service.ts's
//     own markConversationRead, sprint-3/banter-messaging-to-code) --
//     there is no dedicated notifications endpoint to call instead.
//
// THREAD HEADER IDENTITY: there is no `GET /conversations/:id` endpoint
// (messaging/README.md's own "Not built" list -- the client is expected
// to already have conversation metadata from the list or the POST
// response), and `Message` itself carries only `senderId` (an opaque
// id), never a display name -- so there is genuinely no way to recover
// the other participant's name from this route alone. MessagesPage.tsx
// and NewConversationPage.tsx both pass `otherParticipant` via router
// `state` when navigating here. On a direct visit (a typed address, a link
// from a notification) there is no state, so the page looks the conversation
// up in the caller's own list (GET /conversations, newest first, at most
// MAX_LIST_PAGES pages). Until it is found, or if it is not in those pages,
// the header says the generic "Conversation". It never guesses a name.
//
// B-067 (Decision Log #472 (b)): edit your own message for 15 minutes (the
// server clock decides), delete for me, delete for everyone, delete chat, and
// the conversation actions menu (Mark as read, View profile, Block, Delete
// chat). A long-press (touch) or the "..." button opens a message's menu. See
// actions/ for the shared pieces; the Community pop-up (ChatWindow.tsx) uses
// the same ones.
//
// B-061 (read receipts): "Seen 08:09 AM" shows under YOUR latest message when the
// server returned a read time for it. The server decides who may see a read
// time (both people on, same age class, only on messages you sent); this page
// only places the label (actions/messageActionRules.ts seenLabelMessageId).
// There is no polling or push, so the label appears when the thread loads or
// is reopened, like every other change from the other person.
//
// A 404 (conversation doesn't exist, or the caller isn't a participant --
// MessagingService.assertParticipant never distinguishes the two, a DM
// thread's existence is never disclosed to a non-participant) renders an
// honest "Conversation not found" state, never a crash.
import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import {
  getMessages,
  listConversations,
  sendMessage,
  markConversationRead,
  isDeletedMessage,
  isRemovedMessage,
  MessagingApiError,
  type OtherParticipant,
  type ThreadMessage,
} from "../../api/messaging";
import RemovedPlaceholder from "../../components/removed/RemovedPlaceholder";
import { REMOVED_MESSAGE_TEXT } from "../../components/removed/removedContent";
import { getStoredAccessToken, decodeAccessToken } from "../../lib/session";
import { WriteRefusalNotice, specificWriteRefusal, type WriteRefusal } from "../community/writeRefusal";
import { UNDER_16_MESSAGE, isUnder16Restricted } from "../../lib/under16";
import {
  ConversationActions,
  DeleteMessageDialog,
  DeletedText,
  EditBar,
  MessageHost,
  SeenLabel,
  editedSuffix,
} from "./actions/ActionUi";
import { useConversationActions } from "./actions/useConversationActions";
import { useMessageActions } from "./actions/useMessageActions";
import { useMessageMotion } from "./actions/useMessageMotion";
import { firstNameOf, seenLabelMessageId } from "./actions/messageActionRules";
import "../../styles/socialControls.css";
import "./MessagesPage.css";
import LoadingState from "../../components/loading/LoadingState";
import DefaultAvatar from "../../components/DefaultAvatar/DefaultAvatar";

type LoadState = "loading" | "loaded" | "error" | "not-found" | "no-session";

const MAX_LENGTH = 3000;
// How far back the name lookup for a directly opened chat goes in the caller's own conversation list.
const MAX_LIST_PAGES = 5;

function timeFor(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function ConversationPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const stateOther = (location.state as { otherParticipant?: OtherParticipant } | null)?.otherParticipant ?? null;

  const token = getStoredAccessToken();
  const decoded = token ? decodeAccessToken(token) : null;

  // The other person, looked up in the list when the page was opened without router state.
  const [listed, setListed] = useState<{ conversationId: string; other: OtherParticipant } | null>(null);
  const passedOther = stateOther ?? (listed?.conversationId === conversationId ? listed?.other ?? null : null);

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [restricted, setRestricted] = useState(false);
  const [messages, setMessages] = useState<ThreadMessage[]>([]); // ascending: oldest first, newest last
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendRefusal, setSendRefusal] = useState<WriteRefusal | null>(null);

  const markedReadRef = useRef(false);

  // B-067: edit, delete for me, delete for everyone, delete chat. The other
  // person's id comes from the router state; on a direct visit it falls back
  // to the sender of any message that is not mine.
  const otherId =
    passedOther?.id ??
    messages.flatMap((m) => (!isRemovedMessage(m) && decoded && m.senderId !== decoded.sub ? [m.senderId] : []))[0] ??
    null;
  const otherName = passedOther?.publicName ?? null;
  const messageActions = useMessageActions({
    accessToken: token ?? "",
    conversationId: conversationId ?? "",
    currentUserId: decoded?.sub ?? "",
    otherName,
    messages,
    setMessages,
  });
  const conversationActions = useConversationActions({
    accessToken: token ?? "",
    conversationId: conversationId ?? "",
    otherId,
    onChatDeleted: () => navigate("/messages", { replace: true }),
  });

  // Motion only: which bubbles fade in (a message just sent, an edit or delete). Opening the thread animates nothing.
  const motionOf = useMessageMotion(messages, decoded?.sub ?? "", loadState === "loaded");

  // `retry` is a "Try again" press on the load error: the same request, with no loading state, so the error text
  // stays until it succeeds.
  const load = useCallback(async (retry = false) => {
    if (!token || !decoded) {
      setLoadState("no-session");
      return;
    }
    if (!conversationId) {
      setLoadState("not-found");
      return;
    }
    if (!retry) setLoadState("loading");
    try {
      const page = await getMessages(token, conversationId);
      setMessages([...page.items].reverse());
      setOlderCursor(page.nextCursor);
      setLoadState("loaded");

      // "Opening the thread" -- fire once per mount, non-blocking. Also
      // clears the collapsed 'message' Notification server-side; see this
      // file's own header comment.
      if (!markedReadRef.current) {
        markedReadRef.current = true;
        markConversationRead(token, conversationId).catch(() => {
          /* non-fatal -- the thread already rendered */
        });
      }
    } catch (err) {
      setRestricted(isUnder16Restricted(err));
      setLoadState(err instanceof MessagingApiError && err.status === 404 ? "not-found" : "error");
    }
  }, [token, decoded?.sub, conversationId]);

  useEffect(() => {
    load();
  }, [load]);

  const needsName = loadState === "loaded" && !stateOther;
  useEffect(() => {
    if (!needsName || !token || !conversationId) return;
    let cancelled = false;
    void (async () => {
      let cursor: string | undefined;
      for (let i = 0; i < MAX_LIST_PAGES; i += 1) {
        const page = await listConversations(token, cursor);
        if (cancelled) return;
        const match = page.items.find((c) => c.id === conversationId);
        if (match) {
          if (match.otherParticipant) setListed({ conversationId, other: match.otherParticipant });
          return;
        }
        if (!page.nextCursor) return;
        cursor = page.nextCursor;
      }
    })().catch(() => {
      /* non-fatal: the thread is on screen and the header keeps its generic name */
    });
    return () => {
      cancelled = true;
    };
  }, [needsName, token, conversationId]);

  const [retrying, setRetrying] = useState(false);
  async function retryLoad() {
    if (retrying) return;
    setRetrying(true);
    try {
      await load(true);
    } finally {
      setRetrying(false);
    }
  }

  async function loadOlder() {
    if (!token || !conversationId || !olderCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await getMessages(token, conversationId, olderCursor);
      setMessages((prev) => [...[...page.items].reverse(), ...prev]);
      setOlderCursor(page.nextCursor);
    } catch {
      /* keep what we have; the button stays and can be retried */
    } finally {
      setLoadingOlder(false);
    }
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!token || !conversationId || sending) return;
    const contentText = draft.trim();
    if (!contentText) return;
    setSending(true);
    setSendError(null);
    setSendRefusal(null);
    try {
      const message = await sendMessage(token, conversationId, { contentText });
      setMessages((prev) => [...prev, message]);
      setDraft("");
    } catch (err) {
      const reason = specificWriteRefusal(err);
      setSendRefusal(reason);
      setSendError(reason ? null : err instanceof MessagingApiError ? err.message : "Couldn't send that message.");
    } finally {
      setSending(false);
    }
  }

  if (loadState === "no-session" || !decoded) {
    return (
      <div className="messages-status" role="status">
        Log in to view this conversation. <Link to="/login">Log in</Link>
      </div>
    );
  }

  if (loadState === "loading") {
    return (
      <div className="conversation-page">
        <LoadingState variant="page" className="messages-status" label="Loading conversation…" />
      </div>
    );
  }

  if (loadState === "not-found") {
    return (
      <div className="conversation-page">
        <Link to="/messages" className="conversation-page__back">
          ← Messages
        </Link>
        <p className="messages-status" role="status">
          Conversation not found. <Link to="/messages">Back to messages</Link>
        </p>
      </div>
    );
  }

  if (loadState === "error") {
    return (
      <div className="conversation-page">
        <Link to="/messages" className="conversation-page__back">
          ← Messages
        </Link>
        <p className="messages-status messages-status--error" role="alert">
          {restricted ? UNDER_16_MESSAGE : "Couldn’t load this conversation. Please try again shortly."}
          {!restricted && (
            <button type="button" className="messages-retry" onClick={retryLoad} disabled={retrying}>
              Try again
            </button>
          )}
        </p>
      </div>
    );
  }

  // Not known (yet): the generic header. See this file's own header comment.
  const headerName = passedOther ? passedOther.publicName ?? "Deleted user" : "Conversation";

  // B-061: "Seen 08:09 AM" under my latest message, only when the server sent a read time for it.
  const seenId = seenLabelMessageId(messages, decoded.sub);

  return (
    <div className="conversation-page">
      <Link to="/messages" className="conversation-page__back">
        ← Messages
      </Link>

      <header className="conversation-page__header">
        <span className="conversation-page__avatar" aria-hidden="true">
          <DefaultAvatar />
        </span>
        <h1 className="conversation-page__name">{headerName}</h1>
        <ConversationActions
          actions={conversationActions}
          accessToken={token ?? ""}
          otherName={otherName}
          firstName={firstNameOf(otherName)}
          triggerClassName="conversation-page__more"
        />
      </header>

      <div className="conversation-page__thread">
        {olderCursor && (
          <button type="button" className="conversation-page__older" onClick={loadOlder} disabled={loadingOlder}>
            {loadingOlder ? "Loading…" : "Load earlier messages"}
          </button>
        )}

        {messages.length === 0 && (
          <p className="messages-status" role="status">
            No messages yet. Say hello below.
          </p>
        )}

        {messages.map((m) => {
          // B-289: a message a moderator removed is the same stub for both people and carries no menu, no
          // time line, no edit or delete and no report. B-295: it sits on the right when the viewer sent
          // it (isMine) and on the left otherwise, including an older stub that has no isMine.
          if (isRemovedMessage(m)) {
            return (
              <div
                key={m.id}
                className={
                  m.isMine === true
                    ? "conversation-bubble--removed conversation-bubble--removed-mine"
                    : "conversation-bubble--removed"
                }
              >
                <RemovedPlaceholder text={REMOVED_MESSAGE_TEXT} variant="bubble" meta={timeFor(m.sentAt)} />
              </div>
            );
          }
          const mine = m.senderId === decoded.sub;
          if (isDeletedMessage(m)) {
            return (
              <div
                key={m.id}
                className={[
                  "conversation-bubble",
                  mine ? "conversation-bubble--mine" : "",
                  motionOf(m).swaps > 0 ? "conversation-bubble--swap" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <p className="conversation-bubble__text">
                  <DeletedText />
                </p>
                <span className="conversation-bubble__time">{timeFor(m.sentAt)}</span>
              </div>
            );
          }
          const motion = motionOf(m);
          return (
            <Fragment key={m.id}>
              <MessageHost message={m} mine={mine} actions={messageActions}>
                <div
                  className={[
                    "conversation-bubble",
                    mine ? "conversation-bubble--mine" : "",
                    motion.enter ? `conversation-bubble--enter-${motion.enter}` : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <p
                    key={motion.swaps}
                    className={
                      motion.swaps > 0 ? "conversation-bubble__text conversation-bubble__text--swap" : "conversation-bubble__text"
                    }
                  >
                    {m.contentText}
                  </p>
                  <span className="conversation-bubble__time">
                    {timeFor(m.sentAt)}
                    {editedSuffix(m)}
                  </span>
                </div>
              </MessageHost>
              {m.id === seenId && m.readAt && <SeenLabel readAt={m.readAt} />}
            </Fragment>
          );
        })}
      </div>

      {messageActions.edit ? (
        <EditBar actions={messageActions} />
      ) : (
        <form className="conversation-composer" onSubmit={handleSend}>
          <input
            type="text"
            className="conversation-composer__input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a message…"
            maxLength={MAX_LENGTH}
            aria-label="Write a message"
          />
          <button type="submit" className="conversation-composer__submit" disabled={sending || !draft.trim()}>
            {sending ? "Sending…" : "Send"}
          </button>
        </form>
      )}

      {sendRefusal && (
        <WriteRefusalNotice refusal={sendRefusal} verb="send messages" className="messages-status messages-status--error" />
      )}
      {sendError && (
        <p className="messages-status messages-status--error" role="alert">
          {sendError}
        </p>
      )}

      <DeleteMessageDialog actions={messageActions} />
    </div>
  );
}
