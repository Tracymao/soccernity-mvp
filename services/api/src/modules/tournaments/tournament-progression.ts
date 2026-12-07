import { formatSlot } from './tournament-fixture.constants';
import { ManualOrderRow, rankAcrossGroups, StandingsRow, StandingsTable } from './tournament-standings';
import { ResolvedStageSettings } from './tournament-stage-settings';

// TRN-4B (Decision Log #805). WHO ADVANCES, pure. Standings tables in; the qualifiers and the reasons progression may not run out.
//   round_robin       the top `qualifiersPerArea` of the table.
//   groups_knockout   the top `qualifiersPerGroup` of every group, plus the best `bestRunnersUp` teams from the NEXT place across the
//                     groups (ranked by the standings rules over their own group results; head-to-head is skipped, those teams never met).
//                     The slot map says which team fills which waiting slot ("Group A, 1st", "Best 3rd place, no. 1").
// A tie that is still unresolved BLOCKS progression only where it decides who goes through: a tie that straddles the cut line (or, with
// best runners-up, a tie that decides which team is a group's runner-up). A tie further down the table does not matter.

export interface Qualifier {
  entryId: string;
  groupLabel: string | null;
  fromPosition: number;
  kind: 'place' | 'best';
}

export interface Blocker {
  code: 'tie_unresolved';
  groupLabel: string | null;
  fromPosition: number;
}

export interface Selection {
  qualifiers: Qualifier[];
  blockers: Blocker[];
  /** Slot text -> the entry that fills it (groups_knockout only). */
  slots: Record<string, string>;
  /** The ranked best runners-up (staff see which tie, if any, is blocking). */
  runnersUp: StandingsTable | null;
}

/** Does an unresolved tie in `rows` reach across index `cut` (so the teams either side of it are not decided)? */
function tieStraddles(rows: StandingsRow[], cut: number): StandingsRow | null {
  if (cut <= 0 || cut >= rows.length) return null;
  const last = rows[cut - 1];
  const next = rows[cut];
  return last.tiedUnresolved && next.tiedUnresolved && last.position === next.position ? last : null;
}

/** Does an unresolved tie include the team at index `index` (so which team it is is not decided)? */
function tieIncludes(rows: StandingsRow[], index: number): StandingsRow | null {
  const r = rows[index];
  return r && r.tiedUnresolved ? r : null;
}

export function selectRoundRobin(table: StandingsTable, settings: ResolvedStageSettings): Selection {
  const quota = settings.qualifiersPerArea;
  const blockers: Blocker[] = [];
  const hit = tieStraddles(table.rows, quota);
  if (hit) blockers.push({ code: 'tie_unresolved', groupLabel: table.groupLabel, fromPosition: hit.position });
  const qualifiers = table.rows.slice(0, quota).map((r) => ({ entryId: r.entryId, groupLabel: table.groupLabel, fromPosition: r.position, kind: 'place' as const }));
  return { qualifiers, blockers, slots: {}, runnersUp: null };
}

export function selectGroupsKnockout(tables: StandingsTable[], settings: ResolvedStageSettings, manualOrders: ManualOrderRow[]): Selection {
  const perGroup = settings.qualifiersPerGroup;
  const wanted = settings.bestRunnersUp;
  const qualifiers: Qualifier[] = [];
  const blockers: Blocker[] = [];
  const slots: Record<string, string> = {};
  const candidates: Array<{ row: StandingsRow; groupLabel: string | null }> = [];

  for (const t of tables) {
    const straddle = tieStraddles(t.rows, perGroup);
    if (straddle) blockers.push({ code: 'tie_unresolved', groupLabel: t.groupLabel, fromPosition: straddle.position });
    t.rows.slice(0, perGroup).forEach((r, i) => {
      qualifiers.push({ entryId: r.entryId, groupLabel: t.groupLabel, fromPosition: i + 1, kind: 'place' });
      slots[formatSlot({ kind: 'group_place', groupLabel: t.groupLabel as string, place: i + 1 })] = r.entryId;
    });
    if (wanted > 0 && t.rows.length > perGroup) {
      // Which team is this group's runner-up must itself be settled.
      const identity = tieIncludes(t.rows, perGroup);
      if (identity) blockers.push({ code: 'tie_unresolved', groupLabel: t.groupLabel, fromPosition: identity.position });
      else candidates.push({ row: t.rows[perGroup], groupLabel: t.groupLabel });
    }
  }

  let runnersUp: StandingsTable | null = null;
  if (wanted > 0) {
    runnersUp = rankAcrossGroups(candidates.map((c) => c.row), settings, manualOrders);
    const groupOf = new Map(candidates.map((c) => [c.row.entryId, c.groupLabel]));
    const straddle = tieStraddles(runnersUp.rows, wanted);
    if (straddle) blockers.push({ code: 'tie_unresolved', groupLabel: runnersUp.groupLabel, fromPosition: straddle.position });
    runnersUp.rows.slice(0, wanted).forEach((r, i) => {
      qualifiers.push({ entryId: r.entryId, groupLabel: groupOf.get(r.entryId) ?? null, fromPosition: perGroup + 1, kind: 'best' });
      slots[formatSlot({ kind: 'best_place', place: perGroup + 1, rank: i + 1 })] = r.entryId;
    });
  }
  return { qualifiers, blockers, slots, runnersUp };
}
