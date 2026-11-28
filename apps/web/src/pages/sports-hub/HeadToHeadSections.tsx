// Match Centre H2H tab (Figma 756:11): each team's last matches, the previous meetings
// and the head-to-head record. "Last matches" shows only when the API sent them.
import { useState } from "react";
import { Link } from "react-router";
import type { HeadToHead, MatchSummary, TeamRef } from "../../api/sports";
import { formatDate } from "../../lib/formatDate";
import { safeImageUrl } from "../../lib/safeImageUrl";
import { monogramFor, phaseLabel } from "./format";
import { averageGoals, newestFirst, resultFor, type FormResult } from "./h2h";

const SHOWN = 5;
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
            <Link to={`/sports-hub/matches/${m.id}`} className="mc-h2h-row">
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

interface HeadToHeadSectionsProps {
  data: HeadToHead;
  homeTeam: TeamRef;
  awayTeam: TeamRef;
}

export default function HeadToHeadSections({ data, homeTeam, awayTeam }: HeadToHeadSectionsProps) {
  const [showAll, setShowAll] = useState(false);
  const { aggregate, recentForm } = data;
  const meetings = newestFirst(data.meetings);

  const form = [
    { team: homeTeam, matches: newestFirst(recentForm?.home ?? []).slice(0, SHOWN) },
    { team: awayTeam, matches: newestFirst(recentForm?.away ?? []).slice(0, SHOWN) },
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
        ({ team, matches }, i) =>
          matches.length > 0 && (
            <section key={i} className="mc-section">
              <h3 className="mc-band">Last matches: {team.name}</h3>
              <Rows matches={matches} teamId={team.id} />
            </section>
          ),
      )}

      {aggregate.played === 0 ? (
        <p className="mc-status">No previous meetings between these two teams yet.</p>
      ) : (
        <>
          <section className="mc-section">
            <h3 className="mc-band">Head to head</h3>
            <Rows matches={showAll ? meetings : meetings.slice(0, SHOWN)} />
            {!showAll && meetings.length > SHOWN && (
              <button type="button" className="mc-retry mc-h2h-more" onClick={() => setShowAll(true)}>
                See more
              </button>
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
