// Grassroots -- My entries (inside the Grassroots page, under "My teams and invitations"). Frames: "5 My entries"
// populated (desktop 7780:164592, mobile 7780:164765), Withdraw confirmation (7780:164850 / 7780:165022) and empty
// (7780:165106 / 7780:165243). Signed-in organisers only: the page mounts it only with a session.
//
// Real data: GET /users/me/tournament-entries and DELETE /teams/:teamId/tournament-entries/:entryId. Each row is a
// team the visitor runs, a tournament, the area and the status; a rejected entry shows the admin's note as written.
// No person appears. Withdraw is offered on a submitted or approved entry; the server refuses it once the tournament
// is running, and that refusal is shown as it comes. TRN-3C adds the Players section under each approved entry.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import {
  getMyTournamentEntries,
  withdrawTournamentEntry,
  type MyTournamentEntry,
} from "../../../api/tournaments";
import LoadingState from "../../../components/loading/LoadingState";
import "../GrassrootsPage.css";
import "../Roster.css";
import TournamentPlayersPanel from "./TournamentPlayersPanel";
import { EntryPill, messageOf, type LoadState } from "./tournamentShared";

export default function MyEntriesSection({ token }: { token: string }) {
  const [state, setState] = useState<LoadState>("loading");
  const [entries, setEntries] = useState<MyTournamentEntry[]>([]);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setEntries(await getMyTournamentEntries(token));
      setState("loaded");
    } catch {
      setState("error");
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function withdraw(entry: MyTournamentEntry) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await withdrawTournamentEntry(token, entry.teamId, entry.id);
      setMessage(`${entry.teamName} is withdrawn from ${entry.tournamentName}.`);
      setConfirming(null);
    } catch (err) {
      setError(messageOf(err, "Couldn't withdraw that entry."));
    } finally {
      await load();
      setBusy(false);
    }
  }

  return (
    <section className="grassroots-section" aria-labelledby="my-entries-title" id="my-entries">
      <div className="grassroots-section__head">
        <h2 className="grassroots-section__title" id="my-entries-title">
          My entries
        </h2>
      </div>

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

      {state === "loading" && <LoadingState variant="section" label="Loading your entries…" />}
      {state === "error" && (
        <p className="roster-panel__text roster-panel__text--error" role="alert">
          Couldn&rsquo;t load your entries. Please try again shortly.
        </p>
      )}
      {state === "loaded" && entries.length === 0 && (
        <p className="roster-panel__text">
          You have not entered a team in a tournament yet. <Link to="/grassroots/tournaments">See tournaments</Link>
        </p>
      )}

      {state === "loaded" && entries.length > 0 && (
        <ul className="roster-list">
          {entries.map((entry) => {
            const canWithdraw = entry.status === "submitted" || entry.status === "approved";
            return (
              <li className="tn-entry" key={entry.id}>
                <div className="tn-entry__row">
                  <span className="tn-entry__text">
                    <Link to={`/grassroots/tournaments/${entry.tournamentId}`} className="tn-entry__name">
                      {entry.tournamentName}
                    </Link>
                    <span className="roster-person__note">
                      {entry.teamName} · {entry.areaLabel}: {entry.areaName}
                    </span>
                  </span>
                  <span className="tn-entry__right">
                    <EntryPill status={entry.status} />
                    {canWithdraw && (
                      <button
                        type="button"
                        className="roster-button"
                        disabled={busy}
                        aria-label={`Withdraw ${entry.teamName} from ${entry.tournamentName}`}
                        onClick={() => {
                          setConfirming(entry.id);
                          setError(null);
                          setMessage(null);
                        }}
                      >
                        Withdraw
                      </button>
                    )}
                  </span>
                </div>

                {entry.status === "rejected" && entry.decisionNote && (
                  <p className="tn-note">Note from the admin: {entry.decisionNote}</p>
                )}

                {confirming === entry.id && (
                  <div className="tn-withdraw" role="group" aria-label="Confirm withdrawal">
                    <h3 className="tn-heading">
                      Withdraw {entry.teamName} from {entry.tournamentName}?
                    </h3>
                    <p className="tn-meta">
                      Its entry in {entry.areaName} will be removed from the tournament. You can enter again while
                      registration is open.
                    </p>
                    <div className="tn-actions">
                      <button
                        type="button"
                        className="grassroots-btn grassroots-btn--primary"
                        disabled={busy}
                        onClick={() => void withdraw(entry)}
                      >
                        {busy ? "Withdrawing…" : "Withdraw entry"}
                      </button>
                      <button
                        type="button"
                        className="grassroots-btn grassroots-btn--secondary"
                        disabled={busy}
                        onClick={() => setConfirming(null)}
                      >
                        Keep entry
                      </button>
                    </div>
                  </div>
                )}

                {/* TRN-3C: the players of an approved entry (frames 7821:169849 and its states). */}
                {entry.status === "approved" && <TournamentPlayersPanel token={token} entry={entry} />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
