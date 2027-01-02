// Standings of one stage (TRN-4C frames 9a to 9e). GET .../stages/:stageId/standings. The tables, the places that go through and
// the tied teams all come from the API: nothing here ranks a team, counts a group or assumes a points value. The columns are this
// tournament's own (Pts is whatever the stage settings say a win is worth). A tie nobody has broken shows "Set order": the dialog
// reorders exactly the level teams and PUTs .../standings-order (the API refuses a set that is not a current tie).
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { getStandings, setStandingsOrder, type StandingRow, type StandingTable, type Standings, type UnresolvedTie } from "../../../api/tournamentMatches";
import type { TournamentDetail } from "../../../api/tournaments";
import TwoFactorDialog from "../../two-factor/TwoFactorDialog";
import "../../two-factor/twoFactor.css";
import { ErrorCallout } from "../tournamentShared";
import { TournamentFrame, isTournamentFinished, refusalText, useWorksMatches } from "./matchShared";
import SectionTitle from "../../../layout/SectionTitle";

const FORM_WORDS = { W: "Won", D: "Drawn", L: "Lost" } as const;

function TieDialog({ tie, rows, busy, error, onCancel, onSave }: { tie: UnresolvedTie; rows: StandingRow[]; busy: boolean; error: string | null; onCancel: () => void; onSave: (entryIds: string[]) => void }) {
  const names = new Map(rows.map((r) => [r.entryId, r.teamName]));
  const [order, setOrder] = useState<string[]>(tie.entryIds);
  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
  };
  return (
    <TwoFactorDialog titleId="tie-title" title={`Set the order${tie.groupLabel ? ` in ${tie.groupLabel}` : ""}`} onClose={onCancel} locked={busy}>
      <p className="ct-note">These teams are level. Put them in the order they should finish, best first. Only these teams are changed.</p>
      <ol className="tm-order" aria-label="Order of the level teams">
        {order.map((id, i) => (
          <li key={id}>
            <span className="tm-order__pos">{tie.fromPosition + i}</span>
            <span className="tm-order__name">{names.get(id) ?? "Team"}</span>
            <button type="button" className="ct-btn ct-btn--outline" aria-label={`Move ${names.get(id) ?? "team"} up`} disabled={busy || i === 0} onClick={() => move(i, -1)}>↑</button>
            <button type="button" className="ct-btn ct-btn--outline" aria-label={`Move ${names.get(id) ?? "team"} down`} disabled={busy || i === order.length - 1} onClick={() => move(i, 1)}>↓</button>
          </li>
        ))}
      </ol>
      {error ? <ErrorCallout message={error} /> : null}
      <div className="tf-actions">
        <button type="button" className="tf-btn tf-btn--outline" disabled={busy} onClick={onCancel}>Cancel</button>
        <button type="button" className="tf-btn tf-btn--primary" disabled={busy} onClick={() => onSave(order)}>{busy ? "Saving…" : "Save order"}</button>
      </div>
    </TwoFactorDialog>
  );
}

// Columns that give way on a narrower window (frames 22f and 23c): Form goes below 1024, GF and GA go at 700 and under. The classes
// are what tournaments' matches.css hides; nothing is dropped from the page at a wide width.
const NARROW_HIDDEN: Record<string, string> = { GF: "tm-col-gf", GA: "tm-col-ga", Form: "tm-col-form" };

function TableView({ table, through, tieFor, canOrder, onSetOrder }: { table: StandingTable; through: number; tieFor: (row: StandingRow) => UnresolvedTie | null; canOrder: boolean; onSetOrder: (tie: UnresolvedTie) => void }) {
  const tiedGroup = table.rows.some((r) => r.tiedUnresolved);
  return (
    <section className="ct-card" aria-label={table.groupLabel ?? "Table"}>
      {table.groupLabel || tiedGroup ? (
        <div className="tm-group-head">
          {table.groupLabel ? <h2 className="ct-card__title">{table.groupLabel}</h2> : null}
          <span className="ct-cell--secondary">{table.rows.length === 1 ? "1 team" : `${table.rows.length} teams`}</span>
          {tiedGroup ? (
            <span className="ct-pill ct-pill--outline" data-testid="tie-chip">
              <span className="tn-chip--alert" aria-hidden />
              Tie unresolved
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="ct-table tm-standings" role="table" aria-label={`${table.groupLabel ?? "League"} table`}>
        <div className="ct-table__row ct-table__row--head" role="row">
          {["#", "Team", "P", "W", "D", "L", "GF", "GA", "GD", "Pts", "Form"].map((h) => (
            <span key={h} role="columnheader" className={[h === "Team" || h === "#" || h === "Form" ? "" : "tm-num", NARROW_HIDDEN[h] ?? ""].filter(Boolean).join(" ") || undefined}>{h}</span>
          ))}
        </div>
        {table.rows.map((r) => {
          const tie = r.tiedUnresolved ? tieFor(r) : null;
          return (
            <div className={`ct-table__row${through > 0 && r.position <= through ? " tm-row--through" : ""}`} role="row" key={r.entryId}>
              <span role="cell" className="tm-num">{r.position}{r.tiedUnresolved ? "=" : ""}</span>
              <span role="cell" className="ct-cell--primary">
                {r.teamName}
                {r.withdrawn ? <span className="ct-cell--secondary"> (withdrawn)</span> : null}
                {r.manualOrder ? <span className="ct-cell--secondary"> · set by hand</span> : null}
                {tie && canOrder ? (
                  <button type="button" className="ct-link ct-link--button" onClick={() => onSetOrder(tie)} aria-label={`Set order for ${r.teamName}`}> Set order</button>
                ) : null}
              </span>
              {[r.played, r.won, r.drawn, r.lost, r.goalsFor, r.goalsAgainst, r.goalDifference].map((n, i) => (<span key={i} role="cell" className={`tm-num${i === 4 ? " tm-col-gf" : i === 5 ? " tm-col-ga" : ""}`}>{n}</span>))}
              <span role="cell" className="tm-num ct-cell--primary">{r.points}</span>
              <span role="cell" className="tm-col-form" aria-label={r.form.map((f) => FORM_WORDS[f]).join(", ") || "No matches played"}>{r.form.join(" ") || "–"}</span>
            </div>
          );
        })}
      </div>
      <p className="ct-note tm-wider-note tm-wider-note--narrow">GF, GA and Form show on a wider screen.</p>
      <p className="ct-note tm-wider-note tm-wider-note--tablet">Form shows on a wider screen.</p>
    </section>
  );
}

function StandingsBody({ t }: { t: TournamentDetail }) {
  // The standings order is a match write: refused once the tournament is finished, so the Set order control is not drawn then.
  const works = useWorksMatches() && !isTournamentFinished(t);
  const tableStages = t.stages.filter((s) => s.format !== "knockout");
  const [stageId, setStageId] = useState(tableStages[0]?.id ?? "");
  const [areaId, setAreaId] = useState("");
  const [data, setData] = useState<Standings | null>(null);
  const [tables, setTables] = useState<StandingTable[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tie, setTie] = useState<UnresolvedTie | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const request = useRef(0);
  const stage = t.stages.find((s) => s.id === stageId);
  const perArea = stage?.scope === "per_area";
  const needsArea = perArea && areaId === "";

  const load = useCallback(
    async (cursor?: string) => {
      if (!stageId || needsArea) return;
      const mine = ++request.current;
      setLoading(true);
      setError(null);
      try {
        const res = await getStandings(t.id, stageId, { ...(perArea ? { areaId } : {}), ...(cursor ? { cursor } : {}) });
        if (mine !== request.current) return;
        setData(res);
        setTables((prev) => (cursor ? [...prev, ...res.tables] : res.tables));
      } catch (err) {
        if (mine === request.current) setError(refusalText(err));
      } finally {
        if (mine === request.current) setLoading(false);
      }
    },
    [t.id, stageId, areaId, perArea, needsArea],
  );
  useEffect(() => {
    setTables([]);
    setData(null);
    void load();
  }, [load]);

  const through = stage?.format === "groups_knockout" ? (stage.resolvedSettings?.qualifiersPerGroup ?? 0) : 0;
  const tieFor = (row: StandingRow) => data?.unresolvedTies.find((u) => u.entryIds.includes(row.entryId)) ?? null;
  const allRows = tables.flatMap((x) => x.rows);

  async function save(entryIds: string[]) {
    if (!tie) return;
    setSaving(true);
    setSaveError(null);
    try {
      await setStandingsOrder(t.id, stageId, { ...(perArea ? { areaId } : {}), group: tie.groupLabel, entryIds });
      setTie(null);
      void load();
    } catch (err) {
      setSaveError(refusalText(err));
    } finally {
      setSaving(false);
    }
  }

  if (tableStages.length === 0) {
    return (
      <div className="ct-card">
        <h2 className="ct-card__title">No tables</h2>
        <p className="ct-note">This tournament has no group or league stage, so there are no tables. A knockout stage has a bracket instead.</p>
      </div>
    );
  }

  return (
    <>
      <div className="ct-top-row">
        <SectionTitle>Standings</SectionTitle>
        {works && stageId ? (
          <div className="tm-actions">
            <Link className="ct-btn ct-btn--outline" to={`/tournaments/${t.id}/progression${stageId ? `?stage=${stageId}` : ""}${perArea && areaId ? `&area=${areaId}` : ""}`}>Progression</Link>
          </div>
        ) : null}
      </div>
      <div className="tn-filters">
        <label className="ct-field">
          <span className="ct-field__label">Stage</span>
          <select value={stageId} onChange={(e) => { setStageId(e.target.value); setAreaId(""); }}>
            {tableStages.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
          </select>
        </label>
        {perArea ? (
          <label className="ct-field">
            <span className="ct-field__label">{t.areaLabel}</span>
            <select value={areaId} onChange={(e) => setAreaId(e.target.value)}>
              <option value="">Choose…</option>
              {t.areas.map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}
            </select>
          </label>
        ) : null}
      </div>

      {needsArea ? <p className="ct-note">Choose a {t.areaLabel.trim().toLowerCase() || "area"} to see its table.</p> : null}
      {error ? <ErrorCallout message={error} /> : null}
      {loading && tables.length === 0 ? <p className="ct-loading">Loading standings…</p> : null}
      {!loading && !error && !needsArea && tables.length === 0 ? (
        <div className="ct-card" data-testid="standings-empty">
          <h2 className="ct-card__title">No table yet</h2>
          <p className="ct-note">A table appears once fixtures exist for this stage.</p>
        </div>
      ) : null}

      {data && data.unresolvedTies.length > 0 ? (
        <div className="ct-callout ct-callout--alert" role="note" data-testid="ties-note">
          <span className="ct-callout__bar" aria-hidden />
          <p>{data.unresolvedTies.length === 1 ? "Teams are level and nobody has set their order." : `${data.unresolvedTies.length} sets of teams are level and nobody has set their order.`}</p>
        </div>
      ) : null}

      {tables.map((table, i) => (
        <TableView key={`${table.groupLabel ?? "t"}-${i}`} table={table} through={through} tieFor={tieFor} canOrder={works} onSetOrder={(x) => { setSaveError(null); setTie(x); }} />
      ))}
      {data && tables.length > 0 ? (
        <p className="ct-note">
          Points: {data.settings.pointsWin} for a win, {data.settings.pointsDraw} for a draw, {data.settings.pointsLoss} for a loss.
          {data.excludeWithdrawn ? " Withdrawn teams are left out of the tables." : ""}
          {through > 0 ? ` The first ${through} in each group go through.` : ""}
        </p>
      ) : null}
      {data?.nextCursor ? (
        <div className="ct-action-row">
          <button type="button" className="ct-btn ct-btn--outline" onClick={() => void load(data.nextCursor ?? undefined)}>Load more</button>
        </div>
      ) : null}

      {tie ? <TieDialog tie={tie} rows={allRows} busy={saving} error={saveError} onCancel={() => setTie(null)} onSave={(ids) => void save(ids)} /> : null}
    </>
  );
}

export default function StandingsPage() {
  return <TournamentFrame active="standings">{(t) => <StandingsBody t={t} />}</TournamentFrame>;
}
