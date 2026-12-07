// The standings card list (TRN-4D). Frames: Tables, six groups 7859:183745 desktop / 7859:184927 mobile; one area of three
// teams 7859:184667 / 7859:185508. Presentational: it draws what the API computed (position, points, form) and works out
// nothing. Columns are the tournament's own table: P W D L GF GA GD Pts and Form. The points line under the tables comes
// from the stage's own pointsWin, pointsDraw and pointsLoss; nothing here knows 3, 1 or 0, a group size or a team count.
//
// Differences from the frames: the public table does not say how many places go through, so the frame's green "Goes
// through to the next stage" shading and its legend are not drawn.
import type { PublicStandings, StandingsTable } from "../../../api/tournamentMatches";
import "./matches.css";

const FORM_WORD: Record<string, string> = { W: "Won", D: "Drawn", L: "Lost" };

function Table({ table, headingLevel }: { table: StandingsTable; headingLevel: 2 | 3 }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const title = table.groupLabel ?? "Table";
  return (
    <section className="tm-table-card" aria-label={title}>
      <Heading className="tn-heading">{title}</Heading>
      <div className="tm-table-wrap">
        <table className="tm-table">
          <caption className="sn-visually-hidden">{title}</caption>
          <thead>
            <tr>
              <th scope="col">
                <abbr title="Position">#</abbr>
              </th>
              <th scope="col" className="tm-table__team">
                Team
              </th>
              <th scope="col"><abbr title="Played">P</abbr></th>
              <th scope="col"><abbr title="Won">W</abbr></th>
              <th scope="col"><abbr title="Drawn">D</abbr></th>
              <th scope="col"><abbr title="Lost">L</abbr></th>
              <th scope="col"><abbr title="Goals for">GF</abbr></th>
              <th scope="col"><abbr title="Goals against">GA</abbr></th>
              <th scope="col"><abbr title="Goal difference">GD</abbr></th>
              <th scope="col"><abbr title="Points">Pts</abbr></th>
              <th scope="col">Form</th>
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r, i) => (
              <tr key={`${i}-${r.teamName}`}>
                <td>{r.position}</td>
                <td className="tm-table__team">
                  {r.teamName}
                  {r.tiedUnresolved && <span className="tm-note-line"> Level on every tie-break</span>}
                </td>
                <td>{r.played}</td>
                <td>{r.won}</td>
                <td>{r.drawn}</td>
                <td>{r.lost}</td>
                <td>{r.goalsFor}</td>
                <td>{r.goalsAgainst}</td>
                <td>{r.goalDifference > 0 ? `+${r.goalDifference}` : r.goalDifference}</td>
                <td className="tm-table__pts">{r.points}</td>
                <td>
                  <span className="tm-form">
                    {r.form.map((f, j) => (
                      <span key={j} className={`tm-form__item tm-form__item--${f}`} title={FORM_WORD[f] ?? f} aria-label={FORM_WORD[f] ?? f}>
                        {f}
                      </span>
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function StandingsTables({ standings }: { standings: Pick<PublicStandings, "tables" | "pointsWin" | "pointsDraw" | "pointsLoss"> }) {
  const level = standings.tables.some((t) => t.rows.some((r) => r.tiedUnresolved));
  const one = standings.tables.length === 1;
  return (
    <div className="tn-stack">
      {standings.tables.map((t, i) => (
        <Table key={`${i}-${t.groupLabel ?? "table"}`} table={t} headingLevel={one ? 2 : 3} />
      ))}
      <p className="tm-note-line">
        {level ? "Teams that are level on every tie-break share a position. " : ""}
        Points: win {standings.pointsWin}, draw {standings.pointsDraw}, loss {standings.pointsLoss}.
      </p>
    </div>
  );
}
