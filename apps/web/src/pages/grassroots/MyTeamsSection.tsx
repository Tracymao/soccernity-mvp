// CH-H35: "My teams and invitations" above the browse list. Hidden when there is nothing to show, and when the
// read fails (the browse list below does not depend on it).
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import {
  acceptInvitation,
  declineInvitation,
  getMyTeams,
  type MyTeam,
  type MyTeams,
} from "../../api/grassrootsRoster";
import "./Roster.css";

function TeamLine({ team, note }: { team: MyTeam; note: string }) {
  return (
    <span className="roster-person__text">
      <Link to={`/grassroots/${team.id}`} className="roster-person__name">
        {team.name}
      </Link>
      <span className="roster-person__note">
        {team.city} • {note}
      </span>
    </span>
  );
}

export default function MyTeamsSection({ token }: { token: string }) {
  const [mine, setMine] = useState<MyTeams | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setMine(await getMyTeams(token));
    } catch {
      setMine(null);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function answer(work: () => Promise<unknown>, done?: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await work();
      setMessage(done ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      await load();
      setBusy(false);
    }
  }

  if (!mine) return null;
  const total = mine.running.length + mine.playing.length + mine.invitations.length + mine.requests.length;
  // Declining the only invitation empties the list; the section stays so the confirmation can be read.
  if (total === 0 && !message) return null;

  return (
    <section className="grassroots-section" aria-labelledby="my-teams-title">
      <h2 className="grassroots-section__title" id="my-teams-title">
        My teams and invitations
      </h2>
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
      <ul className="roster-list">
        {mine.invitations.map((entry) => (
          <li className="roster-row" key={entry.membershipId}>
            <TeamLine team={entry.team} note="Invited you to play" />
            <span className="roster-row__actions">
              <button
                type="button"
                className="roster-button roster-button--primary"
                disabled={busy}
                aria-label={`Accept invitation from ${entry.team.name}`}
                onClick={() =>
                  answer(
                    () => acceptInvitation(token, entry.team.id, entry.membershipId),
                    "You have joined the team.",
                  )
                }
              >
                Accept
              </button>
              <button
                type="button"
                className="roster-button"
                disabled={busy}
                aria-label={`Decline invitation from ${entry.team.name}`}
                onClick={() =>
                  answer(() => declineInvitation(token, entry.team.id, entry.membershipId), "Invitation declined.")
                }
              >
                Decline
              </button>
            </span>
          </li>
        ))}
        {mine.running.map((team) => (
          <li className="roster-row" key={`run-${team.id}`}>
            <TeamLine team={team} note="You run this team" />
          </li>
        ))}
        {mine.playing.map((entry) => (
          <li className="roster-row" key={entry.membershipId}>
            <TeamLine team={entry.team} note="You play for this team" />
          </li>
        ))}
        {mine.requests.map((entry) => (
          <li className="roster-row" key={entry.membershipId}>
            <TeamLine
              team={entry.team}
              note={
                entry.status === "awaiting_guardian"
                  ? "Waiting for your parent or guardian [COPY PENDING LEGAL REVIEW]"
                  : "Waiting for the organiser"
              }
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
