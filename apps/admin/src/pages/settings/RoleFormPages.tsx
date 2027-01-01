// Add / Edit / Delete Role — Figma nodes 1658:2456, 1658:2592, 5403:7205.
//
// Real data (Edit only): PATCH /admin/staff/:id/role (Build Plan Section
// 4.8, built by feat/admin-role-management) reassigns AdminUser.role;
// PATCH /admin/staff/:id/status (feat/admin-staff-status, Decision Log
// #193) sets AdminUser.accountStatus (active/deactivated) — deactivating
// revokes every existing session for that admin and (a 409) is refused
// if the target is the last active superadmin, mirroring the role
// endpoint's own last-active-superadmin guard; PATCH
// /admin/users/:id/child-safety-vetting
// (schema/report-severity-escalation-admin-vetting-application) records
// — but does NOT itself perform — child-safety vetting for that admin.
// All three are AdminRolesGuard('superadmin')-only; see
// admin-staff-roles/README.md's "Response shape" section for why the
// vetting fields ride along on GET/PATCH /admin/staff's own response
// even though this module doesn't write them.
//
// AddRolePage lives in AddRolePage.tsx (B-057: POST /admin/staff, PR #340,
// Decision Log #191, is wired) and is re-exported below so the route table
// and tests keep importing it from here. DeleteRolePage is real now
// (sprint-6/admin-remove-staff-account, Decision Log #864): DELETE
// /admin/staff/:id removes the staff account and keeps its history. The
// button is navy, not red — no destructive token (CLAUDE.md non-negotiable #3).
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import {
  ADMIN_ROLE_DETAILS,
  assignableRolesFor,
  findStaffById,
  getStaffDisplayName,
  removeStaffAccount,
  roleLabel,
  staffErrorMessage,
  staffRowAllows,
  updateAdminRole,
  updateAdminStatus,
  type AdminStaffListItem,
  type AdminStaffRole,
} from "../../api/adminStaff";
import { setChildSafetyVetting } from "../../api/adminStaffVetting";
import { SUPERADMIN_ONLY_MESSAGE, can, useAdminRole } from "../../auth/adminRoles";
import { useOptionalAdminAuth } from "../../auth/AdminAuthContext";
import ResetTwoFactorCard from "../two-factor/ResetTwoFactorCard";
import ConfirmStepDialog from "../../components/ConfirmStepDialog";
import DeactivateAccountDialog from "./DeactivateAccountDialog";
import { formatDateTime } from "./settingsShared";
import "./settings.css";

export { default as AddRolePage } from "./AddRolePage";

type LoadState = "loading" | "loaded" | "not-found" | "error";

export function EditRolePage() {
  const { id = "" } = useParams();
  const location = useLocation() as { state?: { admin?: AdminStaffListItem } };
  const navigate = useNavigate();
  const viewerRole = useAdminRole();
  const myId = useOptionalAdminAuth()?.admin?.id;

  const [admin, setAdmin] = useState<AdminStaffListItem | null>(location.state?.admin ?? null);
  const [loadState, setLoadState] = useState<LoadState>(admin ? "loaded" : "loading");

  const [role, setRole] = useState<AdminStaffRole>(admin?.role ?? "editor");
  const [savingRole, setSavingRole] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [roleSaved, setRoleSaved] = useState(false);

  // The name (or, failing that, the email) of whoever recorded the vetting, never their internal id. Left empty until
  // it is found, and if it cannot be found the sentence just says when.
  const [vettedByLabel, setVettedByLabel] = useState<string | null>(null);
  const vettedById = admin?.vettedByAdminId ?? null;
  useEffect(() => {
    setVettedByLabel(null);
    if (!vettedById) return;
    let cancelled = false;
    getStaffDisplayName(vettedById)
      .then((found) => {
        if (!cancelled) setVettedByLabel(found.displayName);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [vettedById]);

  const [vettingBusy, setVettingBusy] = useState(false);
  // Marking someone AS vetted asks first; clearing the record does not.
  const [confirmingDeactivate, setConfirmingDeactivate] = useState(false);
  const [confirmingVetting, setConfirmingVetting] = useState(false);
  const vettingButton = useRef<HTMLButtonElement>(null);
  const [vettingError, setVettingError] = useState<string | null>(null);

  const [statusBusy, setStatusBusy] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    if (admin) return;
    let cancelled = false;
    findStaffById(id)
      .then((found) => {
        if (cancelled) return;
        if (found) {
          setAdmin(found);
          setRole(found.role);
          setLoadState("loaded");
        } else {
          setLoadState("not-found");
        }
      })
      .catch(() => {
        if (!cancelled) setLoadState("error");
      });
    return () => {
      cancelled = true;
    };
    // Only re-runs if `id` changes — `admin` is intentionally excluded so
    // a successful save/toggle below doesn't trigger a refetch.
  }, [id]);

  const backLink = (
    <div className="rl-back">
      <Link to="/settings">← Roles</Link>
    </div>
  );

  async function handleSaveRole() {
    setRoleError(null);
    setRoleSaved(false);
    setSavingRole(true);
    try {
      const updated = await updateAdminRole(id, role);
      setAdmin(updated);
      setRole(updated.role);
      setRoleSaved(true);
    } catch (err) {
      setRoleError(staffErrorMessage(err, "Couldn't update this role."));
    } finally {
      setSavingRole(false);
    }
  }

  async function handleToggleVetting() {
    if (!admin) return;
    setVettingError(null);
    setVettingBusy(true);
    const next = !admin.childSafetyVetted;
    try {
      const updated = await setChildSafetyVetting(id, next);
      // Merge only the vetting-specific fields this endpoint actually
      // owns — id/email/fullName/role come from AdminStaffListItem's own
      // wider (and more precisely typed) shape and are left untouched.
      setAdmin((prev) =>
        prev
          ? {
              ...prev,
              childSafetyVetted: updated.childSafetyVetted,
              vettedAt: updated.vettedAt,
              vettedByAdminId: updated.vettedByAdminId,
            }
          : prev,
      );
    } catch (err) {
      setVettingError(staffErrorMessage(err, "Couldn't update the vetting record."));
    } finally {
      setVettingBusy(false);
    }
  }

  // Deactivating goes through DeactivateAccountDialog, as on the Roles list; only reactivating is a single press.
  async function handleReactivate() {
    if (!admin) return;
    setStatusError(null);
    setStatusBusy(true);
    try {
      const updated = await updateAdminStatus(id, "active");
      setAdmin(updated);
    } catch (err) {
      setStatusError(staffErrorMessage(err, "Couldn't update this account's status."));
    } finally {
      setStatusBusy(false);
    }
  }

  if (loadState === "loading") {
    return (
      <>
        <AdminPageHeader title="Edit role" />
        <div className="rl-page">
          {backLink}
          <p className="rl-loading">Loading this admin account…</p>
        </div>
      </>
    );
  }

  if (loadState === "not-found" || loadState === "error" || !admin) {
    return (
      <>
        <AdminPageHeader title="Edit role" />
        <div className="rl-page">
          {backLink}
          <div className="rl-card">
            <h2 className="rl-card__title">Admin account not found</h2>
            <p className="rl-note">
              {loadState === "error"
                ? "Couldn't load this admin account. Please try again from the Roles list."
                : "This admin account isn't in the first 250 staff records. Open it directly from the Roles list instead of a bookmarked link."}
            </p>
            <div className="rl-action-row">
              <button type="button" className="rl-btn rl-btn--primary" onClick={() => navigate("/settings")}>
                Back to Roles
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // What this viewer may do to THIS row: the API's `actionsAllowed` hint, else the one rule in auth/adminRoles.ts.
  const mayChangeRole = staffRowAllows(viewerRole, admin, "changeRole");
  const mayDeactivate = staffRowAllows(viewerRole, admin, "deactivate");
  const mayResetTwoFactor = staffRowAllows(viewerRole, admin, "resetTwoFactor");
  // Remove account (Decision Log #864): superadmin only; hidden for your own account and for the last active super admin, with a
  // one-line reason instead. Before the viewer's profile has loaded nothing is known, so the server decides.
  const isSelf = admin.id === myId;
  const removeReason = isSelf ? "self" : admin.removeBlockedReason ?? null;
  const mayRemove = viewerRole === undefined || viewerRole === "superadmin";
  const roleOptions = Array.from(new Set([admin.role, ...assignableRolesFor(viewerRole, admin)]));

  return (
    <>
      <AdminPageHeader title="Edit role" />
      <div className="rl-page">
        {backLink}

        <div className="rl-card">
          <h2 className="rl-card__title">Account</h2>
          <div className="rl-field-row">
            <span className="rl-field-row__label">Name</span>
            <span className="rl-field-row__value">{admin.fullName}</span>
          </div>
          <div className="rl-field-row">
            <span className="rl-field-row__label">Email</span>
            <span className="rl-field-row__value">{admin.email}</span>
          </div>

          <label className="rl-field">
            <span>Role</span>
            <select value={role} onChange={(e) => setRole(e.target.value as AdminStaffRole)} disabled={savingRole || !mayChangeRole}>
              {roleOptions.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </select>
          </label>
          <p className="rl-note" data-testid="role-sentence">
            {ADMIN_ROLE_DETAILS[role]?.sentence}
          </p>
          {!mayChangeRole ? (
            <p className="rl-note" data-testid="superadmin-only-note">
              {SUPERADMIN_ONLY_MESSAGE}
            </p>
          ) : (
            <p className="rl-note">A role change applies at the person’s next sign-in.</p>
          )}

          {roleError ? (
            <p className="rl-error" role="alert">
              {roleError}
            </p>
          ) : null}
          {roleSaved && !roleError ? <p className="rl-success">Role updated. It applies at {admin.fullName}’s next sign-in.</p> : null}

          <div className="rl-action-row">
            <button type="button" className="rl-btn rl-btn--primary" onClick={handleSaveRole} disabled={savingRole || !mayChangeRole}>
              {savingRole ? "Saving…" : "Submit"}
            </button>
          </div>
        </div>

        <div className="rl-card">
          <h2 className="rl-card__title">Account status</h2>

          <div className="rl-callout">
            <span className="rl-callout__bar" aria-hidden />
            <p>
              Deactivating this account signs it out of every existing session immediately and
              blocks it from logging back in until it's reactivated. Only a superadmin may set or
              clear this.
            </p>
          </div>

          <span className={`rl-pill ${admin.accountStatus === "active" ? "rl-pill--strong" : "rl-pill--soft"}`}>
            {admin.accountStatus}
          </span>

          {statusError ? (
            <p className="rl-error" role="alert">
              {statusError}
            </p>
          ) : null}

          {isSelf && admin.accountStatus === "active" ? (
            <p className="rl-note" data-testid="deactivate-blocked-note">
              You can’t deactivate your own account. Ask another super admin to deactivate it.
            </p>
          ) : (
            <div className="rl-action-row">
              <button
                type="button"
                className="rl-btn rl-btn--outline"
                onClick={() => {
                  if (admin.accountStatus === "active") {
                    setStatusError(null);
                    setConfirmingDeactivate(true);
                  } else {
                    void handleReactivate();
                  }
                }}
                disabled={statusBusy || !mayDeactivate}
              >
                {statusBusy
                  ? "Updating…"
                  : admin.accountStatus === "active"
                    ? "Deactivate account"
                    : "Reactivate account"}
              </button>
            </div>
          )}
        </div>

        {/* B-271: the card order follows the follow-up frames (Figma 6907:34127): Account, Account status,
            Two-factor, Child safety vetting. twoFactorEnabled comes from the staff item (router state from the
            Roles list, or the fallback list fetch); after a reset the page flips it to false so the card shows Off. */}
        {mayResetTwoFactor ? (
        <ResetTwoFactorCard
          adminId={id}
          adminName={admin.fullName}
          twoFactorEnabled={admin.twoFactorEnabled}
          onTwoFactorOff={() => setAdmin((prev) => (prev ? { ...prev, twoFactorEnabled: false } : prev))}
        />
        ) : null}

        {mayRemove ? (
          <div className="rl-card">
            <h2 className="rl-card__title">Remove account</h2>
            {removeReason === "self" ? (
              <p className="rl-note" data-testid="remove-blocked-note">
                You can't remove your own account. Ask another super admin to do it.
              </p>
            ) : removeReason === "last_superadmin" ? (
              <p className="rl-note" data-testid="remove-blocked-note">
                This is the last active super admin account, so it can't be removed.
              </p>
            ) : (
              <>
                <p className="rl-note">
                  Signs this person out everywhere and removes their access. Their articles and past decisions stay.
                </p>
                <div className="rl-action-row">
                  <Link to={`/settings/roles/delete/${admin.id}`} state={{ admin }} className="rl-btn rl-btn--outline">
                    Remove account
                  </Link>
                </div>
              </>
            )}
          </div>
        ) : null}

        {/* Recording vetting names @SuperadminOnly() on the API: the admin is refused, so only a super admin is shown the control. */}
        {can.recordVetting(viewerRole) || viewerRole === undefined ? (
        <div className="rl-card">
          <h2 className="rl-card__title">Child safety vetting</h2>

          <div className="rl-callout">
            <span className="rl-callout__bar" aria-hidden />
            <p>
              This records that a real-world DBS/background check has been completed for this
              staff member <strong>outside of Soccernity's systems</strong>. Toggling it performs
              no verification of its own. Only a superadmin may set or clear it.
            </p>
          </div>

          <span className={`rl-pill ${admin.childSafetyVetted ? "rl-pill--strong" : "rl-pill--soft"}`}>
            {admin.childSafetyVetted ? "Vetted" : "Not vetted"}
          </span>

          {admin.childSafetyVetted ? (
            <p className="rl-note">
              Recorded {formatDateTime(admin.vettedAt)}
              {vettedByLabel ? ` by ${vettedByLabel}` : ""}.
            </p>
          ) : (
            <p className="rl-note">No vetting record is on file for this staff member.</p>
          )}

          {vettingError ? (
            <p className="rl-error" role="alert">
              {vettingError}
            </p>
          ) : null}

          <div className="rl-action-row">
            <button
              type="button"
              className="rl-btn rl-btn--outline"
              ref={vettingButton}
              onClick={() => (admin.childSafetyVetted ? void handleToggleVetting() : setConfirmingVetting(true))}
              disabled={vettingBusy}
            >
              {vettingBusy ? "Updating…" : admin.childSafetyVetted ? "Clear vetting record" : "Mark as vetted"}
            </button>
          </div>
        </div>
        ) : null}
      </div>
      {confirmingDeactivate ? (
        <DeactivateAccountDialog
          admin={admin}
          kind="confirm"
          onDeactivated={(updated) => {
            setAdmin(updated);
            setConfirmingDeactivate(false);
          }}
          onClose={() => setConfirmingDeactivate(false)}
        />
      ) : null}
      {confirmingVetting ? (
        <ConfirmStepDialog
          title={`Mark ${admin.fullName} as child-safety vetted?`}
          confirmLabel="Mark as vetted"
          returnFocusTo={vettingButton}
          onCancel={() => setConfirmingVetting(false)}
          onConfirm={() => {
            setConfirmingVetting(false);
            void handleToggleVetting();
          }}
        >
          Only do this once Soccernity has completed its own checks on this person. This lets them see and act on children’s details.
        </ConfirmStepDialog>
      ) : null}
    </>
  );
}

// /settings/roles/delete/:id — "Remove this staff account?" (Decision Log #864). The name comes from the Edit page's router state,
// else the same bounded list fetch the Edit page falls back to. Success returns to the Roles list with a quiet line.
export function DeleteRolePage() {
  const { id = "" } = useParams();
  const location = useLocation() as { state?: { admin?: AdminStaffListItem } };
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<AdminStaffListItem | null>(location.state?.admin ?? null);
  const [loadState, setLoadState] = useState<LoadState>(admin ? "loaded" : "loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (admin) return;
    let cancelled = false;
    findStaffById(id)
      .then((found) => {
        if (cancelled) return;
        if (found) {
          setAdmin(found);
          setLoadState("loaded");
        } else setLoadState("not-found");
      })
      .catch(() => {
        if (!cancelled) setLoadState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [id, admin]);

  async function handleRemove() {
    setError(null);
    setBusy(true);
    try {
      await removeStaffAccount(id);
      navigate("/settings", { state: { accountRemoved: true } });
    } catch (err) {
      setError(staffErrorMessage(err, "Couldn't remove this account."));
      setBusy(false);
    }
  }

  const back = (
    <div className="rl-back">
      <Link to="/settings">← Roles</Link>
    </div>
  );

  if (loadState !== "loaded" || !admin) {
    return (
      <>
        <AdminPageHeader title="Remove this staff account?" />
        <div className="rl-page">
          {back}
          {loadState === "loading" ? (
            <p className="rl-loading">Loading this account…</p>
          ) : (
            <div className="rl-card">
              <p className="rl-note">
                {loadState === "error"
                  ? "Couldn't load this account."
                  : "This account isn't in the Roles list. It may already have been removed."}
              </p>
              <div className="rl-action-row">
                <button type="button" className="rl-btn rl-btn--primary" onClick={() => navigate("/settings")}>
                  Back to Roles
                </button>
              </div>
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <AdminPageHeader title="Remove this staff account?" />
      <div className="rl-page">
        {back}
        <div className="rl-card">
          <p className="rl-note" data-testid="remove-body">
            {admin.fullName} will be signed out everywhere and lose all access. Their articles and past decisions stay, shown as “Former
            staff member”. This can’t be undone.
          </p>
          {error ? (
            <p className="rl-error" role="alert">
              {error} <button type="button" className="rl-link" onClick={handleRemove} disabled={busy}>Try again</button>
            </p>
          ) : null}
          <div className="rl-action-row">
            <button type="button" className="rl-btn rl-btn--primary" onClick={handleRemove} disabled={busy} aria-busy={busy}>
              {busy ? "Removing…" : "Remove account"}
            </button>
            <Link to={`/settings/roles/edit/${admin.id}`} state={{ admin }} className="rl-btn rl-btn--outline">
              Cancel
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
