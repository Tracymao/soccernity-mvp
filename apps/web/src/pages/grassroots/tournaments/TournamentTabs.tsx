// The tab row on a public tournament (TRN-4D). Frames: "Tournaments / Public — Fixtures" (7858:182455 desktop,
// 7858:183550 mobile) and its Results, Tables and Bracket twins: Fixtures | Results | Tables | Bracket under the title.
//
// Tables and Bracket read one STAGE of the tournament, by its id. The public tournament read (GET /public/tournaments/:id)
// carries a stage's name and status only, no id, so today those two tabs are not drawn: they appear as soon as the
// response carries a stage id (see README.md in this folder, "API gap"). Nothing here makes up an id.
import { NavLink } from "react-router";
import type { PublicTournamentDetail } from "../../../api/tournaments";
import { StatusPill, placeLine, whenLine } from "./tournamentShared";
import "./matches.css";

export const tournamentPath = (id: string) => `/grassroots/tournaments/${encodeURIComponent(id)}`;
export const matchPath = (id: string, matchId: string) => `${tournamentPath(id)}/matches/${encodeURIComponent(matchId)}`;

/** The stages the public read gave an id for. Empty with today's API. */
export function stagesWithId(tournament: Pick<PublicTournamentDetail, "stages">): { id: string; name: string }[] {
  return tournament.stages.flatMap((s) => (typeof s.id === "string" && s.id !== "" ? [{ id: s.id, name: s.name }] : []));
}

export function TournamentTabs({ tournament }: { tournament: PublicTournamentDetail }) {
  const base = tournamentPath(tournament.id);
  const staged = stagesWithId(tournament).length > 0;
  const tabs = [
    { to: base, label: "Overview", end: true },
    { to: `${base}/fixtures`, label: "Fixtures", end: false },
    { to: `${base}/results`, label: "Results", end: false },
    ...(staged
      ? [
          { to: `${base}/tables`, label: "Tables", end: false },
          { to: `${base}/bracket`, label: "Bracket", end: false },
        ]
      : []),
  ];
  return (
    <nav className="tm-tabs" aria-label="Tournament sections">
      {tabs.map((tab) => (
        <NavLink key={tab.to} to={tab.to} end={tab.end} className={({ isActive }) => `tm-tab${isActive ? " tm-tab--on" : ""}`}>
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}

/** The title, status and place lines over the tabs. `zone` is the tournament's own time zone once a match read has told us. */
export function TournamentHeading({ tournament, zone }: { tournament: PublicTournamentDetail; zone?: string | null }) {
  const when = whenLine(tournament);
  const line = [when, zone ? `All times are ${zone} time` : null].filter(Boolean).join(" · ");
  return (
    <header className="tn-head">
      <h1 className="tn-title">{tournament.name}</h1>
      <StatusPill tournament={tournament} />
      <p className="tn-meta">{placeLine(tournament)}</p>
      {line && <p className="tn-meta">{line}</p>}
    </header>
  );
}
