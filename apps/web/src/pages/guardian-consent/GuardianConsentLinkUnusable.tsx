// Frame 12 ("Guardian Consent -- 12 Approval Link Unusable (Guardian)", Figma 5533:7264,
// "Soccernity-MVP", weZWWqggy9j13eX8bhFgs6): the whole-page state a guardian sees when the
// approval link they opened is used, expired, declined, withdrawn or not a real token
// (Round D close-out, Decision Log #699). Rendered by GuardianConsentConfirmPage.tsx in place
// of the consent form when GET /auth/guardian-consent/request-summary rejects the link.
//
// It lives in its own file ON PURPOSE. consent-screen-text-hash.util.ts hashes the JSX text and
// top-level string constants of GuardianConsentConfirmPage.tsx only (Decision Log #348); this
// wording is a separate state that asks the guardian to agree to nothing, so it sits outside that
// hash and CONSENT_SCREEN_VERSION does not move.
//
// It renders the children of `.consent-page__column`, exactly as the page's "Thank you" state
// does, so it shares that shell, the card, the row and the heading classes. No form, no control and
// no "Done" button: a guardian has no account and there is nowhere useful to send them. The name is
// "the account holder" because a link that cannot be used gives no name.
//
// Wording is new guardian-facing copy that counsel has not seen, so each tagged string ends in the
// pending-copy tag and has a row in docs/pending-copy-manifest.md (Decision Log #405, B-124).
// Titles and the section label are functional and untagged.
import { useEffect, useRef } from "react";

export default function GuardianConsentLinkUnusable({ serverSentence }: { serverSentence?: string | null }) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Move focus to the heading on load, as the other guardian "can't be used" pages do on a step change,
  // so a screen reader announces the page.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <>
      <div className="consent-icon-circle consent-icon-circle--large" aria-hidden="true">
        !
      </div>
      <div className="consent-page__header" data-testid="guardian-consent-link-unusable">
        <h1 className="consent-page__heading" ref={headingRef} tabIndex={-1}>
          This approval link can’t be used
        </h1>
        {serverSentence ? <p className="consent-page__subheading">{serverSentence}</p> : null}
        <p className="consent-page__subheading">
          The link may already have been used, or it may have expired. The account holder&rsquo;s account status has
          not changed. [COPY PENDING LEGAL REVIEW]
        </p>
      </div>
      <div className="consent-card">
        <h2 className="consent-card__title">What to do next</h2>
        <div className="consent-list consent-list--plain">
          <div className="consent-row">
            <span className="consent-row__icon consent-row__icon--on" aria-hidden="true">
              ✓
            </span>
            <div className="consent-row__text">
              <span className="consent-row__title">You may already be done</span>
              <span className="consent-row__body">
                If you have already approved or declined, the account holder has been told and no further action is
                needed. [COPY PENDING LEGAL REVIEW]
              </span>
            </div>
          </div>
          <div className="consent-row">
            <span className="consent-row__icon consent-row__icon--on" aria-hidden="true">
              ✓
            </span>
            <div className="consent-row__text">
              <span className="consent-row__title">If the link expired</span>
              <span className="consent-row__body">
                The account holder can send a fresh approval request to your email from their account. [COPY PENDING
                LEGAL REVIEW]
              </span>
            </div>
          </div>
          <div className="consent-row">
            <span className="consent-row__icon consent-row__icon--on" aria-hidden="true">
              ✓
            </span>
            <div className="consent-row__text">
              <span className="consent-row__title">Not sure what happened</span>
              <span className="consent-row__body">
                The account holder can check their approval status any time they are signed in. [COPY PENDING LEGAL
                REVIEW]
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
