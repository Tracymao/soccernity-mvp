// The Console's "no access" page (TRN-4D). A direct URL to a screen the signed-in role cannot use lands here instead of a blank
// screen or a screen whose every request fails. The card is the same wording and shape as the "You don’t have access" cards the
// role-gated pages already draw (suspected-illegal, age proofs). It makes no request. The API refuses every route behind the
// screens anyway: this is a display rule, not the gate.
import { Link } from "react-router";
import AdminPageHeader from "../layout/AdminPageHeader";
import "../pages/tournaments/tournaments.css";
import "./contest/contest.css";

export default function NoAccessPage({ homePath = "/tournaments", homeLabel = "Go to Tournaments" }: { homePath?: string; homeLabel?: string }) {
  return (
    <>
      <AdminPageHeader title="No access" />
      <div className="ct-page">
        <div className="tn-notice" role="alert" data-testid="no-access">
          <h2 className="tn-notice__title">You don’t have access to this page.</h2>
          <p className="tn-notice__text">Your role can’t open it. If you think that’s wrong, ask a super admin to check your role.</p>
        </div>
        <p className="ct-note">
          <Link to={homePath} className="ct-link">
            {homeLabel}
          </Link>
        </p>
      </div>
    </>
  );
}
