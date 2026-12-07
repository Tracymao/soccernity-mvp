import {
  formatSlot,
  groupLabelFor,
  ROUND_LABELS_FROM_END,
  roundOfLabel,
  roundRobinRoundLabel,
  SlotRef,
  FIXTURE_MESSAGES,
} from './tournament-fixture.constants';
import { seededShuffle } from './tournament-seeded-random';
import { ResolvedStageSettings } from './tournament-stage-settings';
import { MAX_GENERATED_MATCHES, MAX_STAGE_ENTRIES, STAGE_DEFAULTS, STAGE_FINAL_LEG } from './tournament-stage.constants';

// TRN-4B (Decision Log #805). FIXTURE GENERATION, pure: the teams, the stage's settings and a seed in; the matches to create out.
// No database, no clock, no randomness except the seeded stream. Every count (rounds, byes, groups, qualifiers, matches) is
// COMPUTED from the number of teams and the stage's settings; none is written here as a number.
//
//   round_robin      the circle method: every pair once (twice with legs 2), a team plays once per round, a bye round for an odd field.
//   knockout         single elimination to a final. The field is padded to the next power of two; the highest seeds get the byes in
//                    round 1 (the byes are computed). Later rounds are waiting slots ("winner of match 3"). Two legs make each tie two
//                    matches and the aggregate is decided by the service (tournament-tie.ts).
//   groups_knockout  groups (a round robin each), then a knockout of the qualifiers with waiting slots ("Group A, 1st").

export class FixtureError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
const refuse = (code: string, message: string): never => {
  throw new FixtureError(code, message);
};

export interface GeneratedMatch {
  matchNumber: number;
  groupLabel: string | null;
  round: number;
  roundLabel: string;
  tieNumber: number | null;
  leg: number | null;
  homeEntryId: string | null;
  awayEntryId: string | null;
  homeSlot: string | null;
  awaySlot: string | null;
  mustHaveWinner: boolean;
}

export interface FixtureSummary {
  entries: number;
  matches: number;
  rounds: number;
  byes: number;
  groups: number[];
  qualifiers: number | null;
  knockoutSize: number | null;
}

export interface GenerateInput {
  format: string;
  /** Eligible entry ids in the order they were approved. */
  entries: string[];
  settings: ResolvedStageSettings;
  /** The seed for a random draw (always given; the service makes one when the request has none). */
  seed: string;
  /** Manual seeding: the knockout's round-1 pairings in bracket order. */
  pairings?: Array<{ homeEntryId: string; awayEntryId: string }> | null;
  firstMatchNumber: number;
  firstTieNumber: number;
}

export interface GenerateOutput {
  matches: GeneratedMatch[];
  summary: FixtureSummary;
}

// ------------------------------------------------------------------ seeding

/** The order teams are seeded in: best seed first. `manual` keeps the entry order (the pairings carry the real choice). */
export function seedOrder(entries: string[], mode: ResolvedStageSettings['seedingMode'], seed: string): string[] {
  if (mode === 'random') return seededShuffle(entries, seed);
  return [...entries];
}

// -------------------------------------------------------------- round robin

type Pair = [string, string];

/** The circle method. An odd field gets a bye (the team that sits out is simply absent from that round). */
export function roundRobinRounds(ids: string[], legs: number): Pair[][] {
  const field: Array<string | null> = [...ids];
  if (field.length % 2 === 1) field.push(null);
  const size = field.length;
  const rounds: Pair[][] = [];
  const rotating: Array<string | null> = field.slice(1);
  for (let r = 0; r < size - 1; r++) {
    const circle = [field[0], ...rotating];
    const round: Pair[] = [];
    for (let i = 0; i < size / 2; i++) {
      const a = circle[i];
      const b = circle[size - 1 - i];
      if (a === null || b === null) continue;
      // The fixed team and the first pair alternate home and away by round; the rest keep their side.
      const flip = i === 0 ? r % 2 === 1 : false;
      round.push(flip ? [b, a] : [a, b]);
    }
    rounds.push(round);
    rotating.unshift(rotating.pop() as string | null);
  }
  const all = [...rounds];
  for (let leg = 1; leg < legs; leg++) {
    for (const round of rounds) all.push(round.map(([h, a]) => [a, h] as Pair));
  }
  return all;
}

// ------------------------------------------------------------------- groups

/** Group sizes, biggest first. groupCount wins; else groupSize (the count that gets closest to it); else the default size with the remainder spread. */
export function groupSizes(entryCount: number, groupCount: number | null, groupSize: number | null): number[] {
  const minGroup = 2;
  let groups: number;
  if (groupCount !== null) {
    groups = groupCount;
  } else if (groupSize !== null) {
    const low = Math.max(1, Math.floor(entryCount / groupSize));
    const high = Math.max(1, Math.ceil(entryCount / groupSize));
    groups = Math.abs(entryCount / low - groupSize) <= Math.abs(entryCount / high - groupSize) ? low : high;
  } else {
    groups = Math.max(1, Math.floor(entryCount / STAGE_DEFAULTS.groupSize));
  }
  if (groups * minGroup > entryCount) return refuse('fixtures_groups_too_many', FIXTURE_MESSAGES.groupsTooMany(groups, entryCount));
  const base = Math.floor(entryCount / groups);
  const extra = entryCount % groups;
  return Array.from({ length: groups }, (_, i) => base + (i < extra ? 1 : 0));
}

/** Deals seeded teams into groups going forward then back (so the top seeds are in different groups). Groups of unequal size are respected. */
export function dealIntoGroups(seeded: string[], sizes: number[]): string[][] {
  const groups: string[][] = sizes.map(() => []);
  let next = 0;
  for (let row = 0; next < seeded.length; row++) {
    const open = sizes.map((s, g) => (s > row ? g : -1)).filter((g) => g >= 0);
    const order = row % 2 === 0 ? open : [...open].reverse();
    for (const g of order) {
      if (next >= seeded.length) break;
      groups[g].push(seeded[next++]);
    }
  }
  return groups;
}

// ----------------------------------------------------------------- knockout

/** The classic bracket order for a field of `size` (a power of two): seed 1 meets the last seed, and the top seeds stay apart. */
export function bracketOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const next = order.length * 2;
    order = order.flatMap((s) => [s, next + 1 - s]);
  }
  return order;
}

export const nextPowerOfTwo = (n: number): number => {
  let p = 1;
  while (p < n) p *= 2;
  return p;
};

/** What a side of a knockout match is made of. */
export type KnockoutSide = { entryId: string } | { slot: SlotRef };
interface Seat {
  side: KnockoutSide;
  /** Teams from the same group are kept apart in round 1 where they can be. */
  keep: string | null;
}

export function knockoutRoundLabel(roundIndexFromEnd: number, teamsInRound: number): string {
  return ROUND_LABELS_FROM_END[roundIndexFromEnd] ?? roundOfLabel(teamsInRound);
}

interface BuildKnockoutArgs {
  /** Best seed first. */
  seats: Seat[];
  legs: number;
  firstRound: number;
  firstMatchNumber: number;
  firstTieNumber: number;
  /** For manual seeding: the round-1 ties in bracket order and the bye seats in order. When set, `seats` is ignored for round 1. */
  manual?: { ties: Array<[KnockoutSide, KnockoutSide]>; byes: KnockoutSide[] } | null;
}

interface Item {
  side?: KnockoutSide;
  tie?: number;
  twoLegs?: boolean;
}

/** Builds every knockout match (all rounds, all legs), numbering matches and ties from the given starts. */
export function buildKnockout(args: BuildKnockoutArgs): { matches: GeneratedMatch[]; rounds: number; byes: number; size: number } {
  const count = args.manual ? args.manual.ties.length * 2 + args.manual.byes.length : args.seats.length;
  const size = nextPowerOfTwo(count);
  const rounds = Math.round(Math.log2(size));
  const byes = size - count;
  const order = bracketOrder(size);

  // Round-1 positions in bracket order: two seeds (a tie) or one seed with a bye. A seed number above the field is a bye.
  const positions: Array<{ a: KnockoutSide; b: KnockoutSide | null }> = [];
  if (args.manual) {
    const ties = [...args.manual.ties];
    const byeSides = [...args.manual.byes];
    for (let i = 0; i < order.length; i += 2) {
      if (order[i + 1] > count) positions.push({ a: byeSides.shift() as KnockoutSide, b: null });
      else {
        const [a, b] = ties.shift() as [KnockoutSide, KnockoutSide];
        positions.push({ a, b });
      }
    }
  } else {
    const seatOf = (seed: number): Seat | null => (seed <= count ? args.seats[seed - 1] : null);
    for (let i = 0; i < order.length; i += 2) {
      const a = seatOf(order[i]) as Seat;
      const b = seatOf(order[i + 1]);
      positions.push({ a: a.side, b: b ? b.side : null });
    }
    keepGroupsApart(positions);
  }
  return finishKnockout(args, positions, size, rounds, byes);
}

function sideKey(side: KnockoutSide): string | null {
  return 'slot' in side && side.slot.kind === 'group_place' ? side.slot.groupLabel : null;
}

/** If a round-1 tie pairs two places of one group, swap its second side with another tie's where that fixes it without making a new clash. */
function keepGroupsApart(positions: Array<{ a: KnockoutSide; b: KnockoutSide | null }>): void {
  const clash = (p: { a: KnockoutSide; b: KnockoutSide | null }) => !!p.b && sideKey(p.a) !== null && sideKey(p.a) === sideKey(p.b);
  for (let i = 0; i < positions.length; i++) {
    if (!clash(positions[i])) continue;
    for (let j = 0; j < positions.length; j++) {
      if (j === i || !positions[j].b) continue;
      const swapped = (x: number, y: number) => ({
        first: { a: positions[x].a, b: positions[y].b },
        second: { a: positions[y].a, b: positions[x].b },
      });
      const s = swapped(i, j);
      if (!clash(s.first) && !clash(s.second)) {
        positions[i] = s.first;
        positions[j] = s.second;
        break;
      }
    }
  }
}

function finishKnockout(
  args: BuildKnockoutArgs,
  positions: Array<{ a: KnockoutSide; b: KnockoutSide | null }>,
  size: number,
  rounds: number,
  byes: number,
): { matches: GeneratedMatch[]; rounds: number; byes: number; size: number } {
  const { legs } = args;
  const matches: GeneratedMatch[] = [];
  let matchNumber = args.firstMatchNumber;
  let tieNumber = args.firstTieNumber;
  const twoLegs = legs > 1;

  let items: Item[] = [];
  let teamsInRound = size;
  for (let r = 1; r <= rounds; r++) {
    const roundNumber = args.firstRound + r - 1;
    const label = knockoutRoundLabel(rounds - r, teamsInRound);
    // The pairs of this round: round 1 comes from the bracket positions, later rounds pair the previous items two by two.
    const pairs: Array<[KnockoutSide, KnockoutSide | null]> = [];
    const slotOf = (item: Item): KnockoutSide => (item.side ? item.side : { slot: { kind: 'winner', tieNumber: item.tie as number, twoLegs } });
    if (r === 1) {
      for (const p of positions) pairs.push([p.a, p.b]);
    } else {
      for (let i = 0; i < items.length; i += 2) pairs.push([slotOf(items[i]), slotOf(items[i + 1])]);
    }
    const nextItems: Item[] = [];
    const ties: Array<{ tie: number; a: KnockoutSide; b: KnockoutSide }> = [];
    for (const [a, b] of pairs) {
      if (r === 1 && b === null) {
        nextItems.push({ side: a });
        continue;
      }
      const tie = tieNumber++;
      ties.push({ tie, a, b: b as KnockoutSide });
      nextItems.push({ tie, twoLegs });
    }
    for (let leg = 1; leg <= legs; leg++) {
      for (const t of ties) {
        const [home, away] = leg % 2 === 1 ? [t.a, t.b] : [t.b, t.a];
        matches.push({
          matchNumber: matchNumber++,
          groupLabel: null,
          round: roundNumber,
          roundLabel: label,
          tieNumber: t.tie,
          leg,
          homeEntryId: 'entryId' in home ? home.entryId : null,
          awayEntryId: 'entryId' in away ? away.entryId : null,
          homeSlot: 'slot' in home ? formatSlot(home.slot) : null,
          awaySlot: 'slot' in away ? formatSlot(away.slot) : null,
          // Only the deciding leg must produce a winner (with one leg, every match does).
          mustHaveWinner: leg === (twoLegs ? STAGE_FINAL_LEG : 1),
        });
      }
    }
    items = nextItems;
    teamsInRound /= 2;
  }
  return { matches, rounds, byes, size };
}

// ------------------------------------------------------------- top level

const sideOfEntry = (entryId: string): Seat => ({ side: { entryId }, keep: null });

export function generateFixtures(input: GenerateInput): GenerateOutput {
  const { entries, settings, format } = input;
  if (entries.length < 2) return refuse('fixtures_too_few_entries', FIXTURE_MESSAGES.tooFewEntries(entries.length));
  if (entries.length > MAX_STAGE_ENTRIES) return refuse('fixtures_too_many_entries', FIXTURE_MESSAGES.tooManyEntries(entries.length, MAX_STAGE_ENTRIES));
  if (settings.seedingMode === 'manual' && format !== 'knockout') return refuse('fixtures_manual_only_knockout', FIXTURE_MESSAGES.manualOnlyKnockout);

  let out: GenerateOutput;
  if (format === 'round_robin') out = generateRoundRobin(input);
  else if (format === 'knockout') out = generateKnockoutStage(input);
  else if (format === 'groups_knockout') out = generateGroupsKnockout(input);
  else return refuse('fixtures_format_unknown', 'This stage’s format can’t make fixtures.');

  if (out.matches.length > MAX_GENERATED_MATCHES) {
    return refuse('fixtures_too_many_matches', FIXTURE_MESSAGES.tooManyMatches(out.matches.length, MAX_GENERATED_MATCHES));
  }
  return out;
}

function generateRoundRobin(input: GenerateInput): GenerateOutput {
  const seeded = seedOrder(input.entries, input.settings.seedingMode, input.seed);
  const rounds = roundRobinRounds(seeded, input.settings.legs);
  let n = input.firstMatchNumber;
  const matches: GeneratedMatch[] = [];
  rounds.forEach((round, i) => {
    for (const [home, away] of round) {
      matches.push({
        matchNumber: n++,
        groupLabel: null,
        round: i + 1,
        roundLabel: roundRobinRoundLabel(i + 1),
        tieNumber: null,
        leg: null,
        homeEntryId: home,
        awayEntryId: away,
        homeSlot: null,
        awaySlot: null,
        mustHaveWinner: false,
      });
    }
  });
  return {
    matches,
    summary: { entries: input.entries.length, matches: matches.length, rounds: rounds.length, byes: 0, groups: [], qualifiers: null, knockoutSize: null },
  };
}

function generateKnockoutStage(input: GenerateInput): GenerateOutput {
  const { settings } = input;
  let built: ReturnType<typeof buildKnockout>;
  if (settings.seedingMode === 'manual') {
    built = buildKnockout({ ...knockoutArgs(input, []), manual: manualLayout(input) });
  } else {
    const seeded = seedOrder(input.entries, settings.seedingMode, input.seed);
    built = buildKnockout(knockoutArgs(input, seeded.map(sideOfEntry)));
  }
  return {
    matches: built.matches,
    summary: {
      entries: input.entries.length,
      matches: built.matches.length,
      rounds: built.rounds,
      byes: built.byes,
      groups: [],
      qualifiers: null,
      knockoutSize: built.size,
    },
  };
}

function knockoutArgs(input: GenerateInput, seats: Seat[], firstRound = 1, firstMatchNumber = input.firstMatchNumber): BuildKnockoutArgs {
  return { seats, legs: input.settings.legs, firstRound, firstMatchNumber, firstTieNumber: input.firstTieNumber };
}

/** Manual seeding: validates the pairings and places the unpaired teams (the byes) in order. */
function manualLayout(input: GenerateInput): { ties: Array<[KnockoutSide, KnockoutSide]>; byes: KnockoutSide[] } {
  const pairings = input.pairings ?? [];
  const size = nextPowerOfTwo(input.entries.length);
  const expected = input.entries.length - size / 2;
  if (pairings.length !== expected) return refuse('fixtures_manual_pairings', FIXTURE_MESSAGES.manualPairings(expected, pairings.length));
  const eligible = new Set(input.entries);
  const seen = new Set<string>();
  for (const p of pairings) {
    const ok = p.homeEntryId !== p.awayEntryId && eligible.has(p.homeEntryId) && eligible.has(p.awayEntryId) && !seen.has(p.homeEntryId) && !seen.has(p.awayEntryId);
    if (!ok) return refuse('fixtures_manual_invalid', FIXTURE_MESSAGES.manualInvalid);
    seen.add(p.homeEntryId);
    seen.add(p.awayEntryId);
  }
  return {
    ties: pairings.map((p) => [{ entryId: p.homeEntryId }, { entryId: p.awayEntryId }] as [KnockoutSide, KnockoutSide]),
    byes: input.entries.filter((e) => !seen.has(e)).map((entryId) => ({ entryId })),
  };
}

function generateGroupsKnockout(input: GenerateInput): GenerateOutput {
  const { settings } = input;
  const seeded = seedOrder(input.entries, settings.seedingMode, input.seed);
  const sizes = groupSizes(seeded.length, settings.groupCount, settings.groupSize);
  const groups = dealIntoGroups(seeded, sizes);
  const perGroup = settings.qualifiersPerGroup;
  const smallest = Math.min(...sizes);
  if (perGroup > smallest) return refuse('fixtures_qualifiers_too_many', FIXTURE_MESSAGES.qualifiersTooMany(perGroup, smallest));
  const groupsWithNextPlace = sizes.filter((s) => s > perGroup).length;
  if (settings.bestRunnersUp > groupsWithNextPlace) {
    return refuse('fixtures_runners_up_too_many', FIXTURE_MESSAGES.runnersUpTooMany(settings.bestRunnersUp, groupsWithNextPlace));
  }
  const qualifiers = sizes.length * perGroup + settings.bestRunnersUp;
  if (qualifiers < 2) return refuse('fixtures_too_few_qualifiers', FIXTURE_MESSAGES.tooFewQualifiers);

  // Group matches: one round robin per group; every group's round 1 is the stage's round 1.
  const matches: GeneratedMatch[] = [];
  let n = input.firstMatchNumber;
  let groupRounds = 0;
  groups.forEach((members, g) => {
    const label = groupLabelFor(g);
    const rounds = roundRobinRounds(members, settings.legs);
    groupRounds = Math.max(groupRounds, rounds.length);
    rounds.forEach((round, i) => {
      for (const [home, away] of round) {
        matches.push({
          matchNumber: n++,
          groupLabel: label,
          round: i + 1,
          roundLabel: roundRobinRoundLabel(i + 1),
          tieNumber: null,
          leg: null,
          homeEntryId: home,
          awayEntryId: away,
          homeSlot: null,
          awaySlot: null,
          mustHaveWinner: false,
        });
      }
    });
  });
  // Group matches are numbered round by round across the groups (matchday order), which is the order a coordinator reads them in.
  matches.sort((a, b) => a.round - b.round || (a.groupLabel as string).localeCompare(b.groupLabel as string, 'en') || a.matchNumber - b.matchNumber);
  matches.forEach((m, i) => (m.matchNumber = input.firstMatchNumber + i));
  n = input.firstMatchNumber + matches.length;

  // Knockout seats: every group's first place, then every group's second, ...; then the best runners-up, ranked.
  const seats: Seat[] = [];
  for (let place = 1; place <= perGroup; place++) {
    for (let g = 0; g < groups.length; g++) {
      seats.push({ side: { slot: { kind: 'group_place', groupLabel: groupLabelFor(g), place } }, keep: groupLabelFor(g) });
    }
  }
  for (let rank = 1; rank <= settings.bestRunnersUp; rank++) {
    seats.push({ side: { slot: { kind: 'best_place', place: perGroup + 1, rank } }, keep: null });
  }
  const built = buildKnockout(knockoutArgs(input, seats, groupRounds + 1, n));
  matches.push(...built.matches);
  return {
    matches,
    summary: {
      entries: input.entries.length,
      matches: matches.length,
      rounds: groupRounds + built.rounds,
      byes: built.byes,
      groups: sizes,
      qualifiers,
      knockoutSize: built.size,
    },
  };
}
