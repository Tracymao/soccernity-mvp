import { SCHEDULE_MAX_PUSH_SLOTS } from './tournament-stage.constants';

// TRN-4B (Decision Log #799). SCHEDULING HELP, pure. A convenience: matches are given a time one after another, `intervalMinutes`
// apart, across venues round robin, and a team is never put in two matches at once. Every match stays editable by hand. Times are
// absolute instants here (the caller has already turned the tournament's local time into UTC). The match length is NOT used: a slot
// is as long as the interval.
//
//   order      by round, then leg, then match number. A later round (or leg) never starts before an earlier one has been given its last slot.
//   capacity   each slot holds (number of venues, at least one) x slotsPerVenue matches at once.
//   clash      a team already in another match within one interval of the slot (this run's, or one already in the diary) pushes the
//              match to a later slot, up to SCHEDULE_MAX_PUSH_SLOTS; after that it is returned as not placed.

export interface ScheduleMatch {
  id: string;
  matchNumber: number | null;
  round: number | null;
  leg: number | null;
  homeEntryId: string | null;
  awayEntryId: string | null;
}

export interface BusyTime {
  entryId: string;
  at: number;
}

export interface PlannedMatch {
  id: string;
  matchNumber: number | null;
  scheduledAt: Date;
  venueName: string | null;
}

export interface UnplacedMatch {
  id: string;
  matchNumber: number | null;
  reason: 'team_clash';
}

export interface PlanInput {
  matches: ScheduleMatch[];
  startMs: number;
  intervalMinutes: number;
  venues: string[];
  slotsPerVenue: number;
  /** Times other matches of the same teams already have (this stage's played ones are never in here: only the diary). */
  busy: BusyTime[];
}

const MINUTE = 60_000;

export function planSchedule(input: PlanInput): { placed: PlannedMatch[]; unplaced: UnplacedMatch[] } {
  const { intervalMinutes, startMs } = input;
  const venues = input.venues.length > 0 ? input.venues : [null];
  const capacity = venues.length * input.slotsPerVenue;
  const gap = intervalMinutes * MINUTE;
  const busyBy = new Map<string, number[]>();
  for (const b of input.busy) busyBy.set(b.entryId, [...(busyBy.get(b.entryId) ?? []), b.at]);
  const clashesWithDiary = (entryId: string | null, slotMs: number) =>
    !!entryId && (busyBy.get(entryId) ?? []).some((t) => Math.abs(t - slotMs) < gap);

  const ordered = [...input.matches].sort(
    (a, b) => (a.round ?? 0) - (b.round ?? 0) || (a.leg ?? 0) - (b.leg ?? 0) || (a.matchNumber ?? 0) - (b.matchNumber ?? 0) || a.id.localeCompare(b.id),
  );
  const used = new Map<number, { count: number; teams: Set<string> }>();
  const placed: PlannedMatch[] = [];
  const unplaced: UnplacedMatch[] = [];
  let floor = 0;
  let lastGroup = '';
  let lastUsed = -1;

  for (const m of ordered) {
    const group = `${m.round ?? 0}/${m.leg ?? 0}`;
    if (group !== lastGroup) {
      floor = lastUsed + 1;
      lastGroup = group;
    }
    let slot = floor;
    let chosen = -1;
    for (let tries = 0; tries <= SCHEDULE_MAX_PUSH_SLOTS; tries++, slot++) {
      const state = used.get(slot) ?? { count: 0, teams: new Set<string>() };
      if (state.count >= capacity) continue;
      const teams = [m.homeEntryId, m.awayEntryId].filter((x): x is string => !!x);
      if (teams.some((t) => state.teams.has(t))) continue;
      if (teams.some((t) => clashesWithDiary(t, startMs + slot * gap))) continue;
      chosen = slot;
      break;
    }
    if (chosen < 0) {
      unplaced.push({ id: m.id, matchNumber: m.matchNumber, reason: 'team_clash' });
      continue;
    }
    const state = used.get(chosen) ?? { count: 0, teams: new Set<string>() };
    const venueName = venues[state.count % venues.length];
    state.count++;
    for (const t of [m.homeEntryId, m.awayEntryId]) if (t) state.teams.add(t);
    used.set(chosen, state);
    lastUsed = Math.max(lastUsed, chosen);
    placed.push({ id: m.id, matchNumber: m.matchNumber, scheduledAt: new Date(startMs + chosen * gap), venueName });
  }
  return { placed, unplaced };
}
