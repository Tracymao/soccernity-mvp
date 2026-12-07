// TRN-4B. English wording and the slot structure for generated fixtures. Kept in one file so a rename is one edit, and so the
// progression code parses exactly what the generator writes. No count of rounds, groups or teams is written here: round names
// are counted from the final backwards and "Round of N" takes N from the bracket's size.

// ---- Round labels, counted from the end ----
export const ROUND_LABELS_FROM_END = ['Final', 'Semi-final', 'Quarter-final'] as const;
export const roundOfLabel = (teams: number) => `Round of ${teams}`;
export const roundRobinRoundLabel = (round: number) => `Round ${round}`;
export const groupLabelFor = (index: number) => `Group ${groupLetters(index)}`;

/** A, B, ... Z, AA, AB, ... for any number of groups. */
export function groupLetters(index: number): string {
  const letters = 26;
  let n = index;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % letters)) + out;
    n = Math.floor(n / letters) - 1;
  } while (n >= 0);
  return out;
}

// ---- Ordinals for "Group A, 1st" ----
const ORDINAL_SUFFIX = ['th', 'st', 'nd', 'rd'];
export function ordinal(n: number): string {
  const lastTwo = n % 100;
  const suffix = lastTwo >= 11 && lastTwo <= 13 ? ORDINAL_SUFFIX[0] : (ORDINAL_SUFFIX[n % 10] ?? ORDINAL_SUFFIX[0]);
  return `${n}${suffix}`;
}

// ---- The waiting-slot structure. Written by the generator and parsed by progression: one definition. ----
//   winner of a tie:           "winner of match 3"    (one leg)   |  "winner of tie 3"   (two legs)
//   a place in a group:        "Group A, 1st"
//   a best team from a place:  "Best 2nd place, no. 1"   (the best runners-up across the groups, ranked)
export type SlotRef =
  | { kind: 'winner'; tieNumber: number; twoLegs: boolean }
  | { kind: 'group_place'; groupLabel: string; place: number }
  | { kind: 'best_place'; place: number; rank: number };

const WINNER_WORD_ONE_LEG = 'match';
const WINNER_WORD_TWO_LEGS = 'tie';
const BEST_WORD = 'Best';
const BEST_SUFFIX = 'place, no.';

export function formatSlot(ref: SlotRef): string {
  switch (ref.kind) {
    case 'winner':
      return `winner of ${ref.twoLegs ? WINNER_WORD_TWO_LEGS : WINNER_WORD_ONE_LEG} ${ref.tieNumber}`;
    case 'group_place':
      return `${ref.groupLabel}, ${ordinal(ref.place)}`;
    case 'best_place':
      return `${BEST_WORD} ${ordinal(ref.place)} ${BEST_SUFFIX} ${ref.rank}`;
  }
}

const WINNER_RE = new RegExp(`^winner of (?:${WINNER_WORD_ONE_LEG}|${WINNER_WORD_TWO_LEGS}) (\\d+)$`);
const GROUP_RE = /^(Group [A-Z]+), (\d+)(?:st|nd|rd|th)$/;
const BEST_RE = new RegExp(`^${BEST_WORD} (\\d+)(?:st|nd|rd|th) ${BEST_SUFFIX.replace('.', '\\.')} (\\d+)$`);

/** The structure behind a slot's text, or null when the text is not one the generator writes (a hand-typed slot). */
export function parseSlot(text: string | null | undefined): SlotRef | null {
  if (!text) return null;
  let m = WINNER_RE.exec(text);
  if (m) return { kind: 'winner', tieNumber: Number(m[1]), twoLegs: text.includes(` ${WINNER_WORD_TWO_LEGS} `) };
  m = GROUP_RE.exec(text);
  if (m) return { kind: 'group_place', groupLabel: m[1], place: Number(m[2]) };
  m = BEST_RE.exec(text);
  if (m) return { kind: 'best_place', place: Number(m[1]), rank: Number(m[2]) };
  return null;
}

/** The pseudo-group a manual order uses for the ranking of the best teams from one place across the groups. */
export const BEST_RUNNERS_UP_LABEL = 'Best runners-up';

// ---- Plain messages (read by staff) ----
export const FIXTURE_MESSAGES = {
  tooFewEntries: (n: number) => `This stage needs at least two teams to make fixtures, and there ${n === 1 ? 'is 1' : `are ${n}`}.`,
  tooManyEntries: (n: number, max: number) => `This stage has ${n} teams, and fixtures can be made for at most ${max}.`,
  tooManyMatches: (n: number, max: number) => `This would create ${n} matches, and at most ${max} can be made at once.`,
  hasMatches: (n: number) => `This stage already has ${n} match${n === 1 ? '' : 'es'} here. Pass replace to make them again.`,
  replaceBlocked: (n: number) => `${n} match${n === 1 ? ' has' : 'es have'} a result, a team sheet or a dispute, so the fixtures can’t be replaced.`,
  replaceAfterProgression: 'Teams have already been passed on from this stage here, so its fixtures can’t be replaced.',
  noTable: 'A knockout stage has no table. Read its bracket instead.',
  groupUnknown: 'There is no such group in this stage.',
  orderNotInTie: 'These teams are not level with each other, or are not all in this group, so there is nothing to order.',
  scheduleNothing: 'This stage has no unscheduled matches here.',
  scheduleStartInvalid: 'startsAt must be a real local time such as 2027-03-14T10:00.',
  generateAllPerArea: 'Making fixtures for every area only applies to a stage played area by area.',
  areaRequired: 'Choose the area for this stage.',
  areaNotAllowed: 'This stage is for the whole tournament, so it has no area.',
  areaInvalid: 'That isn’t one of this tournament’s areas.',
  previousNotApplied: 'The stage before this one hasn’t passed anyone on yet. Apply its progression first.',
  groupsTooMany: (groups: number, entries: number) => `${groups} groups can’t be made from ${entries} teams: a group needs at least two teams.`,
  qualifiersTooMany: (perGroup: number, smallest: number) => `${perGroup} qualifiers per group is more than the smallest group has (${smallest}).`,
  runnersUpTooMany: (extra: number, groups: number) => `${extra} best runners-up is more than the ${groups} groups can give.`,
  tooFewQualifiers: 'The knockout would have fewer than two teams. Raise the qualifiers.',
  manualOnlyKnockout: 'Manual pairings can only be used for a knockout stage.',
  manualPairings: (expected: number, got: number) => `A knockout of these teams needs ${expected} pairing${expected === 1 ? '' : 's'}, and ${got} ${got === 1 ? 'was' : 'were'} given.`,
  manualInvalid: 'Each pairing must name two different, eligible teams, and no team may be named twice.',
  seedInvalid: 'The seed must be plain text of up to 64 characters.',
  stageLocked: 'This stage already has matches that are not cancelled, so its format, area scope and fixture settings can’t change.',
  tieLevel: 'The two legs are level on goals and no penalties are recorded. Correct the second leg with penalties before confirming it.',
  firstLegMissing: 'Enter the result of the first leg before the second.',
  dependentHasResult: (matchNumber: number | null) =>
    `${matchNumber === null ? 'The next match' : `Match ${matchNumber}`} follows from this result and already has a result of its own. Reopen that match first.`,
  progressionApplied: 'Progression has already been applied for this stage, so this result can’t be reopened.',
  noMatches: 'This stage has no matches here yet.',
  disputedBlocks: (n: number) => `${n} match${n === 1 ? ' is' : 'es are'} disputed. Resolve ${n === 1 ? 'it' : 'them'} first.`,
  notAllConfirmed: (n: number) => `${n} match${n === 1 ? ' is' : 'es are'} not confirmed or cancelled yet.`,
  tieBlocks: 'Teams are still level in a place that decides who goes through. Record a manual order for them first.',
  alreadyApplied: 'Progression has already been applied for this stage here.',
  finalNotDecided: 'The final has not been decided and confirmed yet.',
  knockoutTooMany: (max: number) => `A knockout can pass on at most ${max} teams.`,
  noTie: 'Those teams are not level, so there is nothing to order.',
  chooseAnArea: 'Choose an area for this stage.',
} as const;
