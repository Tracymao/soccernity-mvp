// Create Competition -- POST /admin/competitions (R115; Figma node 5566:8033). Saves a draft and goes
// to its manage page. Editors and superadmins only.
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import { createCompetition } from "../../api/competitions";
import { AdminApiError } from "../../api/adminClient";
import CompetitionFields from "./CompetitionFields";
import { emptyForm, toCreateInput, validate } from "./competitionForm";
import { ErrorCallout, useCanManageCompetitions } from "./competitionShared";

export default function CreateCompetitionPage() {
  const navigate = useNavigate();
  const canManage = useCanManageCompetitions();
  const [values, setValues] = useState(emptyForm);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errors = validate(values);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setError(null);
    if (Object.keys(errors).length > 0) return;
    setSaving(true);
    try {
      const created = await createCompetition(toCreateInput(values));
      navigate(`/competitions/${created.id}`);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Couldn’t create the competition. Please try again.");
      setSaving(false);
    }
  }

  return (
    <>
      <AdminPageHeader title="Create Competition" />
      <div className="ct-page">
        <div className="ct-back">
          <Link to="/competitions">← Competitions</Link>
        </div>
        {!canManage ? (
          <div className="ct-card">
            <h2 className="ct-card__title">You can’t create competitions</h2>
            <p className="ct-note">Only editors and superadmins can create competitions.</p>
          </div>
        ) : (
          <form className="ct-form-card" onSubmit={(e) => void submit(e)} noValidate>
            {error ? <ErrorCallout message={error} /> : null}
            <CompetitionFields values={values} errors={submitted ? errors : {}} onChange={setValues} />
            {submitted && Object.keys(errors).length > 0 ? (
              <p className="ct-error" role="alert">
                Check the fields marked above.
              </p>
            ) : null}
            <div className="ct-form-actions">
              <button type="submit" className="ct-btn ct-btn--primary" disabled={saving}>
                {saving ? "Saving…" : "Create Competition"}
              </button>
              <Link className="ct-btn ct-btn--outline" to="/competitions">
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
