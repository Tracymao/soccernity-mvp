// "Finish tournament" (TRN-4F3, from the TRN-4F2 frames 21a to 21i and 22m/22n; Decision Log #809 and #810). The button, the check
// panel and the confirmation. Shown to an admin and a superadmin only (`can.finishTournament`, the one role helper; the API names
// exactly those two on both routes) and only while the tournament is running. It never runs by itself: the person opens the panel,
// the panel asks GET finish-check what finishing would do, and only the "Finish tournament" button inside it calls POST finish.
//
// What the panel shows comes from the API, not from the frame:
//   - the six counts, `openMatches`, `needsAcknowledgement` and `blockers` of the check (a disputed match refuses whatever is
//     ticked; open matches need the box ticked, and are then left exactly as they are);
//   - a refusal of the finish route is shown as the API's own sentence;
//   - the effects list names what the API does (release the players' contact details, consent and withdraw links and age-proof
//     files), which is more than the frame's three lines (the frames were drawn before TRN-4F1 merged; the API wins).
// Nothing here is stored in the browser, and nothing about a person is read or shown: counts only.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { can, useCan } from "../../../auth/adminRoles";
import type { TournamentDetail } from "../../../api/tournaments";
import { finishTournament, getFinishCheck, type FinishCheck } from "../../../api/tournamentMatches";
import TwoFactorDialog from "../../two-factor/TwoFactorDialog";
import "../../two-factor/twoFactor.css";
import { ErrorCallout, messageOf } from "../tournamentShared";

const matchesAre = (n: number, one: string, many: string) => (n === 1 ? `1 match ${one}` : `${n} matches ${many}`);

export const FINISH_EFFECTS = [
  "Results can no longer be entered or changed.",
  "Every stage is marked finished.",
  "The emergency contacts and guardian phone numbers held for the players are deleted.",
  "The consent and withdraw links and the age-proof files are deleted too. Consent records stay.",
] as const;

const COUNT_LABELS: Array<[keyof FinishCheck["counts"], string]> = [
  ["scheduled", "Scheduled"],
  ["postponed", "Postponed"],
  ["resultEntered", "Result entered"],
  ["disputed", "Disputed"],
  ["confirmed", "Confirmed"],
  ["cancelled", "Cancelled"],
];

/** Whether the Finish control is offered at all: the right role and a running tournament. Nothing else. */
export function useMayFinish(tournament: Pick<TournamentDetail, "status">): boolean {
  return useCan(can.finishTournament) && tournament.status === "running";
}

export default function FinishTournament({ tournament, onFinished }: { tournament: TournamentDetail; onFinished: (t: TournamentDetail) => void }) {
  const may = useMayFinish(tournament);
  const [open, setOpen] = useState(false);
  if (!may) return null;
  return (
    <>
      <button type="button" className="ct-btn ct-btn--outline" onClick={() => setOpen(true)} data-testid="finish-tournament">
        Finish tournament
      </button>
      {open ? <FinishPanel tournament={tournament} onClose={() => setOpen(false)} onFinished={onFinished} /> : null}
    </>
  );
}

function FinishPanel({ tournament, onClose, onFinished }: { tournament: TournamentDetail; onClose: () => void; onFinished: (t: TournamentDetail) => void }) {
  const [check, setCheck] = useState<FinishCheck | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  const load = useCallback(async () => {
    setCheckError(null);
    try {
      setCheck(await getFinishCheck(tournament.id));
    } catch (err) {
      setCheckError(messageOf(err, "The matches could not be checked. Please try again."));
    }
  }, [tournament.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function finish() {
    if (!check) return;
    setBusy(true);
    setRefusal(null);
    try {
      const finished = await finishTournament(tournament.id, check.needsAcknowledgement && acknowledged);
      onFinished(finished);
      onClose();
    } catch (err) {
      setRefusal(messageOf(err, "We couldn’t finish the tournament. Check the tournament page to see where things stand, then try again."));
      // The counts may have moved under the page (a result entered, a dispute raised): show the current ones.
      setAcknowledged(false);
      await load();
    } finally {
      setBusy(false);
    }
  }

  const disputed = check?.counts.disputed ?? 0;
  const blockedByDispute = !!check?.blockers.some((b) => b.code === "tournament_disputed_matches");
  const otherBlockers = check?.blockers.filter((b) => b.code !== "tournament_disputed_matches") ?? [];
  const needsTick = !!check?.needsAcknowledgement;
  const canPress = !!check && check.canFinish && (!needsTick || acknowledged) && !busy;

  return (
    <TwoFactorDialog titleId="tn-finish-title" title={`Finish ${tournament.name}?`} onClose={onClose} locked={busy}>
      {!check && !checkError ? <p className="ct-loading">Checking the matches…</p> : null}

      {checkError && !check ? (
        <>
          <ErrorCallout message={checkError} />
          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--outline" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="tf-btn tf-btn--primary" onClick={() => void load()}>
              Try again
            </button>
          </div>
        </>
      ) : null}

      {check ? (
        <>
          {refusal ? (
            <div className="ct-callout ct-callout--alert" role="alert" data-testid="finish-refusal">
              <span className="ct-callout__bar" aria-hidden />
              <div>
                <strong className="tm-finish__lead">We couldn’t finish the tournament</strong>
                <p>{refusal}</p>
              </div>
            </div>
          ) : null}

          {blockedByDispute ? (
            <div className="ct-callout ct-callout--alert" role="note" data-testid="finish-blocked">
              <span className="ct-callout__bar" aria-hidden />
              <div>
                <strong className="tm-finish__lead">Settle the disputed matches first</strong>
                <p>A tournament cannot be finished while a result is disputed. Correct or keep each result, then come back.</p>
              </div>
            </div>
          ) : null}

          {otherBlockers.map((b) => (
            <div key={b.code} className="ct-callout ct-callout--alert" role="note" data-testid="finish-blocked">
              <span className="ct-callout__bar" aria-hidden />
              <p>{b.message}</p>
            </div>
          ))}

          {!blockedByDispute && otherBlockers.length === 0 && needsTick ? (
            <div className="ct-callout ct-callout--alert" role="note">
              <span className="ct-callout__bar" aria-hidden />
              <div>
                <strong className="tm-finish__lead">Some matches are still open</strong>
                <p>They stay as they are. Nobody can enter or change a result for them after you finish.</p>
              </div>
            </div>
          ) : null}

          <p className="tm-finish__summary" data-testid="finish-summary">
            {blockedByDispute
              ? `${matchesAre(disputed, "is disputed", "are disputed")}.`
              : needsTick
                ? `${matchesAre(check.openMatches, "is not finished yet", "are not finished yet")}.`
                : otherBlockers.length === 0
                  ? "Every match is decided."
                  : ""}
          </p>

          <dl className="tm-finish__counts" aria-label="Matches by state">
            {COUNT_LABELS.map(([key, label]) => (
              <div key={key}>
                <dd data-testid={`finish-count-${key}`}>{check.counts[key]}</dd>
                <dt>{label}</dt>
              </div>
            ))}
          </dl>

          {blockedByDispute ? (
            <Link className="ct-link tm-finish__see" to={`/tournaments/${tournament.id}/matches?status=disputed`} onClick={onClose}>
              {disputed === 1 ? "See the disputed match" : `See the ${disputed} disputed matches`}
            </Link>
          ) : null}

          <section aria-labelledby="tn-finish-does">
            <h3 className="tm-finish__sub" id="tn-finish-does">
              What finishing does
            </h3>
            <ul className="tm-finish__effects">
              {FINISH_EFFECTS.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="ct-note">This cannot be undone. A tournament only finishes when an admin chooses to. It never finishes by itself.</p>
          </section>

          {needsTick && !blockedByDispute ? (
            <label className="tm-check">
              <input type="checkbox" checked={acknowledged} disabled={busy} onChange={(e) => setAcknowledged(e.target.checked)} />
              <span>I understand some matches are not finished</span>
            </label>
          ) : null}

          {busy ? (
            <p className="ct-note" role="status">
              Finishing the tournament. Keep this page open.
            </p>
          ) : null}

          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--outline" disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="tf-btn tf-btn--primary" disabled={!canPress} onClick={() => void finish()}>
              {busy ? "Finishing…" : refusal ? "Try again" : "Finish tournament"}
            </button>
          </div>
        </>
      ) : null}
    </TwoFactorDialog>
  );
}
