// Which bubbles in an open thread should animate (Decision Log #707, motion rules).
//
// Presentational only: it reads the message list and never changes it, calls nothing and keeps nothing
// but a snapshot of what was already shown. Both conversation surfaces (pages/messages/ConversationPage.tsx
// and the Community pop-up ChatWindow.tsx) use it, so they move the same way.
//
//   - The messages already there when a thread opens never animate: the first snapshot is taken without
//     marking anything.
//   - A message added at the end afterwards is "entering": the viewer's own fades and rises 8px (150ms), one
//     from the other person fades in with no movement (150ms) so nothing jumps while someone is reading.
//     Older messages added at the top ("Load earlier messages") are not at the end and never animate.
//   - A message whose text, edit mark or deleted state changes is "swapped": its new state fades in.
//
// Nothing here is a timer: the CSS runs the animation once when the class lands, and the class stays on
// the element for as long as the thread is open (the element is the same one, so nothing replays).
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { isDeletedMessage, isRemovedMessage, type ThreadMessage } from "../../../api/messaging";

export interface MessageMotion {
  enter: "own" | "live" | null;
  // Counts the changes seen, so a keyed element remounts (and fades in) on each one.
  swaps: number;
}

const NONE: MessageMotion = { enter: null, swaps: 0 };

function signatureOf(message: ThreadMessage): string {
  if (isRemovedMessage(message)) return "removed";
  if (isDeletedMessage(message)) return "deleted";
  return `${message.editedAt ?? ""}|${message.contentText}`;
}

function isOwn(message: ThreadMessage, currentUserId: string): boolean {
  if (isRemovedMessage(message)) return message.isMine === true;
  return message.senderId === currentUserId;
}

/**
 * `active` is true once the thread's first page has loaded; while it is false the snapshot is dropped, so
 * a reload starts a fresh "already there" set. Returns a lookup by message.
 */
export function useMessageMotion(
  messages: readonly ThreadMessage[],
  currentUserId: string,
  active: boolean,
): (message: ThreadMessage) => MessageMotion {
  const known = useRef<Map<string, string> | null>(null);
  const [motion, setMotion] = useState<Record<string, MessageMotion>>({});

  // A layout effect, so the class lands before the browser paints the new bubble (no flash at full opacity).
  useLayoutEffect(() => {
    if (!active) {
      known.current = null;
      setMotion((current) => (Object.keys(current).length > 0 ? {} : current));
      return;
    }
    const next = new Map(messages.map((m) => [m.id, signatureOf(m)] as const));
    const previous = known.current;
    known.current = next;
    if (!previous) return;

    const last = messages[messages.length - 1];
    const updates: Record<string, MessageMotion> = {};
    for (const message of messages) {
      const before = previous.get(message.id);
      if (before === undefined) {
        if (message === last) updates[message.id] = { enter: isOwn(message, currentUserId) ? "own" : "live", swaps: 0 };
      } else if (before !== next.get(message.id)) {
        updates[message.id] = { enter: null, swaps: 1 };
      }
    }
    if (Object.keys(updates).length === 0) return;
    setMotion((current) => {
      const merged = { ...current };
      for (const [id, update] of Object.entries(updates)) {
        const existing = current[id] ?? NONE;
        merged[id] =
          update.swaps > 0
            ? { enter: existing.enter, swaps: existing.swaps + 1 }
            : { enter: update.enter, swaps: existing.swaps };
      }
      return merged;
    });
  }, [messages, currentUserId, active]);

  return useCallback((message: ThreadMessage) => motion[message.id] ?? NONE, [motion]);
}
