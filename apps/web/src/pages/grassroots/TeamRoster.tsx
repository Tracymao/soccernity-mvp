// CH-H35: the "Players" section of the team page. Display only: every rule (who may join, invite, approve or
// remove; under-18 and guardian approval; blocks; limits) is enforced by the API. No Figma frame exists yet.
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import {
  acceptInvitation,
  approveRequest,
  declineInvitation,
  declineRequest,
  getMyMembership,
  getPending,
  getRoster,
  invitePlayer,
  removeMember,
  requestToJoin,
  resendGuardianEmail,
  ROSTER_POSITIONS,
  setMyPosition,
  type MyMembership,
  type PendingPerson,
  type RosterPage,
  type RosterPerson,
  type RosterPosition,
} from "../../api/grassrootsRoster";
import { searchUsers, type SearchUserResult } from "../../api/search";
import Skeleton from "../../components/loading/Skeleton";
import "./Roster.css";
import DefaultAvatar from "../../components/DefaultAvatar/DefaultAvatar";
import AvatarPicture from "../../components/DefaultAvatar/AvatarPicture";

const POSITION_LABELS: Record<RosterPosition, string> = {
  goalkeeper: "Goalkeeper",
  defender: "Defender",
  midfielder: "Midfielder",
  forward: "Forward",
};

const PENDING_LABELS: Record<PendingPerson["status"], string> = {
  invited: "Invited. Waiting for their answer.",
  requested: "Asked to join.",
  awaiting_confirmation: "You approved this. Waiting for final confirmation.",
};

function Person({ person, note }: { person: RosterPerson; note?: string }) {
  return (
    <span className="roster-person">
      {person.avatarUrl ? (
        <AvatarPicture src={person.avatarUrl} className="roster-person__avatar" frameClassName="roster-person__avatar" />
      ) : (
        <span className="roster-person__avatar" aria-hidden="true">
          <DefaultAvatar />
        </span>
      )}
      <span className="roster-person__text">
        <Link to={`/users/${person.userId}`} className="roster-person__name">
          {person.publicName}
        </Link>
        {note && <span className="roster-person__note">{note}</span>}
      </span>
    </span>
  );
}

function RosterPlaceholder() {
  return (
    <div role="status">
      <span className="sn-visually-hidden">Loading players…</span>
      {[0, 1, 2].map((row) => (
        <div className="roster-row" key={row} aria-hidden="true">
          <span className="roster-person">
            <Skeleton variant="circle" width={40} height={40} />
            <Skeleton width={140} />
          </span>
        </div>
      ))}
    </div>
  );
}

interface TeamRosterProps {
  token: string;
  teamId: string;
  teamName: string;
  myId: string | null;
  isOrganiser: boolean;
  // A team with no organiser takes no new players.
  hasOrganiser: boolean;
}

export default function TeamRoster({ token, teamId, teamName, myId, isOrganiser, hasOrganiser }: TeamRosterProps) {
  const [roster, setRoster] = useState<RosterPage | null>(null);
  const [mine, setMine] = useState<MyMembership | null>(null);
  const [pending, setPending] = useState<PendingPerson[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [page, own, waiting] = await Promise.all([
        getRoster(token, teamId),
        getMyMembership(token, teamId),
        isOrganiser ? getPending(token, teamId) : Promise.resolve({ items: [] }),
      ]);
      setRoster(page);
      setMine(own);
      setPending(waiting.items);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [token, teamId, isOrganiser]);

  useEffect(() => {
    void load();
  }, [load]);

  // Every control goes through here: one at a time, the server's own wording on refusal, then a fresh read.
  async function act(work: () => Promise<unknown>, done?: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await work();
      setMessage(done ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setRemoving(null);
      await load();
      setBusy(false);
    }
  }

  async function loadMore() {
    if (!roster?.nextCursor) return;
    setBusy(true);
    try {
      const next = await getRoster(token, teamId, roster.nextCursor);
      setRoster({ ...next, items: [...roster.items, ...next.items] });
    } catch {
      setError("Couldn't load more players.");
    } finally {
      setBusy(false);
    }
  }

  const membership = mine?.membership ?? null;

  return (
    <section className="grassroots-section" aria-labelledby="roster-title">
      <div className="grassroots-section__head">
        <h2 className="grassroots-section__title" id="roster-title">
          Players
        </h2>
        {roster && roster.count > 0 && (
          <span className="grassroots-section__count">
            {roster.count} {roster.count === 1 ? "player" : "players"}
          </span>
        )}
      </div>

      {!roster && !failed && <RosterPlaceholder />}
      {failed && (
        <div className="roster-panel">
          <p className="roster-panel__text" role="alert">
            Couldn&rsquo;t load this team&rsquo;s players.
          </p>
          <button type="button" className="roster-button" onClick={() => void load()}>
            Try again
          </button>
        </div>
      )}

      {roster && mine && !isOrganiser && myId && (
        <div className="roster-panel">
          {!membership && hasOrganiser && (
            <>
              {mine.needsGuardian && (
                <p className="roster-panel__text">
                  If the organiser says yes, we will ask your parent or guardian before you appear on the team.
                </p>
              )}
              <button
                type="button"
                className="roster-button roster-button--primary"
                disabled={busy}
                onClick={() => act(() => requestToJoin(token, teamId), "Your request has been sent.")}
              >
                Join this team
              </button>
            </>
          )}
          {membership?.status === "requested" && (
            <>
              <p className="roster-panel__text">Your request is waiting for the organiser.</p>
              <button
                type="button"
                className="roster-button"
                disabled={busy}
                onClick={() => act(() => removeMember(token, teamId, myId), "Your request has been withdrawn.")}
              >
                Withdraw request
              </button>
            </>
          )}
          {membership?.status === "awaiting_guardian" && (
            <>
              <p className="roster-panel__text">
                We have emailed your parent or guardian. You will appear on the team once they approve. The link works
                for 72 hours.
              </p>
              <button
                type="button"
                className="roster-button"
                disabled={busy}
                onClick={() => act(() => resendGuardianEmail(token, teamId), "We have sent the email again.")}
              >
                Send the email again
              </button>
              <button
                type="button"
                className="roster-button"
                disabled={busy}
                onClick={() => act(() => removeMember(token, teamId, myId), "Your request has been withdrawn.")}
              >
                Withdraw request
              </button>
            </>
          )}
          {membership?.status === "invited" && (
            <>
              <p className="roster-panel__text">You have been invited to play for {teamName}.</p>
              <button
                type="button"
                className="roster-button roster-button--primary"
                disabled={busy}
                onClick={() => act(() => acceptInvitation(token, teamId, membership.id), "You have joined the team.")}
              >
                Accept invitation
              </button>
              <button
                type="button"
                className="roster-button"
                disabled={busy}
                onClick={() => act(() => declineInvitation(token, teamId, membership.id), "Invitation declined.")}
              >
                Decline invitation
              </button>
            </>
          )}
          {membership?.status === "active" && (
            <>
              <label className="roster-field">
                <span className="roster-field__label">Your position (optional)</span>
                <select
                  className="roster-field__control"
                  value={membership.position ?? ""}
                  disabled={busy}
                  onChange={(event) => {
                    const position = (event.target.value || null) as RosterPosition | null;
                    void act(() => setMyPosition(token, teamId, position), "Position saved.");
                  }}
                >
                  <option value="">Not set</option>
                  {ROSTER_POSITIONS.map((position) => (
                    <option key={position} value={position}>
                      {POSITION_LABELS[position]}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="roster-button"
                disabled={busy}
                onClick={() => act(() => removeMember(token, teamId, myId), "You have left the team.")}
              >
                Leave team
              </button>
            </>
          )}
        </div>
      )}

      {message && (
        <p className="roster-panel__text" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="roster-panel__text roster-panel__text--error" role="alert">
          {error}
        </p>
      )}

      {roster && roster.items.length === 0 && (
        <p className="roster-panel__text">No players on this team yet.</p>
      )}
      {roster && roster.items.length > 0 && (
        <>
          <p className="roster-panel__text">
            Anyone signed in to Soccernity can see this list.
          </p>
          <ul className="roster-list">
            {roster.items.map((player) => (
              <li className="roster-row" key={player.userId}>
                <Person person={player} note={player.position ? POSITION_LABELS[player.position] : undefined} />
                {isOrganiser &&
                  (removing === player.userId ? (
                    <span className="roster-row__actions">
                      <button
                        type="button"
                        className="roster-button roster-button--primary"
                        disabled={busy}
                        onClick={() => act(() => removeMember(token, teamId, player.userId), "Player removed.")}
                      >
                        Yes, remove {player.publicName}
                      </button>
                      <button type="button" className="roster-button" onClick={() => setRemoving(null)}>
                        Keep
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="roster-button"
                      disabled={busy}
                      aria-label={`Remove ${player.publicName}`}
                      onClick={() => setRemoving(player.userId)}
                    >
                      Remove
                    </button>
                  ))}
              </li>
            ))}
          </ul>
        </>
      )}
      {roster?.nextCursor && (
        <button type="button" className="roster-button" disabled={busy} onClick={() => void loadMore()}>
          Load more players
        </button>
      )}

      {isOrganiser && roster && (
        <>
          {pending.length > 0 && (
            <>
              <h3 className="roster-subtitle">Waiting</h3>
              <ul className="roster-list">
                {pending.map((row) => (
                  <li className="roster-row" key={row.membershipId}>
                    <Person person={row} note={PENDING_LABELS[row.status]} />
                    <span className="roster-row__actions">
                      {row.status === "requested" && (
                        <button
                          type="button"
                          className="roster-button roster-button--primary"
                          disabled={busy}
                          aria-label={`Approve ${row.publicName}`}
                          onClick={() => act(() => approveRequest(token, teamId, row.userId), "Request approved.")}
                        >
                          Approve
                        </button>
                      )}
                      <button
                        type="button"
                        className="roster-button"
                        disabled={busy}
                        aria-label={`${row.status === "invited" ? "Cancel invitation to" : "Decline"} ${row.publicName}`}
                        onClick={() =>
                          row.status === "invited"
                            ? act(() => removeMember(token, teamId, row.userId), "Invitation cancelled.")
                            : act(() => declineRequest(token, teamId, row.userId), "Request declined.")
                        }
                      >
                        {row.status === "invited" ? "Cancel invitation" : "Decline"}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <InviteForm
            busy={busy}
            onInvite={(username) => act(() => invitePlayer(token, teamId, username), `Invitation sent to ${username}.`)}
          />
        </>
      )}
    </section>
  );
}

// Finds people with the existing people search (usernames only), adults only: under-18s cannot be invited.
function InviteForm({ busy, onInvite }: { busy: boolean; onInvite: (username: string) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchUserResult[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  async function find(event: FormEvent) {
    event.preventDefault();
    setSearchError(null);
    setResults(null);
    const q = query.trim().replace(/^@/, "");
    if (q.length < 2) {
      setSearchError("Type at least 2 letters of a username.");
      return;
    }
    try {
      setResults((await searchUsers(q, undefined, 5, { adultsOnly: true })).items);
    } catch {
      setSearchError("Couldn't search just now. Please try again.");
    }
  }

  return (
    <div className="roster-invite">
      <h3 className="roster-subtitle">Invite a player</h3>
      <p className="roster-panel__text">
        You can invite adults by username. Anyone under 18 has to ask to join themselves.
      </p>
      <form className="roster-invite__form" onSubmit={find} noValidate>
        <label className="roster-field">
          <span className="roster-field__label">Username</span>
          <input
            className="roster-field__control"
            type="search"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <button type="submit" className="roster-button">
          Search
        </button>
      </form>
      {searchError && (
        <p className="roster-panel__text roster-panel__text--error" role="alert">
          {searchError}
        </p>
      )}
      {results && results.length === 0 && (
        <p className="roster-panel__text" role="status">
          No one found with that username.
        </p>
      )}
      {results && results.length > 0 && (
        <ul className="roster-list">
          {results.map((user) => (
            <li className="roster-row" key={user.id}>
              <span className="roster-person__name">{user.publicName}</span>
              <button
                type="button"
                className="roster-button"
                disabled={busy}
                aria-label={`Invite ${user.publicName}`}
                onClick={() => onInvite(user.publicName)}
              >
                Invite
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
