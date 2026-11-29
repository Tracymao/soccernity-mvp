// Talents weeks (Decision Log #649), all in Europe/London calendar dates:
// week 1 = days 1 to 7, 2 = 8 to 14, 3 = 15 to 21, 4 = 22 to the end of the month.
// A week is identified by its first day as YYYY-MM-DD. Because only dates are
// compared, summer time needs no arithmetic.

export type TalentSource = 'community' | 'contest';

const londonDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const pad = (n: number) => String(n).padStart(2, '0');

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m, d];
}

export function isWeekStart(value: string): boolean {
  if (!/^\d{4}-\d{2}-(01|08|15|22)$/.test(value)) return false;
  const [, month] = parts(value);
  return month >= 1 && month <= 12;
}

/** The week that contains this instant, in London. */
export function weekStartFor(now: Date): string {
  const [y, m, d] = parts(londonDate.format(now));
  const first = d >= 22 ? 22 : d >= 15 ? 15 : d >= 8 ? 8 : 1;
  return `${y}-${pad(m)}-${pad(first)}`;
}

export function weekNumberOf(weekStart: string): 1 | 2 | 3 | 4 {
  return (Math.floor((parts(weekStart)[2] - 1) / 7) + 1) as 1 | 2 | 3 | 4;
}

export function nextWeekStart(weekStart: string): string {
  const [y, m, d] = parts(weekStart);
  if (d < 22) return `${y}-${pad(m)}-${pad(d + 7)}`;
  return m === 12 ? `${y + 1}-01-01` : `${y}-${pad(m + 1)}-01`;
}

/** Weeks 1 and 3 come from the community, 2 and 4 from past contests. */
export function defaultSource(weekStart: string): TalentSource {
  return weekNumberOf(weekStart) % 2 === 1 ? 'community' : 'contest';
}

export type TalentWeekStatus = 'draft' | 'scheduled' | 'live' | 'ended';

export function weekStatus(
  week: { weekStart: string; publishedAt: Date | null; endedAt: Date | null },
  now: Date,
): TalentWeekStatus {
  if (week.endedAt) return 'ended';
  const current = weekStartFor(now);
  if (week.weekStart < current) return week.publishedAt ? 'ended' : 'draft';
  if (!week.publishedAt) return 'draft';
  return week.weekStart === current ? 'live' : 'scheduled';
}

const utc = (date: string) => {
  const [y, m, d] = parts(date);
  return Date.UTC(y, m - 1, d);
};

/**
 * True when featuring in `target` would be too soon after (or before) featuring in
 * `other`: 8 weeks for community weeks, 6 calendar months for contest weeks.
 */
export function inCooldown(target: string, other: string, source: TalentSource): boolean {
  if (target === other) return false;
  const [early, late] = target < other ? [target, other] : [other, target];
  if (source === 'community') return utc(late) - utc(early) < 56 * 24 * 60 * 60 * 1000;
  const [y, m, d] = parts(early);
  return utc(late) < Date.UTC(y, m - 1 + 6, d);
}
