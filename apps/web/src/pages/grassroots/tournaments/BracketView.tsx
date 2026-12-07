// The bracket (TRN-4D). Frames: Bracket 4 / 8 / 16 teams and 6 teams with byes (7859:185643, 7859:185817, 7859:186036,
// 7859:186338 desktop; 7859:186553, 7859:186674, 7859:186863 mobile). Presentational: it draws the rounds, ties and legs
// the bracket route sent and works out NOTHING: no pairing, no winner, no bye. A side that is not decided shows the slot
// text the API wrote. On a wide screen the rounds are columns; on a phone the same rounds are a round-by-round list.
//
// Byes: the API has no match for a bye, a team with one simply sits in the next round's first card. The frames draw a "Bye"
// card in round 1; the browser cannot tell a bye from a round-1 match that is not published yet, so none is drawn and the
// one line above the bracket says what a bye is.
import type { BracketTie, PublicBracket } from "../../../api/tournamentMatches";
import { penaltiesLine, scoreText, sideLabel } from "./matchShared";
import "./matches.css";

function Tie({ tie, twoLegs }: { tie: BracketTie; twoLegs: boolean }) {
  const head = tie.legs[0];
  // The API names the winner as the home or away side of the FIRST leg; the team name is read off that side.
  const winnerName = head && tie.winner ? head[tie.winner].teamName : null;
  return (
    <li className="tm-tie" aria-label={`Match ${head?.matchNumber ?? tie.tieNumber}`}>
      {tie.legs.map((leg, i) => {
        const pens = penaltiesLine(leg.result);
        return (
          <div key={leg.id || i}>
            <div className="tm-tie__head">
              <span>
                {leg.matchNumber !== null ? `Match ${leg.matchNumber}` : `Tie ${tie.tieNumber}`}
                {twoLegs && leg.leg !== null ? ` · Leg ${leg.leg}` : ""}
              </span>
              {leg.result?.type === "walkover" && <span>Walkover</span>}
            </div>
            {(["home", "away"] as const).map((which) => {
              const side = leg[which];
              return (
                <div key={which} className={`tm-tie__side${side.teamName ? "" : " tm-tie__side--slot"}`}>
                  <span>{sideLabel(side)}</span>
                  <span>{scoreText(leg.result, which)}</span>
                </div>
              );
            })}
            {pens && <p className="tm-note-line" style={{ padding: "4px 12px" }}>{pens}</p>}
          </div>
        );
      })}
      {winnerName && <div className="tm-tie__side tm-tie__side--winner">Winner: {winnerName}</div>}
    </li>
  );
}

export default function BracketView({ bracket }: { bracket: Pick<PublicBracket, "rounds" | "twoLegs"> }) {
  return (
    <div className="tn-stack">
      <p className="tm-note-line">Teams with a bye go straight to the next round. Undecided places show who they are waiting for.</p>
      <div className="tm-bracket">
        {bracket.rounds.map((round) => (
          <section className="tm-round" key={round.round} aria-label={round.roundLabel ?? `Round ${round.round}`}>
            <h2 className="tm-round__title">{round.roundLabel ?? `Round ${round.round}`}</h2>
            <ul className="tm-ties">
              {round.ties.map((tie) => (
                <Tie key={tie.tieNumber} tie={tie} twoLegs={bracket.twoLegs} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
