// Site header / chrome.
//
// Phase 2 of the founder-directed navbar correction (Decision Log #161).
// Structure and tokens follow the Figma Header COMPONENT_SET (node
// 2824:4309, "Soccernity-MVP" file weZWWqggy9j13eX8bhFgs6):
//   - "header 7" (2841:4104) -- logged-out: wordmark, search, icon nav,
//     Login button.
//   - "header 4" (2838:3502) -- logged-in: wordmark, search, icon nav,
//     messages icon, avatar.
//
// Auth state is read from the stored access token (src/lib/session.ts) --
// there is no AuthContext in this app yet (see that file's header
// comment). The header re-reads it on every navigation (via
// useLocation().key), so the login redirect and the logout redirect both
// flip the header between the two variants without a full reload.
//
// FC4 (Decision Log #408 item 8, B-178): at <= 820px the header is the Figma
// header 4 / header 7 -- mobile (K4 frames 6784:29454 / 6784:29476): logo, a
// search icon, then the messages glyph and avatar (signed in) or the Login
// button and a menu control (logged out). The nine-icon row and the search box
// are desktop only. Signed in, the avatar opens NavDrawer; logged out, the menu
// control opens NavDrawer's "logged-out" variant (the public sections plus
// Login and Sign up).
//
// The avatar opens two different real overlays by design (Decision Log
// #162): the account dropdown on desktop, the Navigation Drawer on
// mobile -- picked by useIsMobile().
//
// B-230 (Decision Log #417 item 2, #468): the avatar circle shows the default
// avatar (Decision Log #932, components/DefaultAvatar -- the same figure the drawer uses)
// when there is no approved picture, and the approved picture otherwise; see
// HeaderAvatarFace.tsx. It reads the same `profile` as NavDrawer below.
//
// Decision Log #168: when a session exists, Header fetches the signed-in
// user's profile once (getUser(accessToken, sub)) and passes it to
// NavDrawer for its identity block. The fetch is keyed on the access
// token, so it runs once per session -- not on every drawer open/close.
// A pending or failed fetch leaves `profile` null, which NavDrawer
// renders as its generic "Signed in" fallback.
//
// Decision Log #291 (sprint-3/notification-centre-to-code): Header also
// fetches the caller's unread notification count (GET
// /notifications/unread-count -- a single COUNT query, cheap enough for
// this) and re-fetches it on every navigation (keyed on
// [accessToken, location.key], unlike the profile fetch's once-per-
// session key) so the avatar dot and the account menus' badge reflect a
// notification just read on /notifications once the user navigates away
// from it. `unreadCount` drives both the avatar's "Has Unread" dot
// (Figma's Avatar component, Decision Log #99/#103; it was brand green
// until Decision Log #772, because the Figma semantic/alert token was not
// exposed to apps/web then -- it is now, --sn-semantic-alert, so the dot is
// the alert red the Figma Avatar draws) and the numeric badge on the account
// dropdown / drawer's Notification(s) row (Figma's navy count-pill,
// Decision Log #88).
//
// APPSHELL (Decision Log #772): the account menu is a plain list of links and a button
// (AccountDropdown.tsx), not an ARIA menu, so it needs no arrow keys. Escape closes it and returns focus to
// the avatar; a pointer press outside closes it; focus moving to another part of the page closes it. The
// avatar's accessible name carries the unread count, so the dot is never the only signal. The search icon
// link is rendered at every width (it is the phone search control, and from 821 to 1100px it replaces the
// search box, which does not fit beside nine 44px icons there); Header.css shows one or the other.
import { useEffect, useRef, useState, type FocusEvent, type FormEvent } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { topLevelLinkProps } from "../components/loading/usePageArrival";
import logoMark from "../assets/icons/soccernity-logo-mark.svg";
import logoMarkDark from "../assets/icons/dark/soccernity-logo-mark.svg";
import messagesIconDark from "../assets/icons/dark/messages.svg";
import ThemedImg from "../components/ThemedImg/ThemedImg";
import searchIcon from "../assets/icons/search.svg";
import messagesIcon from "../assets/icons/messages.svg";
import searchMobileIcon from "../assets/icons/search-mobile.svg";
import menuIcon from "../assets/icons/menu-hamburger.svg";
import { getUser, type UserProfile } from "../api/users";
import { getUnreadCount } from "../api/notifications";
import { decodeAccessToken } from "../lib/session";
import { subscribeOwnAvatar } from "../lib/ownAvatarSignal";
import { publishOwnPicture } from "../lib/ownPictureCopy";
import { publishOwnAccountLimits } from "../lib/ownAccountLimits";
import { useAuth } from "../lib/AuthContext";
import { primaryNavItems } from "./navigation";
import { useIsMobile } from "./useIsMobile";
import AccountDropdown from "./AccountDropdown";
import NavDrawer from "./NavDrawer";
import HeaderAvatarFace from "./HeaderAvatarFace";
import { useHeaderTip } from "./HeaderTip";
import "../styles/socialControls.css";
import "./wordmark.css";
import "./Header.css";

// The id of the desktop account menu, so the avatar button can point at it with aria-controls.
const ACCOUNT_MENU_ID = "sn-account-menu";

function avatarName(unreadCount: number): string {
  if (unreadCount <= 0) return "Account menu";
  return `Account menu, ${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`;
}

export default function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  // B-246: the in-memory session. useAuth() subscribes to the store, so this
  // re-renders on sign-in, on a token rotation and when ANOTHER tab signs out
  // (BroadcastChannel) -- not only on navigation.
  const { accessToken, signOut } = useAuth();
  const hasSession = Boolean(accessToken);

  const [menuOpen, setMenuOpen] = useState(false);
  // Desktop search box (Decision Log #568, code-only). The box mirrors the `q` of /search while that
  // page is open and is empty on every other route.
  const [searchText, setSearchText] = useState("");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const accountRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef<HTMLButtonElement>(null);
  // Decision Log #566: desktop-only name label under the nav icons, Messages and
  // the avatar (see HeaderTip.tsx). Nothing on mobile.
  const headerTip = useHeaderTip(!isMobile);
  const hideTip = headerTip.hide;

  useEffect(() => {
    if (location.pathname === "/search") {
      setSearchText(new URLSearchParams(location.search).get("q") ?? "");
    } else {
      setSearchText("");
    }
  }, [location.pathname, location.search]);

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = searchText.trim();
    // Same 2-character minimum as GET /search; shorter does nothing.
    if (trimmed.length < 2) return;
    navigate(`/search?q=${encodeURIComponent(trimmed)}`);
  }

  // Close any open overlay when the route changes or the session ends.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.key, hasSession]);

  // No "Account" label while the account menu is open.
  useEffect(() => {
    if (menuOpen) hideTip();
  }, [menuOpen, hideTip]);

  // Desktop account dropdown: close on a press outside the avatar + menu
  // wrapper (Decision Log #106; pointerdown added in #772 so a touch screen closes it on the touch, mousedown
  // kept for the pointers and tests that only send that), and on Escape, which also puts focus back on the
  // avatar. Mounted only while open, so no listener outlives the menu.
  useEffect(() => {
    if (!menuOpen || isMobile) return;
    function handlePointerDown(event: Event) {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      avatarRef.current?.focus();
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen, isMobile]);

  // Tabbing (or any focus move) from the open menu to somewhere else on the page closes it. Only a focus move
  // with a known destination counts: a press on the panel's own padding blurs with no destination and must
  // not close it, and a press outside is handled by the pointer listener above.
  function handleAccountBlur(event: FocusEvent<HTMLDivElement>) {
    if (!menuOpen || isMobile) return;
    const next = event.relatedTarget as Node | null;
    if (!next) return;
    if (avatarRef.current?.contains(next)) return;
    if (document.getElementById(ACCOUNT_MENU_ID)?.contains(next)) return;
    setMenuOpen(false);
  }

  // Fetch the signed-in user's profile once per session, for NavDrawer's
  // identity block (Decision Log #168). Keyed on the token itself: it
  // runs on login and is cleared on logout, but a plain navigation
  // (same token) does not refetch. A failure leaves `profile` null --
  // NavDrawer falls back to its generic "Signed in" row, navigation
  // still works.
  useEffect(() => {
    if (!accessToken) {
      setProfile(null);
      return;
    }
    const decoded = decodeAccessToken(accessToken);
    if (!decoded) {
      setProfile(null);
      return;
    }
    let cancelled = false;
    setProfile(null);
    getUser(accessToken, decoded.sub)
      .then((result) => {
        if (!cancelled) setProfile(result);
      })
      .catch(() => {
        if (!cancelled) setProfile(null);
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  // Decision Log #928: the profile page tells the header when the signed-in person's OWN picture changed
  // (upload, replace, remove, and the approved or rejected result of the check; lib/ownAvatarSignal.ts). The
  // signal carries the new avatar, so there is no request here: the header's own copy takes it and
  // HeaderAvatarFace draws it by the same rule as ever (only an approved picture; anything else shows what no
  // picture shows). A signal that arrives before the profile has loaded is ignored (no half-empty copy; the
  // load that follows already has the saved picture). Unsubscribes on unmount.
  useEffect(
    () =>
      subscribeOwnAvatar((avatar) => {
        setProfile((current) => (current ? { ...current, avatar } : current));
      }),
    [],
  );

  // Decision Log #934: the post box and the Final-week upload box draw the signed-in person's own approved picture
  // from THIS copy (lib/ownPictureCopy.ts), with the header's rule, so they follow the same loads and the same
  // #928 signal updates with no request of their own. Cleared when the header unmounts.
  useEffect(() => {
    publishOwnPicture(profile?.avatar);
  }, [profile]);
  useEffect(() => () => publishOwnPicture(null), []);

  // The same copy tells screens what this account can't do yet (lib/ownAccountLimits.ts).
  useEffect(() => {
    publishOwnAccountLimits(profile);
  }, [profile]);
  useEffect(() => () => publishOwnAccountLimits(null), []);

  // Re-fetched on every navigation (not just once per session, unlike the
  // profile fetch above) -- see the header comment for why.
  useEffect(() => {
    if (!accessToken) {
      setUnreadCount(0);
      return;
    }
    let cancelled = false;
    getUnreadCount(accessToken)
      .then((count) => {
        if (!cancelled) setUnreadCount(count);
      })
      .catch(() => {
        if (!cancelled) setUnreadCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken, location.key]);

  function handleLogout() {
    // B-017 / B-246: POST /auth/logout revokes the refresh cookie server-side
    // (best-effort, not awaited) and the in-memory token is cleared in this and
    // every other tab; the UI never waits on the network.
    signOut();
    setMenuOpen(false);
    navigate("/");
  }

  return (
    <header className={["sn-header", isMobile ? "sn-header--mobile" : "", hasSession ? "" : "sn-header--guest"].filter(Boolean).join(" ")}>
      <div className="sn-header__brand">
        <NavLink to="/" className="sn-header__logo-link" aria-label="Soccernity home" {...topLevelLinkProps()}>
          <ThemedImg src={logoMark} darkSrc={logoMarkDark} alt="" className="sn-header__logo-mark" width={32} height={32} />
          <span className="sn-header__wordmark sn-wordmark">Soccernity</span>
        </NavLink>
      </div>

      {/* Desktop (> 820 px): the search box and the nine-icon row. On mobile neither is
          rendered: the Figma mobile header (header 4 / header 7 -- mobile, FC4, B-178)
          draws the logo, a search icon and the account / Login controls only; the sections
          are reached through the Navigation Drawer. */}
      {!isMobile && (
        <>
          <form className="sn-header__search" role="search" onSubmit={handleSearchSubmit}>
            <img src={searchIcon} alt="" className="sn-header__search-icon sn-ink-icon" width={16} height={16} />
            {/* Enter goes to /search?q=... for signed-in and logged-out visitors alike; /search itself
                decides what a logged-out visitor sees (its log-in prompt). */}
            <input
              type="search"
              className="sn-header__search-input"
              placeholder="Search Soccernity"
              aria-label="Search Soccernity"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </form>

          <nav className="sn-header__nav" aria-label="Primary">
            <ul className="sn-header__nav-list">
              {primaryNavItems.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    aria-label={item.label}
                    {...topLevelLinkProps()}
                    {...headerTip.bind(item.label)}
                    className={({ isActive }) =>
                      isActive ? "sn-header__nav-link sn-header__nav-link--active" : "sn-header__nav-link"
                    }
                  >
                    <span
                      className={
                        item.tinted
                          ? "sn-header__nav-icon sn-header__nav-icon--tinted"
                          : "sn-header__nav-icon"
                      }
                    >
                      <ThemedImg
                        src={item.icon}
                        darkSrc={item.darkIcon}
                        className={item.darkIcon ? undefined : "sn-ink-icon"}
                        alt=""
                      />
                    </span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </>
      )}

      <div className="sn-header__auth">
        {/* The phone search control, and from 821 to 1100px the desktop one (Header.css shows the search box
            above that). Rendered at every width; the one that does not fit is display: none, so it is not read. */}
        <Link to="/search" className="sn-header__search-link" aria-label="Search">
          <img className="sn-ink-icon" src={searchMobileIcon} alt="" width={24} height={24} />
        </Link>
        {hasSession ? (
          <div className="sn-header__account" ref={accountRef} onBlur={handleAccountBlur}>
            {/* Messages: /messages now resolves (sprint-3/banter-
                messaging-to-code, Decision Log #277) -- closes the
                messages half of Decision Log #166. Notifications (the
                account-dropdown row) stays inert -- separate module, no
                apps/web conversion yet. */}
            {/* Always the link to /messages, Community included (Decision Log #892); the floating Messages window on
                Community is controlled only by its own bar. */}
            <Link to="/messages" className="sn-header__messages" aria-label="Messages" {...headerTip.bind("Messages")}>
              <ThemedImg src={messagesIcon} darkSrc={messagesIconDark} alt="" width={26} height={25} />
            </Link>
            <button
              ref={avatarRef}
              type="button"
              className="sn-header__avatar"
              aria-label={avatarName(unreadCount)}
              aria-haspopup={isMobile ? "dialog" : undefined}
              aria-expanded={menuOpen}
              aria-controls={menuOpen && !isMobile ? ACCOUNT_MENU_ID : undefined}
              onClick={() => setMenuOpen((open) => !open)}
              {...headerTip.bind("Account", menuOpen)}
            >
              {/* The button is the 44px hit area; the circle inside is the 31px avatar the Figma header draws. */}
              <span className="sn-header__avatar-circle">
                <HeaderAvatarFace profile={profile} />
                {unreadCount > 0 && <span className="sn-header__avatar-dot" aria-hidden="true" />}
              </span>
            </button>
            {menuOpen && !isMobile && (
              <AccountDropdown
                id={ACCOUNT_MENU_ID}
                onNavigate={() => setMenuOpen(false)}
                onLogout={handleLogout}
                unreadCount={unreadCount}
              />
            )}
          </div>
        ) : (
          <>
            <Link to="/login" className="sn-header__login-button">
              Login
            </Link>
            {isMobile && (
              <button
                type="button"
                className="sn-header__menu-button"
                aria-label="Open menu"
                aria-haspopup="dialog"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
              >
                <img className="sn-ink-icon" src={menuIcon} alt="" width={24} height={24} />
              </button>
            )}
          </>
        )}
      </div>

      {menuOpen && isMobile && !hasSession && (
        <NavDrawer variant="logged-out" onClose={() => setMenuOpen(false)} onLogout={handleLogout} />
      )}

      {menuOpen && isMobile && hasSession && (
        <NavDrawer
          onClose={() => setMenuOpen(false)}
          onLogout={handleLogout}
          profile={profile}
          unreadCount={unreadCount}
        />
      )}
      {headerTip.node}
    </header>
  );
}
