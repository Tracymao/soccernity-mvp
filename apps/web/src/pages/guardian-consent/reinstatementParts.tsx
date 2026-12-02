// CH-H34: the reinstatement wording shown on the consent and withdrawal pages. It lives here, not in
// GuardianConsentConfirmPage.tsx, so the consent wording that page hashes (Decision Log #348) is unchanged:
// a reinstating guardian reads exactly the consent screen version a first-time guardian reads, plus the
// notice below.
import { Link } from "react-router";

const REINSTATE_PATH = "/guardian-consent/reinstate";

export function ReinstateHint({ after }: { after: "decline" | "withdrawal" }) {
  return (
    <p className="consent-footnote">
      {after === "decline"
        ? "If this account has now been closed, you can reinstate it within 30 days. [COPY PENDING LEGAL REVIEW]"
        : "Changed your mind? You can give consent again within 30 days of the account being closed. [COPY PENDING LEGAL REVIEW]"}{" "}
      <Link to={REINSTATE_PATH}>Reinstate an account</Link>
    </p>
  );
}

export function ReinstatementNotice() {
  return (
    <div className="consent-card consent-card--tint" data-testid="reinstatement-notice">
      <p className="consent-card__title">You are reinstating a closed account</p>
      <p className="consent-page__subheading">
        This account was closed and is due to be deleted. Giving consent again reinstates it. Points it earned
        before are not restored. [COPY PENDING LEGAL REVIEW]
      </p>
    </div>
  );
}

export function ReinstatedState() {
  return (
    <div className="consent-card" data-testid="reinstated">
      <h1 className="consent-page__heading">Account reinstated</h1>
      <p className="consent-status-message" role="status">
        You have given consent again. The account is open and will not be deleted. The account holder needs to log
        in again, and points earned before it was closed are not restored. [COPY PENDING LEGAL REVIEW]
      </p>
    </div>
  );
}

export function ReinstatementNotGivenState() {
  return (
    <div className="consent-card">
      <h1 className="consent-page__heading">Your decision has been recorded</h1>
      <p className="consent-status-message" role="status">
        You have not given consent, so the account stays closed and its deletion date has not changed. This link
        can&rsquo;t be used again. [COPY PENDING LEGAL REVIEW]
      </p>
    </div>
  );
}
