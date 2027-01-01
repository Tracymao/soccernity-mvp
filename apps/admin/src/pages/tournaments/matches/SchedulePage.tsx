// Schedule the matches of a stage (TRN-4C frames 4a to 4c). POST .../matches/schedule, first as a preview, then applied. The start
// is a WALL TIME at the ground with no offset; the API reads it in the tournament's own time zone (never the browser's), and every
// time shown here is in that zone too. Matches the scheduler could not place are listed with the API's reason.
import { useState } from "react";
import { Link } from "react-router";
import {
  SCHEDULE_INTERVAL_BOUNDS,
  SCHEDULE_SLOTS_PER_VENUE_BOUNDS,
  scheduleMatches,
  type ScheduleResult,
} from "../../../api/tournamentMatches";
import type { TournamentDetail } from "../../../api/tournaments";
import { ErrorCallout } from "../tournamentShared";
import { formatZoned, zoneName, isKnownZone } from "../zonedTime";
import { TournamentFrame, WritesClosed, isTournamentFinished, refusalText, useWorksMatches } from "./matchShared";
import SectionTitle from "../../../layout/SectionTitle";

function ScheduleBody({ t }: { t: TournamentDetail }) {
  const works = useWorksMatches();
  const closed = isTournamentFinished(t);
  const [stageId, setStageId] = useState(t.stages[0]?.id ?? "");
  const [areaId, setAreaId] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [interval, setIntervalMinutes] = useState("90");
  const [venues, setVenues] = useState("");
  const [slots, setSlots] = useState("1");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ScheduleResult | null>(null);
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stage = t.stages.find((s) => s.id === stageId);
  const venueList = venues.split("\n").map((v) => v.trim()).filter(Boolean);
  const intervalNum = Number(interval);
  const slotsNum = Number(slots);
  const intervalOk = Number.isInteger(intervalNum) && intervalNum >= SCHEDULE_INTERVAL_BOUNDS.min && intervalNum <= SCHEDULE_INTERVAL_BOUNDS.max;
  const slotsOk = Number.isInteger(slotsNum) && slotsNum >= SCHEDULE_SLOTS_PER_VENUE_BOUNDS.min && slotsNum <= SCHEDULE_SLOTS_PER_VENUE_BOUNDS.max;
  const startOk = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(startsAt);
  const valid = !!stage && startOk && intervalOk && slotsOk;
  const zoneOk = isKnownZone(t.timezone);

  async function run(preview: boolean) {
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      const res = await scheduleMatches(t.id, {
        stageId,
        ...(areaId ? { areaId } : {}),
        startsAt,
        intervalMinutes: intervalNum,
        ...(venueList.length > 0 ? { venues: venueList } : {}),
        slotsPerVenue: slotsNum,
        preview,
      });
      setResult(res);
      setApplied(!preview);
    } catch (err) {
      setError(refusalText(err));
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  if (!works) return <ErrorCallout message="Your role cannot schedule matches." />;
  const invalidate = () => { setResult(null); setApplied(false); };

  return (
    <>
      <div className="ct-top-row">
        <SectionTitle>Schedule matches</SectionTitle>
      </div>
      <WritesClosed closed={closed}>
      <section className="ct-card">
        <h2 className="ct-card__title">When and where</h2>
        <div className="tm-grid">
          <label className="ct-field">
            <span className="ct-field__label">Stage</span>
            <select value={stageId} onChange={(e) => { setStageId(e.target.value); invalidate(); }}>
              {t.stages.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
            </select>
          </label>
          {stage?.scope === "per_area" ? (
            <label className="ct-field">
              <span className="ct-field__label">{t.areaLabel}</span>
              <select value={areaId} onChange={(e) => { setAreaId(e.target.value); invalidate(); }}>
                <option value="">All</option>
                {t.areas.map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}
              </select>
            </label>
          ) : null}
          <label className="ct-field">
            <span className="ct-field__label">First kick-off ({zoneName(t.timezone)})</span>
            <input type="datetime-local" value={startsAt} onChange={(e) => { setStartsAt(e.target.value); invalidate(); }} aria-invalid={startsAt !== "" && !startOk} />
            <span className="ct-field__hint">Typed in the tournament’s time zone{zoneOk ? "" : " (this browser does not know the zone, so no time can be checked here)"}.</span>
          </label>
          <label className="ct-field">
            <span className="ct-field__label">Minutes between kick-offs</span>
            <input inputMode="numeric" value={interval} onChange={(e) => { setIntervalMinutes(e.target.value); invalidate(); }} aria-invalid={!intervalOk} />
            {!intervalOk ? <span className="ct-field__error">Enter {SCHEDULE_INTERVAL_BOUNDS.min} to {SCHEDULE_INTERVAL_BOUNDS.max}.</span> : null}
          </label>
          <label className="ct-field">
            <span className="ct-field__label">Matches at once on each ground</span>
            <input inputMode="numeric" value={slots} onChange={(e) => { setSlots(e.target.value); invalidate(); }} aria-invalid={!slotsOk} />
            {!slotsOk ? <span className="ct-field__error">Enter {SCHEDULE_SLOTS_PER_VENUE_BOUNDS.min} to {SCHEDULE_SLOTS_PER_VENUE_BOUNDS.max}.</span> : null}
          </label>
          <label className="ct-field">
            <span className="ct-field__label">Grounds (one per line, optional)</span>
            <textarea rows={3} value={venues} onChange={(e) => { setVenues(e.target.value); invalidate(); }} />
          </label>
        </div>
        <div className="tm-actions">
          <button type="button" className="ct-btn ct-btn--outline" disabled={busy || !valid} onClick={() => void run(true)}>Preview</button>
          <button type="button" className="ct-btn ct-btn--primary" disabled={busy || !valid || !result || applied} onClick={() => void run(false)}>Apply schedule</button>
        </div>
      </section>
      </WritesClosed>

      {error ? <ErrorCallout message={error} /> : null}

      {result ? (
        <section className="ct-card" aria-label="Schedule result" data-testid="schedule-result">
          <h2 className="ct-card__title">{applied ? "Schedule applied" : "Preview"}</h2>
          <p className="ct-note">
            {result.placed.length} {result.placed.length === 1 ? "match" : "matches"} placed
            {result.unplaced.length > 0 ? `, ${result.unplaced.length} could not be placed` : ""}. Times are in {zoneName(result.timezone)}.
          </p>
          <ul className="tm-list">
            {result.placed.map((p) => (
              <li key={p.id}>
                <span>Match {p.matchNumber ?? "–"}</span>
                <span className="ct-cell--secondary">{formatZoned(p.scheduledAt, result.timezone)}{p.venueName ? ` · ${p.venueName}` : ""}</span>
              </li>
            ))}
          </ul>
          {result.unplaced.length > 0 ? (
            <div data-testid="schedule-unplaced">
              <h3 className="ct-form-section-title">Not placed</h3>
              <ul className="tm-list">
                {result.unplaced.map((u) => (
                  <li key={u.id}>
                    <span>Match {u.matchNumber ?? "–"}</span>
                    <span className="ct-cell--secondary">{u.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {applied ? (
            <p className="ct-note"><Link className="ct-link" to={`/tournaments/${t.id}/matches`}>Back to the matches</Link></p>
          ) : null}
        </section>
      ) : null}
    </>
  );
}

export default function SchedulePage() {
  return <TournamentFrame active="matches">{(t) => <ScheduleBody t={t} />}</TournamentFrame>;
}
