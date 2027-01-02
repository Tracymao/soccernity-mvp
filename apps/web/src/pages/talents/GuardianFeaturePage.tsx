// The guardian's answer to "can this clip appear on the homepage?" (Figma
// "Guardian — Feature on Home", 7502:102811 to 7502:102862). Reached only by the
// emailed link; no account. Reuses the guardian consent page styles.
import { useEffect, useState } from "react";
import { useLinkToken } from "../../lib/useLinkToken";
import { decideGuardianFeature, getGuardianFeature, type GuardianFeatureView } from "../../api/talents";
import VideoPlayer from "../../components/VideoPlayer/VideoPlayer";
import ViewerLauncher from "../../components/MediaViewer/ViewerLauncher";
import { consentThemeVars } from "../guardian-consent/consentThemeVars";
import "../../styles/authForm.css";
import "../guardian-consent/GuardianConsent.css";
import "../guardian-consent/guardianShared.css";

export default function GuardianFeaturePage() {
  // The token is in the link's fragment (new emails) or ?token= (links already sent); it is read once and removed from the address bar.
  const token = useLinkToken();
  const [view, setView] = useState<GuardianFeatureView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<"approved" | "declined" | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getGuardianFeature(token)
      .then((next) => active && setView(next))
      .catch((err: Error) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [token]);

  async function decide(decision: "approve" | "decline") {
    setBusy(true);
    setError(null);
    try {
      setAnswer((await decideGuardianFeature(token, decision)).status);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your answer.");
    } finally {
      setBusy(false);
    }
  }

  const status = answer ?? view?.status;
  const canApprove = !!view && !view.expired && !view.withdrawnByAuthor && status === "pending";

  return (
    <div className="consent-page guardian" style={consentThemeVars}>
      <div className="consent-page__column">
        {view && !answer && (
          <>
            <div className="consent-page__header">
              <h1 className="consent-page__heading">Allow {view.name}&rsquo;s clip on the homepage?</h1>
              <p className="consent-page__subheading">
                {view.name} would like this video to be eligible for the Talents section of the Soccernity homepage. Anyone
                can see that page, including people who are not signed in.
              </p>
            </div>
            <p className="consent-page__subheading">
              It would show the video, a headline written by our editors and {view.name}&rsquo;s username. It never shows
              age, club, location or real name.
            </p>
            <p className="consent-page__subheading">
              Our editors check every clip before it appears. You can withdraw approval at any time.
            </p>
            {view.mediaUrl && (
              // The wrapper keeps the column's entrance motion; the launcher itself draws no box.
              <div className="guardian-clip">
                <ViewerLauncher item={{ kind: "video", src: view.mediaUrl, label: `Video from ${view.name}` }}>
                  {(open) => <VideoPlayer src={view.mediaUrl!} videoLabel={`Video from ${view.name}`} onOpen={open} />}
                </ViewerLauncher>
              </div>
            )}
            {view.status === "approved" && <p className="consent-page__subheading" role="status">You allowed this clip.</p>}
            {view.status === "declined" && <p className="consent-page__subheading" role="status">You did not allow this clip.</p>}
            {(view.expired || view.withdrawnByAuthor) && <p className="consent-page__subheading" role="status">This request can no longer be approved.</p>}
            {canApprove && (
              <button
                type="button"
                className="consent-button consent-button--primary"
                disabled={busy}
                onClick={() => decide("approve")}
              >
                Allow this clip
              </button>
            )}
            {status !== "declined" && (
              <button
                type="button"
                className="consent-button consent-button--secondary"
                disabled={busy}
                onClick={() => decide("decline")}
              >
                {status === "approved" ? "Withdraw approval" : "Do not allow"}
              </button>
            )}
          </>
        )}
        {answer === "approved" && (
          <div className="consent-page__header">
            <h1 className="consent-page__heading">Thank you. This clip can be featured</h1>
            <p className="consent-page__subheading" role="status">
              You can withdraw approval at any time using the link in our email.
            </p>
          </div>
        )}
        {answer === "declined" && (
          <div className="consent-page__header">
            <h1 className="consent-page__heading">This clip will not be featured</h1>
            <p className="consent-page__subheading" role="status">
              Nothing else changes on the account.
            </p>
          </div>
        )}
        {error && (
          <p className="consent-status-message consent-status-message--error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
