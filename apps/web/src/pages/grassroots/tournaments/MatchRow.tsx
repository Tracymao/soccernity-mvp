// One match row, on the public Fixtures and Results lists (TRN-4D; frames 7858:182455 desktop, 7858:183550 mobile) and the
// bracket legs. A row is a link to the match page. Times are in the tournament's zone.
import { Link } from "react-router";
import type { PublicMatch } from "../../../api/tournamentMatches";
import { MatchStatusChip, NOT_PLAYED_TEXT, isNotPlayed, matchMeta, penaltiesLine, scoreText, sideLabel, walkoverLine } from "./matchShared";
import { kickoffLabel } from "./matchTime";
import { matchPath } from "./TournamentTabs";
import "./matches.css";

export default function MatchRow({
  tournamentId,
  match,
  timezone,
  tournamentFinished = false,
}: {
  tournamentId: string;
  match: PublicMatch;
  timezone: string;
  tournamentFinished?: boolean;
}) {
  const when = kickoffLabel(match.scheduledAt, timezone) || "Time to be confirmed";
  const pens = penaltiesLine(match.result);
  const walkover = walkoverLine(match.result, match.home, match.away);
  const label = `${sideLabel(match.home)} v ${sideLabel(match.away)}`;
  return (
    <li>
      <Link to={matchPath(tournamentId, match.id)} className="tm-row" aria-label={`${label}, ${isNotPlayed(match.status, tournamentFinished) ? NOT_PLAYED_TEXT.toLowerCase() : MatchStatusChipText(match)}`}>
        <span className="tm-row__when">
          <span className="tm-row__time">{when}</span>
          <span className="tm-row__meta">{matchMeta(match)}</span>
        </span>
        <span className="tm-row__teams">
          {(["home", "away"] as const).map((which) => {
            const side = match[which];
            return (
              <span className="tm-team" key={which}>
                <span className={`tm-team__name${side.teamName ? "" : " tm-team__name--slot"}`}>{sideLabel(side)}</span>
                <span className="tm-team__score">{scoreText(match.result, which)}</span>
              </span>
            );
          })}
          {(pens || walkover) && <span className="tm-note-line">{[walkover, pens].filter(Boolean).join(" · ")}</span>}
        </span>
        <span className="tm-row__venue">{match.venueName ?? ""}</span>
        <span className="tm-row__chip">
          <MatchStatusChip status={match.status} tournamentFinished={tournamentFinished} />
        </span>
      </Link>
    </li>
  );
}

function MatchStatusChipText(match: PublicMatch): string {
  switch (match.status) {
    case "finished":
      return "result in";
    default:
      return match.status;
  }
}
