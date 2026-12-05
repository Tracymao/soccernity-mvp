# Emails premium layout: report

Branch `sprint-6/emails-premium` (the session's own branch was `claude/laughing-bell-m6yrtj`; the brief's name was used). Decision Log #700, build register Section 277. Dev half only (code); the Figma half is a separate brief. PR opened, not merged.

**Scope: layout only. No copy, route, recipient, subject, preheader, link, send-point or Postmark change.** Plain-text bodies are untouched (`email-text-bodies.spec.ts` and its snapshot pass unchanged: 43 snapshots).

## 1. What changed

| File | Change |
|---|---|
| `services/api/src/modules/auth/registration/email/email-layout.ts` | New layout, new `renderEmailButton`, new helpers `renderEmailFallback(leadIn, url)` and `renderEmailList(items)`, new header, exported `EMAIL_COLOURS`. |
| `.../registration-email.service.ts` | 13 "link does not work" paragraphs call `renderEmailFallback` with their own exact lead-in; the `username-revoked` `<ul>` calls `renderEmailList`. No wording touched. |
| `.../password-reset-email.service.ts` | Not edited. It already calls the layout. |
| `services/api/src/scripts/render-email-previews.ts` | Also renders the overturned branch of `appeal-decision`, so it writes 43 files: the 41 templates, the overturned appeal, and the password reset (the 42 emails plus one extra body). |
| Specs | `email-layout.spec.ts` (updated and extended), `email-html-escaping.spec.ts` (helpers covered), `registration-email.service.spec.ts` (two assertions, see section 5). |
| `docs/screens/emails-premium/` | 43 HTML files, 86 screenshots (680px and 390px), `stress/` (16 awkward cases, 32 screenshots), `compare-visible-text.mjs`. |

## 2. Values set

- Colours: navy `#282E65`, green `#7BB929`, page `#F4F9EE`, tint `#EFF7E5`, card border `#E9EAF0`, body text `#575C87`. The old `#6A6E93`, `#D4D5E0`, `#B5B7CB` are gone (a spec asserts it, and asserts no other hex is used).
- Outer table: page background, padding 32 / 16 / 40 / 16 (12 on every side at 520px and below).
- Card: one `<td>` (`class="sn-card"`) inside a table with `max-width:600px`; white, 1px border, `border-radius:16px` (12px at 520px and below), `overflow:hidden`. Outlook gets a fixed 600px ghost table.
- 4px green bar (`bgcolor`, `height="4"`) across the card top.
- Header: logo mark 28x29 (`alt="Soccernity"`) and wordmark "Soccernity" (Montserrat, Helvetica Neue, Arial; 18px bold navy), centred, 36px above and 24px below. No logo URL means the wordmark stands alone. The dashed divider and bottom logo row are gone.
- Title `<h1>`: system sans stack, 30/38 bold, letter-spacing -0.3px, navy, 20px below; 24/32 at 520px and below.
- Body cell: padding `0 48px 24px` (24px sides at 520px and below), centred.
- Paragraph 16/26, 20px bottom margin; `<strong>` navy bold; links navy 600 underlined.
- Footer (only `welcome`): outside and below the card, centred, 13/20, body colour, 20px above.
- Button: 280px wide (100% at 520px and below), navy `bgcolor`, radius 8, `mso-padding-alt:16px 8px`, `<a>` `display:block` padding 16px 8px, 16px bold, line-height 20px, white, no underline. Measured in Chromium: 280 x 52 (desktop), 316 x 52 (390px). 8px above, 28px below.
- Fallback box: tint fill, radius 8, padding 14px 18px, 13/20, body colour, centred; lead-in, `<br>`, URL in navy 600.
- List box: tint fill, radius 12, padding 20px 24px 10px, left-aligned `<ul>` 15/24, 10px between items.
- One `<style>` block, one `@media (max-width:520px)` rule set: title 24/32, side padding 24, button 100%, card radius 12, outer padding 12. Nothing else.
- Fonts: body/title `-apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Helvetica, Arial, sans-serif`. No web font is loaded.

## 3. Deviations and clarifications (read these)

1. **The approved sample was not available to me.** `email-sample.zip` is not in the repository or the sandbox. Every value above comes from the brief. The brief says the sample wins where they disagree; I could not check, so this needs a human comparison against the sample.
2. **`word-break:break-all` is on the URL only, not on the whole fallback box.** The brief puts it on the cell. In the first render at 390px that split the lead-in sentence mid-word ("copy this link int / o your browser"). Moving it to the URL span fixed that; the URL still breaks anywhere. One cosmetic side effect remains: a break can leave a single character on the last line (`forgot-passwor` / `d` on `password-reset-completed` and `login-lockout-notice` at 390px).
3. **Card border `#E9EAF0`.** Used as written in the brief. Navy 10% on white computes to `#EAEAF0` (one step different in red).
4. **Contrast figures differ slightly from the brief's.** The brief says 6.6:1 and 5.7:1; computed from the hex values it is 6.39:1 on white and 5.81:1 on the tint (section 6). Both pass.
5. **Hidden preheader keeps `font-size:1px`.** It is `display:none`, so it holds no visible text. The "no font under 12px" assertion excludes the preheader and the zero-size spacer cell (the green bar), and says so. The preheader colour changed from white to the page colour to match the new background.
6. **List items are escaped by the helper**, so the quotes and apostrophes in the `username-revoked` list are now `&quot;` / `&#39;` in the HTML. Visible text is identical. Two assertions in `registration-email.service.spec.ts` searched the raw HTML for `can't ...` and `"Soccernity member"`; they now decode those two entities first. Nothing else in that spec changed.
7. **The brief's list example is wider than the code.** Only `username-revoked` uses a `<ul>`; the suspension and removal emails do not, so only one template uses the list helper. A spec asserts no template emits a bare `<ul>` / `<li>`.
8. **Visible-text proof treats the wordmark specially.** The "Soccernity" wordmark moved from the bottom of the layout to the header, so the comparison removes that one cell from both versions (each must contain exactly one) and compares everything else, including `<title>` and the hidden preheader.
9. **43 renders, not 42**, because `appeal-decision` has two bodies. The 42 emails are all covered.

## 4. Copy comparison (before vs after)

Method: `docs/screens/emails-premium/compare-visible-text.mjs`. HTML from the base commit (`8f189f9`) and from this branch, rendered with `npm run email:preview`. For each file: wordmark cell removed, `<style>` and comments removed, `<br>` and closing block tags counted as a space, other tags as nothing, entities decoded, whitespace collapsed. Checked that it can fail: a deliberate one-word change in a copy made it report a difference.

**Result: all 43 files identical** (the 42 emails plus the overturned appeal body).

| # | Email | Visible text |
|---|---|---|
| 1 | account-deletion-requested | identical |
| 2 | account-reinstated-by-guardian | identical |
| 3 | account-reinstated | identical |
| 4 | account-suspended | identical |
| 5 | appeal-decision-overturned | identical |
| 6 | appeal-decision | identical |
| 7 | contact-enquiry-notification | identical |
| 8 | email-change-notice | identical |
| 9 | email-change-unavailable | identical |
| 10 | email-change-verify | identical |
| 11 | guardian-approved-minor | identical |
| 12 | guardian-consent-decline-lapse-reminder | identical |
| 13 | guardian-consent-declined | identical |
| 14 | guardian-consent-expired | identical |
| 15 | guardian-consent-reminder | identical |
| 16 | guardian-consent-withdrawal-request | identical |
| 17 | guardian-consent-withdrawn | identical |
| 18 | guardian-consent | identical |
| 19 | guardian-email-replaced | identical |
| 20 | guardian-feature-request | identical |
| 21 | guardian-minor-turned-18 | identical |
| 22 | guardian-reinstatement-confirmed | identical |
| 23 | guardian-reinstatement-link | identical |
| 24 | guardian-roster-request | identical |
| 25 | guardian-safety-notice | identical |
| 26 | guardian-security-notice | identical |
| 27 | login-lockout-notice | identical |
| 28 | password-changed | identical |
| 29 | password-reset-completed | identical |
| 30 | password-reset | identical |
| 31 | public-report-acknowledgement | identical |
| 32 | report-actioned | identical |
| 33 | staff-account-created | identical |
| 34 | two-factor-recovery-approved | identical |
| 35 | two-factor-recovery-completed | identical |
| 36 | two-factor-recovery-declined | identical |
| 37 | two-factor-recovery-guardian-link | identical |
| 38 | two-factor-recovery-link | identical |
| 39 | two-factor-recovery-minor-notice | identical |
| 40 | two-factor-recovery-waiting | identical |
| 41 | username-revoked | identical |
| 42 | verify-email | identical |
| 43 | welcome | identical |

## 5. Tests and checks run

Light checks only, as asked. Run in `services/api`:

- `tsc --noEmit`: clean. `eslint` on the email, password-reset and preview-script paths: clean.
- `jest` on `src/modules/auth/registration/email`, `src/modules/auth/password-reset` and `src/modules/account`: 22 suites, 894 tests, 43 snapshots, all pass (snapshot file unchanged).
- New assertions: contrast of five pairs (4.5:1 or better), only the approved hex values appear, no visible font size under 12px for any of the 43 emails, no `@font-face` / `@import` / `<link>`, every `font-family` ends in a generic sans-serif, one `<style>` block with one 520px media query, card/bar/border markup, footer below the card, helpers escape both arguments, every fallback call passes a plain value, each template keeps its own lead-in (including the `copy this into your browser:` forms).
- Not run: full suites, e2e, build beyond the preview script. The web and admin apps were not touched.

## 6. Contrast (computed, not measured in a client)

Computed in `email-layout.spec.ts` from the hex values the layout uses (WCAG 2.x relative luminance):

| Pair | Ratio |
|---|---|
| Body text `#575C87` on white | 6.39:1 |
| Body text on tint `#EFF7E5` | 5.81:1 |
| Navy on white (links, strong, title) | 12.58:1 |
| White on navy (button) | 12.58:1 |
| Navy on tint (fallback URL) | 11.45:1 |
| Body text on page `#F4F9EE` (footer under the card) | 5.97:1 |

## 7. Previews and screenshots

`npm run email:preview` renders all 43 files. Playwright (Chromium) screenshots at 680px and 390px, saved individually in `docs/screens/emails-premium/<template>-desktop.png` / `-mobile.png`, HTML beside them. I opened the verify-email, welcome (desktop) and username-revoked (390px) screenshots at full size; all 43 emails at 390px in contact sheets; 24 of the 43 at 680px in contact sheets (three of the six sheets; the other 19 desktop screenshots were not opened, only covered by the overflow script below); and all the stress cases at both widths. A script also checked, for every page at both widths, that nothing sits outside the card and the page does not scroll sideways: no failures.

Awkward cases (`docs/screens/emails-premium/stress/`): longest real subject (`two-factor-recovery-guardian-link`, 64 characters), a subject of about 190 characters, a 75-character unbroken hyphenated name and a long spaced name (title, `<strong>`, roster email), a 330-character URL (fallback box on `verify-email` and `login-lockout-notice`), list with a long name, footer with a long name, no button and no link (`account-reinstated`, `account-suspended` with no contact link), `password-changed` with a long name, a 25-sentence reason, staff email without link and without two-factor, a layout-only page with two buttons, and no logo URL. None ran outside the card, clipped the button or broke the layout.

The brief's look-for list, answered:
- Text outside the card: none. Button clipped: none (52px tall, 100% width at 390px). Long URL: wraps inside the box.
- Very long name or reason: wraps, hyphenated names break at hyphens, nothing overflows.
- Empty paragraph leaving a gap: only when data is empty (see "Noted but left out").
- No template has two buttons. The two-button case was checked only with a layout-only page.
- The screenshots load the logo from a local copy of `apps/web/public/email/soccernity-logo-mark.png` (the sandbox cannot reach `app.soccernity.com`). The committed HTML files point at the production URL, as the real emails do.
- Largest email is 6.6 KB (was 5.9 KB), far below Gmail's clipping limit.

## 8. Not checked

- Gmail (web, iOS, Android), Outlook (desktop, web, iOS), Apple Mail and Yahoo were not tested. All screenshots are Chromium only.
- Dark-mode inversion in those clients was not tested. The layout declares a light colour scheme only, as before.
- Outlook desktop will show square corners (buttons, fallback and list boxes, card), and probably ignores `overflow:hidden` (not tested), so the green bar would not follow the card's rounding there.
- The rounded corners, the 1px card border and `overflow:hidden` clipping depend on each client; some strip or ignore them.
- The system font stack was not seen in Segoe UI, Roboto or San Francisco; Chromium on Linux used its own fallback sans-serif, so line breaks can differ in real clients.
- Montserrat is not loaded (no web font), so the wordmark is Helvetica Neue or Arial in most clients.
- Not compared against the approved sample (not available to me; deviation 1).
- No send test through Postmark, no spam-score or link-tracking check.
- No screen reader check. The logo image has `alt="Soccernity"`; the wordmark text sits next to it, so a screen reader may say the name twice.
- Full test suites, e2e and the web and admin apps were not run.

## 9. Noted but left out

- (Closed by Decision Log #709 / register Section 286: these four now use the fallback box, the logo `alt` is empty and `break-all` is replaced by `<wbr>` break points. See `docs/web-social-groups-report.md`, "Email leftovers".) Paragraphs that show a raw URL after "here:" (`guardian-consent-declined`, `-withdrawn`, `-expired`: "They can ask for a link here:"; `guardian-reinstatement-confirmed`: "You can withdraw your consent at any time here:") were not turned into fallback boxes. They are not "button does not work" sentences, and the brief names the box for those. They render as centred paragraphs and wrap, but are plainer than the rest.
- An empty `<p></p>` (for example `staff-account-created` with an empty `roleSentence`) leaves an extra 20px gap. Real data always fills it today; a fix means skipping empty paragraphs in a template, which is outside "layout only".
- `break-all` can leave one character alone on a URL's last line (deviation 2).
- A screen reader may announce "Soccernity" twice (logo `alt` plus wordmark). The brief fixes the `alt`.
- Decision Log #700 and register Section 277: first taken as #699 / 276, renumbered when merging `main`, which had taken #699 / 276 for the Round D close-out. The Figma half of this brief may still claim a number; whichever merges second needs to renumber.
- The Build Plan docx has no #700 row (same as #697 to #699).
