// The players on one entry, for staff (TRN-3C). Frames: "Admin — Entry players" populated, editor (7828:175969) and empty
// (7828:176220). Route: /tournaments/:id/entries/:entryId/players. Editor, moderator and superadmin (the API's own list).
//
// WHAT IT SHOWS. A username and a status for each player, and a count tile per status. Nothing else about a person: no date
// of birth, no age, no contact detail, no guardian detail and no reject reason (the API sends none of them, and this page
// reads only the username, the public name and the clearance). Read-only: staff do not add or remove players here.
//
// WHERE THE API DIFFERS FROM THE FRAMES. The frames draw an "Added" status and a "Removed" tile. The API has seven
// clearance values and no "Added" (a player who is added and waiting is one of the awaiting values), and its list leaves out
// removed players, so there is no "Added" tile and a "Removed" tile only if the API ever counts one. The four tiles the
// empty frame draws (Cleared, Awaiting age proof, Awaiting guardian, Awaiting player) are always drawn; the others only when
// they are not zero. The team's name comes from the entries list that links here (router state); the API's players read
// does not return it.
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import SectionTitle from "../../layout/SectionTitle";
import { AdminApiError } from "../../api/adminClient";
import { CLEARANCE_LABELS, CLEARANCE_ORDER, getTournament, listEntryPlayers, type Clearance, type EntryPlayers, type TournamentDetail } from "../../api/tournaments";
import "../contest/contest.css";
import "./tournaments.css";
import { ErrorCallout, messageOf } from "./tournamentShared";

/** The tiles the empty frame draws; every other status only shows a tile when something has it. */
const ALWAYS: Clearance[] = ["cleared", "awaiting_age_proof", "awaiting_guardian", "awaiting_player_consent"];

const CHIP_CLASS: Partial<Record<Clearance, string>> = {
  cleared: "tn-chip tn-chip--cleared",
  awaiting_age_proof: "tn-chip tn-chip--waiting",
  awaiting_guardian: "tn-chip tn-chip--waiting",
  awaiting_player_consent: "tn-chip tn-chip--waiting",
  consent_withdrawn: "tn-chip tn-chip--alert",
  not_eligible: "tn-chip tn-chip--alert",
  removed: "tn-chip tn-chip--muted",
};

export default function EntryPlayersPage() {
  const { id = "", entryId = "" } = useParams();
  const location = useLocation();
  const teamName = (location.state as { teamName?: string } | null)?.teamName;
  const [data, setData] = useState<EntryPlayers | null>(null);
  const [tournament, setTournament] = useState<TournamentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    setNotFound(false);
    getTournament(id)
      .then((t) => live && setTournament(t))
      .catch(() => undefined);
    listEntryPlayers(id, entryId)
      .then((result) => live && setData(result))
      .catch((err: unknown) => {
        if (!live) return;
        if (err instanceof AdminApiError && err.status === 404) setNotFound(true);
        else setError(messageOf(err, "We couldn’t load the players."));
      })
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [id, entryId, attempt]);

  const subtitle = [teamName, tournament?.name].filter(Boolean).join(" · ");
  const tiles = data ? CLEARANCE_ORDER.filter((c) => ALWAYS.includes(c) || data.counts.byClearance[c] > 0) : [];

  return (
    <>
      <AdminPageHeader title="Tournaments" />
      <div className="ct-page">
        <div className="ct-back">
          <Link to={`/tournaments/${encodeURIComponent(id)}/entries`}>‹ Back to entries</Link>
        </div>
        <div>
          <SectionTitle>Players on this entry</SectionTitle>
          {subtitle ? <p className="ct-note">{subtitle}</p> : null}
        </div>

        {loading ? <p className="ct-loading">Loading players…</p> : null}
        {notFound ? <ErrorCallout message="This entry was not found." /> : null}
        {error ? (
          <div>
            <ErrorCallout message={error} />
            <button type="button" className="ct-link ct-link--button" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </div>
        ) : null}

        {data ? (
          <>
            <ul className="tn-tiles" aria-label="Players by status">
              {tiles.map((c) => (
                <li key={c} className="tn-tile">
                  <span className="tn-tile__count">{data.counts.byClearance[c]}</span>
                  <span className="tn-tile__label">{CLEARANCE_LABELS[c]}</span>
                </li>
              ))}
            </ul>

            {data.players.length === 0 ? (
              <div className="ct-card tn-empty">
                <h2 className="ct-card__title">No players on this entry yet</h2>
                <p className="ct-note">The team manager adds players from their team page.</p>
              </div>
            ) : (
              <>
                <div className="ct-table tn-players" role="table" aria-label="Players on this entry">
                  <div className="ct-table__row ct-table__row--head" role="row">
                    <span role="columnheader">Username</span>
                    <span role="columnheader">Status</span>
                  </div>
                  {data.players.map((p) => (
                    <div className="ct-table__row" role="row" key={p.playerId}>
                      <span className="ct-cell--primary" role="cell">
                        {p.username ?? p.publicName ?? "Unnamed player"}
                      </span>
                      <span role="cell">
                        <span className={CHIP_CLASS[p.clearance]}>{CLEARANCE_LABELS[p.clearance]}</span>
                      </span>
                    </div>
                  ))}
                </div>
                <p className="ct-note">This page shows usernames and statuses only. It shows no dates and no contact details.</p>
              </>
            )}
          </>
        ) : null}
      </div>
    </>
  );
}
