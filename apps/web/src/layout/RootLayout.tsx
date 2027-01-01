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
import { formatPageTitle, PageNameContext, PageTitleContext, SITE_NAME } from "../lib/pageTitle";
import { getSessionResetCount, subscribeSession } from "../lib/session";
import "../styles/viewTransitions.css";

// `routeTitle` is the current route's own name, read by TitledRootLayout (a data-router hook); null on the homepage.
export default function RootLayout({ routeTitle = null }: { routeTitle?: string | null }) {
  const resetCount = useSyncExternalStore(subscribeSession, getSessionResetCount, getSessionResetCount);
  const location = useLocation();
  const navigate = useNavigate();
  const keep = keepsScreenOnSessionReset(location.pathname);
  const [screen, setScreen] = useState({ resetCount, key: 0 });
  const clearing = screen.resetCount !== resetCount && !keep;

  // The tab title: what the loaded page says about itself, else the route's own name.
  const [loadedTitle, setLoadedTitle] = useState<string | null>(null);
  const pageName = loadedTitle ?? routeTitle;
  useEffect(() => {
    document.title = formatPageTitle(pageName);
  }, [pageName]);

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
        <PageTitleContext.Provider value={setLoadedTitle}>
          <PageNameContext.Provider value={pageName ?? SITE_NAME}>
            <Fragment key={screen.key}>
              <Outlet />
            </Fragment>
          </PageNameContext.Provider>
        </PageTitleContext.Provider>
      )}
    </>
  );
}
