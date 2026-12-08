// Route guard for every authenticated Admin Console screen.
//
//  - "loading"        → a minimal splash while GET /admin/profile settles
//  - "unauthenticated"→ redirect to /login, remembering where we were
//    headed so login can send the operator back
//  - "authenticated"  → render the protected tree
import { Navigate, Outlet, useLocation } from "react-router";
import { useAdminAuth } from "./AdminAuthContext";

export default function RequireAdminAuth() {
  const { status, signedOutDeliberately } = useAdminAuth();
  const location = useLocation();

  if (status === "loading") {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--sn-text-secondary)",
          fontSize: 14,
        }}
      >
        Loading the Admin Console…
      </div>
    );
  }

  if (status === "unauthenticated") {
    // A deliberate sign-out leaves no return path (TRN-4J2): the next person to sign in on this browser lands on
    // the dashboard, not on the previous person's page. An expired session still returns to where it was.
    return <Navigate to="/login" replace state={signedOutDeliberately ? null : { from: location.pathname + location.search }} />;
  }

  return <Outlet />;
}
