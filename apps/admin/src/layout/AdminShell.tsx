// The Admin Console frame — the shared "Admin Shell" Figma component
// (node 6014:12948) as a React layout. Every authenticated screen renders
// inside it via <Outlet/>.
//
//  - 260px sidebar: Soccernity logo, the signed-in admin's identity
//    block (links to /profile), the nav (a row may be limited to some roles), Settings pinned to the
//    bottom.
//  - content region: a top bar carrying the Log Out action, then the
//    routed screen.
//
// The Figma shell also shows a search pill and a configurable primary
// action button in the content area. Those are per-screen, not shell
// chrome (Dashboard has no action; "Articles" has "Create Article";
// etc.) — screens render <AdminPageHeader> for that. The shell itself
// stays minimal.
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useAdminAuth } from "../auth/AdminAuthContext";
import { COMPETITIONS_KEY, navItemsFor, type AdminNavItem } from "./adminNav";
import { AdminChromeContext } from "./adminChrome";
import { useNarrowShell } from "./useNarrowShell";
import { ESTABLISHED_ROLES, roleMeetsGate } from "../auth/adminRoles";
import { roleLabel } from "../api/adminStaff";
import logoMark from "../assets/icons/logo-mark.svg";
import "./AdminShell.css";

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// The icon URL must be QUOTED inside url(). In a production build Vite inlines these small SVGs as data: URIs that
// contain single quotes and parentheses; an unquoted url() with those is invalid CSS, the browser drops the whole
// declaration and the glyph renders as a solid square (R105). JSON.stringify gives a safely double-quoted string.
export function maskUrl(icon: string): string {
  return `url(${JSON.stringify(icon)})`;
}

function NavItem({ item }: { item: AdminNavItem }) {
  return (
    <NavLink
      to={item.path}
      className={({ isActive }) => "admin-nav__item" + (isActive ? " admin-nav__item--active" : "")}
    >
      {item.key === COMPETITIONS_KEY ? (
        <span className="admin-nav__icon admin-nav__bars" aria-hidden>
          <i />
          <i />
          <i />
        </span>
      ) : (
        <span
          className="admin-nav__icon admin-nav__icon--mask"
          style={{ maskImage: maskUrl(item.icon), WebkitMaskImage: maskUrl(item.icon) }}
          aria-hidden
        />
      )}
      <span className="admin-nav__label">{item.label}</span>
    </NavLink>
  );
}

export default function AdminShell() {
  const { admin, logout } = useAdminAuth();
  const navigate = useNavigate();
  // Below 1024 wide the sidebar becomes a Menu button in a top bar (TRN-4F3, frames 22b to 22q). Same nav, same links, same rule for
  // who sees what; only where they are drawn changes.
  const narrow = useNarrowShell();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setMenuOpen(false), [location.pathname, narrow]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const name = admin?.fullName?.trim() || "Admin";
  // The API's label ("Super admin", "Tournament coordinator"), capitalised; an unknown role is shown as it came.
  const roleText = admin?.role ? roleLabel(admin.role) : "Admin";
  // One rule for what the sidebar shows (auth/adminRoles.ts via navItemsFor). A tournament coordinator's shell is the
  // Tournaments row alone: no Settings row, and nothing else (TRN-4C frame 1a).
  const nav = navItemsFor(admin?.role);

  const identity = (
    <NavLink to="/profile" className="admin-shell__identity">
      <span className="admin-shell__avatar" aria-hidden>
        {initialsFor(name)}
      </span>
      <span className="admin-shell__identity-text">
        <span className="admin-shell__identity-name">{name}</span>
        <span className="admin-shell__identity-role">{roleText}</span>
      </span>
    </NavLink>
  );
  const navGroups = (
    <>
      <div className="admin-nav__group">
        {nav.primary.map((item) => (
          <NavItem key={item.key} item={item} />
        ))}
      </div>
      {nav.settings ? (
        <div className="admin-nav__group admin-nav__group--pinned">
          <NavItem item={nav.settings} />
        </div>
      ) : null}
    </>
  );
  // The search bar is left out of the narrow frames (a stated difference, #810 line 4).
  const showSearch = !narrow && (roleMeetsGate(admin?.role, ESTABLISHED_ROLES) || admin?.role === undefined);

  // CH-H58: ONE tree for both layouts, so the page under <Outlet /> keeps the same place in it and stays mounted when the
  // window is resized across 1023px (two different trees made React rebuild the page: an open dialog closed and the
  // filters reset). Only the first child changes: the sidebar when wide, the bar, name and menu panel when narrow. The
  // wrapper that holds the content is the same element in both; in the narrow layout it is just a plain column.
  return (
    <div className={narrow ? "admin-shell admin-shell--narrow" : "admin-shell"}>
      {narrow ? (
        <>
          <header className="admin-narrow__bar">
            <button
              type="button"
              className="admin-narrow__menu"
              aria-expanded={menuOpen}
              aria-controls="admin-narrow-nav"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="admin-narrow__burger" aria-hidden>
                <i />
                <i />
                <i />
              </span>
              Menu
            </button>
            <span className="admin-narrow__brand">
              <img src={logoMark} alt="" className="admin-narrow__logo" />
              <span className="admin-narrow__wordmark">Soccernity</span>
            </span>
            <button type="button" className="admin-shell__logout" onClick={handleLogout}>
              Log Out
            </button>
          </header>
          <div className="admin-narrow__identity">{identity}</div>
          {menuOpen ? (
            <nav className="admin-narrow__panel" id="admin-narrow-nav" aria-label="Admin sections">
              {navGroups}
            </nav>
          ) : null}
        </>
      ) : (
        <aside className="admin-shell__sidebar">
          <div className="admin-shell__brand">
            <img src={logoMark} alt="" className="admin-shell__logo" />
            <span className="admin-shell__wordmark">Soccernity</span>
          </div>

          {identity}

          <nav className="admin-nav" aria-label="Admin sections">
            {navGroups}
          </nav>
        </aside>
      )}

      <div className="admin-shell__main">
        {narrow ? null : (
          <header className="admin-shell__topbar">
            <button type="button" className="admin-shell__logout" onClick={handleLogout}>
              Log Out
            </button>
          </header>
        )}
        <main className="admin-shell__content">
          <AdminChromeContext.Provider value={{ showSearch }}>
            <Outlet />
          </AdminChromeContext.Provider>
        </main>
      </div>
    </div>
  );
}
