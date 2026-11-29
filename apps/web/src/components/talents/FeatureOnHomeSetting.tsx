// The author's "Feature on Home" switch (Figma "Talents creator — Post menu",
// 7502:102761 to 7502:102787). Off unless the author turns it on.
import { useEffect, useState } from "react";
import { getFeatureOnHome, setFeatureOnHome, type FeatureOnHomeState } from "../../api/talents";

export default function FeatureOnHomeSetting({ accessToken, postId }: { accessToken: string; postId: string }) {
  const [state, setState] = useState<FeatureOnHomeState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getFeatureOnHome(accessToken, postId)
      .then((next) => active && setState(next))
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [accessToken, postId]);

  async function change(enabled: boolean) {
    setBusy(true);
    setError(null);
    try {
      setState(await setFeatureOnHome(accessToken, postId, enabled));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <label className="report-action__target">
        <input
          type="checkbox"
          role="switch"
          checked={state?.enabled ?? false}
          disabled={busy || !state || !state.available}
          onChange={(e) => change(e.target.checked)}
        />{" "}
        Feature on Home
      </label>
      <p className="report-action__target">
        Editors can show this clip on the Soccernity homepage with your username. You can turn this off at any time.
      </p>
      {state && !state.available && <p className="report-action__target">This is not available for this video.</p>}
      {state?.enabled && state.guardian === "pending" && <p role="status">Waiting for your guardian&rsquo;s approval.</p>}
      {state?.enabled && state.guardian === "approved" && <p role="status">Your guardian approved this clip.</p>}
      {state?.guardian === "declined" && <p role="status">Your guardian did not allow this clip.</p>}
      {error && (
        <p className="report-action__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
