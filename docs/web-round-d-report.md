# Round D (web): Verify Email, Club Picker, signup shell check, Change Guardian Email select

Decision Log #697, register Section 274. Developed on `claude/vigilant-planck-ruic74` (the branch this session was given; the brief named `sprint-6/web-round-d`). PR opened, not merged.

**No schema, API, route, copy or colour change.** Visual and layout only. No new hex, no new token value, no new dependency. Every `[COPY PENDING LEGAL REVIEW]` string is untouched. Light mode only.

How it was checked: Playwright (Chromium, headless) against the Vite dev server with every API call mocked by `page.route`; reduced motion on for the screenshots, motion on for the animation and hover measurements. Lint and typecheck of `apps/web`, and the tests of the touched area (17 files, 262 tests including `fonts`; `noDeveloperNotes`, `foundations` and `pendingCopyManifest` also pass). No full suites, build or e2e.

Screenshots: `docs/screens/web-round-d/` (111 files, 1280 and 390, 320 where asked, deviceScaleFactor 1). I opened every state I restyled, singly or on a contact sheet. I did not open all 111 at full size: the guardian capture-only states were opened for the ones named in section 6 only. Capture scripts are in `docs/screens/web-round-d/scripts/`.

## 1. Values set: Verify Email (`pages/verify-email/VerifyEmail.css`)

All sizes from `authForm.css` variables. `authForm.css` is imported by the two page components, not by a CSS `@import` (see section 5, finding 1).

| Item | Value (measured in the browser) |
|---|---|
| Column | 440px (`--auth-panel-width`) on desktop; no overflow at 320, 390, 1280 |
| Buttons | 48px, radius 8; side by side in the 440 column, sharing its width; at ≤520px stacked, full width, 52px (`min-height`, so a long label can wrap) |
| Primary | same green; hover is a 1px lift, `--sn-elevation-2` and navy 8% mixed into the green, not a colour swap; pressed is flat |
| Secondary | same fill; border `--auth-border` (navy 60%), hover `--auth-border-hover` plus the green-tint fill |
| Focus | navy 2px outline, offset 2 |
| Send again / Resend link | shared link rule (added to the `authForm.css` link lists): navy 600, 2px green underline, 3px and a green-tint plus on hover, 44px tall box with a -12px block margin to keep the row tight. Disabled: `--verify-text-secondary`, underline on the quiet grey, no hover tint, no opacity |
| Headings | Montserrat 600, 32/40 desktop, 26/32 at ≤520px; subheading Inter 400 16/24 |
| Cards | radius 12, tint variant kept, padding 24 (20 mobile). Rows: icon circle 24, title Inter 600 16/24, body 14/21 |
| Spinner | 64px kept; under reduced motion `animation: none`, the ring stays, the "Verifying your email…" heading and subheading are already on screen |
| Resend message | 14/21 (it was already 14/18 on the prompt via the W9 override; the base rule said 13) |
| Entrance | column children fade and rise 8px, 240ms, 40ms apart (5 steps, measured delays 0, 40, 80, 120, 160ms). Verified icon circle: one scale 0.9 to 1, 240ms. Nothing loops |
| Reduced motion | `animation: none !important; transition: none !important` on the page and everything in it |

## 2. Values set: Club Picker (`pages/signup/ClubPickerStep.css`)

| Item | Value |
|---|---|
| Search | 48px at every width (it never stacks), radius 8, border `--auth-border`, hover `--auth-border-hover`; focus ring on the bar (`:focus-within`): navy 2px, offset 2, green-tint-28 halo (measured with motion settled). Icon 18px. Input text 16px (was 15, 14 on mobile). Placeholder `--picker-text-secondary`, opacity 1 |
| Cards | radius 12, border stays `--picker-icon-inactive`; hover border `--auth-border-hover`, 150ms. Logo tile 48 radius 8 (44 radius 10 on mobile, as before). Name Inter 600 16/24, secondary 14/21, members 14/21 |
| Join | 40px high, hit area 44 (`::after` inset -2px, measured top and bottom -2px), radius 8, Inter 600 15, 112px wide (full width stacked at ≤520). Hover lift and darken, visible navy focus ring. Joining: outline, `--auth-border`, secondary text, disabled. Joined: green-tint, navy text, disabled, with a 16px check drawn by `::before` (mask of the existing `change-password-check.svg`) and the word "Joined" kept |
| Load more | 48px, radius 8, `--auth-border`, full column width at every size; disabled text uses the secondary token, not opacity |
| Continue | 48px desktop (316 wide, as before), 52px full width at ≤520, radius 8, green as shipped (see 5, finding 4) |
| Headings | `--auth-title-size` Montserrat 600, 26/32 mobile; subheading Inter 400 16/24, 8px under the title |
| Item error | 14/20 with the 3px alert bar, text in the primary colour, still under its card. The "What to do" link in the verify-needed message takes the shared link style |
| Entrance | heading, subheading, search, then the first 8 cards (measured delays 120 to 400ms, 40ms apart); the 9th and later cards have no animation (measured: 8 of the first 12 animated; after Load more, 0 of the 16 cards past the eighth). Off under reduced motion |
| Confirmation view | heading `--auth-title-size`, body 16/24 (measured 32/40 and 16/24 at 1280) |
| Shell | own full-bleed shell under AppShell kept; no horizontal overflow at 320 or 390 |

The mobile size reductions for card name (15), secondary (13) and members (12) were removed: at ≤520 they now keep the desktop 16, 14 and 14 (nothing under 12px was the rule; 12 was the lowest value on the page).

## 3. Contrast (computed from the real token values, not measured on screen)

Same arithmetic as `authContrast.test.ts`, which now holds these pairs.

| Pair | Ratio | Needed |
|---|---|---|
| Control border, navy 60% on white | 3.76:1 | 3:1 |
| Hover border, navy 80% on white | 6.80:1 | 3:1 |
| Hover border on the green-tint hover fill | 6.17:1 | 3:1 |
| Navy text on white | 12.58:1 | 4.5:1 |
| Secondary text (navy 70%) on white; placeholder; disabled link; Joining; disabled Load more | 5.01:1 | 4.5:1 |
| Navy on green-tint-12 (Joined, tint card) | 11.42:1 | 4.5:1 |
| Secondary text on green-tint-12 (tint card rows) | 4.79:1 | 4.5:1 |
| Step number, navy on green-tint-28 | 10.01:1 | 4.5:1 |
| Navy on the green button | 5.28:1 | 4.5:1 |
| Navy on the darkened hover green | 4.69:1 | 4.5:1 |
| Disabled Continue: navy 75% on white over green 25% on white | 4.75:1 | 4.5:1 |

Not held to a ratio: the "✓" glyph in the Verified circle (green on green-tint-28) and the "!" glyph, both `aria-hidden` and decorative; the card border (decoration, as briefed).

## 4. Part C: signup shell check (Register, Age Gate, Guardian Details at 1280, 960, 390, 320; plus 961 and 1024 measured)

Checked and fine:
- Right-hand copy visible and inside its pane on Age Gate and Guardian Details at 961, 1024 and 1280; hidden at 960 and below, which is the one `@media (max-width: 960px)` rule, now closed correctly (the test that guards the unclosed-media-query bug passes). Register shows its illustration at 1280 (screenshot).
- Pane transition: motion on gives `auth-pane-enter 0.32s` on the right pane and `auth-panel-enter 0.24s` on the left panel; under reduced motion both are `none`. One animation is still reported running under reduced motion: `sn-page-arrive` on the app chrome (`loading.css`), which the global reduced-motion switch shortens rather than removes. It is not part of the signup sheet.
- Left panel 440px wide at 1024 and above, 358 at 390, 288 at 320; no horizontal overflow at any width; nothing under 13px on these pages.
- No value in `SignupSplitScreen.css` repeats one set in `authForm.css`, except the mobile title (below).

Found and fixed: at 390 and 320 the title on all three signup screens measured 32/40, not 26/32. The same measurement came out on the branch base, before this round. The cause is in section 5, finding 1. Fix: the mobile title rule is now `.signup-split .signup-split__heading` (two classes), so a later copy of the shared sheet cannot win the tie. Measured after: 26/32 at 390 and 320.

Found and left: the decorative rings run behind the paragraph in the navy pane at 961 and above (Age Gate and Guardian Details), so thin ring lines cross some lines of text (copy sits above the rings, z-index 1, so the text is on top; the ring stroke is green at 35%). Moving them is a design call, not a bug I could confirm against the frame, so I did not touch it. See `shell-guardian-details-1280.png`.

## 5. Findings worth a decision

1. **Late copies of `authForm.css`.** `guardianShared.css` and `twoFactor.css` pull `authForm.css` in with a CSS `@import`, which inlines a second copy of it. In the dev server that copy lands after `LoginPage.css`, `SignupSplitScreen.css` and `Auth.css`, and wins the equal-specificity tie with their mobile title rules. Measured on the branch base and again after this round: `/login` and `/forgot-password` titles are 32/40 at 390 (the shared mobile value is 26/32). I fixed only the signup one (Part C). I did not change those pages, or the two `@import`s. The production CSS order was not checked (no build), so I do not know if the shipped site is affected. For my own sheets I did not add more copies: the three components import `authForm.css` directly.
2. **"Resend cooldown" and "Send again in 30s" do not exist in code.** The prompt page has one link, "Resend verification email", disabled only while the request is in flight; there is no timer and no countdown text. I styled that disabled state and captured it (`verify-prompt-sending-*`). A cooldown state would be new behaviour, so I did not build it.
3. **Verify prompt buttons.** The brief's "Full width on mobile" is applied to every state; on desktop two buttons share the 440 column (about 211 and 213 wide) instead of the old fixed 316.
4. **"Continue ... navy as today".** The shipped Continue button is green, so it stays green. The disabled state (never reached in the app) is a lighter green with navy-75% text so the 4.5:1 holds.
5. **Confirmation view is unreachable today.** No caller passes `confirmationMessage` to `ClubPickerStep`; the styles are set and the screenshots come from a temporary harness (not committed as app code; stand-in wording).
6. **Search placeholder is clipped at 320** ("Filter loaded clubs by nam…"). Copy unchanged.

## 6. Part D

**D.1 Change Guardian Email select.** The select now sits in `.cge__select-wrap` and carries `cge__input cge__select`; the chevron, `appearance: none`, 48px right padding and the empty-option colour come from the same `authForm.css` rules the signup select uses (extended to list the new classes). Measured: 48px high, radius 8, border navy 60% (same as the text inputs beside it), hover navy 80%, focus navy 2px outline offset 2 plus the green halo, padding-right 48, disabled opacity 0.6 on the control and its chevron. Same options, same `value` handling, still a native `<select>`. Screenshots: `change-email-select-closed|focused|chosen|error|disabled-*`. The open list could not be captured (headless Chromium does not draw the native popup into screenshots); it is not checked.

**D.2 Capture-only states.** `docs/screens/web-round-d/guardian-<state>-1280.png` and `-390.png`: consent-loading, consent-load-error, card-verification (before the card step starts; Stripe's own form needs a network the sandbox does not have), card-verified, reinstatement-success, reinstatement-expired, reinstatement-window-closed, clip-ask, clip-allowed, clip-already-approved, clip-link-error, clip-expired, team-loading, team-ask, team-approved, team-cancelled, team-link-dead, team-load-error. All API responses are mocked in the browser; the clip page has no video (`mediaUrl: null`), so the player is not shown.

**D.3 Frame 12 (approval link unusable).** No code page renders it. On `/guardian-consent/confirm` with an expired, used, declined or malformed token the page shows the full consent form (the request-summary lookup fails silently, so the wording falls back to "the account holder"); only after the guardian presses "I consent" or "I do not consent" does one inline line appear above the buttons, taken from the server's rejection ("This link is invalid or has expired. Ask the account holder to resend the request.", or the server's own declined/withdrawn sentence). Screenshots: `guardian-confirm-link-expired-*`, `-malformed-*`, `-declined-*`. The closest whole-page state is on a different page: `/guardian-consent/reinstate` with a link that is expired or already used renders "This link can't be used" with a "Request a new link" link (`guardian-reinstatement-expired-*`). That is a reinstatement link, not an approval link, and its copy differs. A used approval link is not an error on the confirm page at all: the server treats a re-click of a still-valid confirmed token as success. I built nothing.

## 7. Tests

`authForm.test.ts`: both sheets added to the shared list (balanced braces, no literal white) plus a round D block (no `@import` copy and the components import the shared sheet, tokens only, shared variables, no font under 12px, Montserrat for headings only, reduced motion, flat media queries), the 440 column and 52px stacked buttons, the first-eight-cards rule, the select wrapper, and the signup mobile title rule. `authContrast.test.ts`: the pairs in section 3. `w9CompareStyles.test.ts`: the pins that the brief replaces were updated (member line 14/21, Load more 48, subheading margin, resend row 14/20 and 14/21, subheading 24, stacked heights); the frame values the brief leaves alone are still pinned. The disabled Continue first failed the 4.5:1 test at a 40% green mix (4.18:1); it is now 25% (4.75:1).

## 8. Not checked

- A real phone, touch targets by hand, Firefox, Safari, a screen reader, keyboard-only use by hand (focus rings were measured with a script that tabs, not by a person), forced colours.
- The select's open list on any device; the native list is the browser's.
- Real API responses (everything is mocked), Stripe's card form, the clip page with a real video.
- The production build's CSS order (finding 1) and anything in a built bundle.
- Full web suite, API suite, build, e2e.
- The `club-picker` entrance when typing in the filter: cards that move into the first eight start the animation again (CSS cannot tell a filtered card from a new one). Seen in the rules, not in a recording.

## 9. Noted but left out

- Login, Forgot and Reset titles at 32/40 on a phone (finding 1).
- Rings behind the paragraph text in the navy pane (section 4).
- The right-panel `h2` on Age Gate and Guardian Details is Inter 600 30, not Montserrat; `SignupSplitScreen.css` also keeps a literal `rgba(123, 185, 41, …)` fallback for the tint. Neither is in this brief.
- The native checkbox on the guardian approval page draws in the browser's blue (visible in the confirm screenshots).
- Verify and Club Picker still run under AppShell's header with the negative-margin shell, as the brief asked; the signed-in header shows on the verified, invalid and missing states and the logo-only bar on the prompt and the Club Picker (it depends on the route's chrome).
- The Figma builder should know the Verify prompt buttons and the Club Picker Continue are no longer 316px wide / 64px / radius 6, and that "Joined" has a check.
