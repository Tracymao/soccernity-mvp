// Settings / Roles — Figma node 1658:2303.
//
// Real data: GET /admin/staff (Build Plan Section 4.8, built by
// feat/admin-role-management). AdminRolesGuard('superadmin') on the
// whole backend endpoint, GET included — an editor OR moderator token
// gets a real 403, so this screen (and its "Edit" destination) is only
// reachable by a superadmin token. Mirrors ModerationQueuePage.tsx's own
// real-data pattern; see admin-staff-roles/README.md for the full guard
// reasoning.
//
// "Deactivate account" (B-058, Decision Log #472; renamed from "Remove account" by Decision Log #876) -- PATCH
// /admin/staff/:id/status { status: "deactivated" }: the account and its history are kept, it can no longer sign in, and it can be
// reactivated. The row's Delete link is the permanent removal (Decision Log #864, DELETE /admin/staff/:id) and is unchanged.
//
// "Add Role" opens AddRolePage (B-057, POST /admin/staff, PR #340, Decision
// Log #191). "Delete Role" remains a disclosed stub: there is still no
// DELETE /admin/staff/:id. Reassigning an EXISTING admin's role, or
// setting their accountStatus, happens via "Edit".
//
// The Status column (feat/admin-staff-status, Decision Log #193) reads
// accountStatus straight off the same AdminStaffListItem this page's
// GET /admin/staff already fetches — no second request. Reassigning it
// happens on EditRolePage, not inline here.
import { Link, useLocation } from "react-router";
import { useState } from "react";
import AdminPageHeader from "../../layout/AdminPageHeader";
import { listStaff, roleLabel, staffRowAllows, type AdminStaffListItem } from "../../api/adminStaff";
import { SUPERADMIN_ROLE, can } from "../../auth/adminRoles";
import { useOptionalAdminAuth } from "../../auth/AdminAuthContext";
import { useAsyncData } from "./settingsShared";
import DeactivateAccountDialog, { type DeactivateDialogKind } from "./DeactivateAccountDialog";
import SendResetLinkDialog, { RESET_COULD_NOT_SEND, RESET_SENT, type ResetLinkOutcome } from "./SendResetLinkDialog";
import "./settings.css";
import "./deactivateAccount.css";
import "./passwordReset.css";

interface RowProps {
  admin: AdminStaffListItem;
  /** Whether to offer Deactivate account on THIS row: the API's `actionsAllowed.deactivate` hint, else the one rule in auth/adminRoles.ts. */
  canRemove: boolean;
  onRemove: (admin: AdminStaffListItem) => void;
  /** TRN-4O3: only the API's `actionsAllowed.sendPasswordReset === true` offers Send password reset link on this row. */
  canSendReset: boolean;
  onSendReset: (admin: AdminStaffListItem) => void;
}

function StaffRow({ admin, canRemove, onRemove, canSendReset, onSendReset }: RowProps) {
  const removed = admin.accountStatus === "deactivated";
  return (
    <div className={`rl-table__row${removed ? " rl-table__row--removed" : ""}`}>
      <span className="rl-name-cell">
        <span className="rl-cell--primary rl-cell--truncate" title={admin.email}>
          {admin.fullName}
        </span>
        {removed ? <span className="rl-pill rl-pill--soft rl-pill--keep-case">Deactivated</span> : null}
      </span>
      <span>
        <span className={`rl-pill rl-pill--keep-case ${admin.role === SUPERADMIN_ROLE ? "rl-pill--strong" : "rl-pill--soft"}`}>
          {roleLabel(admin.role)}
        </span>
      </span>
      <span>
        {/* accountStatus (Decision Log #193/feat/admin-staff-status) —
            same strong=active/soft=otherwise convention UsersPage.tsx's
            own accountStatus pill already uses. */}
        <span className={`rl-pill ${admin.accountStatus === "active" ? "rl-pill--strong" : "rl-pill--soft"}`}>
          {admin.accountStatus}
        </span>
      </span>
      <span>
        {/* twoFactorEnabled (backend/two-factor-api-codes): the word is always shown, not only the colour. */}
        <span
          className={`rl-pill rl-pill--keep-case ${admin.twoFactorEnabled ? "rl-pill--soft" : "rl-pill--neutral"}`}
        >
          {admin.twoFactorEnabled ? "On" : "Off"}
        </span>
      </span>
      <span className="rl-row-actions">
        <Link to={`/settings/roles/edit/${admin.id}`} state={{ admin }} className="rl-link">
          Edit
        </Link>
        <span aria-hidden> · </span>
        <Link to={`/settings/roles/delete/${admin.id}`} state={{ admin }} className="rl-link">
          Delete
        </Link>
        {canRemove && !removed ? (
          <button
            type="button"
            className="rl-btn rl-btn--outline rl-btn--sm"
            aria-label={`Deactivate account: ${admin.fullName}`}
            onClick={() => onRemove(admin)}
          >
            Deactivate account
          </button>
        ) : null}
        {canSendReset && !removed ? (
          <button
            type="button"
            className="rl-btn rl-btn--outline rl-btn--sm"
            aria-label={`Send password reset link: ${admin.fullName}`}
            onClick={() => onSendReset(admin)}
          >
            Send password reset link
          </button>
        ) : null}
      </span>
    </div>
  );
}

export default function SettingsRolesPage() {
  const { data, loading, error, reload } = useAsyncData(() => listStaff({ limit: 50 }));

  const [extraItems, setExtraItems] = useState<AdminStaffListItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const auth = useOptionalAdminAuth();
  // Decision Log #864: set by the Remove this staff account page on success.
  const accountRemoved = Boolean((useLocation().state as { accountRemoved?: boolean } | null)?.accountRemoved);
  // Per row (TRN-4D): an admin may remove an editor, moderator or coordinator account but never an admin or super admin one; the
  // API's `actionsAllowed.deactivate` hint decides, and before the profile has loaded the server decides.
  const callerRole = auth?.admin?.role;
  const rowCanRemove = (a: AdminStaffListItem) => callerRole === undefined || (can.manageStaff(callerRole) && staffRowAllows(callerRole, a, "deactivate"));
  const myId = auth?.admin?.id;

  // Rows deactivated in this session (id -> the updated row the server returned), the dialog, and the Done banner.
  const [removedRows, setRemovedRows] = useState<Record<string, AdminStaffListItem>>({});
  const [dialog, setDialog] = useState<{ admin: AdminStaffListItem; kind: DeactivateDialogKind } | null>(null);
  const [removedName, setRemovedName] = useState<string | null>(null);
  // TRN-4O3: the reset-link dialog and its result line. Held in memory only; nothing about a reset is written to browser storage.
  const [resetFor, setResetFor] = useState<AdminStaffListItem | null>(null);
  const [resetResult, setResetResult] = useState<ResetLinkOutcome | null>(null);

  const items = (data ? [...data.items, ...extraItems] : []).map((a) => removedRows[a.id] ?? a);

  function openRemove(admin: AdminStaffListItem) {
    // Your own row: the dialog explains and never calls the server (a client rule, see DeactivateAccountDialog).
    setDialog({ admin, kind: admin.id === myId ? "own" : "confirm" });
  }

  function openSendReset(admin: AdminStaffListItem) {
    setResetResult(null);
    setResetFor(admin);
  }

  function handleResetResult(outcome: ResetLinkOutcome) {
    setResetResult(outcome);
    setResetFor(null);
  }

  function handleDeactivated(updated: AdminStaffListItem) {
    // Keep the name the admin was shown if the answer carries none.
    const name = updated.fullName || dialog?.admin.fullName || "";
    setRemovedRows((prev) => ({ ...prev, [updated.id]: { ...updated, accountStatus: "deactivated" } }));
    setRemovedName(name);
    setDialog(null);
  }
  const effectiveCursor = extraItems.length > 0 ? cursor : data?.nextCursor ?? null;

  async function loadMore() {
    if (!effectiveCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await listStaff({ cursor: effectiveCursor, limit: 50 });
      setExtraItems((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <>
      <AdminPageHeader title="Roles" />
      <div className="rl-page">
        <div className="rl-action-row">
          <Link to="/settings/points-caps" className="rl-link">
            Daily point caps
          </Link>
          <Link to="/settings/roles/new" className="rl-btn rl-btn--primary">
            Add Role
          </Link>
        </div>

        <p className="rl-note">
          A role change applies at the person’s next sign-in. An already-active
          session keeps its current permissions until it refreshes. Only a super admin can create,
          change or deactivate an admin or super admin account. Demoting the last active
          superadmin is rejected, since there would then be no way to promote anyone back.
        </p>

        {accountRemoved ? (
          <p className="rl-success" role="status">
            Account removed.
          </p>
        ) : null}

        {removedName ? (
          <div className="rl-callout" role="status">
            <span className="rl-callout__bar" aria-hidden />
            <div>
              <p>
                <strong>Account deactivated</strong>
              </p>
              <p>{removedName} can no longer sign in. Their account and history are kept.</p>
            </div>
          </div>
        ) : null}

        {resetResult ? (
          <p className={`rl-notice${resetResult.kind === "sent" ? "" : " rl-notice--alert"}`} role={resetResult.kind === "sent" ? "status" : "alert"}>
            {resetResult.kind === "sent" ? RESET_SENT(resetResult.name) : resetResult.kind === "refused" ? resetResult.message : RESET_COULD_NOT_SEND}
          </p>
        ) : null}

        {loading ? <p className="rl-loading">Loading staff accounts…</p> : null}
        {error ? (
          <p className="rl-error" role="alert">
            {error}{" "}
            <button type="button" className="rl-link" onClick={reload}>
              Try again
            </button>
          </p>
        ) : null}

        {!loading && !error && items.length === 0 ? (
          <div className="rl-card">
            <h2 className="rl-card__title">No staff accounts</h2>
            <p className="rl-note">Nothing to show yet.</p>
          </div>
        ) : null}

        {items.length > 0 ? (
          <div className="rl-table">
            <div className="rl-table__row rl-table__row--head">
              <span>Name</span>
              <span>Role</span>
              <span>Status</span>
              <span>Two-factor</span>
              <span>Actions</span>
            </div>
            {items.map((a) => (
              <StaffRow
                key={a.id}
                admin={a}
                canRemove={rowCanRemove(a)}
                onRemove={openRemove}
                canSendReset={a.actionsAllowed?.sendPasswordReset === true && a.id !== myId}
                onSendReset={openSendReset}
              />
            ))}
          </div>
        ) : null}

        {effectiveCursor && !loading ? (
          <button type="button" className="rl-btn rl-btn--outline rl-btn--sm" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        ) : null}
      </div>
      {resetFor ? <SendResetLinkDialog admin={resetFor} onResult={handleResetResult} onClose={() => setResetFor(null)} /> : null}
      {dialog ? (
        <DeactivateAccountDialog
          admin={dialog.admin}
          kind={dialog.kind}
          onDeactivated={handleDeactivated}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}
