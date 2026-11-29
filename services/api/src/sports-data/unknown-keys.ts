// Key NAMES the events and box-score parsers know about (the provider's OpenAPI document, read
// 2026-11-29). A row carrying any other key is worth one look by a person; see
// docs/sports-provider-check-runbook.md. Only names are ever collected, never values.

const EVENT_KEYS = new Set(['team', 'time', 'type', 'player', 'playerId', 'assist', 'assistingPlayerId', 'substituted']);

const PLAYER_KEYS = new Set([
  'id',
  'name',
  'fullName',
  'logo',
  'shirtNumber',
  'position',
  'isCaptain',
  'isSubstitute',
  'minutesPlayed',
  'matchRating',
  'offsides',
  'statistics',
]);

const STATISTIC_KEYS = new Set([
  'goalsScored',
  'goalsSaved',
  'goalsConceded',
  'assists',
  'dribblesTotal',
  'dribblesSuccessful',
  'dribblesFailed',
  'dribbleSuccessRate',
  'fouledByOthers',
  'fouledOthers',
  'tacklesTotal',
  'interceptionsTotal',
  'duelsTotal',
  'duelsWon',
  'duelsLost',
  'duelSuccessRate',
  'cardsRed',
  'cardsYellow',
  'cardsSecondYellow',
  'passesAccuracy',
  'passesSuccessful',
  'passesFailed',
  'passesTotal',
  'passesKey',
  'penaltiesScored',
  'penaltiesMissed',
  'penaltiesTotal',
  'penaltiesAccuracy',
  'shotsOnTarget',
  'shotsOffTarget',
  'shotsTotal',
  'shotsAccuracy',
  'expectedGoals',
  'expectedAssists',
  'expectedGoalsOnTarget',
  'expectedGoalsOnTargetConceded',
  'expectedGoalsPrevented',
]);

// A key name is provider-controlled text, so it is capped before it can reach a log line.
const MAX_NAME_LENGTH = 40;
const MAX_NAMES = 20;

// Anything that is not a plain object (the documented array form of `statistics` included) has no
// key names to report.
function objectOf(value: unknown): Record<string, unknown> | null {
  return value != null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function unknownIn(value: unknown, known: Set<string>, prefix = ''): string[] {
  return Object.keys(objectOf(value) ?? {})
    .filter((key) => !known.has(key))
    .map((key) => prefix + key.slice(0, MAX_NAME_LENGTH));
}

function distinct(names: string[]): string[] {
  return [...new Set(names)].slice(0, MAX_NAMES);
}

export function unknownEventKeys(body: unknown): string[] {
  return distinct(listOf(body).flatMap((row) => unknownIn(row, EVENT_KEYS)));
}

export function unknownBoxScoreKeys(body: unknown): string[] {
  const players = listOf(body).flatMap((team) => listOf(objectOf(team)?.players));
  return distinct(
    players.flatMap((player) => [
      ...unknownIn(player, PLAYER_KEYS),
      ...unknownIn(objectOf(player)?.statistics, STATISTIC_KEYS, 'statistics.'),
    ]),
  );
}
