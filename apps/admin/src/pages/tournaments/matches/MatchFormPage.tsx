// Add a match (frame 5a) and edit a match (frame 5b, with waiting slots). POST .../matches and PATCH .../matches/:matchId. The time is
// typed in the TOURNAMENT'S zone and sent as UTC. Only what the API checks is checked here (lengths and the number ranges); every
// other refusal (the same team on both sides, a match that already has a result) is shown as the API says it.
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  createMatch,
  getMatch,
  MATCH_GROUP_LABEL_MAX,
  MATCH_ROUND_LABEL_MAX,
  MATCH_SLOT_MAX,
  MATCH_VENUE_MAX,
  MAX_MATCH_NUMBER,
  MAX_MATCH_ROUND,
  updateMatch,
  type MatchDetail,
  type MatchFieldsInput,
} from "../../../api/tournamentMatches";
import { listTournamentEntries, type TournamentDetail, type TournamentEntry } from "../../../api/tournaments";
import { useAsyncData } from "../../contest/contestShared";
import { ErrorCallout } from "../tournamentShared";
import { toZonedInput, zoneName, zonedInputToIso } from "../zonedTime";
import { TournamentFrame, WritesClosed, isTournamentFinished, refusalText, useWorksMatches } from "./matchShared";
import SectionTitle from "../../../layout/SectionTitle";

interface SideDraft { mode: "team" | "slot"; entryId: string; slot: string }
const emptySide: SideDraft = { mode: "team", entryId: "", slot: "" };

function sideFrom(entryId: string | null, slot: string | null): SideDraft {
  if (entryId) return { mode: "team", entryId, slot: "" };
  if (slot) return { mode: "slot", entryId: "", slot };
  return emptySide;
}

function intOrNull(value: string): number | null | "bad" {
  if (value.trim() === "") return null;
  return /^\d+$/.test(value.trim()) ? Number(value) : "bad";
}

function SideEditor({ label, side, entries, onChange, disabled }: { label: string; side: SideDraft; entries: TournamentEntry[]; onChange: (s: SideDraft) => void; disabled: boolean }) {
  return (
    <fieldset className="ct-field" disabled={disabled}>
      <legend className="ct-field__label">{label}</legend>
      <select aria-label={`${label} team or waiting slot`} value={side.mode === "slot" ? "__slot" : side.entryId} onChange={(e) => (e.target.value === "__slot" ? onChange({ ...side, mode: "slot", entryId: "" }) : onChange({ mode: "team", entryId: e.target.value, slot: "" }))}>
        <option value="">Not set</option>
        {entries.map((e) => (<option key={e.id} value={e.id}>{e.teamName} ({e.areaName})</option>))}
        <option value="__slot">Waiting for a result…</option>
      </select>
      {side.mode === "slot" ? (
        <>
          <input aria-label={`${label} waiting slot text`} value={side.slot} maxLength={MATCH_SLOT_MAX} placeholder="Winner of match 3" onChange={(e) => onChange({ ...side, slot: e.target.value })} />
          <span className="ct-field__hint">Shown until a team is placed here. Up to {MATCH_SLOT_MAX} characters.</span>
        </>
      ) : null}
    </fieldset>
  );
}

function FormBody({ t, existing }: { t: TournamentDetail; existing: MatchDetail | null }) {
  const works = useWorksMatches();
  const closed = isTournamentFinished(t);
  const navigate = useNavigate();
  const editing = existing !== null;
  const { data: entryPage } = useAsyncData(() => listTournamentEntries(t.id, { status: "approved" }), [t.id]);
  const entries = entryPage?.items ?? [];
  const [stageId, setStageId] = useState(existing?.stageId ?? t.stages[0]?.id ?? "");
  const [areaId, setAreaId] = useState(existing?.areaId ?? "");
  const [home, setHome] = useState<SideDraft>(existing ? sideFrom(existing.home.entryId, existing.home.slot) : emptySide);
  const [away, setAway] = useState<SideDraft>(existing ? sideFrom(existing.away.entryId, existing.away.slot) : emptySide);
  const [when, setWhen] = useState(existing ? toZonedInput(existing.scheduledAt, t.timezone) : "");
  const [venue, setVenue] = useState(existing?.venueName ?? "");
  const [round, setRound] = useState(existing?.round?.toString() ?? "");
  const [roundLabel, setRoundLabel] = useState(existing?.roundLabel ?? "");
  const [groupLabel, setGroupLabel] = useState(existing?.groupLabel ?? "");
  const [number, setNumber] = useState(existing?.matchNumber?.toString() ?? "");
  const [mustHaveWinner, setMustHaveWinner] = useState(existing?.mustHaveWinner ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const stage = t.stages.find((s) => s.id === stageId);
  const roundValue = intOrNull(round);
  const numberValue = intOrNull(number);
  const problems: string[] = [];
  if (!editing && !stage) problems.push("Choose a stage.");
  if (!editing && stage?.scope === "per_area" && !areaId) problems.push(`Choose the ${t.areaLabel.trim().toLowerCase() || "area"} this match belongs to.`);
  if (roundValue === "bad" || (typeof roundValue === "number" && (roundValue < 1 || roundValue > MAX_MATCH_ROUND))) problems.push(`Round must be 1 to ${MAX_MATCH_ROUND}.`);
  if (numberValue === "bad" || (typeof numberValue === "number" && (numberValue < 1 || numberValue > MAX_MATCH_NUMBER))) problems.push(`Match number must be 1 to ${MAX_MATCH_NUMBER}.`);
  if (when !== "" && zonedInputToIso(when, t.timezone) === null) problems.push("That is not a real date and time.");

  if (!works) return <ErrorCallout message="Your role cannot add or change matches." />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (problems.length > 0) return;
    const body: MatchFieldsInput = {
      scheduledAt: when === "" ? null : zonedInputToIso(when, t.timezone),
      venueName: venue.trim() === "" ? null : venue.trim(),
      round: roundValue === "bad" ? null : roundValue,
      roundLabel: roundLabel.trim() === "" ? null : roundLabel.trim(),
      groupLabel: groupLabel.trim() === "" ? null : groupLabel.trim(),
      matchNumber: numberValue === "bad" ? null : numberValue,
      homeEntryId: home.mode === "team" && home.entryId ? home.entryId : null,
      awayEntryId: away.mode === "team" && away.entryId ? away.entryId : null,
      homeSlot: home.mode === "slot" && home.slot.trim() ? home.slot.trim() : null,
      awaySlot: away.mode === "slot" && away.slot.trim() ? away.slot.trim() : null,
      mustHaveWinner,
    };
    setBusy(true);
    setError(null);
    try {
      const saved = existing
        ? await updateMatch(t.id, existing.id, body)
        : await createMatch(t.id, { ...body, stageId, ...(stage?.scope === "per_area" ? { areaId } : {}) });
      navigate(`/tournaments/${t.id}/matches/${saved.id}`);
    } catch (err) {
      setError(refusalText(err));
    } finally {
      setBusy(false);
    }
  }

  const locked = existing !== null && (existing.status === "confirmed" || existing.result !== null);
  return (
    <>
      <div className="ct-top-row">
        <SectionTitle>{editing ? "Edit match" : "Add a match"}</SectionTitle>
      </div>
      <WritesClosed closed={closed}>
      <form className="ct-card ct-form-card" onSubmit={submit} noValidate>
        {!editing ? (
          <div className="tm-grid">
            <label className="ct-field">
              <span className="ct-field__label">Stage</span>
              <select value={stageId} onChange={(e) => { setStageId(e.target.value); setAreaId(""); }}>
                {t.stages.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
              </select>
            </label>
            {stage?.scope === "per_area" ? (
              <label className="ct-field">
                <span className="ct-field__label">{t.areaLabel}</span>
                <select value={areaId} onChange={(e) => setAreaId(e.target.value)}>
                  <option value="">Choose…</option>
                  {t.areas.map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}
                </select>
              </label>
            ) : null}
          </div>
        ) : (
          <p className="ct-note">{existing.stageName}{existing.areaName ? ` · ${existing.areaName}` : ""}</p>
        )}
        {locked ? <p className="tm-fields-locked">This match has a result. The API refuses a change to its teams; the time and ground can still be edited where it allows.</p> : null}
        <div className="tm-grid">
          <SideEditor label="Home" side={home} entries={entries} onChange={setHome} disabled={false} />
          <SideEditor label="Away" side={away} entries={entries} onChange={setAway} disabled={false} />
        </div>
        <div className="tm-grid">
          <label className="ct-field">
            <span className="ct-field__label">Date and time ({zoneName(t.timezone)})</span>
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </label>
          <label className="ct-field">
            <span className="ct-field__label">Ground</span>
            <input value={venue} maxLength={MATCH_VENUE_MAX} onChange={(e) => setVenue(e.target.value)} />
          </label>
          <label className="ct-field">
            <span className="ct-field__label">Match number</span>
            <input inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value)} />
          </label>
          <label className="ct-field">
            <span className="ct-field__label">Round</span>
            <input inputMode="numeric" value={round} onChange={(e) => setRound(e.target.value)} />
          </label>
          <label className="ct-field">
            <span className="ct-field__label">Round name (optional)</span>
            <input value={roundLabel} maxLength={MATCH_ROUND_LABEL_MAX} onChange={(e) => setRoundLabel(e.target.value)} />
          </label>
          <label className="ct-field">
            <span className="ct-field__label">Group (optional)</span>
            <input value={groupLabel} maxLength={MATCH_GROUP_LABEL_MAX} onChange={(e) => setGroupLabel(e.target.value)} />
          </label>
        </div>
        <label className="tm-check">
          <input type="checkbox" checked={mustHaveWinner} onChange={(e) => setMustHaveWinner(e.target.checked)} />
          <span>This match must have a winner (a level score needs penalties)</span>
        </label>
        {touched && problems.length > 0 ? (
          <ul className="ct-error" role="alert">{problems.map((p) => (<li key={p}>{p}</li>))}</ul>
        ) : null}
        {error ? <ErrorCallout message={error} /> : null}
        <div className="ct-form-actions">
          <Link className="ct-btn ct-btn--outline" to={editing ? `/tournaments/${t.id}/matches/${existing.id}` : `/tournaments/${t.id}/matches`}>Cancel</Link>
          <button type="submit" className="ct-btn ct-btn--primary" disabled={busy}>{busy ? "Saving…" : editing ? "Save match" : "Add match"}</button>
        </div>
      </form>
      </WritesClosed>
    </>
  );
}

function EditLoader({ t }: { t: TournamentDetail }) {
  const { matchId = "" } = useParams();
  const { data, loading, error } = useAsyncData(() => getMatch(t.id, matchId), [t.id, matchId]);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(!!data), [data]);
  if (loading && !data) return <p className="ct-loading">Loading match…</p>;
  if (error || !data || !ready) return <ErrorCallout message={error ?? "Match not found."} />;
  return <FormBody t={t} existing={data} />;
}

export function AddMatchPage() {
  return <TournamentFrame active="matches">{(t) => <FormBody t={t} existing={null} />}</TournamentFrame>;
}

export function EditMatchPage() {
  return <TournamentFrame active="matches">{(t) => <EditLoader t={t} />}</TournamentFrame>;
}
