// The tab row on a public tournament (TRN-4D). Frames: "Tournaments / Public — Fixtures" (7858:182455 desktop,
// 7858:183550 mobile) and its Results, Tables and Bracket twins: Fixtures | Results | Tables | Bracket under the title.
//
// Tables and Bracket read one STAGE of the tournament, by its id. The public tournament read (GET /public/tournaments/:id)
// carries each stage's id since TRN-4E, so those two tabs are drawn; a response with no stage id draws neither (see
// README.md in this folder). Nothing here makes up an id.
import { useEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router";
import type { PublicTournamentDetail } from "../../../api/tournaments";
import { StatusPill, placeLine, whenLine } from "./tournamentShared";
import "./matches.css";

export const tournamentPath = (id: string) => `/grassroots/tournaments/${encodeURIComponent(id)}`;
export const matchPath = (id: string, matchId: string) => `${tournamentPath(id)}/matches/${encodeURIComponent(matchId)}`;

/** The stages the public read gave an id for. */
export function stagesWithId(tournament: Pick<PublicTournamentDetail, "stages">): { id: string; name: string }[] {
  return tournament.stages.flatMap((s) => (typeof s.id === "string" && s.id !== "" ? [{ id: s.id, name: s.name }] : []));
}

/** Scrolls the bar sideways, and only the bar (never the page), until `tab` is fully in view. */
export function scrollTabIntoView(nav: HTMLElement, tab: HTMLElement) {
  const bar = nav.getBoundingClientRect();
  const at = tab.getBoundingClientRect();
  const edge = 8;
  if (at.left < bar.left + edge) nav.scrollLeft = Math.max(0, nav.scrollLeft + at.left - bar.left - edge);
  else if (at.right > bar.right - edge) nav.scrollLeft += at.right - bar.right + edge;
}

/** The same for the tab the address is on. */
export function scrollCurrentTabIntoView(nav: HTMLElement) {
  const current = nav.querySelector<HTMLElement>('[aria-current="page"]');
  if (current) scrollTabIntoView(nav, current);
}

export function TournamentTabs({ tournament }: { tournament: PublicTournamentDetail }) {
  const navRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  // The bar is one row that scrolls sideways on a narrow screen (TRN-4H), so the current tab is brought into view on load
  // and whenever the address changes, and a tab the keyboard lands on is brought into view too (the browser does not always
  // scroll a bar that is only partly overflowing).
  useEffect(() => {
    if (navRef.current) scrollCurrentTabIntoView(navRef.current);
  }, [pathname]);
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
    <nav
      ref={navRef}
      className="tm-tabs"
      aria-label="Tournament sections"
      onFocus={(e) => {
        if (e.target instanceof HTMLAnchorElement) scrollTabIntoView(e.currentTarget, e.target);
      }}
    >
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
