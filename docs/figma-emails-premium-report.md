# Figma: emails premium layout (centred body)

Decision Log #702, register Section 279. Branch: the harness branch `claude/festive-ptolemy-ehg5nb` (the brief named `figma/emails-premium`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, schema, route, copy source, legal text or brand colour was changed. PR opened, not merged.

This is the Figma half. The code half is the Dev branch `sprint-6/emails-premium` (Decision Log #700, register Section 277, `docs/emails-premium-report.md`), now merged to `main`; this entry was renumbered from #700 / Section 277 to #702 / Section 279 after it and the Round D close-out (#701 / Section 278) landed (see section 8).

## 0. What was matched to what (read this first)

- **The approved sample was not available.** `email-sample.zip` is not in the repository or the sandbox, so I never saw the sample HTML. Every look value came from the brief, then was re-checked against the Dev branch (below). Where the brief and the sample disagree, the sample wins, and I could not tell. Someone needs to put the sample next to the frames.
- **Dev screenshots were not on `main` when I started or finished** (`main` is still `8f189f9`). The Dev work exists on the branch `origin/sprint-6/emails-premium` (commit `e61e5c1`, screenshots in `docs/screens/emails-premium/`). I built from the brief and the code first, then at the end read `email-layout.ts` from that branch and found my first build differed in six places. I fixed all fifty frames to the Dev values (section 3). So: built from the brief, re-checked against the Dev branch at the end, not against `main`.
- **Screenshots I actually opened** (Dev, from the branch) and the Figma frame I compared each with:

| Dev screenshot | Figma frame | Result |
|---|---|---|
| `welcome-desktop.png` | Welcome `7008:56942` | Same positions, sizes and spacing to within 1 to 2px. Differences: the Dev sample says "Hi Ada,", the frame keeps "Hi [First name],"; the Dev logo is a PNG, the Figma logo is the existing vector. |
| `verify-email-desktop.png` | `Email — verify-email` `7710:147831` | Same. Card ends 1px lower in Figma. Different sample URL (host and token). |
| `username-revoked-mobile.png` | `Email — username-revoked — Mobile` `7711:147211` | Same line breaks after I set the bullet column to 10 + 10px. Sample name and date differ ("Ada", "3 December 2026" in Dev; "Ade", "3 January 2027" here). |
| `guardian-consent-desktop.png` | Guardian consent `5108:6628` | Same structure and wrapping. My sample URL is longer than the Dev one, so it wraps at the `?`. Sample name differs ("Sam Obi" in Dev, "Ade" here). My frame also carries the copy-tag annotation below the card; Dev does not. |

I did **not** open the other 82 of the 86 Dev screenshots. Every other frame was checked against the code text and against the layout values, not against its screenshot.

## 1. Frames restyled in place (ids kept), 17

Each old layer set is hidden inside a frame named `ARCHIVED — pre-premium layers (2026-12-04)`, moved to `y = old height + 400` inside its own frame, `visible = false`. Nothing was deleted. The new content is one `Card` (auto-layout) plus, on the Welcome frame, a `Footer` text below it. (The copy-tag annotation that five frames carried was archived in the follow-up, see section 6.) The label frames above them and the "Verify email title head" frame `5435:8132` were not touched.

| Frame id | Template | Archive layer id (layers moved) | Height now |
|---|---|---|---|
| `7008:56942` | welcome | `7710:147445` (7) | 639 |
| `7008:56965` | staff-account-created (editor) | `7710:147468` (5) | 815 |
| `7008:56988` | staff-account-created (moderator) | `7710:147493` (5) | 879 |
| `7008:57011` | staff-account-created (super admin) | `7710:147518` (5) | 853 |
| `7008:57034` | password-changed | `7710:147543` (3) | 575 |
| `7008:57056` | password-reset-completed | `7710:147562` (5) | 895 |
| `7008:57079` | account-deletion-requested | `7710:147588` (3) | 823 |
| `7008:57101` | email-change-verify | `7710:147611` (5) | 607 |
| `7008:57124` | email-change-notice | `7710:147633` (3) | 457 |
| `7046:63413` | account-suspended (generic reason) | `7710:147650` (3) | 523 |
| `7046:63427` | account-suspended (named category) | `7710:147670` (3) | 523 |
| `7046:63441` | account-reinstated | `7710:147690` (3) | 405 |
| `5108:6628` | guardian-consent | `7710:147708` (10) | 719 |
| `5501:8584` | guardian-approved-minor | `7710:147733` (8) | 673 |
| `5501:8607` | guardian-consent-declined | `7710:147758` (8) | 719 |
| `7502:102880` | guardian-feature-request | `7710:147779` (5) | 744 |
| `5372:7272` | password reset link (`renderPasswordResetHtml`) | `7710:147803` (8) | 429 |

The old logo vector of the Welcome frame (`7008:56951`, now inside its archive) is the source I cloned for every new header.

## 2. Copy compared with the code, differences fixed

I read every text in all 17 frames and compared it with the template output in `registration-email.service.ts` and `password-reset-email.service.ts`. Code wins. Placeholder convention: the 17 restyled frames keep the placeholders they already had (`[First name]`, `[email address]`, `[link]`); the 34 new frames use sample data.

**Identical to the code, nothing to fix (12 frames):** welcome; staff editor, moderator, super admin; password changed; password reset completed; account deletion requested; email change verify; email change notice; suspension generic and named category; reinstatement. Observation, not changed: the code builds "A ${roleLabel} account", so the editor email reads "A editor account has been created for you" in both code and Figma.

**Frames whose text was wrong against the code, now rewritten (5):**

1. `5108:6628` guardian-consent
   - Title "Approve Ade's Soccernity account" became "Consent requested for Ade's Soccernity account".
   - "Dear [Guardian first name], Ade Bello (age 14) has asked to join Soccernity and has given your name and email address as their parent or guardian. ..." (4 paragraphs) became "**Ade** has registered for a Soccernity account and listed you as their guardian." and "To review and respond to the request (no account needed):".
   - Button "Review and give consent" became "Review the request".
   - "Or paste this into your browser: soccernity.com/guardian-consent/confirm?token=..." became "If the button does not work, copy this link into your browser:" plus the URL.
   - "This link expires in 3 days." and "If it expires, Ade can send you a new request from their account ..." removed (not in the code).
   - "If you give consent and later change your mind, you can withdraw it from the guardian withdrawal page." became "If you approve and later change your mind, you can withdraw your consent at any time." (link on "withdraw your consent"), then "If you did not expect this email, you can safely ignore it."
   - Removed, not in the code: "Having trouble viewing this email? Open it in your browser." and the footer "You received this because ... Manage email preferences · Unsubscribe · Privacy Policy".
2. `5501:8584` guardian-approved-minor
   - Title "Your account is approved" became "Your guardian approved your Soccernity account". "Hi [First name]," became "Hi Ade," (the code greets with the minor's display name).
   - "Good news — your parent or guardian approved your Soccernity account. Continue registration to finish setting up your profile." became "Your guardian has approved your Soccernity account." and "There are still a few steps to finish setting up."
   - "Some protections stay on because you're under 18. You can see exactly what's on and off any time in Settings." removed (not in the code).
   - Button "Continue registration" became "Log in to continue registration". Fallback box and "If you did not create a Soccernity account, you can ignore this email." added.
   - Removed, not in the code: "Trouble viewing this email? View it in your browser." and "This is an automated message about your Soccernity account."
3. `5501:8607` guardian-consent-declined
   - Title "Your account wasn't approved" became "Your Soccernity account has been closed". This is the final-decline email (the code sends nothing for declines 1 and 2, Decision Log #389 / #395 B2), so the old "this time ... send a new approval request" wording matched no email.
   - Body rewritten to the five code paragraphs, including the reinstate paragraph and "They will need the email address of your account." (the `reinstatable` variant). The button "Open my account" is removed (the code has no button). "Trouble viewing ..." and "automated message ..." lines removed.
4. `7502:102880` guardian-feature-request
   - This was an "email block". It is now the whole email: "Hi," added; "Ade would like this video to be eligible for the "Talents" section ..." became "Ade would like one of their videos to be eligible for the Talents section ..." (code has no quotes); "... and Ade's username." became "... and their username."; fallback box and the sentence "You can use the same link later to withdraw your approval." added.
5. `5372:7272` password reset link
   - Title "Reset your password" became "Reset your Soccernity password". The body ("Hi [First name], We received a request to reset the password for your Soccernity account. Choose a new password using the button below. This link expires in 60 minutes. ... Thanks, The Soccernity Team") became the three code lines: "We received a request to reset your Soccernity password.", the button, "If you did not request this, you can safely ignore this email." The "60 minutes" claim is not in the code and is gone. "Trouble viewing ..." and "automated security message ..." removed.

Link styling (navy 600, underline) was applied to "Contact Us page" in the two suspension frames and "withdraw your consent" in the consent frame. That is the look, not a wording change.

## 3. The look as built (and what I corrected against the Dev code)

Frame 680 wide (390 mobile), page background `#F4F9EE`. Card 600 wide (366 on mobile, 12 margin), white, 1px `#E9EAF0` border, radius 16 (12 mobile), 4px green bar. Header: logo mark 28 x 29 plus "Soccernity" (Montserrat Bold 18, navy), 36 above and 24 below. Title Inter Bold 30/38 (24/32 mobile), letter spacing -0.3, 20 below. Body Inter 16/26 centred `#575C87`, paragraphs 20 apart, 48 side padding (24 mobile), 44 below the last block. Button 280 x 52 (full width on mobile), navy, radius 8, white Inter Bold 16, 28 above and below. Fallback box `#EFF7E5`, radius 8, padding 14 x 18, Inter 13/20, lead-in on one line, URL on the next in navy 600. List box tint, radius 12, padding 20 x 24, items Inter 15/24 left-aligned, text indented 20, 10 apart. Footer (welcome only): below the card, centred, 13/20, 20 below the card. No dashed divider, no bottom logo. Frame margin: 32 above the card, 40 below (12 on mobile).

My first build used 40px side padding, the URL inline after the lead-in, no title letter spacing, 40 above the card, 24 above the footer, a 358px mobile card with 16 margin, and 40 below the last block. After reading the Dev `email-layout.ts` I changed all 50 frames to the values above. The blend percentages (green 8% and 12%, navy 10% and 78%, on white) are from the Dev header comment.

Colour handling: navy and green are bound to the existing variables `brand/navy` (`VariableID:5096:4`) and `brand/green` (`VariableID:5096:3`). The four blends are local paint styles named for what they are: `Email/page background (green-tint blend)` `#F4F9EE`, `Email/card border (navy-tint blend)` `#E9EAF0`, `Email/tint box (green-tint blend)` `#EFF7E5`, `Email/body text (navy-tint blend)` `#575C87`. The styles are applied to the frame background, card border and tint boxes. The body text uses the same hex as a plain fill, not the style. No new hue.

Fallback box rule: a box is drawn only where the code calls the fallback with "If the button/link does not work, copy ... into your browser:". That is 13 frames, the same 13 the Dev report names. Paragraphs like "They can ask for a link here: URL" stay plain paragraphs with the URL in navy 600.

## 4. New frames: 29 desktop (680) and 5 mobile (390)

Placed in a free band to the right of the existing email band: x 7800 to 13280, rows at y 268100, 269069, 270124 and 271077 (pitch 800 across); mobile row at y 272262 (pitch 500). Every frame is named `Email — <template>`; mobile ones end `— Mobile`. Above each is a text label (a clone of the existing label text style, named `Label — Email — <template>`). Text follows `renderHtmlBody` in `registration-email.service.ts`, resolved with sample data (Ade, guardian Funke, guardian email `funke.bello@example.com`, team Marshes Rovers in London, organiser Sam Okafor, host `https://soccernity.com`, dates 4 / 5 December 2026, review deadline 3 January 2027).

The brief said eight two-factor-recovery templates; the code has **seven** (`link`, `guardian-link`, `minor-notice`, `waiting`, `completed`, `approved`, `declined`). The count of new templates is still 28: 41 templates plus the password reset is 42; 14 are covered by the restyled frames; 28 are new. The follow-up added the second `appeal-decision` body, so there are 29 new desktop frames.

| Frame id | Label id | Template | Height |
|---|---|---|---|
| `7710:147831` | `7710:147853` | verify-email | 517 |
| `7710:147854` | `7710:147878` | guardian-consent-withdrawal-request | 699 |
| `7710:147879` | `7710:147902` | guardian-reinstatement-link | 705 |
| `7710:147903` | `7710:147922` | guardian-reinstatement-confirmed | 549 |
| `7710:147923` | `7710:147944` | account-reinstated-by-guardian | 565 |
| `7710:147945` | `7710:147966` | guardian-consent-withdrawn (reinstate variant) | 705 |
| `7710:147967` | `7710:147986` | guardian-consent-reminder | 549 |
| `7710:147987` | `7710:148006` | guardian-consent-decline-lapse-reminder | 601 |
| `7710:148007` | `7710:148028` | guardian-consent-expired (reinstate variant) | 693 |
| `7710:148029` | `7710:148050` | guardian-minor-turned-18 | 719 |
| `7710:148051` | `7710:148069` | guardian-email-replaced | 503 |
| `7710:148070` | `7710:148088` | guardian-security-notice (two-factor on) | 503 |
| `7710:148089` | `7710:148107` | guardian-safety-notice (warning recorded) | 477 |
| `7710:148108` | `7710:148132` | guardian-roster-request | 829 |
| `7710:148133` | `7710:148154` | two-factor-recovery-link | 689 |
| `7710:148155` | `7710:148176` | two-factor-recovery-guardian-link | 663 |
| `7710:148177` | `7710:148196` | two-factor-recovery-minor-notice | 549 |
| `7710:148197` | `7710:148218` | two-factor-recovery-waiting | 637 |
| `7710:148219` | `7710:148237` | two-factor-recovery-completed | 529 |
| `7710:148238` | `7710:148256` | two-factor-recovery-approved | 529 |
| `7710:148257` | `7710:148275` | two-factor-recovery-declined | 451 |
| `7710:148276` | `7710:148294` | public-report-acknowledgement | 439 |
| `7710:148295` | `7710:148315` | report-actioned (content removed) | 569 |
| `7710:148316` | `7710:148335` | appeal-decision (overturned branch; renamed from `Email — appeal-decision`) | 485 |
| `7715:147188` | `7715:147205` | appeal-decision (upheld branch; added in the follow-up, x 13400, y 271077) | 413 |
| `7710:148336` | `7710:148366` | username-revoked | 921 |
| `7710:148367` | `7710:148388` | login-lockout-notice | 649 |
| `7710:148389` | `7710:148407` | contact-enquiry-notification | 425 |
| `7710:148408` | `7710:148425` | email-change-unavailable | 457 |

Mobile frames (390), chosen by structure:

| Frame id | Label id | Template | Structure shown | Height |
|---|---|---|---|---|
| `7711:147188` | `7711:147210` | verify-email | button + fallback box | 561 |
| `7711:147211` | `7711:147241` | username-revoked | list box (also the longest email by height, 921 desktop) | 1113 |
| `7711:147242` | `7711:147265` | welcome | footer | 657 |
| `7711:147266` | `7711:147285` | account-suspended | no button, inline link | 541 |
| `7711:147286` | `7711:147311` | staff-account-created (moderator) | longest button email (879 desktop; the longest overall, username-revoked, is already in the list) | 923 |

**No existing email message frame has a mobile version.** I searched all 711 top-level frames 390 wide for the email wording; none match. So the "six reference emails that have one today" is zero; nothing was skipped, there was nothing to mirror. No template has two buttons, so I drew the no-button case.

## 4b. Branch variants drawn (follow-up 2): 44 desktop frames

On the founder's instruction ("check everyone that is needed and build it"), every email whose rendered text differs by data or config, and that was not yet drawn, was listed from the code and drawn. Method: I read every `renderHtmlBody` case, `reportOutcomeCopy`, `SUSPENSION_REASON_LINES`, the registry in `guardian-security-notice.constants.ts`, and every `data.x ? ... : ...` branch, then cloned the closest existing frame and set the text to the code string. All 44 are cloned from frames of this round (the old archived layers of the source frames were not copied). Names are `Email — <template> (<variant>)`, each with a label 56px above.

Placed in a second free band under the first: x 7800 to 13480 (pitch 800, 7 columns), rows at y 274056, 275056, 276056, 277056, 278056, 279056 and 280056 (label 56px above each). The area was checked empty (no top-level node between y 273700 and 280500 in x 7700 to 14500) before drawing.

What is covered, by source in the code:

- `report-actioned`: 4 outcomes (`content_removed`, `warning_issued`, `user_suspended`, `dismissed`). `content_removed` is the frame `7710:148295` from the first pass; 3 drawn here.
- Security notices: 7 events (`two_factor_enabled` is the first-pass frame `7710:148070`; 6 drawn). `login_locked` also has its own subject, shown as the title.
- Safety notices: 13 events (`warning_issued` is the first-pass frame `7710:148089`; 12 drawn). All 13 share one subject.
- Closed-account emails (declined, withdrawn, expired) without the reinstate paragraphs (`reinstatable = false`, which is when `WEB_APP_BASE_URL` is unset or the closure is not reinstatable): 3 drawn.
- Suspension reasons: 7 named categories plus the generic line. `harassment_or_bullying` (`7046:63427`) and the generic line (`7046:63413`) were restyled earlier; 6 drawn. `child_safety_concern`, `other`, a missing category and any unknown category all render the generic line, so they have no frame of their own.
- Link and config branches (each changes the visible text or the structure): staff account with two-factor not required, with no sign-in link, and with neither (all three roles: moderator, editor, super admin); suspension and safety notice without the Contact Us link; reinstatement-confirmed without the withdrawal link; reinstated-by-guardian without the log-in link; contact-enquiry with the inbox link (the first-pass frame shows the no-link text).

| Frame id | Label id | Template | Variant | Height |
|---|---|---|---|---|
| `7726:147959` | `7726:147977` | report-actioned | warning issued | 569 |
| `7726:147978` | `7726:147996` | report-actioned | account suspended | 569 |
| `7726:147997` | `7726:148015` | report-actioned | dismissed ("No action taken") | 569 |
| `7726:148016` | `7726:148053` | guardian-consent-declined | not reinstatable (no reinstate paragraphs) | 575 |
| `7726:148054` | `7726:148073` | guardian-consent-withdrawn | not reinstatable | 561 |
| `7726:148074` | `7726:148093` | guardian-consent-expired | not reinstatable | 549 |
| `7726:148094` | `7726:148125` | account-suspended | hate_or_abusive_language | 523 |
| `7726:148126` | `7726:148157` | account-suspended | threats_or_violence | 523 |
| `7726:148158` | `7726:148189` | account-suspended | sexual_or_inappropriate_content | 523 |
| `7726:148190` | `7726:148221` | account-suspended | impersonation_or_fake_account | 523 |
| `7726:148222` | `7726:148253` | account-suspended | spam_or_scam | 523 |
| `7726:148254` | `7726:148285` | account-suspended | privacy_or_image_misuse | 523 |
| `7726:148286` | `7726:148302` | guardian-security-notice | two_factor_disabled | 503 |
| `7726:148303` | `7726:148319` | guardian-security-notice | backup_codes_regenerated | 503 |
| `7726:148320` | `7726:148336` | guardian-security-notice | password_changed | 477 |
| `7726:148337` | `7726:148353` | guardian-security-notice | email_changed | 477 |
| `7726:148354` | `7726:148370` | guardian-security-notice | password_reset | 503 |
| `7726:148371` | `7726:148387` | guardian-security-notice | login_locked (own subject "Sign-in locked on ...") | 503 |
| `7726:148388` | `7726:148404` | guardian-safety-notice | content_removed | 477 |
| `7726:148405` | `7726:148421` | guardian-safety-notice | account_suspended | 477 |
| `7726:148422` | `7726:148438` | guardian-safety-notice | account_reinstated | 477 |
| `7726:148439` | `7726:148455` | guardian-safety-notice | account_removed | 477 |
| `7726:148456` | `7726:148472` | guardian-safety-notice | username_removed | 477 |
| `7726:148473` | `7726:148489` | guardian-safety-notice | username_restored | 477 |
| `7726:148490` | `7726:148506` | guardian-safety-notice | username_review_declined | 503 |
| `7726:148507` | `7726:148523` | guardian-safety-notice | room_deactivated | 503 |
| `7726:148524` | `7726:148540` | guardian-safety-notice | media_not_approved | 503 |
| `7726:148541` | `7726:148557` | guardian-safety-notice | profile_image_not_approved | 503 |
| `7726:148558` | `7726:148574` | guardian-safety-notice | appeal_upheld | 503 |
| `7726:148575` | `7726:148591` | guardian-safety-notice | appeal_overturned | 503 |
| `7726:148592` | `7726:148630` | staff-account-created | moderator, two-factor not required (no 2FA paragraph) | 781 |
| `7726:148631` | `7726:148669` | staff-account-created | moderator, no sign-in link (no button) | 791 |
| `7726:148670` | `7726:148708` | staff-account-created | moderator, no sign-in link and two-factor not required | 693 |
| `7726:148709` | `7726:148740` | account-suspended | no Contact Us link ("... Contact Us page on Soccernity.") | 523 |
| `7726:148741` | `7726:148757` | guardian-safety-notice | no Contact Us link (plain text, not underlined) | 477 |
| `7726:148758` | `7726:148775` | guardian-reinstatement-confirmed | no withdrawal link (paragraph omitted) | 477 |
| `7726:148776` | `7726:148796` | account-reinstated-by-guardian | no log-in link ("Please log in again." instead of the button) | 523 |
| `7726:148797` | `7726:148813` | contact-enquiry-notification | with inbox link (underlined) | 425 |
| `7728:147959` | `7728:147997` | staff-account-created | editor, two-factor not required | 717 |
| `7728:147998` | `7728:148036` | staff-account-created | editor, no sign-in link | 727 |
| `7728:148037` | `7728:148075` | staff-account-created | editor, no sign-in link and two-factor not required | 629 |
| `7728:148076` | `7728:148114` | staff-account-created | super admin, two-factor not required | 755 |
| `7728:148115` | `7728:148153` | staff-account-created | super admin, no sign-in link | 765 |
| `7728:148154` | `7728:148192` | staff-account-created | super admin, no sign-in link and two-factor not required | 667 |

Not drawn: the missing Contact Us link combined with each of the other suspension reasons (the link branch and the reason are independent, so the no-link frame uses the harassment reason and each is shown once). Dates ("When:") use one sample, "4 December 2026, 10:42 UTC".

**Plain-text bodies (checked, not drawn).** Every email is sent with a plain-text part as well (`TextBody: renderTextBody(...)`, line 931). I rendered the text and HTML bodies of all 42 samples (41 templates, `appeal-decision` in both bodies) with the real functions and the repo's sample data and compared them paragraph by paragraph. 19 are identical after stripping tags. The other 23 differ only in how a link is carried: "open this link:" and the URL on its own line instead of a button and the "If the button does not work" box; a URL written out instead of an underlined "Contact Us page" or "reset your password"; bullets joined into one paragraph; and a different lead-in word for the link ("Sign in here:" / "Answer here:" / "Allow it, or not:" / "Please log in again:" against the button labels "Sign in to the admin console" / "Review the request" / "Log in"). I did not find a template whose plain text says something the HTML does not, or the reverse. The one text-only extra line (welcome: "You are receiving this email because you have a Soccernity account.") is the footer the HTML draws below the card. Method limits: sample data has every link present, so the missing-link branches of the text bodies were not compared; the HTML-to-text comparison is mechanical (tags stripped, whitespace folded), and I read all 23 differences by eye rather than trusting a count. Plain text has no layout, so there is nothing to draw; the harness is in the scratchpad, not committed.


## 5. Standing check

| Item | Before | After |
|---|---|---|
| djb2-xor hash of the first 2027 ids (without `7230:71662`) | 1857274486 | 1857274486 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 2868 | 2936 after the first pass (34 frames + 34 labels, nothing else added or removed; the archived `5439:7053` was renamed and hidden, not removed). At the start of follow-up 2 the page held 2948 (the 12 nodes above my last recorded 2936 are the 12 Change Guardian Email frames drawn by the Round D close-out, register Section 278; the hash of the first 2027 ids was unchanged, so none are among them). Follow-up 2 added 44 frames + 44 labels (38, then 6 more): **3036** |
| Text under 12px, text outside its frame, overlapping text (scripted over the 50 touched or new frames, visible layers) | n/a | 0, 0, 0 (and 0, 0, 0 over the 44 follow-up 2 frames, with no hidden text in them) |
| Overlap between new frames and labels | n/a | 0 (also 0 for the 44 follow-up 2 frames and labels against every top-level node) |

Notes on the check: a first scripted pass found 6.27px text in all 50 headers. It is a hidden group (`Layer_3`, `visible = false`) inside the original logo artwork that my clones inherited; it never renders. I removed that group from my 50 clones only. The original logo (`7008:56951`) is untouched. The restyled frames still touch two nodes that already overlapped their old versions: the oversized text `1870:2744` and the archived admin frame `7045:63053`; I did not move either.

## 6. Things I touched beyond the lists, or adjusted

- `5501:8584`: after the Dev-value pass it was 711 tall, which put its bottom 12px under the note `6628:22217` (top at y -30012). I set the frame to 699 (a 28px bottom margin instead of 40). The note was not moved.
- **Copy tags removed (follow-up, on the founder's instruction).** The `[COPY PENDING LEGAL REVIEW]` chip was part of the body text on five frames (`7046:63413`, `7046:63427`, `7046:63441`, `5108:6628`, `5501:8584`). First it was moved below the card as an annotation; it is now archived (the annotation text is hidden inside each frame's existing `ARCHIVED — pre-premium layers (2026-12-04)` frame, text unchanged) and the five frames were refitted to the card height plus the 40px margin. No visible text on any email frame carries the tag. The code renders it nowhere, and the code comments say it was cleared on 2026-11-22.
- **Old verify-email frame archived (follow-up).** `5439:7053` ("Success email - verify email", outside the original lists) was renamed `ARCHIVED — Success email - verify email (superseded by Email — verify-email 7710:147831)`, hidden, and moved from y -30711 to y -29680 (y + height + 400). Not deleted; the "Verify email title head" frame `5435:8132` next to it was not touched.
- **Frame heights after the tag removal:** 5501:8584 is 673 (the earlier 699 trim for the note below it is no longer needed; the gap to note `6628:22217` is 26px).

## 7. Not matched or not checked

- **The approved sample** was never seen (section 0). All look values are the brief's, confirmed only against the Dev code, not the sample.
- **Only 4 of 86 Dev screenshots were opened** (section 0). The other 46 Figma frames (27 new desktop, 15 restyled, 4 mobile) were not compared against their screenshot. Dev shows "Hi Ada," and `app.soccernity.com`; I used "Ade" and `soccernity.com`.
- **Placeholder convention is mixed.** The 17 restyled frames keep `[First name]` / `[link]` placeholders; the 34 new ones use sample data. I did not unify them.
- **appeal-decision** now has both bodies drawn (follow-up): overturned `7710:148316` and upheld `7715:147188`. The upheld frame was cloned from the overturned one and its text set to the code ("Hi," / "We have reviewed your appeal. The original decision on this report has been upheld, so no change has been made." / "If you have more information to add, you can reply to this email."). I viewed it in Figma; there is no Dev screenshot of the upheld body that I opened (Dev has `appeal-decision-desktop.png` for it, not opened).
- **Branch variants:** all drawn in follow-up 2 (section 4b); the only combination not drawn is the missing Contact Us link on each non-harassment suspension reason. The follow-up 2 frames were checked by script and by 3 screenshots (declined not reinstatable, security notice, reinstated-by-guardian without a link), not against Dev screenshots. Plain-text bodies compared with the HTML, not drawn (section 4b).
- **Mobile.** No two-button email exists in the code. The "longest email" is `username-revoked` (by rendered height); I drew the next longest button email as well.
- **Fonts.** Inter stands in for the system font stack, as the brief says. The wordmark uses Montserrat Bold. Real line breaks in a mail client will differ by a word here and there.
- **Logo.** The header uses the existing vector, not the PNG the email serves.
- **The Build Plan docx** (Section 9) was not edited; its Decision Log has no #702 row. The Decision Log entry is recorded in `docs/build-register.md` Section 279 and `docs/project-status-log.md`, the same way #698 was.
- **Screenshot tooling:** the figma.com image URLs are blocked by the sandbox proxy, so I read the screenshots as inline base64 instead. No effect on the result.

## 8. Decision Log and register numbers

Decision Log #702, build register Section 279. First written as #700 / Section 277; `sprint-6/emails-premium` (the Dev half) merged to `main` as #700 / Section 277 and the Round D close-out took #701 / Section 278, so this entry was renumbered (merge of `main` into this branch, both sets of entries kept). No earlier Decision Log entry is resolved or superseded, so no forward pointer is added.
