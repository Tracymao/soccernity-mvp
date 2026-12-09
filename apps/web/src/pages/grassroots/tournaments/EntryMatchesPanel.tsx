// Grassroots -- Players | Fixtures | Team sheet under an approved entry (TRN-4D). Frames: Manager Fixtures 7856:181036
// desktop / 7856:181350 mobile, empty 7856:181214 / 7856:181430; Team sheet 7856:181477 / 7856:182274, player withdrawn
// 7856:181674 / 7856:182382, over the limit 7856:181872 / 7856:182491, closed 7856:182081 / 7856:182611; Result and report
// 7857:181810 to 7857:182681. Mounted by MyEntriesSection in place of the Players panel alone; "Players" is the first tab, so
// the TRN-3C section is exactly as it was until the manager opens another tab.
//
// Real data: GET /teams/:teamId/tournament-entries/:entryId/matches (the entry's PUBLISHED matches, the tournament's time
// zone), GET and PUT .../matches/:matchId/team-sheet and POST .../matches/:matchId/dispute (api/tournamentMatches.ts).
// Nothing here is kept in browser storage, and a report's note lives in component state until it is sent.
import { useCallback, useEffect, useState } from "react";
import { listManagerMatches, type ManagerMatch } from "../../../api/tournamentMatches";
import type { MyTournamentEntry } from "../../../api/tournaments";
import LoadingState from "../../../components/loading/LoadingState";
import "../GrassrootsPage.css";
import "../Roster.css";
import { MatchStatusChip, groupByDay, matchMeta, penaltiesLine, scoreText, sideLabel } from "./matchShared";
import { kickoffLabel, zoneLine } from "./matchTime";
import ResultReport from "./ResultReport";
import TeamSheetEditor from "./TeamSheetEditor";
import TournamentPlayersPanel from "./TournamentPlayersPanel";
import { messageOf } from "./tournamentShared";
import "./matches.css";

type Tab = "players" | "fixtures" | "sheet";
const TABS: { key: Tab; label: string }[] = [
  { key: "players", label: "Players" },
  { key: "fixtures", label: "Fixtures" },
  { key: "sheet", label: "Team sheet" },
];

/** The two sides in the order the match is played: home first. The entry's own team is named by the entry, not the API. */
export function orderedSides(entry: Pick<MyTournamentEntry, "teamName">, m: ManagerMatch) {
  const own = { name: entry.teamName, slot: false };
  const other = { name: sideLabel(m.opponent), slot: m.opponent.teamName === null };
  const ownScore = scoreText(m.result, m.side);
  const otherScore = scoreText(m.result, m.side === "home" ? "away" : "home");
  return m.side === "home"
    ? [
        { ...own, score: ownScore },
        { ...other, score: otherScore },
      ]
    : [
        { ...other, score: otherScore },
        { ...own, score: ownScore },
      ];
}

export default function EntryMatchesPanel({ token, entry }: { token: string; entry: MyTournamentEntry }) {
  const [tab, setTab] = useState<Tab>("players");
  const [state, setState] = useState<"idle" | "loading" | "loaded" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<ManagerMatch[]>([]);
  const [zone, setZone] = useState("UTC");
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);

  const load = useCallback(async () => {
    // A re-read after a change keeps the screen as it is; only the first read shows the loading state.
    setState((s) => (s === "loaded" ? s : "loading"));
    try {
      const page = await listManagerMatches(token, entry.teamId, entry.id);
      setMatches(page.items);
      setZone(page.timezone);
      setState("loaded");
    } catch (err) {
      setError(messageOf(err, "Couldn’t load your fixtures."));
      setState("error");
    }
  }, [token, entry.teamId, entry.id]);

  // Read once, the first time Fixtures or Team sheet is opened.
  useEffect(() => {
    if (tab !== "players" && state === "idle") void load();
  }, [tab, state, load]);

  const open = (key: Tab) => {
    setTab(key);
    setSheetFor(null);
    setReportFor(null);
  };

  const openFixture = (m: ManagerMatch) => {
    if (m.result) {
      setReportFor(m.id);
    } else {
      setTab("sheet");
      setSheetFor(m.id);
    }
  };

  const sheetMatch = matches.find((m) => m.id === sheetFor) ?? null;
  const reportMatch = matches.find((m) => m.id === reportFor) ?? null;

  const body = () => {
    if (tab === "players") return <TournamentPlayersPanel token={token} entry={entry} />;
    if (state === "loading" || state === "idle") return <LoadingState variant="section" label="Loading your fixtures…" />;
    if (state === "error") {
      return (
        <div className="tn-stack">
          <p className="roster-panel__text roster-panel__text--error" role="alert">
            {error}
          </p>
          <button type="button" className="roster-button" onClick={() => void load()}>
            Try again
          </button>
        </div>
      );
    }
    if (tab === "sheet" && sheetMatch) {
      return <TeamSheetEditor token={token} entry={entry} match={sheetMatch} timezone={zone} onBack={() => setSheetFor(null)} />;
    }
    if (tab === "fixtures" && reportMatch) {
      return (
        <ResultReport
          token={token}
          entry={entry}
          match={reportMatch}
          timezone={zone}
          onBack={() => setReportFor(null)}
          onChanged={() => void load()}
        />
      );
    }
    if (matches.length === 0) {
      return (
        <div className="tn-panel">
          <h4 className="tn-heading">No fixtures yet</h4>
          <p className="tn-meta">Your fixtures appear here once the organisers have published them.</p>
        </div>
      );
    }
    const list = tab === "sheet" ? matches.filter((m) => m.status !== "cancelled") : matches;
    return (
      <div className="tn-stack">
        <p className="tm-note-line">Times are in {zoneLine(zone)}.</p>
        {tab === "sheet" && <p className="tn-meta">Choose a match to name the players for.</p>}
        {groupByDay(list, zone).map((group) => (
          <div className="tm-day" key={group.key}>
            <h4 className="tm-day__heading">{group.heading}</h4>
            <ul className="tm-list">
              {group.items.map((m) => {
                const sides = orderedSides(entry, m);
                const pens = penaltiesLine(m.result);
                return (
                  <li className="tm-mrow" key={m.id}>
                    <div className="tm-row__when">
                      <span className="tm-row__time">{kickoffLabel(m.scheduledAt, zone) || "Time to be confirmed"}</span>
                      <span className="tm-row__meta">{[matchMeta(m, true), m.venueName].filter(Boolean).join(" · ")}</span>
                    </div>
                    <div className="tm-row__teams">
                      {sides.map((s, i) => (
                        <span className="tm-team" key={i}>
                          <span className={`tm-team__name${s.slot ? " tm-team__name--slot" : ""}`}>{s.name}</span>
                          <span className="tm-team__score">{s.score}</span>
                        </span>
                      ))}
                      {pens && <span className="tm-note-line">{pens}</span>}
                      {m.result?.type === "walkover" && <span className="tm-note-line">Walkover</span>}
                    </div>
                    <div className="tm-mrow__actions">
                      <MatchStatusChip status={m.status} tournamentFinished={entry.tournamentStatus === "finished"} />
                      {tab === "fixtures" && m.status !== "cancelled" && (
                        <button type="button" className="tm-link" onClick={() => openFixture(m)}>
                          {m.result ? "Result" : "Team sheet"}
                        </button>
                      )}
                      {tab === "sheet" && (
                        <button type="button" className="tm-link" onClick={() => setSheetFor(m.id)}>
                          Team sheet
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="tn-stack">
      <div className="tm-subtabs" role="tablist" aria-label={`${entry.teamName} in ${entry.tournamentName}`}>
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`tm-tab-${entry.id}-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls={`tm-panel-${entry.id}`}
            className="tm-subtab"
            onClick={() => open(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`tm-panel-${entry.id}`} aria-labelledby={`tm-tab-${entry.id}-${tab}`}>
        {body()}
      </div>
    </div>
  );
}
