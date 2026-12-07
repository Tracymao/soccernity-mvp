// Grassroots -- one result and "Report a problem" (TRN-4D). Frames: Result 7857:181810 desktop / 7857:182484 mobile, Report a
// problem 7857:181942 / 7857:182529, note too long 7857:182083 / 7857:182583, Report sent 7857:182225 / 7857:182638, window
// closed 7857:182355 / 7857:182681. Opened from a fixture that has a result.
//
// Real data: the fixture the list already gave (score, penalties, `canDispute`, `dispute.state`) and POST
// .../matches/:matchId/dispute { note } (up to 300 characters). The form is drawn only while the API says `canDispute`.
// A refusal (the window passed, already disputed, no window set) is the server's own sentence, shown as it comes.
//
// Differences from the frames, all because the API does not return the data: the frame's "Time left to report: 41 hours"
// and "Reported at 16:10" are not drawn (the list carries a yes or no and a state, no time); and the closed state says
// "Reporting a problem with this result is closed." because the API cannot say whether the window passed or was never
// opened, so the page does not name a reason.
import { useState } from "react";
import { DISPUTE_NOTE_MAX, disputeManagerMatch, type ManagerMatch } from "../../../api/tournamentMatches";
import type { MyTournamentEntry } from "../../../api/tournaments";
import "../GrassrootsPage.css";
import { MatchStatusChip, matchMeta, penaltiesLine } from "./matchShared";
import { kickoffLong, zoneLine } from "./matchTime";
import { orderedSides } from "./EntryMatchesPanel";
import { messageOf } from "./tournamentShared";
import "./matches.css";

export default function ResultReport({
  token,
  entry,
  match,
  timezone,
  onBack,
  onChanged,
}: {
  token: string;
  entry: MyTournamentEntry;
  match: ManagerMatch;
  timezone: string;
  onBack: () => void;
  onChanged: () => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const trimmed = note.trim();
  const tooLong = trimmed.length > DISPUTE_NOTE_MAX;
  const sides = orderedSides(entry, match);
  const pens = penaltiesLine(match.result);
  const when = kickoffLong(match.scheduledAt, timezone);
  const disputed = sent || match.dispute !== null;

  async function submit() {
    if (trimmed === "" || tooLong) return;
    setBusy(true);
    setError(null);
    try {
      await disputeManagerMatch(token, entry.teamId, entry.id, match.id, trimmed);
      setSent(true);
      setNote("");
    } catch (err) {
      setError(messageOf(err, "Couldn’t send your report."));
    } finally {
      // The list is read again either way: a refusal usually means the match moved on (the window closed).
      onChanged();
      setBusy(false);
    }
  }

  return (
    <div className="tn-stack">
      <button type="button" className="tm-link" onClick={onBack}>
        ← Fixtures
      </button>
      <section className="tm-card" aria-label="Result">
        <div className="tm-card__top">
          <span className="tn-meta">{[matchMeta(match, true), when && `${when} ${zoneLine(timezone)}`].filter(Boolean).join(" · ")}</span>
          <MatchStatusChip status={match.status} />
        </div>
        <p className="tm-scoreline">
          <span>{sides[0].name}</span>
          <span className="tm-scoreline__score" aria-label="Score">
            {sides[0].score} – {sides[1].score}
          </span>
          <span>{sides[1].name}</span>
        </p>
        {(pens || match.result?.type === "walkover") && (
          <p className="tm-note-line">{[match.result?.type === "walkover" ? "Walkover" : "", pens].filter(Boolean).join(" · ")}</p>
        )}
        {match.venueName && <p className="tn-meta">{match.venueName}</p>}
      </section>

      {disputed ? (
        <p className="tm-note" role="status">
          {match.dispute?.state === "resolved"
            ? "The organisers have looked at your report."
            : "Your report has been sent. The result stays as it is until the organisers have looked at it."}
        </p>
      ) : match.canDispute ? (
        <form
          className="tn-stack"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <h4 className="tn-heading">Report a problem with this result</h4>
          <label className="tm-field" style={{ maxWidth: "none" }}>
            <span className="tm-field__label">What is wrong with this result?</span>
            <textarea
              className={`tm-textarea${tooLong ? " tm-textarea--error" : ""}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-invalid={tooLong}
              aria-describedby="tm-note-help"
            />
          </label>
          <div className="tm-counter" id="tm-note-help">
            <span>Up to {DISPUTE_NOTE_MAX} characters.</span>
            <span>
              {trimmed.length} of {DISPUTE_NOTE_MAX}
            </span>
          </div>
          {tooLong && (
            <p className="tm-note tm-note--error" role="alert">
              Write {DISPUTE_NOTE_MAX} characters or fewer.
            </p>
          )}
          {error && (
            <p className="tm-note tm-note--error" role="alert">
              {error}
            </p>
          )}
          <div className="tn-actions">
            <button type="submit" className="grassroots-btn grassroots-btn--primary" disabled={busy || trimmed === "" || tooLong}>
              {busy ? "Sending…" : "Send report"}
            </button>
            <button type="button" className="grassroots-btn grassroots-btn--secondary" onClick={onBack} disabled={busy}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <p className="tm-note" role="status">
          Reporting a problem with this result is closed.
        </p>
      )}
      {error && !match.canDispute && !sent && (
        <p className="tm-note tm-note--error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
