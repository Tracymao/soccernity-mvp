// Small pieces the tournament player pages share (TRN-3C): the status chip, the avatar letter and the sign-in prompt.
// Frames: section "TOURNAMENT (phase 3)" (7820:169720) in Soccernity-MVP (weZWWqggy9j13eX8bhFgs6), TRN-3B
// (docs/figma-tournament-player-clearance-report.md).
//
// The chip words are the vocabulary the API's `clearance` values are drawn with. Nothing here is computed from a date,
// an age or a count: a clearance the page does not know is left undrawn rather than given a guessed label.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { getMyTournamentPlayers, isKnownClearance, type Clearance, type MyTournamentPlayer } from "../../../api/tournamentPlayers";
import "./tournaments.css";
import type { LoadState } from "./tournamentShared";
import DefaultAvatar from "../../../components/DefaultAvatar/DefaultAvatar";

// Players can be added only while a tournament is a draft or open (the API's rule). Once it has started, finished or been
// cancelled they cannot be changed, and each says so in its own words.
const ADD_STATUSES = ["draft", "open"];
export const canAddPlayers = (tournamentStatus: string) => ADD_STATUSES.includes(tournamentStatus);
export function closedPlayersMessage(tournamentStatus: string): string {
  if (tournamentStatus === "running") return "This tournament has started, so its players can’t be changed here.";
  if (tournamentStatus === "cancelled") return "This tournament was cancelled, so its players can’t be changed.";
  return "This tournament is over, so its players can’t be changed.";
}

export const CLEARANCE_LABELS: Record<Clearance, string> = {
  cleared: "Cleared",
  awaiting_age_proof: "Awaiting age proof",
  awaiting_guardian: "Awaiting guardian",
  awaiting_player_consent: "Awaiting player",
  consent_withdrawn: "Consent withdrawn",
  // A sentence and no reason: the API never says why (Decision Log #751), so neither does the page.
  not_eligible: "Can’t play in this tournament",
  removed: "Removed",
};

type ChipKind = "cleared" | "waiting" | "alert" | "muted" | "added";

const CHIP_KIND: Record<Clearance, ChipKind> = {
  cleared: "cleared",
  awaiting_age_proof: "waiting",
  awaiting_guardian: "waiting",
  awaiting_player_consent: "waiting",
  consent_withdrawn: "alert",
  not_eligible: "alert",
  removed: "muted",
};

/** One status chip. The alert kind carries a dot as well as colour, so the state never rests on colour alone. */
export function Chip({ kind, children }: { kind: ChipKind; children: ReactNode }) {
  return (
    <span className={`tp-chip tp-chip--${kind}`}>
      {kind === "alert" ? <span className="tp-chip__dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

/** The chip for an API clearance; nothing at all for a value this page does not know. */
export function ClearanceChip({ clearance }: { clearance: string }) {
  if (!isKnownClearance(clearance)) return null;
  return <Chip kind={CHIP_KIND[clearance]}>{CLEARANCE_LABELS[clearance]}</Chip>;
}

/** The default avatar, in the round avatar the roster rows use (Decision Log #932). */
export function PlayerAvatar() {
  return (
    <span className="roster-person__avatar" aria-hidden="true">
      <DefaultAvatar />
    </span>
  );
}

// `pageHeading`: set where the prompt is all the page shows, so its title is the page's h1.
export function SignInPrompt({ title, body, pageHeading = false }: { title: string; body: string; pageHeading?: boolean }) {
  const Heading = pageHeading ? "h1" : "h2";
  return (
    <div className="tn-panel">
      <Heading className="tn-heading">{title}</Heading>
      <p className="tn-meta">{body}</p>
      <Link to="/login" className="grassroots-btn grassroots-btn--primary grassroots-btn--inline">
        Sign in
      </Link>
    </div>
  );
}

/**
 * The signed-in person's own registrations (GET /users/me/tournament-players), with the same load states as the other
 * tournament pages. `reload` re-reads the list after an action so a page always shows what the API says now.
 */
export function useMyTournamentPlayers(token: string | null) {
  const [state, setState] = useState<LoadState>(token ? "loading" : "loaded");
  const [players, setPlayers] = useState<MyTournamentPlayer[]>([]);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setPlayers(await getMyTournamentPlayers(token));
      setState("loaded");
    } catch {
      setState("error");
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = useCallback(() => {
    setState("loading");
    void load();
  }, [load]);

  return { state, players, reload: load, retry };
}
