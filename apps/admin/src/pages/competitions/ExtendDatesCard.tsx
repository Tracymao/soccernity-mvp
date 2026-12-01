// The only edit after Open: move a closing date later. Entries' closing date while Open; "Voting
// closes" while Open or Closed, until voting has ended. The server does not move voting when the
// closing date moves, and neither does this card.
import { useState, type FormEvent } from "react";
import type { CompetitionDetail, CompetitionPatch } from "../../api/competitions";
import { londonInputToMs, toLondonInput, toLondonIso } from "./londonTime";

export function canExtend(c: CompetitionDetail, now = Date.now()): { closes: boolean; voting: boolean } {
  const voted = c.votingClosesAt !== null;
  return {
    closes: c.status === "open",
    voting: voted && (c.status === "open" || (c.status === "closed" && now < Date.parse(c.votingClosesAt as string))),
  };
}

const BAD_TIME = "Enter a real UK date and time.";

export default function ExtendDatesCard({
  competition,
  busy,
  onSave,
}: {
  competition: CompetitionDetail;
  busy: boolean;
  onSave: (patch: CompetitionPatch) => void;
}) {
  const allowed = canExtend(competition);
  const initialCloses = toLondonInput(competition.closesAt);
  const initialVoting = competition.votingClosesAt ? toLondonInput(competition.votingClosesAt) : "";
  const [closes, setCloses] = useState(initialCloses);
  const [voting, setVoting] = useState(initialVoting);

  const closesChanged = allowed.closes && closes !== initialCloses;
  const votingChanged = allowed.voting && voting !== initialVoting;
  const closesMs = closesChanged ? londonInputToMs(closes) : Date.parse(competition.closesAt);
  const votingAt = votingChanged
    ? londonInputToMs(voting)
    : competition.votingClosesAt
      ? Date.parse(competition.votingClosesAt)
      : null;

  let closesError: string | undefined;
  if (closesChanged) {
    if (closesMs === null) closesError = BAD_TIME;
    else if (closesMs <= Date.parse(competition.closesAt) || closesMs <= Date.now()) {
      closesError = "The closing date can only move later, to a time in the future.";
    }
  }
  let votingError: string | undefined;
  if (votingChanged && votingAt === null) votingError = BAD_TIME;
  else if (votingChanged && (votingAt as number) <= Date.parse(competition.votingClosesAt as string)) {
    votingError = "Voting closes can only move later.";
  } else if ((closesChanged || votingChanged) && votingAt !== null && closesMs !== null && votingAt <= closesMs) {
    votingError = "Voting must close after entries close.";
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (closesError || votingError || (!closesChanged && !votingChanged)) return;
    onSave({
      ...(closesChanged && { closesAt: toLondonIso(closesMs as number) }),
      ...(votingChanged && { votingClosesAt: toLondonIso(votingAt as number) }),
    });
  }

  return (
    <form className="ct-form-card" onSubmit={submit} noValidate aria-label="Extend dates">
      <h2 className="ct-form-section-title">Extend dates</h2>
      <div className="ct-date-row">
        {allowed.closes ? (
          <label className="ct-field">
            <span className="ct-field__label">Closes</span>
            <input type="datetime-local" value={closes} onChange={(e) => setCloses(e.target.value)} />
            {closesError ? (
              <span className="ct-field__error" role="alert">
                {closesError}
              </span>
            ) : null}
          </label>
        ) : null}
        {allowed.voting ? (
          <label className="ct-field">
            <span className="ct-field__label">Voting closes</span>
            <input type="datetime-local" value={voting} onChange={(e) => setVoting(e.target.value)} />
          </label>
        ) : null}
      </div>
      {votingError ? (
        <span className="ct-field__error" role="alert">
          {votingError}
        </span>
      ) : null}
      <span className="ct-field__hint">
        Dates can only move later. UK time (Europe/London).
        {allowed.closes && allowed.voting ? " Moving the closing date does not move voting closes." : ""}
      </span>
      <div className="ct-form-actions">
        <button
          type="submit"
          className="ct-btn ct-btn--primary"
          disabled={busy || Boolean(closesError || votingError) || (!closesChanged && !votingChanged)}
        >
          Save new dates
        </button>
      </div>
    </form>
  );
}
