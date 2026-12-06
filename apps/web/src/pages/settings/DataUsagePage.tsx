// Data usage leaf. Figma: "Settings — Data Usage" 6304:15615 (desktop) /
// "…— Mobile" 6303:15307.
//
// VERIFIED against live Figma MCP access (sprint-2/settings-figma-verification,
// 2026-09-22) — heading, lead, and all 3 rows (Data saver toggle Off,
// Autoplay videos toggle On, Image quality value "Standard" + chevron, no
// picker screen exists to link to) match Figma verbatim on both
// breakpoints; no change was needed. Note: this leaf's own page title
// reads "Data usage" (lowercase u, matches this file's h2 exactly) while
// DisplaySettingsPage.tsx's hub row linking here reads "Data Usage"
// (capital U) — a genuine, disclosed inconsistency between the two real
// Figma nodes, not a typo in either file; each page keeps its own node's
// literal text rather than forcing them to agree.
//
// NO LIVE DATA-SAVER / MEDIA-QUALITY BACKEND EXISTS. Checked directly: no
// data-saver API, no media-quality setting, and no media-upload/streaming
// endpoint at all anywhere in services/api — the same gap
// PostComposer.tsx's own disabled media affordances already flag. Every
// row renders visible, PERMANENTLY DISABLED, with a note — the "Autoplay
// videos" toggle's Figma-designed default state is On, but it is still
// non-functional; the on-state is reproduced faithfully rather than
// normalised to Off, since a disabled control still shouldn't
// misrepresent its own designed default.
import { Link } from "react-router";
import { getStoredAccessToken } from "../../lib/session";
import SettingToggle from "./SettingToggle";
import "../../styles/socialControls.css";
import "./SettingsDisplayPage.css";

// Decision Log #776: the static switches are the live SettingToggle, disabled (see EmailNotificationsPage).
// "Autoplay videos" is drawn On, so it shows the check mark on the knob as well as the knob position.
function noop() {}

export default function DataUsagePage() {
  if (!getStoredAccessToken()) {
    return (
      <p className="settings-status" role="status">
        Log in to manage data usage settings. <Link to="/login">Log in</Link>
      </p>
    );
  }

  return (
    <div className="settings-page">
      <div>
        <h2 className="settings-page__title">Data usage</h2>
        <p className="settings-page__lead">
          Control how much data Soccernity uses on your connection.
        </p>
      </div>

      <ul className="display-rows">
        <li className="display-row">
          <div className="display-row__body">
            <p className="display-row__title" id="data-saver-label">
              Data saver
            </p>
            <p className="display-row__desc">Reduce data use across the app.</p>
            <p className="display-row__note" id="data-saver-note">
              Not adjustable yet. Data saver isn&rsquo;t available yet.
            </p>
          </div>
          <SettingToggle labelledBy="data-saver-label" describedBy="data-saver-note" checked={false} disabled onChange={noop} />
        </li>

        <li className="display-row">
          <div className="display-row__body">
            <p className="display-row__title" id="data-autoplay-label">
              Autoplay videos
            </p>
            <p className="display-row__desc">Play videos automatically in your feed.</p>
            <p className="display-row__note" id="data-autoplay-note">
              Not adjustable yet. Autoplay preferences aren&rsquo;t available yet. This needs a
              client-side preference system first.
            </p>
          </div>
          <SettingToggle labelledBy="data-autoplay-label" describedBy="data-autoplay-note" checked disabled onChange={noop} />
        </li>

        <li className="display-row display-row--value" aria-disabled="true">
          <div className="display-row__body">
            <p className="display-row__title">Image quality</p>
            <p className="display-row__desc">Load higher or lower quality images.</p>
            <p className="display-row__note">
              Not adjustable yet. Image quality isn&rsquo;t available yet.
            </p>
          </div>
          <span className="display-row__value">
            <span>Standard</span>
            <span className="display-row__chev" aria-hidden="true">
              &rsaquo;
            </span>
          </span>
        </li>
      </ul>
    </div>
  );
}
