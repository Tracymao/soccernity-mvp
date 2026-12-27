// Settings > Privacy > Blocked users (build register B-108; Decision Log #396,
// #402 item 4, #404 item 8, #411 item 5). Route: /settings/privacy/blocked.
// Figma: list 6705:26172 (desktop) / 6706:26580 (mobile), empty 6705:26427 /
// 6706:26650, Unblock confirmation 6705:26659 / 6706:26697.
//
// Data: GET /users/:id/blocks (the caller's own list, newest first, keyset
// paginated): { id, publicName, reason }. There is NO date (#404 item 8) and
// the reason is the blocker's own private note, shown only here. Unblock is
// DELETE /users/:id/block behind a confirmation; it does NOT restore the
// follows the block removed. Both calls need authentication only (a
// restricted-pending or unverified account can still manage its blocks).
//
// The Figma rows also show an @handle; the endpoint returns only the public
// name (username, else display name), so no second line is drawn.
//
// The Unblock dialog (Decision Log #776): focus moves to Cancel (the safer default) on open and stays
// inside until it closes, Escape closes it (not while the request runs), and focus returns to the
// "Unblock" button that opened it, or to the page heading when that row is gone because the unblock
// worked. While the request runs both buttons are disabled, so focus rests on the dialog itself and
// comes back to Cancel if the request fails. The trap is lib/useFocusTrap.ts.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { UsersApiError, getBlockedUsers, unblockUser, type BlockedUserEntry } from "../../api/users";
import { decodeAccessToken, getStoredAccessToken } from "../../lib/session";
import "../../styles/socialControls.css";
import "./BlockedUsersPage.css";
import LoadingState from "../../components/loading/LoadingState";
import { useFocusTrap } from "../../lib/useFocusTrap";
import DefaultAvatar from "../../components/DefaultAvatar/DefaultAvatar";

export default function BlockedUsersPage() {
  const token = getStoredAccessToken();
  const myId = token ? decodeAccessToken(token)?.sub : undefined;

  const [items, setItems] = useState<BlockedUserEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<BlockedUserEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  // The cursor of the request that last ran, so "Try again" repeats that same request (the first page,
  // or the page "Load more" asked for) instead of starting the list over.
  const lastCursor = useRef<string | undefined>(undefined);
  // Focus management for the Unblock dialog.
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const load = useCallback(
    async (after?: string) => {
      if (!token || !myId) return;
      lastCursor.current = after;
      setLoading(true);
      setLoadError(null);
      try {
        const page = await getBlockedUsers(token, myId, after);
        setItems((prev) => (after ? [...prev, ...page.items] : page.items));
        setCursor(page.nextCursor);
      } catch (err) {
        setLoadError(err instanceof UsersApiError ? err.message : "Couldn't load your blocked users.");
      } finally {
        setLoading(false);
      }
    },
    [token, myId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useFocusTrap({
    active: confirming !== null,
    containerRef: dialogRef,
    initialFocus: () => cancelRef.current,
    onEscape: () => {
      if (!busy) setConfirming(null);
    },
    returnTarget: () => openerRef.current,
    fallbackTarget: () => headingRef.current,
    // This dialog never scrolled focus into place with preventScroll; the shared hook defaults to it, so it opts out.
    preventScroll: false,
  });

  // Both buttons are disabled while the request runs, which would drop focus to the page behind the
  // scrim: park it on the dialog, and put it back on Cancel when the request fails and the dialog stays.
  useEffect(() => {
    if (!confirming) return;
    if (busy) dialogRef.current?.focus();
    else if (document.activeElement === dialogRef.current || document.activeElement === document.body) {
      cancelRef.current?.focus();
    }
  }, [busy, confirming]);

  if (!token || !myId) {
    return (
      <p className="settings-status" role="status">
        Log in to manage blocked users. <Link to="/login">Log in</Link>
      </p>
    );
  }

  async function confirmUnblock() {
    if (!confirming || !token) return;
    setBusy(true);
    setActionError(null);
    try {
      await unblockUser(token, confirming.id);
      setItems((prev) => prev.filter((entry) => entry.id !== confirming.id));
      setConfirming(null);
    } catch (err) {
      setActionError(err instanceof UsersApiError ? err.message : "Couldn't unblock that user.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-page blocked-users">
      <Link to="/settings/privacy" className="blocked-users__back">
        <span aria-hidden="true">&lsaquo;</span> Privacy
      </Link>

      <div>
        <h2 className="settings-page__title" ref={headingRef} tabIndex={-1}>
          Blocked users
        </h2>
        <p className="settings-page__lead">
          You can unblock someone at any time. Unblocking does not restore follows.
        </p>
      </div>

      {loadError && (
        <div className="blocked-users__error">
          <p className="settings-status" role="alert">
            {loadError}
          </p>
          <button type="button" className="blocked-users__retry" onClick={() => void load(lastCursor.current)}>
            Try again
          </button>
        </div>
      )}

      {!loadError && loading && items.length === 0 && (
        <LoadingState variant="section" className="settings-status" label="Loading your blocked users…" />
      )}

      {!loadError && !loading && items.length === 0 && (
        <div className="blocked-users__empty">
          <span className="blocked-users__empty-icon" aria-hidden="true">
            ⊘
          </span>
          <p className="blocked-users__empty-title">No blocked users</p>
          <p className="blocked-users__empty-body">
            When you block someone, they will appear here so you can unblock them.
          </p>
        </div>
      )}

      {items.length > 0 && (
        <ul className="blocked-users__list">
          {items.map((entry) => (
            <li key={entry.id} className="blocked-users__row">
              <span className="blocked-users__avatar" aria-hidden="true">
                <DefaultAvatar />
              </span>
              <div className="blocked-users__identity">
                <p className="blocked-users__name">{entry.publicName}</p>
                {entry.reason && <p className="blocked-users__reason">Reason: {entry.reason}</p>}
              </div>
              <button
                type="button"
                className="blocked-users__unblock"
                onClick={(event) => {
                  openerRef.current = event.currentTarget;
                  setActionError(null);
                  setConfirming(entry);
                }}
                aria-label={`Unblock ${entry.publicName}`}
              >
                Unblock
              </button>
            </li>
          ))}
        </ul>
      )}

      {cursor && !loading && (
        <button type="button" className="blocked-users__more" onClick={() => void load(cursor)}>
          Load more
        </button>
      )}

      {confirming && (
        <div className="blocked-users__scrim" onClick={() => !busy && setConfirming(null)}>
          <div
            className="blocked-users__dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="unblock-title"
            aria-describedby="unblock-desc"
            ref={dialogRef}
            tabIndex={-1}
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="unblock-title" className="blocked-users__dialog-title">
              Unblock {confirming.publicName}?
            </h3>
            <p id="unblock-desc" className="blocked-users__dialog-body">
              They will be able to see your posts again, and you will see theirs. Follows that were removed when you
              blocked them are not restored.
            </p>
            {actionError && (
              <p className="settings-status" role="alert">
                {actionError}
              </p>
            )}
            <div className="blocked-users__dialog-actions">
              <button
                type="button"
                className="blocked-users__unblock"
                ref={cancelRef}
                onClick={() => setConfirming(null)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="blocked-users__unblock blocked-users__unblock--primary"
                onClick={() => void confirmUnblock()}
                disabled={busy}
              >
                {busy ? "Unblocking…" : "Unblock"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
