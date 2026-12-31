// Shared Join / Leave control for Banter Rooms (BanterPage.tsx list rows
// and BanterRoomPage.tsx). Mirrors clubs/ClubJoinButton.tsx's exact
// shape -- the same "act, then trust the real response" pattern
// PostCard.tsx uses for like/save: the button starts from the room's
// real per-caller `joined` field (BanterService's Decision Log #154
// pattern), and after a click hands the endpoint's own returned state
// (`result.joined`, `result.memberCount`) back to the parent via
// onToggled. POST/DELETE /banter-rooms/:id/join are both idempotent
// server-side, so a redundant click is harmless.
//
// Unlike ClubJoinButton, a 403 here can mean the caller is a
// restricted-pending minor (GuardianConsentGuard is on both routes,
// Section 5.7/8.3 name "joining a Banter Room" literally) -- surfaced
// verbatim via BanterApiError's message rather than a generic fallback,
// same as PostComposer.tsx's consent-guard handling.
//
// B-117 (Decision Log #404 item 10, open-forum model): on the ROOM PAGE
// the same two endpoints are only the "My Bants" bookmark -- joining is
// no longer a gate on posting or commenting. `variant="bookmark"` swaps
// the wording (Add to My Bants / In My Bants) for that page only; the
// room LIST keeps "Join" / "Leave" so nothing else changes.
//
// A room that is not active takes nobody new (founder decision 2026-12-30): with `closed`, someone who has not
// joined is offered no button at all, on the list and on the room page. Someone who has joined can still leave or
// remove it; the button then goes away and `onGone` gives the page the chance to place keyboard focus.
//
// A page that was open before the room was deactivated still shows the button. When the server refuses the join or
// add, the refusal shows under it and the room is read again: if it is no longer active, `onClosed` lets the page
// update in place. The button goes (focus is placed through `onGone`) and the refusal stays. The room's status
// decides this, never the wording of the refusal. A failed second read changes nothing.
import { useRef, useState } from "react";
import { getRoomById, joinRoom, leaveRoom, BanterApiError, type BanterRoom } from "../../api/banter";
import { WriteRefusalNotice, specificWriteRefusal, type WriteRefusal } from "../community/writeRefusal";

interface BanterJoinButtonProps {
  accessToken: string;
  roomId: string;
  joined: boolean;
  onToggled: (next: { joined: boolean; memberCount: number }) => void;
  className?: string;
  variant?: "join" | "bookmark";
  /** The room is not active: it can be left or removed, never joined or added. */
  closed?: boolean;
  /** The button has gone from a closed room and focus was on it: move focus somewhere nearby. */
  onGone?: (button: HTMLElement) => void;
  /** A join or add was refused and the room, read again, is no longer active. */
  onClosed?: (room: BanterRoom) => void;
}

export default function BanterJoinButton({
  accessToken,
  roomId,
  joined,
  onToggled,
  className,
  variant = "join",
  closed = false,
  onGone,
  onClosed,
}: BanterJoinButtonProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<WriteRefusal | null>(null);
  const bookmark = variant === "bookmark";

  async function readAgainAfterRefusal() {
    if (!onClosed) return;
    let room: BanterRoom;
    try {
      room = await getRoomById(accessToken, roomId);
    } catch {
      return;
    }
    if (room.status === "active") return;
    const root = rootRef.current;
    if (!room.joined && root) {
      // Move focus before the button is removed, and only when the person has not moved on.
      const active = document.activeElement;
      if (active === document.body || active === root.querySelector("button")) onGone?.(root);
    }
    onClosed(room);
  }

  async function toggle() {
    if (pending) return;
    setPending(true);
    setError(null);
    setRefusal(null);
    try {
      const result = joined ? await leaveRoom(accessToken, roomId) : await joinRoom(accessToken, roomId);
      onToggled({ joined: result.joined, memberCount: result.memberCount });
      const root = rootRef.current;
      if (closed && !result.joined && root) {
        // Only when the person has not moved on: a disabled button can leave focus on the body.
        const active = document.activeElement;
        if (active === document.body || root.contains(active)) onGone?.(root);
      }
    } catch (err) {
      // Only an answer from the server is a refusal; a failed connection has no status.
      const refused = err instanceof BanterApiError && err.status !== undefined && err.status >= 400 && err.status < 500;
      if (!joined && refused) void readAgainAfterRefusal();
      const reason = specificWriteRefusal(err);
      if (reason) {
        setRefusal(reason);
        return;
      }
      setError(
        err instanceof BanterApiError
          ? err.message
          : bookmark
            ? joined
              ? "Couldn't remove this room from My Bants."
              : "Couldn't add this room to My Bants."
            : joined
              ? "Couldn't leave that room."
              : "Couldn't join that room.",
      );
    } finally {
      setPending(false);
    }
  }

  const label = bookmark
    ? pending
      ? joined
        ? "Removing…"
        : "Adding…"
      : joined
        ? "In My Bants"
        : "Add to My Bants"
    : pending
      ? joined
        ? "Leaving…"
        : "Joining…"
      : joined
        ? "Leave"
        : "Join";
  const buttonClass = bookmark
    ? joined
      ? "banter-join__button banter-join__button--saved"
      : "banter-join__button banter-join__button--add"
    : joined
      ? "banter-join__button banter-join__button--leave"
      : "banter-join__button";

  // Nothing to offer on a closed room, unless there is a refusal that still has to say why the button went.
  const buttonGone = closed && !joined;
  if (buttonGone && !refusal && !error) return null;

  return (
    <div ref={rootRef} className={className ? `banter-join ${className}` : "banter-join"}>
      {!buttonGone && (
        <button
          type="button"
          className={buttonClass}
          onClick={toggle}
          disabled={pending}
          aria-pressed={joined}
          title={bookmark && joined ? "Remove from My Bants" : undefined}
        >
          {bookmark && !pending && (
            <span className="banter-join__glyph" aria-hidden="true">
              {joined ? "✓" : "+"}
            </span>
          )}
          {label}
        </button>
      )}
      {refusal && (
        <WriteRefusalNotice
          refusal={refusal}
          verb={bookmark ? "add rooms to My Bants" : "join rooms"}
          className="banter-join__error"
        />
      )}
      {error && (
        <p className="banter-join__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
