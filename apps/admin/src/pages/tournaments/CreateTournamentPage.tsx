// Create tournament -- POST /admin/tournaments (TRN-2A). Frames: "6 Create" empty (7785:167800), filled (7785:168083),
// Paste many (7785:168325), validation errors (7785:168635). Saves a DRAFT and goes to its detail page. Editors and
// superadmins only (a moderator is told so, no form is drawn).
//
// Frame difference: the frames draw a Singular and a Plural field for the word for an area. The API stores ONE
// `areaLabel`, so there is one field and no copy on any screen needs a plural.
import { useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import SectionTitle from "../../layout/SectionTitle";
import { AREA_LABEL_MAX, MAX_AGE, MIN_AGE, NAME_MAX, REGION_MAX, createTournament } from "../../api/tournaments";
import { profileCountryOptions } from "../../lib/countries";
import { AreaEditor, StageEditor } from "./TournamentEditors";
import { START_DATE_NOT_FUTURE, emptyTournamentForm, hasErrors, toCreateInput, validateTournament, type TournamentFormValues } from "./tournamentForm";
import { ErrorCallout, messageOf, useCanManageTournaments } from "./tournamentShared";
import { timeZoneOptions } from "./timezones";

function FieldError({ message }: { message: string | undefined }) {
  return message ? (
    <span className="ct-field__error" role="alert">
      {message}
    </span>
  ) : null;
}

export default function CreateTournamentPage() {
  const navigate = useNavigate();
  const canManage = useCanManageTournaments();
  const [values, setValues] = useState<TournamentFormValues>(emptyTournamentForm);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const countries = useMemo(profileCountryOptions, []);
  const zones = useMemo(timeZoneOptions, []);

  const startDateRef = useRef<HTMLInputElement>(null);
  // The API's own refusal of a start date that is not ahead (the form checks it first, so this is the backstop).
  const [serverStartDateError, setServerStartDateError] = useState(false);

  const errors = validateTournament(values);
  const shown = submitted ? { ...errors, ...(serverStartDateError && !errors.startDate ? { startDate: START_DATE_NOT_FUTURE } : {}) } : {};
  const set = <K extends keyof TournamentFormValues>(key: K, value: TournamentFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setError(null);
    setServerStartDateError(false);
    if (hasErrors(errors)) {
      // The message sits by the date field, so move there; the other fields keep their existing behaviour.
      if (errors.startDate) startDateRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      const created = await createTournament(toCreateInput(values));
      navigate(`/tournaments/${created.id}`);
    } catch (err) {
      const text = messageOf(err, "Couldn’t create the tournament. Please try again.");
      if (/start date must be in the future/i.test(text)) {
        setServerStartDateError(true);
        setSaving(false);
        startDateRef.current?.focus();
        return;
      }
      setError(text);
      setSaving(false);
    }
  }

  return (
    <>
      <AdminPageHeader title="Tournaments" />
      <div className="ct-page">
        <div className="ct-back">
          <Link to="/tournaments">← Tournaments</Link>
        </div>
        <SectionTitle>Create tournament</SectionTitle>
        {!canManage ? (
          <div className="ct-card">
            <h2 className="ct-card__title">You can’t create tournaments</h2>
            <p className="ct-note">Only editors and superadmins can create tournaments.</p>
          </div>
        ) : (
          <form className="ct-form-card" onSubmit={(e) => void submit(e)} noValidate>
            {error ? <ErrorCallout message={error} /> : null}
            <h3 className="ct-form-section-title">Details</h3>

            <label className="ct-field">
              <span className="ct-field__label">Name</span>
              <input
                value={values.name}
                maxLength={NAME_MAX + 20}
                placeholder="For example, Riverside Community Cup"
                aria-invalid={shown.name ? true : undefined}
                onChange={(e) => set("name", e.target.value)}
              />
              <FieldError message={shown.name} />
            </label>

            <div className="tn-two">
              <label className="ct-field">
                <span className="ct-field__label">Country</span>
                <select value={values.country} aria-invalid={shown.country ? true : undefined} onChange={(e) => set("country", e.target.value)}>
                  <option value="">Choose a country</option>
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <FieldError message={shown.country} />
              </label>
              <label className="ct-field">
                <span className="ct-field__label">Region name</span>
                <input
                  value={values.regionName}
                  maxLength={REGION_MAX + 20}
                  placeholder="For example, Riverside State"
                  aria-invalid={shown.regionName ? true : undefined}
                  onChange={(e) => set("regionName", e.target.value)}
                />
                <span className="ct-field__hint">The state, province or region the tournament is in.</span>
                <FieldError message={shown.regionName} />
              </label>
              <label className="ct-field">
                <span className="ct-field__label">Time zone</span>
                <select value={values.timezone} aria-invalid={shown.timezone ? true : undefined} onChange={(e) => set("timezone", e.target.value)}>
                  <option value="">Choose a time zone</option>
                  {zones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
                <FieldError message={shown.timezone} />
              </label>
              <label className="ct-field">
                <span className="ct-field__label">Start date (optional)</span>
                <input
                  ref={startDateRef}
                  type="date"
                  value={values.startDate}
                  aria-invalid={shown.startDate ? true : undefined}
                  onChange={(e) => {
                    set("startDate", e.target.value);
                    setServerStartDateError(false);
                  }}
                />
                <FieldError message={shown.startDate} />
                <span className="ct-field__hint">A tournament cannot open without a start date.</span>
              </label>
              <label className="ct-field">
                <span className="ct-field__label">Maximum player age on the start date</span>
                <input
                  inputMode="numeric"
                  value={values.maxAge}
                  aria-invalid={shown.maxAge ? true : undefined}
                  onChange={(e) => set("maxAge", e.target.value)}
                />
                <span className="ct-field__hint">
                  Suggested: 17. You can change it ({MIN_AGE} to {MAX_AGE}).
                </span>
                <FieldError message={shown.maxAge} />
              </label>
            </div>

            <h3 className="ct-form-section-title">What this tournament calls its areas</h3>
            <label className="ct-field">
              <span className="ct-field__label">Word for one area</span>
              <input
                value={values.areaLabel}
                maxLength={AREA_LABEL_MAX + 20}
                aria-invalid={shown.areaLabel ? true : undefined}
                onChange={(e) => set("areaLabel", e.target.value)}
              />
              <span className="ct-field__hint">
                For example Area, Local government, County or District. Pages and messages use this word.
              </span>
              <FieldError message={shown.areaLabel} />
            </label>

            <AreaEditor areaLabel={values.areaLabel} areas={values.areas} errors={shown.areas} onChange={(next) => set("areas", next)} />
            <StageEditor areaLabel={values.areaLabel} stages={values.stages} errors={shown.stages} onChange={(next) => set("stages", next)} />

            {submitted && hasErrors(errors) ? (
              <p className="ct-error" role="alert">
                Check the fields marked above.
              </p>
            ) : null}
            <div className="ct-form-actions">
              <button type="submit" className="ct-btn ct-btn--primary" disabled={saving}>
                {saving ? "Saving…" : "Create tournament"}
              </button>
              <Link className="ct-btn ct-btn--outline" to="/tournaments">
                Cancel
              </Link>
              <span className="ct-action-hint">It is saved as a draft.</span>
            </div>
          </form>
        )}
      </div>
    </>
  );
}
