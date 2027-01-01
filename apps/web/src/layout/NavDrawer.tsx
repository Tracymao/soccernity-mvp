// Mobile Navigation Drawer -- the canonical mobile-web primary nav
// (Decision Log #162). Opened by the header avatar on mobile viewports.
// Figma source: "Navigation Drawer -- Mobile" COMPONENT (node
// 5870:10689, "Soccernity-MVP" file weZWWqggy9j13eX8bhFgs6).
//
// A left slide-in panel over a scrim; tapping the scrim (or pressing
// Escape) closes it, matching the Figma component's own ON_CLICK ->
// CLOSE on the scrim.
//
// APPSHELL (Decision Log #772): it behaves like the dialog it declares itself to be.
//   - Focus moves into it on open (the identity link, or Login when logged out), Tab and Shift+Tab stay inside
//     it (the scrim button counts as a stop), and focus returns to the button that opened it on close
//     (lib/useFocusTrap.ts).
//   - Escape closes it: one keydown listener on the document, only while the drawer is mounted.
//   - The page behind does not scroll: the sn-scroll-locked class (AppShell.css) is on <html> while it is open
//     and comes off on close, so the previous overflow comes back by itself.
//   - The panel slides in over 240ms and out over 150ms, the scrim fades (transform and opacity only). Closing
//     by Escape or the scrim plays that exit before `onClose` unmounts the drawer (on animationend, with a
//     200ms timer as a backstop). Where the environment has no matchMedia or the person asked for reduced
//     motion it closes at once. Choosing a row navigates, and the route change unmounts the drawer straight
//     away (Header closes every overlay on a route change), so a row has no exit animation.
//
// Identity block (Decision Log #168): the signed-in user's real
// displayName + the default avatar (Decision Log #932), fetched once by Header via
// getUser(accessToken, sub) and passed in as `profile`.
//   - No @handle / username row: there is no such field on UserProfile
//     and no backend column for it (Decision Log #58) -- the "@christine001"
//     in the Figma frame is decorative. Name is rendered as a single line.
//   - `profile` is null while Header's fetch is in flight, and stays null
//     if that fetch fails -- either way this falls back to the generic
//     "Signed in" row, so the drawer's navigation always works.
//   - DECISION LOG #287/#288: the identity block IS the profile entry
//     point -- there is no separate "Nav -- Profile" row anymore. Wrapped
//     in a NavLink to /profile, same onClick={requestClose} convention every
//     other drawer row uses, whether the fetch succeeded, is pending, or
//     failed.
//
// Groups / Settings have no route in src/app/router.tsx yet (Decision Log
// #166) -- rendered non-navigating and visibly disabled. Notifications
// now resolves (sprint-3/notification-centre-to-code, Decision Log #291)
// and carries the same real unread-count badge AccountDropdown shows,
// from the same Header-owned fetch.
import { useCallback, useEffect, useRef, useState } from "react";
import { NavLink } from "react-router";
import { topLevelLinkProps } from "../components/loading/usePageArrival";
import logoMark from "../assets/icons/soccernity-logo-mark.svg";
import logoMarkDark from "../assets/icons/dark/soccernity-logo-mark.svg";
import ThemedImg from "../components/ThemedImg/ThemedImg";
import type { UserProfile } from "../api/users";
import DefaultAvatar from "../components/DefaultAvatar/DefaultAvatar";
import { drawerNavItems, loggedOutDrawerNavItems } from "./navigation";
import { useFocusTrap } from "../lib/useFocusTrap";
import "../styles/socialControls.css";
import "./wordmark.css";
import "./NavDrawer.css";
import { prefersReducedMotionNow } from "../lib/accessibilityPrefs";

// No matchMedia (jsdom) counts as reduced, as before: the drawer closes at once.
function prefersReducedMotion(): boolean {
  return typeof window.matchMedia !== "function" || prefersReducedMotionNow();
}

/** The longest the exit animation may take before the drawer is unmounted anyway (the animation is 150ms). */
const CLOSE_BACKSTOP_MS = 200;

interface NavDrawerProps {
  /** Close the drawer (scrim tap / Escape / item chosen). */
  onClose: () => void;
  /** Clears the session and redirects -- owned by Header. */
  onLogout: () => void;
  /**
   * The signed-in user's profile, or null while Header's fetch is
   * pending / if it failed. Null => the generic "Signed in" fallback.
   */
  profile?: UserProfile | null;
  /** From Header's GET /notifications/unread-count fetch. */
  unreadCount?: number;
  /**
   * "logged-out" (FC4, B-178): the visitor drawer drawn in Figma pass K4 -- Login and Sign up
   * buttons instead of the identity block, only the sections a logged-out visitor can open,
   * no Log out. Defaults to the signed-in drawer.
   */
  variant?: "signed-in" | "logged-out";
}

export default function NavDrawer({
  onClose,
  onLogout,
  profile,
  unreadCount = 0,
  variant = "signed-in",
}: NavDrawerProps) {
  const loggedOut = variant === "logged-out";
  const navItems = loggedOut ? loggedOutDrawerNavItems : drawerNavItems;
  const dialogRef = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const finished = useRef(false);

  useFocusTrap({ containerRef: dialogRef, initialFocus: ".sn-drawer__identity, .sn-drawer__auth-button" });

  // The page behind does not scroll while the drawer is open.
  useEffect(() => {
    const root = document.documentElement;
    const alreadyLocked = root.classList.contains("sn-scroll-locked");
    root.classList.add("sn-scroll-locked");
    return () => {
      if (!alreadyLocked) root.classList.remove("sn-scroll-locked");
    };
  }, []);

  // The parent passes a fresh arrow every render; the latest one is read at call time so a re-render does not
  // restart the exit timer.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Unmounts the drawer (the parent's onClose), once.
  const finishClose = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onCloseRef.current();
  }, []);

  // Escape, the scrim and a row all come through here: play the exit, then unmount.
  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (prefersReducedMotion()) {
      finishClose();
      return;
    }
    setClosing(true);
  }, [finishClose]);

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(finishClose, CLOSE_BACKSTOP_MS);
    return () => window.clearTimeout(timer);
  }, [closing, finishClose]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") requestClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [requestClose]);

  const classes = ["sn-drawer", loggedOut ? "sn-drawer--logged-out" : "", closing ? "sn-drawer--closing" : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <div ref={dialogRef} className={classes} role="dialog" aria-modal="true" aria-label="Navigation">
      <button
        type="button"
        className="sn-drawer__scrim"
        aria-label="Close navigation"
        onClick={requestClose}
      />
      <div
        className="sn-drawer__panel"
        onAnimationEnd={(event) => {
          if (closing && event.target === event.currentTarget) finishClose();
        }}
      >
        <div className="sn-drawer__brand">
          <ThemedImg src={logoMark} darkSrc={logoMarkDark} alt="" width={22} height={22} />
          <span className="sn-drawer__wordmark sn-wordmark">Soccernity</span>
        </div>

        {loggedOut ? (
          <div className="sn-drawer__auth">
            <NavLink to="/login" className="sn-drawer__auth-button sn-drawer__auth-button--primary" onClick={requestClose}>
              Login
            </NavLink>
            <NavLink to="/signup" className="sn-drawer__auth-button sn-drawer__auth-button--outline" onClick={requestClose}>
              Sign up
            </NavLink>
          </div>
        ) : (
          <NavLink to="/profile" className="sn-drawer__identity" onClick={requestClose}>
            {profile ? (
              <>
                <span className="sn-drawer__avatar" aria-hidden="true">
                  <DefaultAvatar />
                </span>
                <span className="sn-drawer__name">{profile.publicName}</span>
              </>
            ) : (
              <>
                <span className="sn-drawer__avatar" aria-hidden="true" />
                <span className="sn-drawer__signed-in">Signed in</span>
              </>
            )}
          </NavLink>
        )}

        <nav className="sn-drawer__nav" aria-label="Primary">
          {navItems.map((item) =>
            item.available === false ? (
              <span
                key={item.to}
                className="sn-drawer__link sn-drawer__link--disabled"
                aria-disabled="true"
                title="Not available yet"
              >
                {item.label}
              </span>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                {...topLevelLinkProps()}
                className={({ isActive }) =>
                  isActive ? "sn-drawer__link sn-drawer__link--active" : "sn-drawer__link"
                }
                onClick={requestClose}
              >
                <span>{item.label}</span>
                {item.to === "/notifications" && unreadCount > 0 && (
                  <span className="sn-drawer__badge">{unreadCount}</span>
                )}
              </NavLink>
            ),
          )}
        </nav>

        {loggedOut ? null : (
          <>
            <div className="sn-drawer__divider" />

            <button type="button" className="sn-drawer__logout" onClick={onLogout}>
              Log out
            </button>
          </>
        )}
      </div>
    </div>
  );
}
