// The per-person part of Settings > Notification Preferences > Muted accounts (sprint-6/muted-accounts-list;
// Decision Log #905). The three switches above it are the original leaf; this is the list of people you muted
// one by one. The Figma frames draw only the switches, so this list, its empty state and its failure lines are
// code-only (docs/muted-accounts-list-report.md). It follows the Blocked users list (BlockedUsersPage.tsx) and
// reuses its list styles.
//
// Data: GET /users/:id/mutes (your own list, newest first, keyset paginated): { id, publicName }. No date.
// Unmute is DELETE /users/:id/mute, immediate with no confirmation: the row leaves the list. A mute only
// stops NEW like, comment and follow notifications from that person; it is not a block.
//
// The Figma-style row asks for an @username; the endpoint returns only the public name (the username, or
// "Soccernity member" until the profile is complete, #369), so that one line is the name and no second line
// repeats it.
import { useCallback, useEffect, useRef, useState } from "react";
import { getMutedUsers, unmuteUser, type MutedUserEntry } from "../../api/users";
import { decodeAccessToken, getStoredAccessToken } from "../../lib/session";
import "../../styles/socialControls.css";
import "./BlockedUsersPage.css";
import "./MutedAccountsList.css";
import LoadingState from "../../components/loading/LoadingState";
import DefaultAvatar from "../../components/DefaultAvatar/DefaultAvatar";

export default function MutedAccountsList() {
  const token = getStoredAccessToken();
  const myId = token ? decodeAccessToken(token)?.sub : undefined;

  const [items, setItems] = useState<MutedUserEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [unmuting, setUnmuting] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // "Try again" repeats the request that last ran (first page, or the page "Load more" asked for).
  const lastCursor = useRef<string | undefined>(undefined);

  const load = useCallback(
    async (after?: string) => {
      if (!token || !myId) return;
      lastCursor.current = after;
      setLoading(true);
      setLoadError(null);
      try {
        const page = await getMutedUsers(token, myId, after);
        setItems((prev) => (after ? [...prev, ...page.items] : page.items));
        setCursor(page.nextCursor);
      } catch {
        setLoadError("Couldn’t load the people you’ve muted.");
      } finally {
        setLoading(false);
      }
    },
    [token, myId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  if (!token || !myId) return null;

  async function unmute(entry: MutedUserEntry) {
    if (!token || unmuting) return;
    setUnmuting(entry.id);
    setActionError(null);
    try {
      await unmuteUser(token, entry.id);
      setItems((prev) => prev.filter((row) => row.id !== entry.id));
    } catch {
      setActionError(`Couldn’t unmute ${entry.publicName}. Try again.`);
    } finally {
      setUnmuting(null);
    }
  }

  return (
    <section className="muted-list" aria-labelledby="muted-list-title">
      <h3 id="muted-list-title" className="muted-list__title">
        People you’ve muted
      </h3>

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
        <LoadingState variant="section" className="settings-status" label="Loading the people you’ve muted…" />
      )}

      {!loadError && !loading && items.length === 0 && (
        <p className="muted-list__empty">You haven’t muted anyone.</p>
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
              </div>
              <button
                type="button"
                className="blocked-users__unblock"
                onClick={() => void unmute(entry)}
                disabled={unmuting !== null}
                aria-label={`Unmute ${entry.publicName}`}
              >
                Unmute
              </button>
            </li>
          ))}
        </ul>
      )}

      {actionError && (
        <p className="settings-status" role="alert">
          {actionError}
        </p>
      )}

      {cursor && !loading && !loadError && (
        <button type="button" className="blocked-users__more" onClick={() => void load(cursor)}>
          Load more
        </button>
      )}
    </section>
  );
}
