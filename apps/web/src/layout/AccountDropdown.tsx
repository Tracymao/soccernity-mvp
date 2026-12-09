// Desktop account dropdown -- opened by the header avatar on desktop
// viewports (Decision Log #162: mobile opens the Navigation Drawer
// instead). Figma source: "Dropdown menu/notification on" (node
// 2841:5363, "Soccernity-MVP" file weZWWqggy9j13eX8bhFgs6): Profile,
// Notification, Settings, Log out.
//
// - Settings has no route in src/app/router.tsx yet (Decision Log #166)
//   -- rendered non-navigating and visibly disabled rather than as a link
//   to the 404 page.
// - The Figma "Notification" row's unread-count badge is now real
//   (sprint-3/notification-centre-to-code, Decision Log #291) -- `Header`
//   fetches it (GET /notifications/unread-count) and passes it down here,
//   the same way it already passes `profile` to NavDrawer.
import { NavLink } from "react-router";
import { accountMenuItems } from "./navigation";
import "../styles/socialControls.css";
import "./AccountDropdown.css";

// APPSHELL (Decision Log #772): this is no longer an ARIA menu. It declared role="menu" and role="menuitem" but
// had no arrow keys, no Escape and no focus handling, which is what a menu promises. It is now what it always
// was: a short list of links and one button, in a labelled navigation region, opened by the avatar button.
// Plain links and a button need no arrow-key handling: Tab moves through them. Escape, an outside press and
// moving focus away are handled by Header, which owns the open state and the avatar button.

interface AccountDropdownProps {
  /** The id the avatar button's aria-controls points at. */
  id?: string;
  /** Called after an item is chosen (to close the menu). */
  onNavigate: () => void;
  /** Clears the session and redirects -- owned by Header. */
  onLogout: () => void;
  /** From Header's GET /notifications/unread-count fetch. */
  unreadCount: number;
}

export default function AccountDropdown({ id, onNavigate, onLogout, unreadCount }: AccountDropdownProps) {
  return (
    <nav id={id} className="sn-account-dropdown" aria-label="Account">
      <ul className="sn-account-dropdown__list">
        {accountMenuItems.map((item) => (
          <li key={item.to}>
            {item.available === false ? (
              <span
                className="sn-account-dropdown__item sn-account-dropdown__item--disabled"
                aria-disabled="true"
                title="Not available yet"
              >
                {item.label}
              </span>
            ) : (
              <NavLink
                to={item.to}
                className={({ isActive }) =>
                  isActive ? "sn-account-dropdown__item sn-account-dropdown__item--active" : "sn-account-dropdown__item"
                }
                onClick={onNavigate}
              >
                {item.label}
                {item.to === "/notifications" && unreadCount > 0 && (
                  <span className="sn-account-dropdown__badge">{unreadCount}</span>
                )}
              </NavLink>
            )}
          </li>
        ))}
        <li>
          <button type="button" className="sn-account-dropdown__item sn-account-dropdown__logout" onClick={onLogout}>
            Log out
          </button>
        </li>
      </ul>
    </nav>
  );
}
