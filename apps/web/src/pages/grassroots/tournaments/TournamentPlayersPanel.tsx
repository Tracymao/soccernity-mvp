// Grassroots -- the Players section under an approved entry (TRN-3C). Frames: "Manager — Players" populated (desktop
// 7821:169849, mobile 7821:170090), empty (7821:170252 / 7821:170387), remove confirmation (7821:170434 / 7821:170606),
// guardian link sent again (7821:170693 / 7821:170867), rate limit (7821:170956 / 7821:171131) and "guardian cannot be
// asked yet" (7821:171221 / 7821:171391). Mounted by MyEntriesSection under each APPROVED entry.
//
// Real data: GET /teams/:teamId/tournament-entries/:entryId/players, DELETE .../:playerId and POST
// .../:playerId/resend-consent (api/tournamentPlayers.ts). Each row is a public name and a clearance, and nothing else:
// no age, no date of birth, no contact. The manager is never told who is a minor. The one place the status itself
// leaks it ("Awaiting guardian") is the API's own clearance vocabulary, drawn as the frame draws it.
//
// The server's refusals are shown as it words them, including the rate-limit answer to a resend and "This player's
// guardian can't be asked yet." Nothing here invents a reason.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import LoadingState from "../../../components/loading/LoadingState";
import {
  listTournamentPlayers,
  removeTournamentPlayer,
  resendGuardianLink,
  type TournamentPlayerRow,
} from "../../../api/tournamentPlayers";
import type { MyTournamentEntry } from "../../../api/tournaments";
import "../GrassrootsPage.css";
import "../Roster.css";
import { ClearanceChip, PlayerAvatar, canAddPlayers, closedPlayersMessage } from "./tournamentPlayerShared";
import { messageOf, type LoadState } from "./tournamentShared";

type RowNote = { id: string; kind: "ok" | "error"; text: string };

export const addPlayersPath = (entryId: string) => `/grassroots/tournaments/entries/${encodeURIComponent(entryId)}/players/add`;

export default function TournamentPlayersPanel({ token, entry }: { token: string; entry: MyTournamentEntry }) {
  const [state, setState] = useState<LoadState>("loading");
  const [players, setPlayers] = useState<TournamentPlayerRow[]>([]);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<RowNote | null>(null);

  const load = useCallback(async () => {
    try {
      setPlayers(await listTournamentPlayers(token, entry.teamId, entry.id));
      setState("loaded");
    } catch {
      setState("error");
    }
  }, [token, entry.teamId, entry.id]);

  useEffect(() => {
    void load();
  }, [load]);

  // A "removed" row is a person who has since left the team: it is listed, with its chip, and has no controls.
  const counted = players.filter((p) => p.clearance !== "removed");
  const cleared = counted.filter((p) => p.clearance === "cleared").length;
  // No count line when there is nobody to count: the panel below already says there are no players.
  const countLine = counted.length === 0 ? null : `${cleared} of ${counted.length} players cleared`;

  async function remove(player: TournamentPlayerRow) {
    setBusy(player.id);
    setNote(null);
    try {
      await removeTournamentPlayer(token, entry.teamId, entry.id, player.id);
      setConfirming(null);
    } catch (err) {
      setNote({ id: player.id, kind: "error", text: messageOf(err, "Couldn’t remove that player.") });
      setConfirming(null);
    } finally {
      await load();
      setBusy(null);
    }
  }

  async function resend(player: TournamentPlayerRow) {
    setBusy(player.id);
    setNote(null);
    try {
      await resendGuardianLink(token, entry.teamId, entry.id, player.id);
      setNote({ id: player.id, kind: "ok", text: "We’ve emailed the guardian a new link. The old link no longer works." });
    } catch (err) {
      setNote({ id: player.id, kind: "error", text: messageOf(err, "Couldn’t send the link.") });
    } finally {
      setBusy(null);
    }
  }

  // Players can only be added while the tournament is a draft or open; after that the button is not offered.
  const canAdd = canAddPlayers(entry.tournamentStatus);
  const label = (player: TournamentPlayerRow) => player.username ?? player.publicName;

  return (
    <section className="tp-players" aria-labelledby={`tp-players-${entry.id}`}>
      <div className="grassroots-section__head">
        <h3 className="grassroots-section__title" id={`tp-players-${entry.id}`}>
          Players
        </h3>
        {state === "loaded" && countLine ? <span className="tn-count">{countLine}</span> : null}
      </div>
      <p className="tn-meta">A player can play once they are cleared. A player is cleared when their age proof and approval are done.</p>

      {state === "loading" && <LoadingState variant="section" label="Loading the players…" />}
      {state === "error" && (
        <div className="tn-stack">
          <p className="roster-panel__text roster-panel__text--error" role="alert">
            Couldn&rsquo;t load the players. Please try again shortly.
          </p>
          <button type="button" className="roster-button" onClick={() => void load()}>
            Try again
          </button>
        </div>
      )}

      {state === "loaded" && players.length === 0 && (
        <div className="tn-panel">
          <h4 className="tn-heading">No players yet</h4>
          <p className="tn-meta">
            {canAdd
              ? "Add players from your team\u2019s roster. Each player has to be cleared before they can play."
              : closedPlayersMessage(entry.tournamentStatus)}
          </p>
          {canAdd && (
            <Link to={addPlayersPath(entry.id)} className="grassroots-btn grassroots-btn--primary grassroots-btn--inline">
              Add players
            </Link>
          )}
        </div>
      )}

      {state === "loaded" && players.length > 0 && (
        <>
          {canAdd && (
            <div>
              <Link to={addPlayersPath(entry.id)} className="grassroots-btn grassroots-btn--primary grassroots-btn--inline">
                Add players
              </Link>
            </div>
          )}
          <ul className="roster-list">
            {players.map((player) => {
              const name = label(player);
              const removed = player.clearance === "removed";
              const rowNote = note?.id === player.id ? note : null;
              return (
                <li key={player.id} className="tp-row">
                  <div className="roster-row">
                    <span className="roster-person">
                      <PlayerAvatar />
                      <span className="roster-person__text">
                        <span className="roster-person__name">{name}</span>
                      </span>
                    </span>
                    <span className="tn-entry__right">
                      <ClearanceChip clearance={player.clearance} />
                      {player.clearance === "awaiting_guardian" && (
                        <button
                          type="button"
                          className="roster-button"
                          disabled={busy === player.id}
                          aria-label={`Send the guardian link again for ${name}`}
                          onClick={() => void resend(player)}
                        >
                          Send the guardian link again
                        </button>
                      )}
                      {!removed && confirming !== player.id && (
                        <button
                          type="button"
                          className="roster-button"
                          disabled={busy === player.id}
                          aria-label={`Remove ${name}`}
                          onClick={() => {
                            setConfirming(player.id);
                            setNote(null);
                          }}
                        >
                          Remove
                        </button>
                      )}
                      {confirming === player.id && (
                        <>
                          <button
                            type="button"
                            className="roster-button roster-button--primary"
                            disabled={busy === player.id}
                            onClick={() => void remove(player)}
                          >
                            {busy === player.id ? "Removing…" : `Yes, remove ${name}`}
                          </button>
                          <button type="button" className="roster-button" disabled={busy === player.id} onClick={() => setConfirming(null)}>
                            Keep
                          </button>
                        </>
                      )}
                    </span>
                  </div>
                  {rowNote && (
                    <p className={rowNote.kind === "ok" ? "tn-note" : "tn-error"} role={rowNote.kind === "ok" ? "status" : "alert"}>
                      {rowNote.text}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
