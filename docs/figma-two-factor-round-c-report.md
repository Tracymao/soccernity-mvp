# Figma: Round C, the two-factor family (web, admin, admin sign-in)

Decision Log #695, register Section 272, branch `figma/two-factor-round-c` (harness branch `claude/two-factor-round-c-zofacl`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, schema, route, copy, legal text or colour was changed. Every `[COPY PENDING LEGAL REVIEW]` tag is left exactly as it was.

This is the Figma half of Round C. The code half is Decision Log #694 / register Section 271 / `docs/web-two-factor-round-c-report.md` (PR #1077).

## 0. What was matched to what

I started this pass before #694 was on `main`, so the first part of the work (the web frames, the admin card geometry) was drawn from the brief's stated values and from the states the code rendered at that time. #694 landed while the work was in progress. I then merged `origin/main`, opened the screenshots in `docs/screens/two-factor-round-c/` and corrected the frames they covered. Where a frame and a screenshot differed, the screenshot won. Section 6 lists exactly which screenshots I opened. Everything not on that list was **not** compared against a screenshot.

## 1. Standing check, before and after

| Check | Before | After |
| --- | --- | --- |
| Top-level count | 2815 | 2830 (15 new frames; nothing else added at top level) |
| Hash of the first 2027 top-level ids after filtering `7230:71662` (djb2-xor, start 5381) | 1857274486 | 1857274486 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |

Final audit over the 113 visible, non-archived two-factor family frames (1207 text layers; hidden layers and anything under an `ARCHIVED` ancestor ignored; the Settings Shell, navbar, logo and top-bar chrome ignored):

- No text under 12px.
- No text outside its frame.
- 5 text overlaps, all the same case: a modal dialog (with its scrim) sitting over the page content behind it (`6902:32811`, `6902:32956`, `6902:33104`, and `6906:33959`, which this round did not touch). They are intentional.

## 2. Frames restyled in place (ids unchanged, so there is no "new content id")

No frame was replaced, so every old id is still the live id.

### Admin sign-in side (20 frames, 1440 x 1184)

`6896:32445`, `6896:32472`; enrolment `6899:32468`, `6899:32495`, `6899:32522`, `6899:32549`, `6899:32579`, `6899:32615`, `6899:32651`, `6899:32687`, `6899:32707`, `6899:32759`; code prompt `6900:32510`, `6900:32541`, `6900:32578`, `6900:32615`, `6900:32650`, `6900:32670`, `6900:32699`, `6900:32728`.

Set: card 420 wide, radius 12, padding 40 x 36; title Inter 600 24; labels Inter 600 14; controls 44 tall, radius 8, 1px `color/border/field`; buttons 44 tall, radius 8, Inter 600 14, primary full width; code cells 44 x 52, gap 8, radius 8; QR 216; links navy 600 14 with the 2px green underline; page background the white + `brand/green-tint` 12% mix; callouts white with a 1px light border, radius 8 and a 3px `semantic/alert` bar (the shipped sign-in callout, screenshot-checked); setup key and backup codes in a monospace font; disabled primary at navy 75%; cell states (empty first cell active, wrong code navy 2px, locked digits kept on a tint fill).

The locked code-prompt frame `6900:32615` gained the "Use a backup code instead" link the shipped screen shows.

### Admin Settings card (4 frames)

`6902:32691`, `6902:32811`, `6902:32956`, `6902:33104`. Field labels Inter 600 14, callouts radius 8 with a navy bar. **Buttons stay 40 tall**, not 44: #694 kept the in-session buttons at 40 (the shipped Settings card and dialogs match Roles), and I first made them 44 and then put them back after reading #694. `6902:32565` was already archived and hidden. The Edit role frames (`6902:33251`, `33382`, `33532`, `33682`, `33820`) were not touched.

### Web (restyled to the brief's values and the code's states)

- Sign-in side pairs, desktop and mobile: code prompt `6711:27530` / `6712:27524`; backup code `6711:27590`, `6711:27617` / `6712:27584`, `6712:27611`; lost-device request `6912:34766`, `6912:34795`, `6913:34766` to `6913:35173` (1.1 to 1.5); code prompt with recovery waiting `6914:35106`, `6914:35140`.
- Link pages: adult `6914:34766` to `6914:35084`; guardian `6915:34766` to `6915:34998`.
- Settings two-factor: `6655:2`, `6655:41`, `6655:85`, `6655:137`, `6655:173` and the mobile set `6655:27159` to `6655:27322`; pass H `6711:26922`, `6711:27117`, `6711:27333` and mobile `6712:27330`, `6712:27387`, `6712:27465`.

Set: 48 tall controls radius 8 (52 stacked on mobile), 1px navy-60% field borders, links navy 600 with a 2px green underline, headings Montserrat 600 (32 desktop, 26 mobile) and everything else Inter, banners green-tint with a 3px navy bar radius 8 padding 16, 440 column on desktop and 350 on mobile, code boxes 52 x 60 / 44 x 54 Inter 600 24 with an invalid navy 2px border. Tick icons replace the old "?" and "24h" badges, the "Back to log in" button is the outline style, "Done" buttons the code does not render are archived, and the mobile Settings frames now use the signed-in navbar (`header 4 — mobile`) in place of the logo-only bar (the old bar is kept as an `ARCHIVED — Settings Top Bar — Mobile` layer).

Two things done after the screenshots landed:

- The desktop Settings frames' content column was 352 wide with the authenticator row wrapping at 159; it is now 540, as the shipped page draws it (`6655:2`, `41`, `85`, `137`, `173`, `6711:26922`, `27117`, `27333`).
- The backup-codes frames `6711:27117` and `6712:27387` had dashed "Code 1" to "Code 10" placeholders; they are now numbered, outlined, monospace boxes like `web-settings-backup-codes`.

## 3. Frames archived

Hidden, renamed `ARCHIVED …` and moved to y + height + 400. Never deleted.

| Frame | Id |
| --- | --- |
| Login, 2FA recovery, choose how to confirm (desktop / mobile) | `6711:27559` / `6712:27553` |
| Login, 2FA recovery, email and password (desktop / mobile) | `6711:27646` / `6712:27640` |
| Login, 2FA recovery, check your email (desktop / mobile) | `6711:27673` / `6712:27667` |

These were superseded by the lost-device request flow (`6912` / `6913`) and the emailed-link pages (`6914` / `6915`). Layers archived inside live frames: the logo-only mobile Settings bar and the "Done" buttons on the cancelled, approved, declined and guardian-problem link pages (the code renders none). `6902:32565` was already archived.

## 4. New frames (15, the only new top-level nodes)

Each exists because the code renders the state. A "screenshot?" of no means no shipped screenshot of that state exists, so the frame follows the code only.

| State | Frame | Id | Screenshot? |
| --- | --- | --- | --- |
| Web code prompt, checking the code (digits kept, "Checking…", disabled) | Desktop | `7672:145161` | no (transient) |
| | Mobile | `7672:145230` | no |
| Web code prompt, locked ("Too many incorrect codes. Try again later.") | Desktop | `7672:145198` | yes, `web-code-prompt-locked-1280` opened |
| | Mobile | `7672:145267` | 390 not opened |
| Web Settings, On with "8 backup codes left." and "Get new backup codes" | Desktop | `7673:145161` | yes, `web-settings-on-1280` opened |
| | Mobile | `7673:145277` | 390 not opened |
| Web Settings, loading (bare 32px spinner; the label is screen-reader-only in `LoadingState`) | Desktop | `7673:145200` | no |
| | Mobile | `7673:145332` | no |
| Web Settings, load error ("Couldn’t load your two-factor settings." + Try again) | Desktop | `7673:145238` | yes, `web-settings-load-error-1280` opened |
| | Mobile | `7673:145386` | 390 not opened |
| Link page, loading | Desktop | `7674:145639` | no |
| | Mobile | `7674:145690` | no |
| Link page, load error ("Couldn’t load this page. Check the connection and try again.") | Desktop | `7674:145664` | no |
| | Mobile | `7674:145715` | no |
| Admin sign-in, wrong email or password ("Invalid email or password.") | Desktop | `7675:145651` | yes, `admin-signin-wrong-password-1280` opened |

The link-page pair is named "adult and guardian": `RecoveryConfirmPage` and `RecoveryGuardianPage` render the same `Shell` with `LoadingState` and `Alert` for these two states, so one pair covers both pages. I did not draw a guardian-styled copy.

States that already had a frame and so got no new one: the admin enrolment "locked after 5 wrong codes" (`6899:32651`), the admin code-prompt locked state (`6900:32615`), web turn-off confirm (`6711:27333`).

## 5. Values checked against the shipped CSS

The frames now use the sizes and states in `apps/web/src/pages/twoFactor/twoFactor.css`, `apps/admin/src/pages/two-factor/twoFactor.css` and `AdminLoginPage.css`. Where the brief and #694 disagreed, the shipped value is drawn: admin in-session buttons 40 (not 44), the admin sign-in callout (tint + navy bar for the single-line wrong-password error, white + light border + alert bar for the notice, wrong-code and locked callouts), the wrong-code cell state (navy 2px), the disabled primary (navy 75% on white), the monospace key and codes.

## 6. Not matched or not checked

Screenshots I opened and compared with a frame: `admin-signin-wrong-password`, `admin-signin-required-notice`, `admin-code-prompt-wrong`, `admin-code-prompt-locked`, `admin-enrol-key`, `admin-enrol-backup-codes`, `admin-card-regenerate-dialog`, `web-code-prompt-locked`, `web-recovery-adult-confirm`, `web-settings-on`, `web-settings-load-error`, `web-settings-backup-codes` (all at 1280). **Every other screenshot in that folder was not opened**, and **no 390-wide screenshot was opened at all**, so every mobile frame is unchecked against a shipped screenshot. Specifically not checked:

- All the other web recovery link pages (cancel, waiting, expired, guardian), the lost-device request pages (1.1 to 1.5), the backup-code prompt and its wrong state, the Settings scan, key, enter-code, wrong-code, success and turn-off steps, and the admin enrolment QR, wrong-code, locked and expired frames. These follow the brief and the code, not a screenshot.
- The mobile Settings frames were restyled before the screenshots landed and not re-compared.
- Frame `6913:34826` (1.2b, wrong details or locked) is restyled because the brief listed it, but the code does not render that state (the web report says the same); it stays flagged as not in code.
- Approximations: the admin callout border is the field border at 35% (the code's border is a light grey token); the disabled admin primary is a navy paint at 75% opacity (the code mixes navy with white); the admin active code cell is drawn as a 2px navy border without the second focus ring; the spinner is drawn from the CSS (3px tint track, quarter green arc) and does not animate.
- The Settings shell, navbar and the web Settings page title and left menu are shared chrome and were left as they are; their sizes differ from the shipped page (the frame menu is wider).
- The web "Regenerate backup codes" password step (`view.kind === "regenerate"`) renders in code with no frame and was not on the new-frames list, so it is not drawn.
- Admin dialog fields (password field in the regenerate dialog) were not restyled; the screenshot shows a tint fill with a navy focus ring, the frame shows a tint fill without the ring.
- The pre-existing frames `6906:*` (enforcement-off profile frames) and the 5 modal overlaps are unchanged.
- No real device, Firefox, Safari or screen reader was involved; this is Figma only.

## 7. Decision Log and register

Decision Log #695 and register Section 272 (this PR). Forward-pointers added to the Status column of #397 and #402 (the pass H prompts and the recovery choose-method flow they decided, now archived in Figma). The Build Plan docx has no #695 row, as for #691 to #694.
