import {
  KNOCKOUT_MAX_QUALIFIERS,
  STAGE_DEFAULTS,
  STAGE_LEGS,
  STAGE_SEEDING_MODES,
  STAGE_SETTING_BOUNDS,
  StageSeedingMode,
  TIE_BREAK_CODES,
  TieBreakCode,
} from './tournament-stage.constants';

// TRN-4B. A stage's settings, resolved: every null becomes the default in tournament-stage.constants.ts, and nothing else in
// the code base reads a default from anywhere else. Pure.

export interface StageSettingsRow {
  groupCount?: number | null;
  groupSize?: number | null;
  qualifiersPerGroup?: number | null;
  bestRunnersUp?: number | null;
  qualifiersPerArea?: number | null;
  legs?: number | null;
  pointsWin?: number | null;
  pointsDraw?: number | null;
  pointsLoss?: number | null;
  tieBreakers?: unknown;
  walkoverScore?: number | null;
  matchLengthMinutes?: number | null;
  seedingMode?: string | null;
}

export interface ResolvedStageSettings {
  groupCount: number | null;
  groupSize: number | null;
  qualifiersPerGroup: number;
  bestRunnersUp: number;
  qualifiersPerArea: number;
  legs: number;
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
  tieBreakers: TieBreakCode[];
  walkoverScore: number;
  /** Informational only, shown to managers. Never used in a calculation. */
  matchLengthMinutes: number | null;
  seedingMode: StageSeedingMode;
}

export function isTieBreakCode(value: unknown): value is TieBreakCode {
  return typeof value === 'string' && (TIE_BREAK_CODES as readonly string[]).includes(value);
}

export function resolveStageSettings(row: StageSettingsRow): ResolvedStageSettings {
  const stored = Array.isArray(row.tieBreakers) ? row.tieBreakers.filter(isTieBreakCode) : null;
  return {
    groupCount: row.groupCount ?? null,
    groupSize: row.groupSize ?? null,
    qualifiersPerGroup: row.qualifiersPerGroup ?? STAGE_DEFAULTS.qualifiersPerGroup,
    bestRunnersUp: row.bestRunnersUp ?? STAGE_DEFAULTS.bestRunnersUp,
    qualifiersPerArea: row.qualifiersPerArea ?? STAGE_DEFAULTS.qualifiersPerArea,
    legs: row.legs ?? STAGE_DEFAULTS.legs,
    pointsWin: row.pointsWin ?? STAGE_DEFAULTS.pointsWin,
    pointsDraw: row.pointsDraw ?? STAGE_DEFAULTS.pointsDraw,
    pointsLoss: row.pointsLoss ?? STAGE_DEFAULTS.pointsLoss,
    tieBreakers: stored ?? [...STAGE_DEFAULTS.tieBreakers],
    walkoverScore: row.walkoverScore ?? STAGE_DEFAULTS.walkoverScore,
    matchLengthMinutes: row.matchLengthMinutes ?? null,
    seedingMode: (STAGE_SEEDING_MODES as readonly string[]).includes(row.seedingMode ?? '')
      ? (row.seedingMode as StageSeedingMode)
      : STAGE_DEFAULTS.seedingMode,
  };
}

export type SettingsCheck = { ok: true } | { ok: false; code: string; message: string };
const refuse = (code: string, message: string): SettingsCheck => ({ ok: false, code, message });

const within = (v: number, b: { min: number; max: number }) => Number.isInteger(v) && v >= b.min && v <= b.max;

/**
 * The checks on a settings edit (a value of null clears the setting back to its default and is always fine). Shape and
 * bounds here; "does this stage have matches" is the service's question. `format` is the stage's format after the edit.
 */
export function checkStageSettings(input: StageSettingsRow, format: string): SettingsCheck {
  const bounded: Array<[keyof StageSettingsRow, { min: number; max: number }, string]> = [
    ['groupCount', STAGE_SETTING_BOUNDS.groupCount, 'groupCount'],
    ['groupSize', STAGE_SETTING_BOUNDS.groupSize, 'groupSize'],
    ['qualifiersPerGroup', STAGE_SETTING_BOUNDS.qualifiersPerGroup, 'qualifiersPerGroup'],
    ['bestRunnersUp', STAGE_SETTING_BOUNDS.bestRunnersUp, 'bestRunnersUp'],
    ['qualifiersPerArea', STAGE_SETTING_BOUNDS.qualifiersPerArea, 'qualifiersPerArea'],
    ['pointsWin', STAGE_SETTING_BOUNDS.points, 'pointsWin'],
    ['pointsDraw', STAGE_SETTING_BOUNDS.points, 'pointsDraw'],
    ['pointsLoss', STAGE_SETTING_BOUNDS.points, 'pointsLoss'],
    ['walkoverScore', STAGE_SETTING_BOUNDS.walkoverScore, 'walkoverScore'],
    ['matchLengthMinutes', STAGE_SETTING_BOUNDS.matchLengthMinutes, 'matchLengthMinutes'],
  ];
  for (const [field, bounds] of bounded) {
    const v = input[field];
    if (v === undefined || v === null) continue;
    if (typeof v !== 'number' || !within(v, bounds)) {
      return refuse('stage_setting_invalid', `${field} must be a whole number from ${bounds.min} to ${bounds.max}.`);
    }
  }
  if (input.legs !== undefined && input.legs !== null && !(STAGE_LEGS as readonly number[]).includes(input.legs)) {
    return refuse('stage_setting_invalid', `legs must be ${STAGE_LEGS.join(' or ')}.`);
  }
  if (input.seedingMode !== undefined && input.seedingMode !== null && !(STAGE_SEEDING_MODES as readonly string[]).includes(input.seedingMode)) {
    return refuse('stage_setting_invalid', `seedingMode must be one of ${STAGE_SEEDING_MODES.join(', ')}.`);
  }
  if (input.tieBreakers !== undefined && input.tieBreakers !== null) {
    if (!Array.isArray(input.tieBreakers)) return refuse('stage_setting_invalid', 'tieBreakers must be a list of codes.');
    const codes = input.tieBreakers as unknown[];
    const unknown = codes.filter((c) => !isTieBreakCode(c));
    if (unknown.length > 0) {
      return refuse('stage_tie_break_unknown', `Unknown tie-break code: ${unknown.map(String).join(', ')}. Allowed: ${TIE_BREAK_CODES.join(', ')}.`);
    }
    if (new Set(codes).size !== codes.length) return refuse('stage_setting_invalid', 'A tie-break code can only be listed once.');
  }
  const groupsOnly = ['groupCount', 'groupSize', 'qualifiersPerGroup', 'bestRunnersUp'] as const;
  if (format !== 'groups_knockout') {
    for (const f of groupsOnly) {
      if (input[f] !== undefined && input[f] !== null) return refuse('stage_setting_not_for_format', `${f} only applies to a groups-then-knockout stage.`);
    }
  }
  if (
    input.qualifiersPerArea !== undefined &&
    input.qualifiersPerArea !== null &&
    format !== 'round_robin' &&
    input.qualifiersPerArea > KNOCKOUT_MAX_QUALIFIERS
  ) {
    return refuse('stage_setting_invalid', `A knockout can pass on at most ${KNOCKOUT_MAX_QUALIFIERS} teams (its champion and the beaten finalist).`);
  }
  return { ok: true };
}
