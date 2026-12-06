// Email Notifications leaf. Figma: "Settings — Email Notifications"
// 2927:10205 (desktop) / "…— Mobile" 5696:8384.
//
// VERIFIED against live Figma MCP access (sprint-2/settings-figma-verification,
// 2026-09-22). Row set matches: a master "Turn on email notifications"
// toggle + real desc, plus 3 label-only sub-rows underneath ("New
// notifications", "Direct messages", "Posts emailed to you") — confirmed
// on BOTH breakpoints that none of the 3 sub-rows carries any description
// text at all, so the previously-invented desc for each was removed
// rather than corrected (SubRow.desc is now optional, rendered only when
// present). Fixed: lead ("Get notified by email when something happens.",
// invented) → mobile's real "Manage the emails Soccernity sends you."
// (desktop has no lead paragraph — heading goes straight to the master
// row); master row desc ("Get an email for new activity on your
// account.", invented) → the real copy both breakpoints agree on
// verbatim, below. Desktop's own heading node reads the singular "Email
// notification" (2927:10314) — the same isolated desktop-only typo
// pattern as PushNotificationsPage's "Push notification" — plural is
// kept, matching mobile, the rail label, and this page's own h2.
//
// NO LIVE EMAIL-NOTIFICATION-PREFERENCE BACKEND EXISTS. Checked directly:
// services/api sends only transactional email (verification,
// guardian-consent, password-reset via Postmark — see
// PrivacySettingsPage.tsx's own "Marketing emails" note) and there is no
// per-user notification-email-preference column or endpoint anywhere.
// Renders visible, PERMANENTLY DISABLED, with a note — same precedent as
// every other backend-pending Settings control in this app. The 3
// sub-rows are rendered indented under the master row, matching the
// frame's own visual grouping, but are independently disabled (not
// gated behind the master toggle's — nonexistent — "on" state).
import { Link } from "react-router";
import { getStoredAccessToken } from "../../lib/session";
import SettingToggle from "./SettingToggle";
import "../../styles/socialControls.css";
import "./SettingsNotificationsPage.css";

// Decision Log #772: the static switches are the live SettingToggle, disabled, so on and off differ by more
// than colour here too and the page has one switch. Named by the row title, described by the row's note
// where it has one ("Not adjustable yet"). They do nothing: there is no backend behind them.
function noop() {}

interface SubRow {
  id: string;
  label: string;
  desc?: string;
}

const SUB_ROWS: SubRow[] = [
  { id: "new-notifications", label: "New notifications" },
  { id: "direct-messages", label: "Direct messages" },
  { id: "posts-emailed", label: "Posts emailed to you" },
];

export default function EmailNotificationsPage() {
  if (!getStoredAccessToken()) {
    return (
      <p className="settings-status" role="status">
        Log in to manage email notifications. <Link to="/login">Log in</Link>
      </p>
    );
  }

  return (
    <div className="settings-page">
      <div>
        <h2 className="settings-page__title">Email notifications</h2>
        <p className="settings-page__lead">Manage the emails Soccernity sends you.</p>
      </div>

      <ul className="notif-rows">
        <li className="notif-setting">
          <div className="notif-setting__body">
            <p className="notif-setting__title" id="email-master-label">
              Turn on email notifications
            </p>
            <p className="notif-setting__desc">
              Get email notifications to find out what&rsquo;s going on when you&rsquo;re not on
              Soccernity. You can turn them off anytime.
            </p>
            <p className="notif-setting__note" id="email-master-note">
              Not adjustable yet. Email notification preferences aren&rsquo;t available yet.
            </p>
          </div>
          <SettingToggle labelledBy="email-master-label" describedBy="email-master-note" checked={false} disabled onChange={noop} />
        </li>
      </ul>

      <ul className="notif-subrows">
        {SUB_ROWS.map((r) => (
          <li key={r.id} className="notif-setting">
            <div className="notif-setting__body">
              <p className="notif-setting__title" id={`email-${r.id}-label`}>
                {r.label}
              </p>
              {r.desc ? <p className="notif-setting__desc">{r.desc}</p> : null}
            </div>
            <SettingToggle labelledBy={`email-${r.id}-label`} checked={false} disabled onChange={noop} />
          </li>
        ))}
      </ul>
    </div>
  );
}
