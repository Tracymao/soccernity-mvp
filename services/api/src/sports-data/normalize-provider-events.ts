import { RawMatchEvent } from './sports-data-client';

// Turns provider-shaped event rows into the shape the rest of the code reads. Applied when the cached
// events are READ, never when they are stored, so already-cached matches are covered without a
// refetch. Confirmed on staging 2026-11-29 (docs/sports-provider-check-runbook.md):
//   - on a Substitution the provider's `player` is coming OFF and `substituted` is coming ON;
//   - a scored penalty arrives as a Goal with a "(pen)" tag, an own goal as a Goal with "(OG)".
// In the output, `player` is coming ON, `substituted` is coming OFF, and the types are 'Penalty',
// 'Own Goal' and 'Missed Penalty'.
//
// NEVER pass the output through this function again: it would swap substitutions back.

const PENALTY_TAG = /\s*(?:\((?:pen\.?|penalty)\)|\[pen\])/gi;
const OWN_GOAL_TAG = /\s*(?:\((?:og\.?|own goal)\)|\[og\])/gi;
const MISSED_PENALTY = /^(?:missed penalty|penalty missed)$/i;
const GOAL_LIKE = new Set(['goal', 'penalty', 'own goal']);
// The provider does not say which string field carries a tag, so all of them are read but these.
const UNTAGGED_FIELDS = new Set(['team', 'time']);

const stripTags = (value: string) => value.replace(PENALTY_TAG, '').replace(OWN_GOAL_TAG, '').trim();
const typeKey = (type: string) => stripTags(type).toLowerCase();

function swapSubstitution(event: RawMatchEvent): RawMatchEvent {
  const swapped: RawMatchEvent = { ...event, player: event.substituted ?? null, substituted: event.player ?? null };
  // The ids follow their names only when the row has an id for the second player.
  if (event.assistingPlayerId != null) {
    swapped.playerId = event.assistingPlayerId;
    swapped.assistingPlayerId = event.playerId ?? null;
  }
  return swapped;
}

function readGoalTags(event: RawMatchEvent): RawMatchEvent {
  const key = typeKey(event.type);
  if (MISSED_PENALTY.test(key)) return { ...event, type: 'Missed Penalty' };
  if (!GOAL_LIKE.has(key)) return event;

  const cleaned: Record<string, unknown> = { ...event };
  let penalty = false;
  let ownGoal = false;
  for (const [field, value] of Object.entries(event)) {
    if (UNTAGGED_FIELDS.has(field) || typeof value !== 'string') continue;
    const hasPenalty = value.search(PENALTY_TAG) !== -1;
    const hasOwnGoal = value.search(OWN_GOAL_TAG) !== -1;
    if (!hasPenalty && !hasOwnGoal) continue;
    penalty ||= hasPenalty;
    ownGoal ||= hasOwnGoal;
    cleaned[field] = stripTags(value) || null;
  }
  if (!penalty && !ownGoal) return event;

  const result = cleaned as unknown as RawMatchEvent;
  // A row carrying both tags is an own goal.
  if (ownGoal) result.type = 'Own Goal';
  else result.type = key === 'own goal' ? 'Own Goal' : 'Penalty';
  return result;
}

export function normalizeProviderEvents(raw: RawMatchEvent[]): RawMatchEvent[] {
  const rows = raw.map((source) => ({
    source,
    event: source.type === 'Substitution' ? swapSubstitution(source) : readGoalTags(source),
  }));

  // In case the provider ever files a scored penalty twice: a literal 'Penalty' row with a 'Goal' row
  // for the same team at the same time is the same goal. The Goal row is kept (as read above), and one
  // Goal absorbs at most one Penalty. Two Goal rows are never merged.
  const used = new Set<(typeof rows)[number]>();
  return rows
    .filter((row) => {
      const teamId = row.source.team?.id;
      if (row.source.type !== 'Penalty' || teamId == null) return true;
      const goal = rows.find(
        (other) =>
          other.source.type === 'Goal' &&
          other.event.type !== 'Own Goal' &&
          !used.has(other) &&
          String(other.source.team?.id) === String(teamId) &&
          other.source.time.trim() === row.source.time.trim(),
      );
      if (!goal) return true;
      used.add(goal);
      return false;
    })
    .map((row) => row.event);
}
