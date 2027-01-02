// Date-of-birth corrections waiting for a second approver. Route /users/dob-correction-requests; the sidebar host is
// Users. Real data: GET /admin/users/dob-correction-requests (newest first, keyset-paginated), POST .../:requestId/approve
// and .../:requestId/decline.
//
// A correction that moves the account across an age line (child to adult, adult to child, or across 13, 16 or 18) is not
// applied when it is asked for. A different child-safety-vetted admin or superadmin approves it here (the API's gate
// names `superadmin`, and the `admin` role also passes it); what a guardian is emailed depends on the account (DobApproveConfirmDialog.tsx). The asker
// can withdraw their own request but cannot approve it. Approve, and Decline on someone else's request, are offered only
// to a role that passes the gate. The list is for child-safety-vetted admins only: anyone else gets the coded 403, shown
// here as "Needs child-safety vetting". No date of
// birth is on this page, in the list or in the answer to approve.
import { useCallback, useEffect, useRef, useState } from "react";
import { useAdminTitle } from "../../layout/adminTitle";
import { Link } from "react-router";
import { AdminApiError } from "../../api/adminClient";
import {
  approveDobCorrectionRequest,
  declineDobCorrectionRequest,
  listDobCorrectionRequests,
  type DobCorrectionRequestItem,
} from "../../api/adminUsers";
import { isChildSafetyVettingRequiredError } from "../../api/moderation";
import DobApproveConfirmDialog, { AGE_TIER_LABEL } from "./DobApproveConfirmDialog";
import { formatDate } from "./usersShared";
import "./users.css";
import "../moderation/moderation.css";
import AdminSearchBar from "../../components/search/AdminSearchBar";
import TryAgainButton from "../../components/TryAgainButton";
import { can, useAdminRole } from "../../auth/adminRoles";

const NEEDS_VETTING = "Needs child-safety vetting";
const NEEDS_VETTING_BODY =
  "These requests are about a child's account, so only a child-safety-vetted admin can open them. Nothing was changed. Ask a superadmin to review your vetting status if you believe this is wrong.";
const PAGE_SIZE = 20;

export default function DobCorrectionRequestsPage() {
  useAdminTitle("Pending date-of-birth corrections");
  const mayDecide = can.approveDobCorrection(useAdminRole());
  const [items, setItems] = useState<DobCorrectionRequestItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // A page of the list that failed to load, with the cursor to ask for again.
  const [loadError, setLoadError] = useState<{ message: string; cursor?: string } | null>(null);
  const [restricted, setRestricted] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // The approval waiting for its confirmation, the button that asked for it, and a guard against sending twice.
  const [confirming, setConfirming] = useState<DobCorrectionRequestItem | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const sendingRef = useRef(false);

  const load = useCallback(async (cursor?: string) => {
    setLoading(true);
    setError(null);
    setLoadError(null);
    try {
      const page = await listDobCorrectionRequests({ cursor, limit: PAGE_SIZE });
      setItems((prev) => (cursor ? [...prev, ...page.items] : page.items));
      setNextCursor(page.nextCursor);
    } catch (err) {
      if (isChildSafetyVettingRequiredError(err)) setRestricted(true);
      else setLoadError({ message: err instanceof AdminApiError ? err.message : "Couldn’t load the requests. Please try again.", cursor });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(item: DobCorrectionRequestItem, action: "approve" | "decline") {
    if (busyId || sendingRef.current) return;
    sendingRef.current = true;
    setConfirming(null);
    setBusyId(item.id);
    setNotice(null);
    setError(null);
    try {
      if (action === "approve") await approveDobCorrectionRequest(item.id);
      else await declineDobCorrectionRequest(item.id);
      setItems((prev) => prev.filter((r) => r.id !== item.id));
      setNotice(action === "approve" ? "Correction approved and applied." : "Request closed. Nothing was changed.");
    } catch (err) {
      if (isChildSafetyVettingRequiredError(err)) setRestricted(true);
      else setError(err instanceof AdminApiError ? err.message : "That didn’t work. Nothing was changed. Please try again.");
    } finally {
      setBusyId(null);
      sendingRef.current = false;
    }
  }

  return (
    <>
      <div className="admin-page-header">
        <div className="admin-page-header__titles ud-titlerow">
          <h1 className="admin-page-header__title">Pending date-of-birth corrections</h1>
          <Link to="/users" className="us-btn us-btn--outline">
            Back to users
          </Link>
        </div>
        <div className="admin-page-header__search">
          <AdminSearchBar />
        </div>
      </div>

      <div className="us-page ud-page">
        {restricted ? (
          <div className="mod-card mod-card--restricted" role="status">
            <h2 className="mod-card__title">{NEEDS_VETTING}</h2>
            <p className="mod-note">{NEEDS_VETTING_BODY}</p>
          </div>
        ) : (
          <>
            <p className="ud-callout" role="note">
              A correction that changes which age group an account is in needs a second approver: a different
              child-safety-vetted admin or superadmin. You cannot approve a request you asked for. Approving applies the correction.
              Whether a guardian is emailed depends on the account, and you are shown what happens before you confirm. A
              request closes by itself after 7 days.
            </p>
            {notice ? (
              <p className="ud-callout" role="status">
                {notice}
              </p>
            ) : null}
            {error ? (
              <p className="us-error" role="alert">
                {error}
              </p>
            ) : null}
            {loadError ? (
              <>
                <p className="us-error" role="alert">
                  {loadError.message}
                </p>
                <div>
                  <TryAgainButton onClick={() => void load(loadError.cursor)} />
                </div>
              </>
            ) : null}

            <div className="us-table" role="table" aria-label="Pending date-of-birth corrections">
              <div className="us-table__row us-table__row--head dcr-row" role="row">
                <span role="columnheader">User</span>
                <span role="columnheader">Age group</span>
                <span role="columnheader">Asked by</span>
                <span role="columnheader">Asked</span>
                <span role="columnheader">Closes</span>
                <span role="columnheader">Reason</span>
                <span role="columnheader">Action</span>
              </div>
              {items.map((item) => (
                <div className="us-table__row dcr-row" role="row" key={item.id}>
                  <span className="us-cell--primary" role="cell" data-label="User">
                    <Link to={`/users/${item.userId}`}>{item.userDisplayName}</Link>
                  </span>
                  <span role="cell" data-label="Age group">
                    {AGE_TIER_LABEL[item.ageTierBefore]} → {AGE_TIER_LABEL[item.ageTierAfter]}
                  </span>
                  <span role="cell" data-label="Asked by">
                    {item.requestedByYou ? "You" : item.requestedBy.fullName}
                  </span>
                  <span className="us-cell--secondary" role="cell" data-label="Asked">
                    {formatDate(item.createdAt)}
                  </span>
                  <span className="us-cell--secondary" role="cell" data-label="Closes">
                    {formatDate(item.expiresAt)}
                  </span>
                  <span className="us-cell--truncate" role="cell" title={item.reason} data-label="Reason">
                    {item.reason}
                  </span>
                  <span role="cell">
                    {!item.requestedByYou && mayDecide ? (
                      <button
                        type="button"
                        className="us-btn us-btn--primary"
                        disabled={busyId !== null}
                        onClick={(event) => {
                          openerRef.current = event.currentTarget;
                          setConfirming(item);
                        }}
                      >
                        Approve
                      </button>
                    ) : null}{" "}
                    {item.requestedByYou || mayDecide ? (
                      <button
                        type="button"
                        className="us-btn us-btn--outline"
                        disabled={busyId !== null}
                        onClick={() => void act(item, "decline")}
                      >
                        {item.requestedByYou ? "Withdraw" : "Decline"}
                      </button>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
            {/* Beside the table, not in it: a table may hold only rows. */}
            {loading && items.length === 0 ? (
              <p className="us-loading" role="status">
                Loading the requests.
              </p>
            ) : null}
            {!loading && !error && !loadError && items.length === 0 ? (
              <p className="us-loading" role="status">
                No corrections are waiting for approval.
              </p>
            ) : null}

            {nextCursor ? (
              <button type="button" className="us-btn us-btn--outline" disabled={loading} onClick={() => void load(nextCursor)}>
                {loading ? "Loading…" : "Load more"}
              </button>
            ) : null}
          </>
        )}
      </div>

      {confirming ? (
        <DobApproveConfirmDialog
          name={confirming.userDisplayName}
          before={confirming.ageTierBefore}
          after={confirming.ageTierAfter}
          onConfirm={() => void act(confirming, "approve")}
          onCancel={() => setConfirming(null)}
          returnFocusTo={openerRef}
        />
      ) : null}
    </>
  );
}
