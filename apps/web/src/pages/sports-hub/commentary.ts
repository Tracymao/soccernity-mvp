// The Commentary tab's filters, period bands and row wording (CommentaryFeed.tsx).
// The provider's types are: Goal, Own Goal, Penalty, Missed Penalty, Yellow Card,
// Red Card, Substitution, VAR Goal Confirmed, VAR Goal Cancelled, VAR Goal Cancelled -
// Offside, VAR Penalty, VAR Penalty Cancelled. Every word shown comes from the event.
import type { MatchEvent, MatchSummary } from "../../api/sports";
import { buildSummary, playerOff, type Score } from "./matchSummaryEvents";

export type Filter = "all" | "goals" | "cards" | "substitutions" | "var" | "penalties";

// The same test the API's momentum code uses for a VAR decision.
const isVar = (type: string) => /\bvar\b/i.test(type);
const isGoal = (type: string) => /^(goal|own goal|penalty)$/i.test(type.trim());

// A scored penalty ("Penalty") is a goal, so it is under both Goals and Penalties.
const MATCHES: Record<Exclude<Filter, "all">, (type: string) => boolean> = {
  goals: isGoal,
  cards: (type) => /card|second yellow/i.test(type),
  substitutions: (type) => /substitution/i.test(type),
  var: isVar,
  penalties: (type) => /penalty/i.test(type),
};

export const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All events" },
  { key: "goals", label: "Goals" },
  { key: "cards", label: "Cards" },
  { key: "substitutions", label: "Substitutions" },
  { key: "var", label: "VAR" },
  { key: "penalties", label: "Penalties" },
];

export const matchesFilter = (event: MatchEvent, filter: Filter) => filter === "all" || MATCHES[filter](event.type);

// "All events" always; the others only when at least one event matches.
export const availableFilters = (events: MatchEvent[]) =>
  FILTERS.filter((f) => f.key === "all" || events.some((e) => matchesFilter(e, f.key)));

export type Tone = "goal" | "var" | "yellow" | "red" | "plain";

export interface FeedEvent {
  kind: "event";
  key: string;
  event: MatchEvent;
  tone: Tone;
  badge: string;
  title: string;
  subtitle: string;
}

export interface FeedBand {
  kind: "band";
  key: string;
  label: string;
}

export type FeedItem = FeedEvent | FeedBand;

type Match = Pick<MatchSummary, "homeScore" | "awayScore" | "status" | "statusDetail" | "homeTeam" | "awayTeam">;

function describe(event: MatchEvent, team: string, running: Score | undefined) {
  const { type, player, assist, detail } = event;
  const join = (...parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(" · ");

  if (isGoal(type)) {
    const kind = type.trim().toLowerCase();
    const score = running ? ` – ${running.home} – ${running.away}` : "";
    return {
      tone: "goal" as Tone,
      badge: "Goal",
      title: `${player ? `${player} scores` : "Goal"}${score}`,
      subtitle: join(team, assist && `assist: ${assist}`, kind === "penalty" && "penalty", kind === "own goal" && "own goal", detail),
    };
  }
  if (/card|second yellow/i.test(type)) {
    const red = /red|second yellow/i.test(type);
    return {
      tone: (red ? "red" : "yellow") as Tone,
      badge: red ? "Red card" : "Yellow card",
      title: player ? `${player} ${red ? "sent off" : "booked"}` : type,
      subtitle: join(team, detail),
    };
  }
  if (/substitution/i.test(type)) {
    const off = playerOff(event);
    return {
      tone: "plain" as Tone,
      badge: "Substitution",
      title: player && off ? `${player} replaces ${off}` : `Substitution${player ? ` – ${player}` : ""}`,
      subtitle: team,
    };
  }
  return {
    tone: (isVar(type) ? "var" : "plain") as Tone,
    badge: isVar(type) ? "VAR" : type,
    title: detail ?? type,
    subtitle: join(team, player),
  };
}

// Newest first, with the period bands in place. Empty when the feed has no real event
// (the API also sends its own Kick Off / Half Time / Full Time rows, which are left out).
export function buildFeed(items: MatchEvent[], match: Match, filter: Filter): FeedItem[] {
  const { first, second, running } = buildSummary(items, match);
  const oldestFirst = [...first.events, ...(second?.events ?? items.filter((e) => e.minute > 45))];
  if (oldestFirst.length === 0) return [];

  // Keys count from the oldest event, so a new event does not change the older ones.
  const seen = new Map<string, number>();
  const rows: FeedEvent[] = oldestFirst.map((event) => {
    const id = [event.type, event.minute, event.addedTime, event.side, event.player].join("|");
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    const team = event.side === "home" ? match.homeTeam.name : event.side === "away" ? match.awayTeam.name : "";
    return { kind: "event", key: `${id}|${n}`, event, ...describe(event, team, running.get(event)) };
  });

  const scoreline = (score: Score | null) =>
    score ? ` · ${match.homeTeam.name} ${score.home} – ${score.away} ${match.awayTeam.name}` : "";
  const band = (key: string, label: string): FeedBand => ({ kind: "band", key, label });
  const shown = (from: FeedEvent[]) => from.filter((r) => matchesFilter(r.event, filter)).reverse();
  const final =
    match.homeScore !== null && match.awayScore !== null ? { home: match.homeScore, away: match.awayScore } : null;

  return [
    ...(match.status === "finished" ? [band("ft", `Full time${scoreline(final)}`)] : []),
    ...shown(rows.filter((r) => r.event.minute > 45)),
    ...(second ? [band("ht", `Half time${scoreline(first.score)}`)] : []),
    ...shown(rows.filter((r) => r.event.minute <= 45)),
    band("ko", "Kick off"),
  ];
}
