// Privacy Settings. Figma source: "Settings — Privacy" (6178:14437,
// desktop) / "Settings — Privacy — Mobile" (6185:14547), "Soccernity-MVP"
// file (weZWWqggy9j13eX8bhFgs6). Route: /settings/privacy.
//
// This is the CONSOLIDATED Privacy page (Build Plan Decision Log #222 /
// sprint-2/auth-navbar-delete-account-privacy-consolidation): the old
// "Settings — Privacy & Safety" screen was merged into it, so this one
// page carries both the data/rights rows AND the "Your Post" / "Direct
// Message" interaction-privacy rows. There is no separate
// "Privacy & Safety" screen to build.
//
// Rendered inside SettingsLayout (the shell/rail, Active=Privacy) as of
// sprint-2/settings-shell-to-code-account — this page no longer draws its
// own "Settings" heading or category rail.
//
// FIRST SETTINGS ROUTE IN apps/web (historical). Build Plan Section 6 defers the
// Settings area to Sprint 3/6, and CLAUDE.md confirms no Settings page
// existed in code before this — there is no established "Settings family"
// page pattern to follow. This page sets one, reusing the same --sn-*
// light-theme tokens and centered-column layout as ClubsPage /
// ProfilePage. The desktop Figma frame's left profile mini-card and its
// "Trending News" / "Suggested" sidebars are static lorem-ipsum with no
// backing Section 4 endpoint (identical to ProfilePage's own source
// frame) and are deliberately NOT reproduced.
//
// BACKEND REALITY — checked live against services/api before building
// (see this PR's report + Build Plan Decision Log #223). Almost every
// control on this page has no backend yet; per CLAUDE.md's standing
// discipline (and the task brief's own "blocks on a small backend-api
// addition — flag rather than fake") each is rendered visibly, in a
// disabled state, with a short note — never a control that looks live
// but silently does nothing:
//   - Public profile visibility — REAL as of B-060 (backend PR #689): a live
//     switch on GET / PATCH /users/me/settings (isProfilePublic), see
//     settings/PublicProfileRow.tsx (Figma PP1 to PP8, section PP of
//     docs/figma-w8-privacy-reporting.md). Adult variant only (Figma 6991:53454): an
//     account with a Guardian record gets the under-18 variant (6991:53687),
//     which has no Public profile row and shows the Guardian approval row
//     instead (it links to the existing guardian consent status page,
//     /guardian-consent).
//   - Download my data — REAL as of B-060: the row links to
//     /settings/privacy/download-data (DataExportPage.tsx, POST/GET
//     /users/me/data-export). This was a disabled row before.
//   - Your Post / Direct Message — REAL as of B-061: the rows link to
//     /settings/privacy/your-posts (Sensitive media switch) and
//     /settings/privacy/direct-messages ("Who can message me"), both on
//     GET / PATCH /users/me/settings. They were disabled rows before.
//   - Account status — "Deactivate account" / "Delete account" link to
//     /settings/account/deactivate and /settings/account/delete, real, built
//     flows as of sprint-2/account-deactivation-to-code (Decision Log
//     #220/#221/#222). Both are parallel paths — delete is not gated
//     behind deactivating first.
//   - Guardian approval — REAL. GET /auth/guardian-consent/status. Shown
//     only for minors; a 404 from that endpoint means "not a minor" and
//     the row is hidden. "Change guardian email" has no endpoint
//     anywhere (the same gap GuardianConsentPage.tsx already flags) — it
//     renders disabled ("Coming soon"), matching that page's precedent,
//     while the row as a whole links to /guardian-consent (the real
//     minor status page).
//   - Marketing emails — still a visibly disabled "Coming soon" row (no
//     backend, no decision). The frames now draw it as a live preference
//     toggle; deliberately NOT built here (B-060 brief).
//
// No-session handling mirrors ProfilePage.tsx / ClubsPage.tsx: no stored
// access token → a "log in" prompt, and the API is never called.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { AuthApiError, getGuardianConsentStatus, type GuardianConsentStatus } from "../api/auth";
import { getUser, type UserProfile } from "../api/users";
import { getStoredAccessToken, decodeAccessToken } from "../lib/session";
import PublicProfileRow from "./settings/PublicProfileRow";
import "../styles/socialControls.css";
import "./settings/PrivacySettingsPage.css";
import LoadingState from "../components/loading/LoadingState";

type LoadState = "loading" | "loaded" | "error" | "no-session";
type GuardianState =
  | { kind: "hidden" }
  | { kind: "loaded"; status: GuardianConsentStatus }
  | { kind: "error" };

function VisualToggle({ on, label }: { on: boolean; label: string }) {
  // Purely visual, always disabled — only the Marketing emails row still uses it
  // (no backend, no decision; the Public profile row is a live switch since B-060). State is signalled by BOTH colour and knob position, never
  // colour alone (Figma "Settings Toggle" component note, 5694:8219).
  return (
    <span
      className={on ? "privacy-toggle privacy-toggle--on" : "privacy-toggle"}
      role="img"
      aria-label={`${label}: ${on ? "on" : "off"} (not adjustable yet)`}
    >
      <span className="privacy-toggle__knob" />
    </span>
  );
}

export default function PrivacySettingsPage() {
  const token = getStoredAccessToken();
  const decoded = token ? decodeAccessToken(token) : null;

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [guardian, setGuardian] = useState<GuardianState>({ kind: "hidden" });

  const load = useCallback(async () => {
    if (!token || !decoded) {
      setLoadState("no-session");
      return;
    }
    setLoadState("loading");
    try {
      const me = await getUser(token, decoded.sub);
      setProfile(me);

      if (me.isMinor) {
        try {
          const status = await getGuardianConsentStatus(token);
          setGuardian({ kind: "loaded", status });
        } catch (err) {
          // A 404 here means "no Guardian row" — i.e. not actually a
          // minor after all (or a data-invariant edge). Either way, hide
          // the row. Any other failure: this caller IS a minor, so show
          // the row with a soft error rather than pretending it doesn't
          // apply to them.
          setGuardian(err instanceof AuthApiError && err.status === 404 ? { kind: "hidden" } : { kind: "error" });
        }
      } else {
        setGuardian({ kind: "hidden" });
      }

      setLoadState("loaded");
    } catch {
      setLoadState("error");
    }
  }, [token, decoded?.sub]);

  useEffect(() => {
    load();
  }, [load]);

  // Under-18 variant (Figma 6991:53687): shown when the account has a Guardian record, i.e. the
  // Guardian approval row is present. A minor whose status call 404s (no Guardian row, a data
  // invariant edge) gets the adult layout, as it did before.
  const underEighteen = guardian.kind !== "hidden";

  if (loadState === "no-session") {
    return (
      <div className="privacy-status" role="status">
        Log in to manage your privacy settings. <Link to="/login">Log in</Link>
      </div>
    );
  }

  if (loadState === "loading") {
    return (
      <LoadingState variant="page" className="privacy-status" label="Loading your settings…" />
    );
  }

  if (loadState === "error" || !profile) {
    return (
      <div className="privacy-status privacy-status--error" role="alert">
        Couldn&rsquo;t load your settings. Please try again shortly.
      </div>
    );
  }

  return (
    <div className="privacy-page">
      <section className="privacy-section" aria-labelledby="privacy-section-title">
        <div className="privacy-section__head">
          <h2 id="privacy-section-title" className="privacy-section__title">
            Privacy
          </h2>
          <p className="privacy-section__subtitle">
            Control who can see your profile and how your data is used
          </p>
        </div>

        <ul className="privacy-rows">
          {/* Public profile — REAL (B-060). A live switch on GET / PATCH /users/me/settings
              (isProfilePublic). Adult variant only: the under-18 variant (Figma 6991:53687) has no
              such row, and the server refuses the change for an under-18 account. */}
          {!underEighteen && <PublicProfileRow />}

          {/* Your Post: REAL (B-061). The whole row links to the Sensitive media switch at
              /settings/privacy/your-posts (Figma 6983:48741 ..). */}
          <li>
            <Link to="/settings/privacy/your-posts" className="privacy-row privacy-row--link">
              <span className="privacy-row__icon" aria-hidden="true">
                ⓘ
              </span>
              <div className="privacy-row__body">
                <p className="privacy-row__title">Your Post</p>
                <p className="privacy-row__desc">Manage information associated with your post.</p>
              </div>
              <span className="privacy-row__chevron" aria-hidden="true">
                ›
              </span>
            </Link>
          </li>

          {/* Direct Message: REAL (B-061). The whole row links to "Who can message me" at
              /settings/privacy/direct-messages (Figma 6981:48879 ..). */}
          <li>
            <Link to="/settings/privacy/direct-messages" className="privacy-row privacy-row--link">
              <span className="privacy-row__icon" aria-hidden="true">
                ✉
              </span>
              <div className="privacy-row__body">
                <p className="privacy-row__title">Direct Message</p>
                <p className="privacy-row__desc">Manage who can message you directly.</p>
              </div>
              <span className="privacy-row__chevron" aria-hidden="true">
                ›
              </span>
            </Link>
          </li>

          {/* Download my data — REAL (B-060). The whole row is a link to the flow at
              /settings/privacy/download-data (Figma 6991:53920 ..). */}
          <li>
            <Link to="/settings/privacy/download-data" className="privacy-row privacy-row--link">
              <span className="privacy-row__icon" aria-hidden="true">
                ⭳
              </span>
              <div className="privacy-row__body">
                <p className="privacy-row__title">Download my data</p>
                {/* DRAFT COPY (R121): the competition sentence is for the maintenance session to confirm. */}
                <p className="privacy-row__desc">
                  Download a copy of your profile, posts, comments, follows and the messages you sent. It also includes
                  your competition entries, predictions and results.
                </p>
              </div>
              <span className="privacy-row__chevron" aria-hidden="true">
                ›
              </span>
            </Link>
          </li>

          {/* Blocked users: real (W5 Block). The blocker's own list, with Unblock. */}
          <li className="privacy-row">
            <span className="privacy-row__icon" aria-hidden="true">
              ⊘
            </span>
            <div className="privacy-row__body">
              <p className="privacy-row__title">Blocked users</p>
              <p className="privacy-row__desc">See the people you have blocked, and unblock them.</p>
              <div className="privacy-row__actions">
                <Link to="/settings/privacy/blocked" className="privacy-row__link">
                  Manage blocked users&nbsp;›
                </Link>
              </div>
            </div>
          </li>

          {/* Account status — real routes (currently stubs). "Active" is
              definitionally true for anyone who can load this page: a
              deactivated / pending-deletion account has its sessions
              revoked and cannot authenticate. */}
          <li className="privacy-row">
            <span className="privacy-row__icon" aria-hidden="true">
              ⊗
            </span>
            <div className="privacy-row__body">
              <p className="privacy-row__title">Account status</p>
              <p className="privacy-row__desc">Active</p>
              <div className="privacy-row__actions">
                <Link to="/settings/account/deactivate" className="privacy-row__link">
                  Deactivate account&nbsp;›
                </Link>
                <Link to="/settings/account/delete" className="privacy-row__link">
                  Delete account&nbsp;›
                </Link>
              </div>
            </div>
          </li>

          {/* Guardian approval — REAL data, minors only. */}
          {guardian.kind !== "hidden" && (
            <li className="privacy-row">
              <span className="privacy-row__icon" aria-hidden="true">
                ⓘ
              </span>
              <div className="privacy-row__body">
                <p className="privacy-row__title">
                  Guardian approval
                  {guardian.kind === "loaded" && (
                    <span
                      className={
                        guardian.status.consentStatus === "confirmed"
                          ? "privacy-pill privacy-pill--approved"
                          : "privacy-pill"
                      }
                    >
                      {guardian.status.consentStatus === "confirmed" ? "Approved" : "Pending"}
                    </span>
                  )}
                </p>
                {guardian.kind === "error" ? (
                  <p className="privacy-row__desc">Couldn&rsquo;t load your guardian approval status right now.</p>
                ) : (
                  <p className="privacy-row__desc">
                    {guardian.status.consentStatus === "confirmed"
                      ? "Your guardian has approved your account."
                      : `We're waiting for ${guardian.status.guardianEmail} to approve your account.`}{" "}
                    This section is only shown for accounts under 18.
                  </p>
                )}
                <div className="privacy-row__actions">
                  <Link to="/guardian-consent" className="privacy-row__link">
                    View consent status&nbsp;›
                  </Link>
                  {/* No PATCH-guardian-email endpoint exists anywhere in
                      Section 4.1 — same gap GuardianConsentPage.tsx
                      already flags. Disabled, not wired to nothing. */}
                  <span className="privacy-row__link privacy-row__link--disabled" title="Coming soon">
                    Change guardian email&nbsp;›
                  </span>
                </div>
              </div>
            </li>
          )}

          {/* Marketing emails — designed as a disabled "Coming soon" row.
              services/api sends only transactional email. */}
          <li className="privacy-row privacy-row--disabled">
            <span className="privacy-row__icon" aria-hidden="true">
              ⓘ
            </span>
            <div className="privacy-row__body">
              <p className="privacy-row__title">
                Marketing emails
                <span className="privacy-pill">Coming soon</span>
              </p>
              <p className="privacy-row__desc">
                Soccernity only sends essential account emails right now. If we introduce marketing email,
                you&rsquo;ll be able to opt out here.
              </p>
            </div>
            <VisualToggle on={false} label="Marketing emails" />
          </li>
        </ul>
      </section>
    </div>
  );
}
