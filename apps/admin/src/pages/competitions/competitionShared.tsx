// Labels and small pieces shared by the Competition screens. Layout and styles are the Contest admin's
// (ct-*), the dialog is the existing TwoFactorDialog; competitions.css only adds column widths.
import { useAdminAuth } from "../../auth/AdminAuthContext";
import { EDITOR_ROLE, SUPERADMIN_ROLE, roleMeetsGate } from "../../auth/adminRoles";
import type { CompetitionMechanism, CompetitionStatus, CompetitionType } from "../../api/competitions";
import "../contest/contest.css";
import "./competitions.css";

export const TYPE_LABELS: Record<CompetitionType, string> = {
  prediction: "Prediction",
  commentary: "Commentary",
};

export const MECHANISM_LABELS: Record<CompetitionMechanism, string> = {
  accuracy: "Accuracy-scored",
  community_vote: "Community vote",
  custom: "Custom",
};

export const STATUS_LABELS: Record<CompetitionStatus, string> = {
  draft: "Draft",
  open: "Open",
  closed: "Closed",
  scored: "Scored",
  judged: "Judged",
  published: "Published",
  cancelled: "Cancelled",
};

export function CompetitionStatusPill({ status }: { status: CompetitionStatus }) {
  return (
    <span className={`ct-pill ${status === "open" ? "ct-pill--strong" : "ct-pill--soft"}`}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

/** Editors, superadmins and the admin (who passes a gate that names superadmin) write; a moderator (or an unknown role) only reads. The server enforces it too. */
export function useCanManageCompetitions(): boolean {
  const { admin } = useAdminAuth();
  return roleMeetsGate(admin?.role, [EDITOR_ROLE, SUPERADMIN_ROLE]);
}

export function ErrorCallout({ message }: { message: string }) {
  return (
    <div className="ct-callout ct-callout--alert" role="alert">
      <span className="ct-callout__bar" aria-hidden />
      <p>{message}</p>
    </div>
  );
}
