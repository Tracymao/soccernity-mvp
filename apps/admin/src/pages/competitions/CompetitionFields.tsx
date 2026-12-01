// The fields of the Create and draft-edit forms. Same fields as the old stub (Figma 5566:8033), plus a
// time on both dates and "Voting closes". There is deliberately no points, prize or money field.
import {
  ENTRIES_MAX,
  ENTRIES_MIN,
  NAME_MAX,
  TEXT_MAX,
  type CompetitionMechanism,
  type CompetitionType,
} from "../../api/competitions";
import { mechanismsFor, votingMs, type CompetitionFormErrors, type CompetitionFormValues } from "./competitionForm";
import { MECHANISM_LABELS, TYPE_LABELS } from "./competitionShared";
import { toLondonInput } from "./londonTime";

function FieldError({ message }: { message: string | undefined }) {
  return message ? (
    <span className="ct-field__error" role="alert">
      {message}
    </span>
  ) : null;
}

export default function CompetitionFields({
  values,
  errors,
  onChange,
}: {
  values: CompetitionFormValues;
  /** Only the messages to show. */
  errors: CompetitionFormErrors;
  onChange: (next: CompetitionFormValues) => void;
}) {
  const set = <K extends keyof CompetitionFormValues>(key: K, value: CompetitionFormValues[K]) =>
    onChange({ ...values, [key]: value });

  const setType = (type: CompetitionType) => {
    const mechanism = values.mechanism === "custom" ? "custom" : mechanismsFor(type)[0];
    onChange({ ...values, type, mechanism });
  };

  const defaultVoting = votingMs({ ...values, votingClosesAt: null });
  const votingValue = values.votingClosesAt ?? (defaultVoting === null ? "" : toLondonInput(defaultVoting));

  return (
    <>
      <label className="ct-field">
        <span className="ct-field__label">Competition name</span>
        <input value={values.name} onChange={(e) => set("name", e.target.value)} />
        <span className="ct-field__hint">
          {values.name.trim().length} / {NAME_MAX}
        </span>
        <FieldError message={errors.name} />
      </label>

      <label className="ct-field">
        <span className="ct-field__label">Competition type</span>
        <select value={values.type} onChange={(e) => setType(e.target.value as CompetitionType)}>
          {(Object.keys(TYPE_LABELS) as CompetitionType[]).map((t) => (
            <option key={t} value={t}>
              {TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </label>

      <div className="ct-divider" />
      <h2 className="ct-form-section-title">Scoring mechanism</h2>
      <label className="ct-field">
        <span className="ct-field__label">Mechanism</span>
        <select value={values.mechanism} onChange={(e) => set("mechanism", e.target.value as CompetitionMechanism)}>
          {mechanismsFor(values.type).map((m) => (
            <option key={m} value={m}>
              {MECHANISM_LABELS[m]}
            </option>
          ))}
        </select>
      </label>
      <label className="ct-field">
        <span className="ct-field__label">Custom scoring method</span>
        <textarea
          value={values.mechanism === "custom" ? values.customScoringText : ""}
          onChange={(e) => set("customScoringText", e.target.value)}
          disabled={values.mechanism !== "custom"}
          rows={4}
        />
        <span className="ct-field__hint">Only required when the mechanism is Custom.</span>
        <FieldError message={errors.customScoringText} />
      </label>

      <div className="ct-divider" />
      <label className="ct-field">
        <span className="ct-field__label">Entry brief</span>
        <textarea value={values.entryBrief} onChange={(e) => set("entryBrief", e.target.value)} rows={4} />
        <span className="ct-field__hint">
          {values.entryBrief.trim().length} / {TEXT_MAX}
        </span>
        <FieldError message={errors.entryBrief} />
      </label>

      <div className="ct-divider" />
      <h2 className="ct-form-section-title">Entry window</h2>
      <div className="ct-date-row">
        <label className="ct-field">
          <span className="ct-field__label">Opens</span>
          <input type="datetime-local" value={values.opensAt} onChange={(e) => set("opensAt", e.target.value)} />
          <FieldError message={errors.opensAt} />
        </label>
        <label className="ct-field">
          <span className="ct-field__label">Closes</span>
          <input type="datetime-local" value={values.closesAt} onChange={(e) => set("closesAt", e.target.value)} />
          <FieldError message={errors.closesAt} />
        </label>
        {values.mechanism === "community_vote" ? (
          <label className="ct-field">
            <span className="ct-field__label">Voting closes</span>
            <input
              type="datetime-local"
              value={votingValue}
              // Clearing the field goes back to the default.
              onChange={(e) => set("votingClosesAt", e.target.value || null)}
            />
            <FieldError message={errors.votingClosesAt} />
          </label>
        ) : null}
      </div>
      <span className="ct-field__hint">
        Dates and times are UK time (Europe/London).
        {values.mechanism === "community_vote" ? " Voting closes 72 hours after closing unless you change it." : ""}
      </span>

      <label className="ct-field">
        <span className="ct-field__label">Entries allowed per player</span>
        <input
          inputMode="numeric"
          value={values.maxEntriesPerUser}
          onChange={(e) => set("maxEntriesPerUser", e.target.value)}
        />
        <span className="ct-field__hint">
          {ENTRIES_MIN} to {ENTRIES_MAX}.
        </span>
        <FieldError message={errors.maxEntriesPerUser} />
      </label>

      <div className="ct-divider" />
      <h2 className="ct-form-section-title">Leaderboard visibility</h2>
      <label className="ct-switch">
        <input
          type="checkbox"
          checked={values.leaderboardVisible}
          onChange={(e) => set("leaderboardVisible", e.target.checked)}
        />
        <span>Show on the public Competition leaderboard</span>
      </label>
    </>
  );
}
