// The result form (TRN-4C frames 6a to 6j and the Correct frame 7b, the dispute frames 8a and 8b). One component for entering a result,
// correcting it and resolving a dispute with a corrected result. It checks only what the API checks (resultRules.ts) and shows the
// API's refusal as it comes: a 409 says the match changed and offers Reload, a 403 says the role has no access.
import { useState, type FormEvent } from "react";
import type { MatchDetail, ResultInput } from "../../../api/tournamentMatches";
import { MAX_GOAL_MINUTE, MAX_MATCH_SCORE } from "../../../api/tournamentMatches";
import { ErrorCallout } from "../tournamentShared";
import { isConflict, isForbidden, refusalText, sideText } from "./matchShared";
import { buildResultInput, draftFromResult, emptyDraft, hasErrors, validateResult, type GoalDraft, type ResultDraft, type ResultErrors } from "./resultRules";

interface Props {
  match: MatchDetail;
  /** Start from the saved result (a correction). */
  startFromSaved?: boolean;
  submitLabel: string;
  onSubmit: (input: ResultInput) => Promise<void>;
  onReload: () => void;
  onCancel?: () => void;
}

export default function ResultForm({ match, startFromSaved = false, submitLabel, onSubmit, onReload, onCancel }: Props) {
  const [draft, setDraft] = useState<ResultDraft>(() => (startFromSaved && match.result ? draftFromResult(match.result) : emptyDraft()));
  const [errors, setErrors] = useState<ResultErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<{ message: string; conflict: boolean; forbidden: boolean } | null>(null);

  const homeEntryId = match.home.entryId ?? "";
  const awayEntryId = match.away.entryId ?? "";
  const ctx = { homeEntryId, awayEntryId, mustHaveWinner: match.mustHaveWinner, isLeg: match.leg !== null };
  const homeName = sideText(match.home);
  const awayName = sideText(match.away);

  const homeScore = /^\d+$/.test(draft.homeScore.trim()) ? Number(draft.homeScore) : null;
  const awayScore = /^\d+$/.test(draft.awayScore.trim()) ? Number(draft.awayScore) : null;
  const showPenalties = draft.resultType === "played" && match.mustHaveWinner && (match.leg !== null || (homeScore !== null && homeScore === awayScore));

  const update = (patch: Partial<ResultDraft>) => {
    let next = { ...draft, ...patch };
    // Penalties only exist for a drawn match (or a leg): once the score is no longer level the hidden counts are dropped.
    const h = /^\d+$/.test(next.homeScore.trim()) ? Number(next.homeScore) : null;
    const a = /^\d+$/.test(next.awayScore.trim()) ? Number(next.awayScore) : null;
    if (match.leg === null && h !== null && a !== null && h !== a && (next.homePenalties !== "" || next.awayPenalties !== "")) {
      next = { ...next, homePenalties: "", awayPenalties: "" };
    }
    setDraft(next);
    if (submitted) setErrors(validateResult(next, ctx));
    setRefusal(null);
  };
  const updateGoal = (i: number, patch: Partial<GoalDraft>) => update({ goals: draft.goals.map((g, idx) => (idx === i ? { ...g, ...patch } : g)) });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    const found = validateResult(draft, ctx);
    setErrors(found);
    if (hasErrors(found)) return;
    setBusy(true);
    setRefusal(null);
    try {
      await onSubmit(buildResultInput(draft, ctx));
    } catch (err) {
      setRefusal({ message: refusalText(err), conflict: isConflict(err), forbidden: isForbidden(err) });
    } finally {
      setBusy(false);
    }
  }

  const players = (side: "home" | "away") => match.teamSheets[side].filter((p) => p.clearance === "cleared");
  const sheetsExist = match.teamSheets.home.length + match.teamSheets.away.length > 0;

  return (
    <form className="ct-card ct-form-card" onSubmit={submit} noValidate aria-label="Result">
      <div role="radiogroup" aria-label="Result type" className="tn-segmented">
        <button type="button" aria-pressed={draft.resultType === "played"} onClick={() => update({ resultType: "played" })}>Played</button>
        <button type="button" aria-pressed={draft.resultType === "walkover"} onClick={() => update({ resultType: "walkover" })}>Walkover</button>
      </div>

      {draft.resultType === "walkover" ? (
        <fieldset className="ct-field">
          <legend className="ct-field__label">Winner of the walkover</legend>
          {(["home", "away"] as const).map((side) => (
            <label className="tm-check" key={side}>
              <input type="radio" name="walkover-winner" checked={draft.walkoverWinner === side} onChange={() => update({ walkoverWinner: side })} />
              <span>{side === "home" ? homeName : awayName}</span>
            </label>
          ))}
          {errors.walkoverWinner ? <span className="ct-field__error" role="alert">{errors.walkoverWinner}</span> : null}
          <span className="ct-field__hint">A walkover takes only the winning team: no scores, penalties or scorers.</span>
        </fieldset>
      ) : (
        <>
          <div className="tm-form-row">
            <label className="ct-field">
              <span className="ct-field__label">{homeName}</span>
              <input className="tm-score-input" inputMode="numeric" aria-label={`${homeName} score`} value={draft.homeScore} onChange={(e) => update({ homeScore: e.target.value })} aria-invalid={!!errors.homeScore} />
              {errors.homeScore ? <span className="ct-field__error" role="alert">{errors.homeScore}</span> : null}
            </label>
            <label className="ct-field">
              <span className="ct-field__label">{awayName}</span>
              <input className="tm-score-input" inputMode="numeric" aria-label={`${awayName} score`} value={draft.awayScore} onChange={(e) => update({ awayScore: e.target.value })} aria-invalid={!!errors.awayScore} />
              {errors.awayScore ? <span className="ct-field__error" role="alert">{errors.awayScore}</span> : null}
            </label>
          </div>

          {showPenalties ? (
            <div className="tm-form-row" data-testid="penalties">
              <label className="ct-field">
                <span className="ct-field__label">{homeName} penalties</span>
                <input className="tm-score-input" inputMode="numeric" aria-label={`${homeName} penalties`} value={draft.homePenalties} onChange={(e) => update({ homePenalties: e.target.value })} aria-invalid={!!errors.homePenalties} />
                {errors.homePenalties ? <span className="ct-field__error" role="alert">{errors.homePenalties}</span> : null}
              </label>
              <label className="ct-field">
                <span className="ct-field__label">{awayName} penalties</span>
                <input className="tm-score-input" inputMode="numeric" aria-label={`${awayName} penalties`} value={draft.awayPenalties} onChange={(e) => update({ awayPenalties: e.target.value })} aria-invalid={!!errors.awayPenalties} />
                {errors.awayPenalties ? <span className="ct-field__error" role="alert">{errors.awayPenalties}</span> : null}
              </label>
              <p className="ct-field__hint">This match needs a winner. Penalties can’t be level.</p>
            </div>
          ) : (
            <>{errors.homePenalties ? <ErrorCallout message={errors.homePenalties} /> : null}</>
          )}

          <section aria-label="Scorers">
            <h3 className="ct-form-section-title">Scorers (optional)</h3>
            {draft.goals.map((g, i) => (
              <div className="tm-goal-row" key={i} data-testid="goal-row">
                <label className="ct-field">
                  <span className="ct-field__label">Goal for</span>
                  <select value={g.side} onChange={(e) => updateGoal(i, { side: e.target.value as "home" | "away", tournamentPlayerId: "" })}>
                    <option value="home">{homeName}</option>
                    <option value="away">{awayName}</option>
                  </select>
                </label>
                <label className="ct-field">
                  <span className="ct-field__label">Scorer</span>
                  <select value={g.tournamentPlayerId} onChange={(e) => updateGoal(i, { tournamentPlayerId: e.target.value })}>
                    <option value="">Not named</option>
                    {(["home", "away"] as const).map((side) => (
                      <optgroup key={side} label={side === "home" ? homeName : awayName}>
                        {players(side).map((p) => (
                          <option key={p.tournamentPlayerId} value={p.tournamentPlayerId}>{p.publicName}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <label className="ct-field">
                  <span className="ct-field__label">Minute</span>
                  <input className="tm-score-input" inputMode="numeric" value={g.minute} onChange={(e) => updateGoal(i, { minute: e.target.value })} aria-invalid={!!errors.goalRows?.[i]} />
                </label>
                <label className="tm-check">
                  <input type="checkbox" checked={g.ownGoal} onChange={(e) => updateGoal(i, { ownGoal: e.target.checked })} />
                  <span>Own goal</span>
                </label>
                <button type="button" className="ct-link ct-link--button" onClick={() => update({ goals: draft.goals.filter((_, idx) => idx !== i) })}>Remove</button>
                {errors.goalRows?.[i] ? <span className="ct-field__error" role="alert">{errors.goalRows[i]}</span> : null}
              </div>
            ))}
            {errors.goals ? <ErrorCallout message={errors.goals} /> : null}
            <button type="button" className="ct-btn ct-btn--outline" onClick={() => update({ goals: [...draft.goals, { side: "home", tournamentPlayerId: "", ownGoal: false, minute: "" }] })}>Add a scorer</button>
            <p className="ct-field__hint">
              Credit each goal to the team it counts for. For an own goal, credit the team that benefits.
              {sheetsExist ? "" : " No team sheet has been sent yet, so a scorer cannot be picked by name."} Minutes run 0 to {MAX_GOAL_MINUTE}; scores 0 to {MAX_MATCH_SCORE}.
            </p>
          </section>
        </>
      )}

      {refusal ? (
        <div role="alert" data-testid="result-refusal">
          <ErrorCallout
            message={
              refusal.conflict
                ? `This match changed since you opened it. ${refusal.message}`
                : refusal.forbidden
                  ? `Your role has no access to this action. ${refusal.message}`
                  : refusal.message
            }
          />
          {refusal.conflict ? (
            <button type="button" className="ct-link ct-link--button" onClick={onReload}>Reload the match</button>
          ) : null}
        </div>
      ) : null}

      <div className="ct-form-actions">
        {onCancel ? <button type="button" className="ct-btn ct-btn--outline" onClick={onCancel}>Cancel</button> : null}
        <button type="submit" className="ct-btn ct-btn--primary" disabled={busy}>{busy ? "Saving…" : submitLabel}</button>
      </div>
    </form>
  );
}
