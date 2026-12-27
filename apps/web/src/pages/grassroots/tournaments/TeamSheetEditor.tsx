// Grassroots -- name the players for one match (TRN-4D). Frames: Team sheet 7856:181477 desktop / 7856:182274 mobile, a player
// who is no longer cleared 7856:181674 / 7856:182382, over the limit 7856:181872 / 7856:182491, closed 7856:182081 / 7856:182611.
// Opened from a fixture of an approved entry (EntryMatchesPanel).
//
// Real data: GET and PUT .../matches/:matchId/team-sheet (api/tournamentMatches.ts) and the entry's players
// (api/tournamentPlayers.ts). Only a player the API calls `cleared` can be picked. A player already on the sheet who is no longer
// cleared comes back with no name and is drawn as "Player withdrawn"; that row is dropped from the list sent on save, and the
// page says so. Names are usernames (`username ?? publicName`); no age, birth date or real name exists in either response.
//
// Differences from the frames, all because the API does not return the data: the frame's "N of 14 allowed" count is "N picked"
// (the manager route returns no maximum), so the "over the limit" state is the server's own refusal, shown as it words it.
// The page checks only what it can know: a shirt number is a whole number from 1 to 99, and no two picked players share one.
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getManagerTeamSheet,
  saveManagerTeamSheet,
  type ManagerMatch,
  type ManagerTeamSheet,
} from "../../../api/tournamentMatches";
import { listTournamentPlayers, type TournamentPlayerRow } from "../../../api/tournamentPlayers";
import type { MyTournamentEntry } from "../../../api/tournaments";
import LoadingState from "../../../components/loading/LoadingState";
import "../GrassrootsPage.css";
import "../Roster.css";
import { orderedSides } from "./EntryMatchesPanel";
import { matchMeta } from "./matchShared";
import { kickoffLong, zoneLine } from "./matchTime";
import { PlayerAvatar } from "./tournamentPlayerShared";
import { messageOf, type LoadState } from "./tournamentShared";
import "./matches.css";

const personName = (p: TournamentPlayerRow) => p.username ?? p.publicName;

/** The API's range (tournament-match.constants.ts). */
const MIN_SHIRT_NUMBER = 1;
const MAX_SHIRT_NUMBER = 99;

export default function TeamSheetEditor({
  token,
  entry,
  match,
  timezone,
  onBack,
}: {
  token: string;
  entry: MyTournamentEntry;
  match: ManagerMatch;
  timezone: string;
  onBack: () => void;
}) {
  const [state, setState] = useState<LoadState>("loading");
  const [sheet, setSheet] = useState<ManagerTeamSheet | null>(null);
  const [roster, setRoster] = useState<TournamentPlayerRow[]>([]);
  /** Picked player id -> the shirt number as typed ("" for none). */
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const adopt = useCallback((next: ManagerTeamSheet) => {
    setSheet(next);
    const map: Record<string, string> = {};
    for (const p of next.players) if (p.cleared) map[p.tournamentPlayerId] = p.shirtNumber === null ? "" : String(p.shirtNumber);
    setPicked(map);
  }, []);

  useEffect(() => {
    let live = true;
    setState("loading");
    Promise.all([
      getManagerTeamSheet(token, entry.teamId, entry.id, match.id),
      listTournamentPlayers(token, entry.teamId, entry.id),
    ])
      .then(([s, players]) => {
        if (!live) return;
        setRoster(players);
        adopt(s);
        setState("loaded");
      })
      .catch((err) => {
        if (!live) return;
        setError(messageOf(err, "Couldn’t load the team sheet."));
        setState("error");
      });
    return () => {
      live = false;
    };
  }, [token, entry.teamId, entry.id, match.id, adopt]);

  const open = sheet?.open ?? false;
  const withdrawn = useMemo(() => (sheet ? sheet.players.filter((p) => !p.cleared) : []), [sheet]);
  // Offered: every cleared player on the roster, plus a cleared sheet player the roster read did not list (named from the sheet).
  const rows = useMemo(() => {
    const out = roster.filter((p) => p.clearance === "cleared").map((p) => ({ id: p.id, name: personName(p) }));
    for (const p of sheet?.players ?? []) {
      if (p.cleared && !out.some((o) => o.id === p.tournamentPlayerId)) out.push({ id: p.tournamentPlayerId, name: p.username ?? "Player" });
    }
    return out;
  }, [roster, sheet]);

  const pickedIds = Object.keys(picked);
  const sides = orderedSides(entry, match);
  const when = kickoffLong(match.scheduledAt, timezone);

  function toggle(id: string, on: boolean) {
    setSaved(false);
    setError(null);
    setPicked((current) => {
      const next = { ...current };
      if (on) next[id] = next[id] ?? "";
      else delete next[id];
      return next;
    });
  }

  function validate(): { tournamentPlayerId: string; shirtNumber: number | null }[] | string {
    const out: { tournamentPlayerId: string; shirtNumber: number | null }[] = [];
    const seen = new Set<number>();
    for (const row of rows) {
      const raw = picked[row.id];
      if (raw === undefined) continue;
      const t = raw.trim();
      if (t === "") {
        out.push({ tournamentPlayerId: row.id, shirtNumber: null });
        continue;
      }
      if (!/^\d+$/.test(t)) return `Shirt numbers are whole numbers. Check ${row.name}.`;
      const n = Number(t);
      if (n < MIN_SHIRT_NUMBER || n > MAX_SHIRT_NUMBER) return `Shirt numbers must be different whole numbers from ${MIN_SHIRT_NUMBER} to ${MAX_SHIRT_NUMBER}.`;
      if (seen.has(n)) return `Two players have shirt number ${n}. Each number can be used once.`;
      seen.add(n);
      out.push({ tournamentPlayerId: row.id, shirtNumber: n });
    }
    return out;
  }

  async function save() {
    const checked = validate();
    if (typeof checked === "string") {
      setError(checked);
      setSaved(false);
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      adopt(await saveManagerTeamSheet(token, entry.teamId, entry.id, match.id, checked));
      setSaved(true);
    } catch (err) {
      setError(messageOf(err, "Couldn’t save the team sheet."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tn-stack">
      <button type="button" className="tm-link" onClick={onBack}>
        ← Matches
      </button>
      <section className="tm-card" aria-label="Match">
        <span className="tn-meta">{[matchMeta(match, true), when && `${when} ${zoneLine(timezone)}`].filter(Boolean).join(" · ")}</span>
        <p className="tm-scoreline">
          <span>{sides[0].name}</span>
          <span className="tm-scoreline__score" aria-hidden="true">
            v
          </span>
          <span>{sides[1].name}</span>
        </p>
      </section>

      {state === "loading" && <LoadingState variant="section" label="Loading the team sheet…" />}
      {state === "error" && (
        <p className="tm-note tm-note--error" role="alert">
          {error}
        </p>
      )}

      {state === "loaded" && sheet && (
        <>
          <h4 className="tn-heading">Team sheet for {entry.teamName}</h4>
          {!open && (
            <p className="tm-note" role="status">
              The team sheet is closed.
            </p>
          )}
          <p className="tn-meta" aria-live="polite">
            {pickedIds.length} picked
          </p>

          {rows.length === 0 && withdrawn.length === 0 ? (
            <p className="tn-meta">No cleared players yet. Players appear here once they are cleared for the tournament.</p>
          ) : (
            <ul className="tm-list" aria-label="Players">
              {rows.map((row) => {
                const isPicked = picked[row.id] !== undefined;
                if (!open && !isPicked) {
                  return (
                    <li className="tm-sheet-row" key={row.id}>
                      <PlayerAvatar />
                      <span className="tm-sheet-row__name">{row.name}</span>
                    </li>
                  );
                }
                return (
                  <li className="tm-sheet-row" key={row.id}>
                    <input
                      type="checkbox"
                      id={`ts-${row.id}`}
                      checked={isPicked}
                      disabled={!open || busy}
                      onChange={(e) => toggle(row.id, e.target.checked)}
                      aria-label={`${row.name} on the team sheet`}
                    />
                    <PlayerAvatar />
                    <label className="tm-sheet-row__name" htmlFor={`ts-${row.id}`}>
                      {row.name}
                    </label>
                    {isPicked &&
                      (open ? (
                        <input
                          className="tm-shirt"
                          inputMode="numeric"
                          autoComplete="off"
                          placeholder="No."
                          aria-label={`Shirt number for ${row.name}`}
                          value={picked[row.id]}
                          disabled={busy}
                          onChange={(e) => {
                            setSaved(false);
                            setError(null);
                            setPicked({ ...picked, [row.id]: e.target.value });
                          }}
                        />
                      ) : (
                        picked[row.id] !== "" && <span className="tm-sheet-row__sub">No. {picked[row.id]}</span>
                      ))}
                  </li>
                );
              })}
              {withdrawn.map((p) => (
                <li className="tm-sheet-row" key={p.tournamentPlayerId}>
                  <PlayerAvatar />
                  <span className="tm-sheet-row__name">
                    <span>Player withdrawn</span>
                    <span className="tm-sheet-row__sub">{open ? "Removed from this sheet when you save." : "No longer cleared."}</span>
                  </span>
                  <span className="tm-withdrawn-chip">Withdrawn</span>
                </li>
              ))}
            </ul>
          )}

          {error && (
            <p className="tm-note tm-note--error" role="alert">
              {error}
            </p>
          )}
          {saved && (
            <p className="tm-note" role="status">
              Team sheet saved.
            </p>
          )}
          {open && (
            <div className="tn-actions">
              <button type="button" className="grassroots-btn grassroots-btn--primary" onClick={() => void save()} disabled={busy}>
                {busy ? "Saving…" : "Save team sheet"}
              </button>
              <button type="button" className="grassroots-btn grassroots-btn--secondary" onClick={onBack} disabled={busy}>
                Cancel
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
