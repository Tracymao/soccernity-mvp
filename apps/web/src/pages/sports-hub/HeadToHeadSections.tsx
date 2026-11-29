// Match Centre H2H tab (Figma 756:11): each team's last matches, the previous meetings
// and the head-to-head record. "Last matches" shows only when the API sent them.
// CH-H27: each list grows five at a time from its own "See more".
import { useState } from "react";
import { Link } from "react-router";
import { getTeamRecentMatches, type HeadToHead, type MatchSummary, type TeamRef } from "../../api/sports";
import { formatDate } from "../../lib/formatDate";
import { safeImageUrl } from "../../lib/safeImageUrl";
import { monogramFor, phaseLabel } from "./format";
import { averageGoals, newestFirst, resultFor, type FormResult } from "./h2h";
import { fromMatchState } from "./matchBack";
import { SPORTS_LOAD_ERROR } from "../../api/sportsLoadError";

const STEP = 5;
const RESULT_WORD: Record<FormResult, string> = { W: "Win", D: "Draw", L: "Loss" };

function Crest({ team }: { team: TeamRef }) {
  const logo = safeImageUrl(team.logo);
  return logo ? (
    <img className="mc-h2h-crest" src={logo} alt="" aria-hidden="true" />
  ) : (
    <span className="mc-h2h-crest mc-h2h-crest--mono" aria-hidden="true">
      {monogramFor(team.name)}
    </span>
  );
}

// `teamId` adds that team's W, D or L pill.
function Rows({ matches, teamId }: { matches: MatchSummary[]; teamId?: string }) {
  return (
    <ul className="mc-h2h-list">
      {matches.map((m) => {
        const result = teamId ? resultFor(m, teamId) : null;
        return (
          <li key={m.id}>
            <Link to={`/sports-hub/matches/${m.id}`} state={fromMatchState} className="mc-h2h-row">
              <span className="mc-h2h-row__meta">
                <span>{formatDate(m.kickoffTime)}</span>
                <span>{m.competition}</span>
              </span>
              <span className="mc-h2h-row__team mc-h2h-row__team--home">
                <span>{m.homeTeam.name}</span>
                <Crest team={m.homeTeam} />
              </span>
              <span className="mc-h2h-row__score">
                {m.status === "finished" ? `${m.homeScore ?? "-"} – ${m.awayScore ?? "-"}` : phaseLabel(m)}
              </span>
              <span className="mc-h2h-row__team">
                <Crest team={m.awayTeam} />
                <span>{m.awayTeam.name}</span>
              </span>
              {result ? (
                <span className={`mc-h2h-result mc-h2h-result--${result}`}>
                  <span aria-hidden="true">{result}</span>
                  <span className="mc-visually-hidden">{RESULT_WORD[result]}</span>
                </span>
              ) : (
                <span />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function SeeMore({ subject, busy, onClick }: { subject: string; busy?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="mc-retry mc-h2h-more" disabled={busy} aria-busy={busy} onClick={onClick}>
      {busy ? "Loading…" : "See more"}
      <span className="mc-visually-hidden"> {subject}</span>
    </button>
  );
}

// The first five come with the head-to-head read; older ones are only fetched when asked for.
function LastMatches({ team, first }: { team: TeamRef; first: MatchSummary[] }) {
  const [older, setOlder] = useState<MatchSummary[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(0);
  const [load, setLoad] = useState<"idle" | "loading" | "error">("idle");

  const shown = new Set(first.map((m) => m.id));
  const matches = newestFirst([...first, ...older.filter((m) => !shown.has(m.id))]);

  function more() {
    if (nextOffset === null) return;
    setLoad("loading");
    getTeamRecentMatches(team.id, { offset: nextOffset, exclude: [...shown] })
      .then((page) => {
        setOlder((current) => [...current, ...page.items.filter((m) => !current.some((c) => c.id === m.id))]);
        setNextOffset(page.nextOffset);
        setLoad("idle");
      })
      .catch(() => setLoad("error"));
  }

  return (
    <section className="mc-section">
      <h3 className="mc-band">Last matches: {team.name}</h3>
      <Rows matches={matches} teamId={team.id} />
      {load === "error" ? (
        <>
          <p className="mc-status mc-status--error mc-h2h-error" role="alert">
            {SPORTS_LOAD_ERROR}
          </p>
          <button type="button" className="mc-retry mc-h2h-more" onClick={more}>
            Try again
          </button>
        </>
      ) : (
        nextOffset !== null && <SeeMore subject={`matches for ${team.name}`} busy={load === "loading"} onClick={more} />
      )}
    </section>
  );
}

interface HeadToHeadSectionsProps {
  data: HeadToHead;
  homeTeam: TeamRef;
  awayTeam: TeamRef;
}

export default function HeadToHeadSections({ data, homeTeam, awayTeam }: HeadToHeadSectionsProps) {
  const [visible, setVisible] = useState(STEP);
  const { aggregate, recentForm } = data;
  const meetings = newestFirst(data.meetings);

  const form = [
    { team: homeTeam, matches: newestFirst(recentForm?.home ?? []).slice(0, STEP) },
    { team: awayTeam, matches: newestFirst(recentForm?.away ?? []).slice(0, STEP) },
  ];
  const tally = [
    { key: "home", count: aggregate.homeTeamWins, label: `${homeTeam.name} wins` },
    { key: "draw", count: aggregate.draws, label: "Draws" },
    { key: "away", count: aggregate.awayTeamWins, label: `${awayTeam.name} wins` },
  ];
  const figures: [string, string | number | undefined][] = [
    ["Goals", `${aggregate.homeTeamGoals} – ${aggregate.awayTeamGoals}`],
    ["Both teams scored", aggregate.bothTeamsScored],
    ["Average goals per meeting", averageGoals(aggregate)],
    [
      "Clean sheets",
      aggregate.cleanSheetsHome === undefined || aggregate.cleanSheetsAway === undefined
        ? undefined
        : `${aggregate.cleanSheetsHome} – ${aggregate.cleanSheetsAway}`,
    ],
  ];

  return (
    <div className="mc-h2h">
      {form.map(
        ({ team, matches }, i) => matches.length > 0 && <LastMatches key={i} team={team} first={matches} />,
      )}

      {aggregate.played === 0 ? (
        <p className="mc-status">No previous meetings between these two teams yet.</p>
      ) : (
        <>
          <section className="mc-section">
            <h3 className="mc-band">Head to head</h3>
            <Rows matches={meetings.slice(0, visible)} />
            {meetings.length > visible && (
              <SeeMore subject="head to head meetings" onClick={() => setVisible((n) => n + STEP)} />
            )}
          </section>

          <section className="mc-section">
            <h3 className="mc-band">Head to head record</h3>
            <div className="mc-card mc-h2h-record">
              <ul className="mc-h2h-tally">
                {tally.map((t) => (
                  <li key={t.key}>
                    <span className={`mc-swatch mc-swatch--${t.key}`} aria-hidden="true" />
                    <strong>{t.count}</strong>
                    <span>{t.label}</span>
                  </li>
                ))}
              </ul>
              <div className="mc-h2h-split" role="img" aria-label={tally.map((t) => `${t.label}: ${t.count}`).join(", ")}>
                {tally.map(
                  (t) =>
                    t.count > 0 && (
                      <span key={t.key} className={`mc-h2h-split__part mc-swatch--${t.key}`} style={{ flexGrow: t.count }} />
                    ),
                )}
              </div>
              <dl className="mc-h2h-figures">
                {figures.map(
                  ([label, value]) =>
                    value !== undefined && (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ),
                )}
              </dl>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
