// Shared site footer. Figma source: the canonical "Footer" frame
// standardized file-wide in Decision Log #209/#210 -- desktop 5213:6816,
// mobile 5543:7662, "Soccernity-MVP" file (weZWWqggy9j13eX8bhFgs6).
//
// Rendered once by FooterLayout (src/layout/FooterLayout.tsx), which wraps
// exactly the routes whose canonical Figma frame carries a footer -- Home,
// Sports Hub, Blog, Article Detail, Contact Us (see FooterLayout.tsx). Community / Clubs /
// ClubFanPage / Banter have NO footer in their Figma frames (confirmed
// live) and are deliberately left as direct AppShell children. See
// src/app/router.tsx and Decision Log #213.
//
// DRIFT NOTE: this is built to the *canonical* Figma footer, not a copy of
// HomePage.tsx's previous inline footer -- that inline version had drifted
// (no logo mark, no social bar, no bullet separators, no rule). See
// Decision Log #213 and docs/sprint-2-shared-footer-layout-report.md.
//
// The three legal links are real links: /terms and /privacy render the draft legal copy
// (pages/legal/LegalPage.tsx) and /contact is the Contact Us form (pages/ContactPage.tsx, B-047).
// The social icons are links to the founder's accounts (Decision Log #567, code-only): four live links
// opening in a new tab; Instagram and LinkedIn have no account yet, so they have no href and are not shown.
// Plain links only: no scripts, embeds or third-party requests (R106 unaffected). The social icon SVGs carry
// their brand-green fill baked in, the same convention nav-blog.svg etc. already use.
//
// "Report a concern" (added alongside ReportPage.tsx) IS a real,
// navigating link -- unlike the legal-links row above, /report exists
// today (POST /reports/public). This is the "help area" that task asked
// for: there's no separate help/support hub anywhere in this app to link
// from instead.
import { Link } from "react-router";
import { topLevelLinkProps } from "../components/loading/usePageArrival";
import logoMark from "../assets/icons/soccernity-logo-mark.svg";
import socialFacebook from "../assets/icons/social-facebook.svg";
import socialInstagram from "../assets/icons/social-instagram.svg";
import socialX from "../assets/icons/social-x.svg";
import socialTiktok from "../assets/icons/social-tiktok.svg";
import socialYoutube from "../assets/icons/social-youtube.svg";
import socialLinkedin from "../assets/icons/social-linkedin.svg";
import "../styles/socialControls.css";
import "./wordmark.css";
import "./Footer.css";

// Labels follow the Figma footer frames; the X account label is 'X' (founder, 2026-11-28).
// An entry is rendered only if it has an href; adding an account later is a one-line change.
const SOCIALS: { label: string; icon: string; href?: string }[] = [
  { label: "facebook", icon: socialFacebook, href: "https://www.facebook.com/soccernity" },
  { label: "instagram", icon: socialInstagram },
  { label: "X", icon: socialX, href: "https://x.com/soccernity" },
  { label: "Tik Tok", icon: socialTiktok, href: "https://www.tiktok.com/@soccernity" },
  { label: "YouTube", icon: socialYoutube, href: "https://www.youtube.com/@soccernity" },
  { label: "LinkedIn", icon: socialLinkedin },
];

// "Privacy Settings" was removed from the canonical Figma footer file-wide
// in Decision Log #222 (founder: "remove, don't relink") -- dropped here
// too, in sprint-2/privacy-settings-to-code, to keep the code footer in
// step. Result everywhere: Terms of Service · Privacy Policy · Contact Us.
const LEGAL_LINKS: { label: string; to: string }[] = [
  { label: "Terms of Service", to: "/terms" },
  { label: "Privacy Policy", to: "/privacy" },
  { label: "Contact Us", to: "/contact" },
];

export default function Footer() {
  return (
    <footer className="sn-footer">
      <div className="sn-footer__wordmark">
        <img src={logoMark} alt="" width={32} height={32} className="sn-footer__logo-mark" />
        <span className="sn-wordmark">Soccernity</span>
      </div>

      <ul className="sn-footer__socials">
        {SOCIALS.filter((s) => s.href).map((s) => (
          <li key={s.label} className="sn-footer__social">
            <a
              href={s.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${s.label} (opens in a new tab)`}
              className="sn-footer__social-link"
            >
              <img src={s.icon} alt="" width={24} height={24} />
              <span>{s.label}</span>
            </a>
          </li>
        ))}
      </ul>

      <nav className="sn-footer__links" aria-label="Footer">
        {LEGAL_LINKS.map((l) => (
          <Link key={l.to} to={l.to} className="sn-footer__link" {...topLevelLinkProps()}>
            {l.label}
          </Link>
        ))}
      </nav>

      <div className="sn-footer__rule" aria-hidden="true" />

      <p className="sn-footer__report">
        <Link to="/report">Report a concern</Link>
      </p>

      <p className="sn-footer__legal">
        Copyright &copy; {new Date().getFullYear()} Soccernity. All rights reserved. The information contained in Soccernity may not be
        published, broadcast, rewritten, or redistributed without the prior written authority of Soccernity.
      </p>
    </footer>
  );
}
