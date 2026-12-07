// TRN-4B (Decision Log #805). THE ONLY PLACE a count, a points value or a tie-break order is allowed to appear as a number.
//
// A stage's settings are DATA a superadmin sets on the stage (columns on TournamentStage, all nullable). Null means "the
// default below". Nothing here names a country, a place, an age band, a number of teams, a number of groups, a group size, a
// number of qualifiers, a points system or a tie-break order as a RULE: they are defaults a superadmin can change, and every
// one is marked DEFAULT in Decision Log #805 for the founder to veto. A spec (tournament-no-literal-counts.spec.ts) fails if
// a literal 3, 4, 5 or 20 is used as a count or points value in the generator, the standings, the progression or the
// scheduler: they read these constants.

export const STAGE_SEEDING_MODES = ['random', 'by_entry_order', 'manual'] as const;
export type StageSeedingMode = (typeof STAGE_SEEDING_MODES)[number];

/** Codes a stage's tieBreakers array may hold. An unknown code is refused (400). Points are always the first sort. */
export const TIE_BREAK_CODES = [
  'goal_difference',
  'goals_for',
  'head_to_head_points',
  'head_to_head_goal_difference',
  'wins',
  'fewest_goals_against',
] as const;
export type TieBreakCode = (typeof TIE_BREAK_CODES)[number];

/** The settings columns, in the order the admin panel shows them. Used to tell a settings edit from a name or position edit. */
export const STAGE_SETTING_FIELDS = [
  'groupCount',
  'groupSize',
  'qualifiersPerGroup',
  'bestRunnersUp',
  'qualifiersPerArea',
  'legs',
  'pointsWin',
  'pointsDraw',
  'pointsLoss',
  'tieBreakers',
  'walkoverScore',
  'matchLengthMinutes',
  'seedingMode',
] as const;
export type StageSettingField = (typeof STAGE_SETTING_FIELDS)[number];

/** The settings that change what generation creates. Once a stage has a non-cancelled match they (and scope and format) are locked. */
export const STAGE_FIXTURE_FIELDS: readonly string[] = [
  'scope',
  'format',
  'groupCount',
  'groupSize',
  'qualifiersPerGroup',
  'bestRunnersUp',
  'qualifiersPerArea',
  'legs',
  'seedingMode',
];

// ---- Defaults (DEFAULT in Decision Log #805: a superadmin can change every one, per stage) ----
export const STAGE_DEFAULTS = {
  /** groups_knockout with neither groupCount nor groupSize: groups of this size, the remainder spread over the groups. */
  groupSize: 4,
  /** groups_knockout: how many of each group go into the knockout. */
  qualifiersPerGroup: 2,
  /** The number of best teams from the NEXT place, across the groups of an area, who also advance. */
  bestRunnersUp: 0,
  /** round_robin and knockout per-area stages: how many from an area go to the next stage. */
  qualifiersPerArea: 1,
  legs: 1,
  pointsWin: 3,
  pointsDraw: 1,
  pointsLoss: 0,
  /** A walkover is recorded in a table as this many goals to none for the winner. */
  walkoverScore: 3,
  seedingMode: 'random' as StageSeedingMode,
  tieBreakers: [
    'goal_difference',
    'goals_for',
    'head_to_head_points',
    'head_to_head_goal_difference',
    'wins',
    'fewest_goals_against',
  ] as readonly TieBreakCode[],
} as const;

/** How many results the form column shows (most recent last). */
export const FORM_LENGTH = 5;

// ---- Bounds on what a superadmin may type (typo guards, not facts about any tournament) ----
export const STAGE_SETTING_BOUNDS = {
  groupCount: { min: 1, max: 64 },
  groupSize: { min: 2, max: 64 },
  qualifiersPerGroup: { min: 1, max: 64 },
  bestRunnersUp: { min: 0, max: 64 },
  qualifiersPerArea: { min: 1, max: 64 },
  points: { min: 0, max: 20 },
  walkoverScore: { min: 1, max: 20 },
  matchLengthMinutes: { min: 1, max: 600 },
} as const;
export const STAGE_LEGS = [1, 2] as const;
export const STAGE_FINAL_LEG = 2;
/** A knockout can pass on its champion and its beaten finalist (there is no third-place match yet). */
export const KNOCKOUT_MAX_QUALIFIERS = 2;

/** The most matches one generation may create for one stage-area (a guard against an absurd request). */
export const MAX_GENERATED_MATCHES = 4000;
/** The most entries one stage-area may take part with. */
export const MAX_STAGE_ENTRIES = 256;
export const SEED_MAX_LENGTH = 64;

// ---- Scheduling bounds ----
export const SCHEDULE_INTERVAL_BOUNDS = { min: 1, max: 24 * 60 };
export const SCHEDULE_SLOTS_PER_VENUE_BOUNDS = { min: 1, max: 64 };
/** How many matches a venue holds at once when the request doesn't say. */
export const SCHEDULE_DEFAULT_SLOTS_PER_VENUE = 1;
export const SCHEDULE_VENUES_MAX = 32;
/** How many slots after its natural one a match may be pushed to avoid a clash before it is reported as not placed. */
export const SCHEDULE_MAX_PUSH_SLOTS = 200;

// ---- Standings ----
export const STANDINGS_PAGE_ROWS = 200;
export const FORM_RESULTS = ['W', 'D', 'L'] as const;
export type FormResult = (typeof FORM_RESULTS)[number];
