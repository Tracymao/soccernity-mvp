// Sits inside the shell, around every screen (TRN-4D). A tournament coordinator who opens the Console's home goes to the landing;
// a coordinator who types the URL of any other page the role cannot use sees the Console's "no access" page. For every other
// role this renders the page it wraps (each page keeps its own gate).
import { Navigate, Outlet, useLocation } from "react-router";
import NoAccessPage from "../pages/NoAccessPage";
import { isCoordinator, useRequiredAdminRole } from "./adminRoles";
import { COORDINATOR_LANDING, isHomePath, mayOpenPath } from "./coordinatorFence";

export default function RequireRoleAccess() {
  const role = useRequiredAdminRole();
  const { pathname } = useLocation();
  if (!isCoordinator(role)) return <Outlet />;
  if (isHomePath(pathname)) return <Navigate to={COORDINATOR_LANDING} replace />;
  if (!mayOpenPath(role, pathname)) return <NoAccessPage homePath={COORDINATOR_LANDING} homeLabel="Go to Tournaments" />;
  return <Outlet />;
}
