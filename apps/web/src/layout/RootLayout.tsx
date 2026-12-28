// Page loader (Decision Log #581): code-only.
// The one root route, above both AppShell and AuthChrome, so the top progress
// bar is mounted once for every route and keeps its state across them.
//
// It also clears the screen when the session ends without the person ending it
// in this tab: another tab signed out, another account was signed in on this
// browser, or this tab's renewal was rejected (lib/session.ts,
// getSessionResetCount). Most pages read the token once and keep what they
// loaded, so the whole routed tree (header, menus, dialogs, page) is thrown away
// and mounted again for whoever is signed in now. Router state goes too, because
// it can carry private details (the other person in a conversation, an email
// address). The emailed-link pages (app/sessionResetRoutes.ts) are left as they
// are. A token renewal does not change the count, so nothing is rebuilt and typed input
// stays.
import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import { keepsScreenOnSessionReset } from "../app/sessionResetRoutes";
import RouteProgressBar from "../components/loading/RouteProgressBar";
import { getSessionResetCount, subscribeSession } from "../lib/session";
import "../styles/viewTransitions.css";

export default function RootLayout() {
  const resetCount = useSyncExternalStore(subscribeSession, getSessionResetCount, getSessionResetCount);
  const location = useLocation();
  const navigate = useNavigate();
  const keep = keepsScreenOnSessionReset(location.pathname);
  const [screen, setScreen] = useState({ resetCount, key: 0 });
  const clearing = screen.resetCount !== resetCount && !keep;

  // Runs after the old tree is gone (and its own cleanup has run): first drop the router state, then mount anew.
  useEffect(() => {
    if (screen.resetCount === resetCount) return;
    if (keep) {
      setScreen({ resetCount, key: screen.key });
    } else if (location.state !== null) {
      navigate(`${location.pathname}${location.search}${location.hash}`, { replace: true, state: null });
    } else {
      setScreen({ resetCount, key: screen.key + 1 });
    }
  }, [screen, resetCount, keep, location, navigate]);

  return (
    <>
      <RouteProgressBar />
      {!clearing && (
        <Fragment key={screen.key}>
          <Outlet />
        </Fragment>
      )}
    </>
  );
}
