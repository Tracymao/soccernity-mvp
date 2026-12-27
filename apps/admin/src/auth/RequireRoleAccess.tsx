// Sits inside the shell, around every screen (TRN-4D). A tournament coordinator who opens the Console's home goes to the landing.
// Any role that types the URL of a page it cannot use sees the Console's "no access" page instead of the page, so nothing of
// that page loads (auth/routeAccess.ts).
import { Navigate, Outlet, useLocation } from "react-router";
import NoAccessPage from "../pages/NoAccessPage";
import { isCoordinator, useRequiredAdminRole } from "./adminRoles";
import { COORDINATOR_LANDING, isHomePath, mayOpenPath } from "./routeAccess";

export default function RequireRoleAccess() {
  const role = useRequiredAdminRole();
  const { pathname } = useLocation();
  const coordinator = isCoordinator(role);
  if (coordinator && isHomePath(pathname)) return <Navigate to={COORDINATOR_LANDING} replace />;
  if (!mayOpenPath(role, pathname)) {
    return coordinator ? (
      <NoAccessPage homePath={COORDINATOR_LANDING} homeLabel="Go to Tournaments" />
    ) : (
      <NoAccessPage homePath="/dashboard" homeLabel="Go to the Dashboard" />
    );
  }
  return <Outlet />;
}
