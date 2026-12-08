// The Create tournament form's values, checks and request body (TRN-2C). Pure functions, no place names: the
// suggested stages are built from the admin's own area label. The API checks everything again (country code,
// time zone, a start date after today in the tournament's own zone, duplicate names); these checks are the ones the
// frames draw next to a field.
import {
  AREA_LABEL_MAX,
  AREA_NAME_MAX,
  DEFAULT_AREA_LABEL,
  MAX_AGE,
  MIN_AGE,
  NAME_MAX,
  REGION_MAX,
  STAGE_NAME_MAX,
  SUGGESTED_MAX_AGE,
  type CreateTournamentInput,
  type StageFormat,
  type StageScope,
} from "../../api/tournaments";
import { lowerLabel, todayIn } from "./tournamentShared";

export interface StageRow {
  /** Local key only. */
  key: number;
  name: string;
  scope: StageScope;
  format: StageFormat;
}

export interface AreaRow {
  /** Local key only. */
  key: number;
  name: string;
}

export interface TournamentFormValues {
  name: string;
  country: string;
  regionName: string;
  timezone: string;
  startDate: string;
  maxAge: string;
  areaLabel: string;
  areas: AreaRow[];
  stages: StageRow[];
}

export interface TournamentFormErrors {
  name?: string;
  country?: string;
  regionName?: string;
  timezone?: string;
  startDate?: string;
  maxAge?: string;
  areaLabel?: string;
  /** By area key. */
  areas?: Record<number, string>;
  /** By stage key. */
  stages?: Record<number, string>;
}

let nextKey = 1;
export const newKey = () => nextKey++;

export const emptyTournamentForm = (): TournamentFormValues => ({
  name: "",
  country: "",
  regionName: "",
  timezone: "",
  startDate: "",
  maxAge: String(SUGGESTED_MAX_AGE),
  areaLabel: DEFAULT_AREA_LABEL,
  areas: [],
  stages: [],
});

/** A knockout in each area, then an overall groups-then-knockout. Offered, never forced. */
export function suggestedStages(areaLabel: string): StageRow[] {
  const label = areaLabel.trim() || DEFAULT_AREA_LABEL;
  return [
    { key: newKey(), name: `${label} knockout`, scope: "per_area", format: "knockout" },
    { key: newKey(), name: "Final stage", scope: "overall", format: "groups_knockout" },
  ];
}

const norm = (s: string) => s.trim().toLowerCase();

/**
 * Names from a pasted block: one per line, blank lines and repeats skipped (also repeats of `existing`), order
 * kept. Names over the length limit are kept as typed; the form flags them.
 */
export function parsePastedNames(text: string, existing: string[] = []): string[] {
  const seen = new Set(existing.map(norm));
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const name = line.trim();
    if (!name || seen.has(norm(name))) continue;
    seen.add(norm(name));
    out.push(name);
  }
  return out;
}

/** The one sentence for a start date that is today or earlier; the form shows it by the date field. */
export const START_DATE_NOT_FUTURE = "The start date must be in the future. Choose a day after today.";

export function validateTournament(v: TournamentFormValues, now = new Date()): TournamentFormErrors {
  const e: TournamentFormErrors = {};
  if (!v.name.trim()) e.name = "Enter a name for the tournament.";
  else if (v.name.trim().length > NAME_MAX) e.name = `Use ${NAME_MAX} characters or fewer.`;
  if (!v.country) e.country = "Enter a country.";
  if (!v.regionName.trim()) e.regionName = "Enter a region name.";
  else if (v.regionName.trim().length > REGION_MAX) e.regionName = `Use ${REGION_MAX} characters or fewer.`;
  if (!v.timezone) e.timezone = "Choose a time zone.";
  // The API counts "today" in the tournament's own time zone (todayIn), so the check here does the same.
  if (v.startDate && v.startDate <= todayIn(v.timezone, now)) e.startDate = START_DATE_NOT_FUTURE;
  const age = Number(v.maxAge);
  if (!/^\d+$/.test(v.maxAge.trim()) || age < MIN_AGE || age > MAX_AGE) {
    e.maxAge = `Enter a whole number from ${MIN_AGE} to ${MAX_AGE}, for example ${SUGGESTED_MAX_AGE}.`;
  }
  if (!v.areaLabel.trim()) e.areaLabel = "Enter the word this tournament uses.";
  else if (v.areaLabel.trim().length > AREA_LABEL_MAX) e.areaLabel = `Use ${AREA_LABEL_MAX} characters or fewer.`;

  const areaErrors: Record<number, string> = {};
  const firstSeen = new Map<string, number>();
  for (const area of v.areas) {
    const name = area.name.trim();
    if (!name) areaErrors[area.key] = `Give this ${lowerLabel(v.areaLabel)} a name.`;
    else if (name.length > AREA_NAME_MAX) areaErrors[area.key] = `Use ${AREA_NAME_MAX} characters or fewer.`;
    else if (firstSeen.has(norm(name))) areaErrors[area.key] = `“${name}” is listed twice. Rename one.`;
    else firstSeen.set(norm(name), area.key);
  }
  if (Object.keys(areaErrors).length > 0) e.areas = areaErrors;

  const stageErrors: Record<number, string> = {};
  for (const stage of v.stages) {
    const name = stage.name.trim();
    if (!name) stageErrors[stage.key] = "Give the stage a name.";
    else if (name.length > STAGE_NAME_MAX) stageErrors[stage.key] = `Use ${STAGE_NAME_MAX} characters or fewer.`;
  }
  if (Object.keys(stageErrors).length > 0) e.stages = stageErrors;
  return e;
}

export const hasErrors = (e: TournamentFormErrors) => Object.keys(e).length > 0;

export function toCreateInput(v: TournamentFormValues): CreateTournamentInput {
  const label = v.areaLabel.trim();
  return {
    name: v.name.trim(),
    country: v.country,
    regionName: v.regionName.trim(),
    timezone: v.timezone,
    areaLabel: label || DEFAULT_AREA_LABEL,
    maxAgeYears: Number(v.maxAge),
    ...(v.startDate ? { startDate: v.startDate } : {}),
    ...(v.areas.length > 0 ? { areas: v.areas.map((a) => a.name.trim()) } : {}),
    ...(v.stages.length > 0
      ? { stages: v.stages.map((s) => ({ name: s.name.trim(), scope: s.scope, format: s.format })) }
      : {}),
  };
}

/** Moves the row at `index` by `delta` places; returns the same array when it cannot move. */
export function moveRow<T>(rows: T[], index: number, delta: -1 | 1): T[] {
  const to = index + delta;
  if (to < 0 || to >= rows.length) return rows;
  const next = rows.slice();
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}
