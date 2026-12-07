import { StandingsRow, StandingsTable } from './tournament-standings';
import { STANDINGS_PAGE_ROWS } from './tournament-stage.constants';

// TRN-4B. How standings tables become a response, and how a long list is paged. Pure. The public row has team name, area and
// numbers only (no entry id, no username, no admin data); the staff row adds the entry id and the tie and manual-order flags.

export function publicRow(r: StandingsRow) {
  return {
    position: r.position,
    teamName: r.teamName,
    areaName: r.areaName,
    played: r.played,
    won: r.won,
    drawn: r.drawn,
    lost: r.lost,
    goalsFor: r.goalsFor,
    goalsAgainst: r.goalsAgainst,
    goalDifference: r.goalDifference,
    points: r.points,
    form: r.form,
    tiedUnresolved: r.tiedUnresolved,
  };
}

export function staffRow(r: StandingsRow) {
  return { entryId: r.entryId, teamId: r.teamId, withdrawn: r.withdrawn, manualOrder: r.manualOrder, ...publicRow(r) };
}

export function pageSize(requested: number | undefined): number {
  return Math.min(Math.max(requested ?? STANDINGS_PAGE_ROWS, 1), STANDINGS_PAGE_ROWS);
}

/** A page of rows counted across all the tables in order, put back under their own table. `next` is the offset of the next page or null. */
export function pageTables<R, T>(tables: StandingsTable[], offset: number, limit: number, shape: (r: StandingsRow) => R, wrap: (t: StandingsTable, rows: R[]) => T): { items: T[]; next: number | null; total: number } {
  const total = tables.reduce((n, t) => n + t.rows.length, 0);
  const items: T[] = [];
  let seen = 0;
  for (const t of tables) {
    const from = Math.max(offset - seen, 0);
    const room = limit - items.reduce((n, i) => n + ((i as { rows: unknown[] }).rows?.length ?? 0), 0);
    seen += t.rows.length;
    if (from >= t.rows.length || room <= 0) continue;
    items.push(wrap(t, t.rows.slice(from, from + room).map(shape)));
  }
  const taken = items.reduce((n, i) => n + ((i as { rows: unknown[] }).rows?.length ?? 0), 0);
  const end = offset + taken;
  return { items, next: end < total ? end : null, total };
}
