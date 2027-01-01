// Root layout: header chrome + routed page content.
//
// This is the single place F2-F6 don't need to touch to get the header/nav
// "for free" -- add a route in src/app/router.tsx as a child of the root
// route and it renders inside <main> here automatically.
import { Outlet } from "react-router";
import BackToTop from "../components/BackToTop/BackToTop";
import { BackToTopScrollProvider } from "../components/BackToTop/scrollTarget";
import { usePageArrival } from "../components/loading/usePageArrival";
import DeletionCancelledBanner from "../components/DeletionCancelledBanner/DeletionCancelledBanner";
import Header from "./Header";
import PageHeadingFallback from "./PageHeadingFallback";
import SkipLink from "./SkipLink";
import "./AppShell.css";

export default function AppShell() {
  const arrival = usePageArrival();

  return (
    <BackToTopScrollProvider>
      <div className="sn-app-shell">
        {/* Decision Log #772: first focusable element on every page; its target is the <main> below. */}
        <SkipLink />
        <Header />
        <main id="main" tabIndex={-1} className="sn-app-shell__content" {...arrival}>
          <PageHeadingFallback />
          <DeletionCancelledBanner />
          <Outlet />
        </main>
        {/* CH-H43: back-to-top arrow; route opt-outs live in components/BackToTop/backToTopRoutes.ts */}
        <BackToTop />
      </div>
    </BackToTopScrollProvider>
  );
}
