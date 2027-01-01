// One match: its facts, result, history and the actions the state machine allows (TRN-4C frames 5c to 5e, 6e, 7a to 7d, 8a to 8g).
// GET /admin/tournaments/:id/matches/:matchId. The buttons follow the API's state machine (tournament-match-state.ts):
//   scheduled      -> Enter result, Postpone, Cancel, Edit
//   postponed      -> Reschedule, Cancel, Edit
//   result_entered -> Correct, Confirm
//   disputed       -> Resolve (keep the result, or correct it)
//   confirmed      -> Reopen (admin and superadmin only)
//   cancelled      -> Reopen (admin and superadmin only)
// Reopen is drawn for the roles whose gate names `superadmin` (the admin passes); a coordinator never sees it. A refusal is shown as
// the API says it.
import { useState } from "react";
import { useParams } from "react-router";
import {
  cancelMatch,
  confirmMatch,
  enterResult,
  getMatch,
  MATCH_NOTE_MAX,
  postponeMatch,
  publishMatch,
  reopenMatch,
  rescheduleMatch,
  resolveDispute,
  unpublishMatch,
  type MatchDetail,
  type ReopenImpact,
  type ResultInput,
} from "../../../api/tournamentMatches";
import { can, useCan } from "../../../auth/adminRoles";
import type { TournamentDetail } from "../../../api/tournaments";
import { CLEARANCE_LABELS } from "../../../api/tournaments";
import TwoFactorDialog from "../../two-factor/TwoFactorDialog";
import "../../two-factor/twoFactor.css";
import { useAsyncData } from "../../contest/contestShared";
import { ErrorCallout } from "../tournamentShared";
import { formatZoned, zoneName, zonedInputToIso } from "../zonedTime";
import EmergencyContactReveal from "./EmergencyContactReveal";
import ResultForm from "./ResultForm";
import { FinishedNotice, FormProblem, MatchStatusPill, TournamentFrame, WriteLink, isTournamentFinished, matchTitle, refusalText, roundText, scoreText, sideText, useWorksMatches } from "./matchShared";
import SectionTitle from "../../../layout/SectionTitle";

type Dialog = null | "postpone" | "cancel" | "reschedule" | "confirm" | "reopen";
type Mode = "view" | "enter" | "correct" | "resolve-keep" | "resolve-correct";

const HISTORY_WORDS: Record<string, string> = {
  tournament_match_created: "Added",
  tournament_match_updated: "Edited",
  tournament_match_postponed: "Postponed",
  tournament_match_cancelled: "Cancelled",
  tournament_match_rescheduled: "Rescheduled",
  tournament_match_result_entered: "Result entered",
  tournament_match_result_corrected: "Result corrected",
  tournament_match_confirmed: "Confirmed",
  tournament_match_disputed: "Disputed",
  tournament_match_dispute_resolved: "Dispute resolved",
  tournament_match_reopened: "Reopened",
  tournament_match_published: "Published",
  tournament_match_unpublished: "Unpublished",
  tournament_match_team_sheet_set: "Team sheet saved",
  tournament_match_contact_revealed: "Emergency contact viewed",
};
// The API records an action as "tournament.match_created" (a dot), so both spellings are matched. An action not listed
// still reads as a short phrase, never as the raw code. The raw detail (stage ids, field names) stays in the
// superadmin's action log, which is where staff already see raw audit data; it is not drawn here.
const historyWord = (action: string) => {
  const key = action.replace(".", "_");
  const known = HISTORY_WORDS[key];
  if (known) return known;
  const phrase = key.replace(/^tournament_match_/, "").replace(/_/g, " ");
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
};

/** "Match 36, Semi-final" (or "The next match" when the later match has no number yet). */
const impactName = (i: ReopenImpact) => (i.matchNumber === null ? "The next match" : `Match ${i.matchNumber}${i.roundLabel ? `, ${i.roundLabel}` : ""}`);
const impactText = (i: ReopenImpact) =>
  i.hasResult
    ? `${impactName(i)} already has a result of its own. Reopen that match first.`
    : `${impactName(i)} already has ${i.winnerName || "this winner"} in it. Reopening takes them out of that match until this result is confirmed again.`;

function MatchBody({ t }: { t: TournamentDetail }) {
  const { matchId = "" } = useParams();
  const works = useWorksMatches();
  // Finished tournament: every write below is drawn disabled (the API refuses each with "This tournament is finished."); the reopen alone stays.
  const closed = isTournamentFinished(t);
  const mayReopen = useCan(can.reopenMatch);
  const { data, loading, error, reload } = useAsyncData(() => getMatch(t.id, matchId), [t.id, matchId]);
  const [fresh, setFresh] = useState<MatchDetail | null>(null);
  const [mode, setMode] = useState<Mode>("view");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [when, setWhen] = useState("");
  const [resolution, setResolution] = useState("");

  const m = fresh ?? data;
  if (!m) {
    return loading ? <p className="ct-loading">Loading match…</p> : <ErrorCallout message={error ?? "Match not found."} />;
  }

  // The Reopen dialog says, before the press, what reopening does to the next match (the API's own lookup; null = nothing to say).
  const impact = m.status === "confirmed" ? m.reopenImpact ?? null : null;
  const blocked = impact?.hasResult === true;

  const done = (next: MatchDetail) => {
    setFresh(next);
    setMode("view");
    setDialog(null);
    setNote("");
    setWhen("");
    setResolution("");
    setActionError(null);
  };
  async function act(work: () => Promise<MatchDetail>) {
    setBusy(true);
    setActionError(null);
    try {
      done(await work());
    } catch (err) {
      setActionError(refusalText(err));
      setDialog(null);
    } finally {
      setBusy(false);
    }
  }
  const reloadMatch = () => {
    setFresh(null);
    setMode("view");
    setActionError(null);
    reload();
  };

  const bothSides = !!m.home.entryId && !!m.away.entryId;
  const status = m.status;
  const canEnter = works && status === "scheduled" && bothSides;
  // The reveal serves only a cleared player on this match's sheet, in a match that is not cancelled, in an open or running
  // tournament. Anyone else gets no control.
  const revealServed = (t.status === "open" || t.status === "running") && status !== "cancelled";
  const resultFor = (input: ResultInput) => async () => {
    const saved = await enterResult(t.id, m.id, input);
    done(saved);
  };
  const resolveWith = (input: ResultInput | undefined) => async () => {
    const saved = await resolveDispute(t.id, m.id, { resolutionNote: resolution.trim(), ...(input ? { result: input } : {}) });
    done(saved);
  };
  const noteOk = resolution.trim().length > 0 && resolution.trim().length <= MATCH_NOTE_MAX;
  const whenIso = when === "" ? null : zonedInputToIso(when, t.timezone);

  return (
    <>
      <div className="ct-top-row">
        <SectionTitle>{matchTitle(m)}</SectionTitle>
        <MatchStatusPill status={status} />
      </div>
      <dl className="tn-facts">
        <dt>Stage</dt>
        <dd>{m.stageName}{m.areaName ? ` · ${m.areaName}` : ""}</dd>
        <dt>Round</dt>
        <dd>{roundText(m) || "Not set"}</dd>
        <dt>When</dt>
        <dd>{formatZoned(m.scheduledAt, t.timezone)} ({zoneName(t.timezone)})</dd>
        <dt>Ground</dt>
        <dd>{m.venueName ?? "Not set"}</dd>
        <dt>Public</dt>
        <dd>{m.published ? "Published" : "Not published"}</dd>
        {m.result ? (<><dt>Result</dt><dd className="tm-score" data-testid="match-result">{scoreText(m)}</dd></>) : null}
      </dl>

      {actionError ? <ErrorCallout message={actionError} /> : null}
      {closed && works ? <FinishedNotice /> : null}

      {works && mode === "view" ? (
        <div className="tm-actions" aria-label="Match actions">
          {canEnter ? <button type="button" className="ct-btn ct-btn--primary" disabled={closed} onClick={() => setMode("enter")}>Enter result</button> : null}
          {works && status === "result_entered" ? <button type="button" className="ct-btn ct-btn--outline" disabled={closed} onClick={() => setMode("correct")}>Correct result</button> : null}
          {works && status === "result_entered" ? <button type="button" className="ct-btn ct-btn--primary" disabled={closed} onClick={() => setDialog("confirm")}>Confirm result</button> : null}
          {works && status === "disputed" ? <button type="button" className="ct-btn ct-btn--primary" disabled={closed} onClick={() => setMode("resolve-keep")}>Keep the result</button> : null}
          {works && status === "disputed" ? <button type="button" className="ct-btn ct-btn--outline" disabled={closed} onClick={() => setMode("resolve-correct")}>Correct the result</button> : null}
          {works && status === "scheduled" ? <button type="button" className="ct-btn ct-btn--outline" disabled={closed} onClick={() => setDialog("postpone")}>Postpone</button> : null}
          {works && status === "postponed" ? <button type="button" className="ct-btn ct-btn--outline" disabled={closed} onClick={() => setDialog("reschedule")}>Reschedule</button> : null}
          {works && (status === "scheduled" || status === "postponed") ? <button type="button" className="ct-btn ct-btn--outline" disabled={closed} onClick={() => setDialog("cancel")}>Cancel match</button> : null}
          {works && status !== "confirmed" ? <WriteLink closed={closed} className="ct-btn ct-btn--outline" to={`/tournaments/${t.id}/matches/${m.id}/edit`}>Edit</WriteLink> : null}
          {mayReopen && (status === "confirmed" || status === "cancelled") ? <button type="button" className="ct-btn ct-btn--outline" onClick={() => setDialog("reopen")}>Reopen</button> : null}
          {works ? (
            <button type="button" className="ct-btn ct-btn--outline" disabled={busy || closed} onClick={() => void act(() => (m.published ? unpublishMatch(t.id, m.id) : publishMatch(t.id, m.id)))}>
              {m.published ? "Unpublish" : "Publish"}
            </button>
          ) : null}
        </div>
      ) : null}

      {canEnter && mode === "enter" ? (
        <section aria-label="Enter a result">
          <h2 className="ct-card__title">Enter the result</h2>
          <ResultForm match={m} submitLabel="Save result" onSubmit={async (input) => void (await resultFor(input)())} onReload={reloadMatch} onCancel={() => setMode("view")} />
        </section>
      ) : null}

      {works && mode === "correct" ? (
        <section aria-label="Correct the result">
          <h2 className="ct-card__title">Correct the result</h2>
          <p className="ct-note">The old and the new score are both written to the action log.</p>
          <ResultForm match={m} startFromSaved submitLabel="Save correction" onSubmit={async (input) => { done(await enterResult(t.id, m.id, input)); }} onReload={reloadMatch} onCancel={() => setMode("view")} />
        </section>
      ) : null}

      {works && (mode === "resolve-keep" || mode === "resolve-correct") ? (
        <section aria-label="Resolve the dispute" className="ct-card">
          <h2 className="ct-card__title">{mode === "resolve-keep" ? "Keep the result and confirm it" : "Correct the result and resolve the dispute"}</h2>
          <label className="ct-field">
            <span className="ct-field__label">What you decided (shown to the manager who reported it)</span>
            <textarea rows={3} maxLength={MATCH_NOTE_MAX} value={resolution} onChange={(e) => setResolution(e.target.value)} />
            <span className="ct-field__hint">{resolution.trim().length} of {MATCH_NOTE_MAX} characters.</span>
          </label>
          {mode === "resolve-keep" ? (
            <div className="ct-form-actions">
              <button type="button" className="ct-btn ct-btn--outline" onClick={() => setMode("view")}>Cancel</button>
              <button type="button" className="ct-btn ct-btn--primary" disabled={busy || !noteOk} onClick={() => void act(async () => resolveDispute(t.id, m.id, { resolutionNote: resolution.trim() }))}>
                Keep and confirm
              </button>
            </div>
          ) : (
            <ResultForm match={m} startFromSaved submitLabel="Save and resolve" onSubmit={async (input) => { if (!noteOk) throw new FormProblem("Write what you decided first."); await resolveWith(input)(); }} onReload={reloadMatch} onCancel={() => setMode("view")} />
          )}
        </section>
      ) : null}

      {m.dispute ? (
        <section className="ct-card" aria-label="Dispute" data-testid="dispute">
          <h2 className="ct-card__title">{m.dispute.resolvedAt ? "Dispute resolved" : "Disputed"}</h2>
          <p className="ct-note">Reported {formatZoned(m.dispute.disputedAt, t.timezone)}.</p>
          {m.dispute.note ? <p className="tn-note-text">{m.dispute.note}</p> : null}
          {m.dispute.resolutionNote ? <p className="tn-note-text">Decision: {m.dispute.resolutionNote}</p> : null}
        </section>
      ) : null}

      {m.goals.length > 0 ? (
        <section className="ct-card" aria-label="Scorers">
          <h2 className="ct-card__title">Scorers</h2>
          <ul className="tm-list">
            {m.goals.map((g) => (
              <li key={g.id}>
                <span>{g.player ? g.player.publicName : "Not named"}{g.ownGoal ? " (own goal)" : ""}</span>
                <span className="ct-cell--secondary">{g.side === "home" ? sideText(m.home) : sideText(m.away)}{g.minute !== null ? ` · ${g.minute}'` : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="ct-card" aria-label="Team sheets">
        <h2 className="ct-card__title">Team sheets</h2>
        <div className="tm-sheet">
          {(["home", "away"] as const).map((side) => (
            <div key={side}>
              <h3>{sideText(side === "home" ? m.home : m.away)}</h3>
              {m.teamSheets[side].length === 0 ? <p className="ct-note">No team sheet sent.</p> : null}
              {m.teamSheets[side].map((p) => (
                <div className="tm-player" key={p.tournamentPlayerId}>
                  <span>
                    {p.clearance === "cleared" ? p.publicName : "Player withdrawn"}
                    {p.shirtNumber !== null ? ` · ${p.shirtNumber}` : ""}
                    {p.clearance !== "cleared" ? <span className="ct-cell--secondary"> ({CLEARANCE_LABELS[p.clearance]})</span> : null}
                  </span>
                  {revealServed && p.clearance === "cleared" ? <EmergencyContactReveal tournamentId={t.id} matchId={m.id} playerId={p.tournamentPlayerId} playerLabel={p.publicName} /> : null}
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      {m.history.length > 0 ? (
        <section className="ct-card" aria-label="History">
          <h2 className="ct-card__title">History</h2>
          <ul className="tm-list">
            {m.history.map((h, i) => (
              <li key={`${h.at}-${i}`}>
                <span>{historyWord(h.action)}</span>
                <span className="ct-cell--secondary">{formatZoned(h.at, t.timezone)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {dialog === "postpone" ? (
        <TwoFactorDialog titleId="m-postpone" title="Postpone this match?" onClose={() => setDialog(null)} locked={busy}>
          <p className="ct-note">The match keeps its place and loses its time. Reschedule it when a new time is known.</p>
          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--outline" onClick={() => setDialog(null)} disabled={busy}>Keep the match</button>
            <button type="button" className="tf-btn tf-btn--primary" disabled={busy} onClick={() => void act(() => postponeMatch(t.id, m.id))}>{busy ? "Working…" : "Postpone"}</button>
          </div>
        </TwoFactorDialog>
      ) : null}
      {dialog === "cancel" ? (
        <TwoFactorDialog titleId="m-cancel" title="Cancel this match?" onClose={() => setDialog(null)} locked={busy}>
          <label className="ct-field">
            <span className="ct-field__label">Note (optional)</span>
            <textarea rows={2} maxLength={MATCH_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--outline" onClick={() => setDialog(null)} disabled={busy}>Keep the match</button>
            <button type="button" className="tf-btn tf-btn--primary" disabled={busy} onClick={() => void act(() => cancelMatch(t.id, m.id, note.trim() || undefined))}>{busy ? "Working…" : "Cancel match"}</button>
          </div>
        </TwoFactorDialog>
      ) : null}
      {dialog === "reschedule" ? (
        <TwoFactorDialog titleId="m-resched" title="Reschedule this match" onClose={() => setDialog(null)} locked={busy}>
          <label className="ct-field">
            <span className="ct-field__label">New date and time ({zoneName(t.timezone)})</span>
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            {when !== "" && !whenIso ? <span className="ct-field__error">That is not a real date and time.</span> : null}
          </label>
          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--outline" onClick={() => setDialog(null)} disabled={busy}>Close</button>
            <button type="button" className="tf-btn tf-btn--primary" disabled={busy || !whenIso} onClick={() => whenIso && void act(() => rescheduleMatch(t.id, m.id, whenIso))}>{busy ? "Working…" : "Reschedule"}</button>
          </div>
        </TwoFactorDialog>
      ) : null}
      {dialog === "confirm" ? (
        <TwoFactorDialog titleId="m-confirm" title="Confirm this result?" onClose={() => setDialog(null)} locked={busy}>
          <p className="ct-note">The result will count in the tables. A confirmed result can only be changed by a super admin or admin who reopens it.</p>
          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--outline" onClick={() => setDialog(null)} disabled={busy}>Not yet</button>
            <button type="button" className="tf-btn tf-btn--primary" disabled={busy} onClick={() => void act(() => confirmMatch(t.id, m.id))}>{busy ? "Working…" : "Confirm result"}</button>
          </div>
        </TwoFactorDialog>
      ) : null}
      {dialog === "reopen" ? (
        <TwoFactorDialog titleId="m-reopen" title="Reopen this match?" onClose={() => setDialog(null)} locked={busy}>
          <p className="ct-note">
            {status === "cancelled"
              ? "The match goes back to scheduled."
              : "The result goes back to “Result in” and stops counting until it is confirmed again. If a later match already depends on it, you will see a message here and nothing changes."}
          </p>
          {impact ? (
            <div className="ct-callout" role="note" id="m-reopen-impact" data-testid="reopen-impact">
              <span className="ct-callout__bar" aria-hidden />
              <p>{impactText(impact)}</p>
            </div>
          ) : null}
          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--outline" onClick={() => setDialog(null)} disabled={busy}>Keep as it is</button>
            <button
              type="button"
              className={`tf-btn tf-btn--primary${impact?.hasResult ? " tm-reopen-blocked" : ""}`}
              disabled={busy || blocked}
              aria-describedby={impact ? "m-reopen-impact" : undefined}
              onClick={() => void act(() => reopenMatch(t.id, m.id))}
            >{busy ? "Working…" : "Reopen"}</button>
          </div>
        </TwoFactorDialog>
      ) : null}
    </>
  );
}

export default function MatchPage() {
  return <TournamentFrame active="matches">{(t) => <MatchBody t={t} />}</TournamentFrame>;
}
