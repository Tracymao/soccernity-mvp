# Figma: Settings comparison, Security, Account mobile, Deactivate and Delete, Club, Inactive, switch specimen (A9-B)

Counts line: states in scope 48; opened both 43; measured 5; rule only 0; not reached 0; frames changed 34; frames drawn 0; layers archived 10.

Branch `claude/figma-settings-account-security-eetqg8` (the brief names `figma/web-settings-compare-account2`; the session harness fixes the branch, as it did for A8-A). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Decision Log #809, build-register Section 346. Figma and docs only: no application code, test, migration, route, app copy or colour change. There is no Dev half.

**Nothing in the list was left unreached.** Every frame in the pair list below was looked at. Five states were only measured, not opened as a pair, because the Dev set has no shot of their own (see "What the counts mean"). The Dev shots that have no Figma frame are listed as "code only" and were not drawn, because the prompt does not list them.

## What the counts mean

- **States in scope (48):** Figma frames in the brief's list that exist and have a Dev shot or a code rule to match: Security desktop and mobile (2), Account mobile, Menu mobile and Overview mobile (3), the six Deactivate and five Delete states, desktop and mobile (22), Inactive Account (4), Club (14: 7 desktop, 7 mobile), the switch specimen (1), and the under-18 email frames not in A8-A's 36 (the mobile frame and the desktop "link sent again" frame, 2). Frames compared in A8-A (`docs/figma-web-settings-compare-account-report.md`, 36 frames) are not counted again.
- **Opened both (43):** the Figma frame and the Dev screenshot were both opened and put side by side. For frames 390 wide the Figma shot was composited next to the Dev shot at 390; at 1280 the Dev content box (left x 530, top y 219) was cropped and put next to the Figma content frame (Figma frame 1440 = Dev + 80 in x). Numbers were taken first (PIL band measurements of the Dev shot against the Figma values), then the pair was opened.
- **Measured (5):** the Dev set has no shot of its own for the state, so the frame was set to the numbers of the nearest Dev shot and the code, with no side-by-side view: Deactivate Empty (desktop and mobile; layout equals the error frame), Delete Empty (desktop and mobile; layout equals the delete-error frame) and Delete Done desktop (the track was drawn; the frame itself was not opened beside `progress-delete-end-after-1280`).
- **Rule only (0), not reached (0).**

## Pair table

States: D = desktop (1440), M = mobile (390). "Dev shots" are in `docs/screens/web-settings-account/` unless named; `-after` shots only. Result is what was found or changed.

| State | Dev shots | Figma ids | How checked | Result |
|---|---|---|---|---|
| Security D | `web-settings-privacy/security-overview` 1280 (stale rail) | 2926:8056 | opened both | title secondary colour |
| Security M | `web-settings-privacy/security-overview` 390 | 5695:8279 | opened both | matched (title fix applied earlier); header and back bar are shared instances |
| Account M | `account-overview` 390 | 5607:7813 | opened both | title and lead were black fallback paint, now the secondary paint (copied from a good paint, variable-bound); chevron slot 16 to 8 px so the Deactivate row wraps as Dev does |
| Menu M | `hub` 390 | 6289:15068 | opened both | matched, no change |
| Overview M | `landing` 390 | 6297:15173 | opened both | "All settings" card 86 to 84 high (padding 10), chevron slot 8 and gap 8 so the description wraps as Dev does |
| Deactivate Intro D | `deactivate-intro` 1280 | 2924:7358 | opened both | note panel border and padding |
| Deactivate Confirm D | `deactivate-confirm` 1280 | 6213:15640 | opened both | note fixed; rest matched |
| Deactivate Saving D | `deactivate-busy` 1280 | 7762:168469 | opened both | input value 16/24, grey stroke, spinner arc, busy button stroke, note |
| Deactivate Empty D | none (layout = error frame) | 7762:168672 | measured | note fixed |
| Deactivate Wrong password D | `deactivate-error` 1280 | 7769:158294 | opened both | note fixed |
| Deactivate Done D | `progress-end`, `progress-start` 1280 | 7762:168879 | opened both | 4 px track at 28% green (`brand/green-tint-28`) drawn |
| Delete Confirm D | `delete-empty` 1280 | 6225:14789 | opened both | matched |
| Delete Saving D | `delete-busy` 1280 | 7762:169072 | opened both | input, spinner, button stroke |
| Delete Empty D | none (layout = error frame) | 7762:169264 | measured | matched numerically |
| Delete Wrong password D | `delete-error` 1280 | 7769:158462 | opened both | matched |
| Delete Done D | `progress-delete-end` 1280 | 7762:169460 | measured | track drawn; frame itself not opened beside the shot |
| Deactivate Intro M | `deactivate-intro` 390 | 5695:8262 | opened both | note |
| Deactivate Confirm M | `deactivate-confirm` 390 | 6213:15617 | opened both | note |
| Deactivate Saving M | `deactivate-busy` 390 | 7762:169646 | opened both | stroke, spinner |
| Deactivate Empty M | none (layout = error frame) | 7762:169705 | measured | note |
| Deactivate Wrong password M | `deactivate-error` 390 | 7769:158626 | opened both | note; matched |
| Deactivate Done M | `progress-end` 390 | 7762:169768 | opened both | track |
| Delete Confirm M | `delete-empty` 390 | 6225:15024 | opened both | matched |
| Delete Saving M | `delete-busy` 390 | 7762:169817 | opened both | stroke, spinner; Dev dot count differs (sample data) |
| Delete Empty M | none (layout = error frame) | 7762:169865 | measured | matched |
| Delete Wrong password M | `delete-error` 390 | 7769:158658 | opened both | matched |
| Delete Done M | `progress-delete-end` 390 | 7762:169917 | opened both | track |
| Inactive choices D | `inactive-choices` 1280 | 1662:2782 | opened both | spacing and lead colour |
| Inactive delete confirm D | `inactive-confirm` 1280 | 6217:14677 | opened both | spacing re-laid |
| Inactive choices M | `inactive-choices` 390 | 5780:8679 | opened both | spacer and Actions restructured; side padding 24 to 16 (the code's `--auth-side-padding-mobile`), buttons 358 wide |
| Inactive delete confirm M | `inactive-confirm` 390 | 6215:14657 | opened both | Cancel above Delete account; side padding 16; the label is centred as in the code (`.acct-interstitial__inner` is `text-align: center`) |
| Club list D | `club-list` 1280 | 5570:7813 | opened both | note line height 22 |
| Club changed selection D | `club-selected` 1280 | 7763:155621 | opened both | matched |
| Club saving D | `club-saving` 1280 | 7769:158003 | opened both | spinner archived (the code shows the word only) |
| Club saved D | `club-saved` 1280 | 7763:156039 | opened both | matched |
| Club save failed D | `club-error` 1280 | 7763:156458 | opened both | matched |
| Club no clubs D | `club-empty` 1280 | 7763:156883 | opened both | matched |
| Club load failed D | `club-loaderror` 1280 | 7763:157269 | opened both | offset, line height, underline |
| Club list M | `club-list` 390 | 5570:7887 | opened both | note 14/22 (112 to 120 high); "Represented" name block 50 to 48; Save button full width (the code's mobile rule) |
| Club changed selection M | `club-selected` 390 | 7763:157697 | opened both | same three fixes |
| Club saving M | `club-saving` 390 | 7769:158202 | opened both | same; button full width; spinner archived |
| Club saved M | `club-saved` 390 | 7763:157844 | opened both | same |
| Club save failed M | `club-error` 390 | 7763:157992 | opened both | error row 14/22 Medium, wraps to two lines, the 3 px alert bar spans both lines |
| Club no clubs M | `club-empty` 390 | 7763:158146 | opened both | Browse clubs full width; the lead box is 320 wide so the lead wraps in three lines as in Dev (see "Not matched") |
| Club load failed M | `club-loaderror` 390 | 7763:158261 | opened both | content moved to y 96 with 48 px padding top and bottom as `.club-rep__status`; frame 200 to 264 high (nothing within reach overlaps) |
| Switch specimen | `switch-states`, `switch-disabled` 1280 (`switch-focus` opened, code only) | 7882:186711 | opened both | track, knob, check and border match on Off, On and Disabled on at 8x zoom; no change, component not rebuilt |
| Email under-18 M | `email-sent` 390, `email-sent-again` 390 | 6990:51948 | opened both | matched (no "We sent the link again." line: that is the sent-again state, which has no mobile frame) |
| Email under-18 link sent again D | `email-sent-again` 1280 | 7880:194848 | opened both | matched |

## Frames restyled (34, ids in the table)

Desktop Deactivate and Delete (11 frames) and mobile (11 frames): the note panel is now a 1 px `color/icon/inactive` border, radius 12, padding 20/16/16/16, gap 4, with the 3 px green bar; the busy frames got the 16 px 2 px ring (navy with a transparent top), the grey field stroke, the 16/24 value and the busy button stroke; the four Done frames show the 4 px progress track at 28% green and hide the animated fill (see archived layers). Security desktop (title paint). Account mobile, Overview mobile (see table). Inactive, four frames. Club, 10 frames (3 desktop, 7 mobile; see table). Not changed: Menu mobile, Club selected/saved/error/empty desktop, Delete Confirm/Empty/Wrong desktop and mobile, the switch specimen, both under-18 frames.

## Layers archived (10)

All hidden and named `ARCHIVED …`; nothing deleted.

- 4 spinner base rings: `7899:192631` (Deactivate Saving D), `7899:192632` (Delete Saving D), `7899:192633` (Deactivate Saving M), `7899:192634` (Delete Saving M). The code draws one ring with a transparent top.
- 2 club saving spinners: `7903:7537` (D), `7903:7541` (M). The code shows the word "Saving…" only.
- 4 progress fills, one per Done frame: `7762:169070`, `7762:169644`, `7762:169815`, `7762:169957` (hidden and renamed in this pass). The code animates the fill; the static Dev shot shows the track only.

While working I edited, by mistake, the hidden archived copies in the Club save-failed and no-clubs mobile frames (a text weight, a width, a layout sizing). I put them back, with the one exception that the archived "Browse clubs" button there now hugs its text. The hidden copies are not drawn.

## New frames

None. No state was drawn: the prompt lists none that lacks a frame.

## Older-name pairs resolved

- "Which Club Do I Represent — Selector" (and the "— Mobile" and state names) pairs with the `club-*` Dev shots (list, selected, saving, saved, error, empty, load error).
- "Inactive Account", "Inactive Account — Delete (Confirm)" and "Community — Inactive Account — Mobile", "Community — Inactive Account — Delete (Confirm) — Mobile" pair with `inactive-choices` and `inactive-confirm`.
- "Settings — Account — Mobile", "… Menu …" and "… Overview …" pair with `account-overview`, `hub` and `landing`.

## Figma only

- The Settings Top Bar and Back Bar instances, the Settings Shell and the header carry decoration that the Dev header does not (Dev has a 90 px header with search, chat and the avatar chip; the Figma mobile Settings frames use the 64 px Top Bar). Not touched (header, footer and shared instances are out of the brief).
- The Inactive mobile frames use a 90 px top bar whose wordmark is larger than the Dev header's wordmark. Header, out of scope.
- The "Copy Tag" layer on the Two-Factor frames (not part of this pass).

## Code only (Dev shots with no Figma frame; not drawn)

- Interaction shots (33 in `web-settings-account`: 18 `focus-*`, 6 `hover-*`, 9 `forced-*`; 2 in `web-settings-privacy`: `focus-security-row`, `forced-security-overview`).
- States with no frame: `deactivate-signedout`, `delete-signedout`, `deactivate-typed`, `delete-typed`, `email-waiting`, `email-password-typed`, and the "link sent again" state for mobile (no mobile twin of `7880:194848`).
- The green page loading bar under the header that the Dev `club-saving` and `delete-busy` shots show: it is part of the app header, out of scope.
- Every tablet (820) shot; there are no tablet frames.
- The vertical centring of the Inactive page in the viewport: the Figma frame is as tall as its content.

## Copy fixes

None. Sample data differs between the Figma frames and the shots (for example "adeniyi.new@example.com" against "new.address@example.com", and the number of dots in a password field); this is data, not copy. Every `[COPY PENDING LEGAL REVIEW]` tag is as the code has it.

## Premium rail check

Zero selected rail rows with a solid navy fill in the 46 frames that carry a rail or a Back bar. (A first pattern matched the navy primary buttons "Deactivate account" and "Delete account" by name; they are navy by design and not rail rows.) The stale Dev shots `security-overview-*` and `two-factor-status-*` (navy rail, no panel card) were followed only for the geometry, never for the rail.

## Text checks

Two runs, hidden and ARCHIVED layers ignored: 46 frames (580 visible texts), then the two Inactive mobile frames and the five frames edited last (Club save failed, no clubs and load failed mobile, Account mobile, Overview mobile; 55 texts). In both runs: none under 12 px, none outside its frame, no overlapping texts. Frames edited before the first run were not re-run unless named in the second.

## Standing check

| | Start | End |
|---|---|---|
| Top-level count (page `0:1`) | 3435 | 3437 |
| Hash (id `7230:71662` removed, first 2027 ids joined, djb2-xor from 5381) | 3527024778 | 3527024778 |
| Queue `5794:8710` | 1100 x 620 | 1100 x 620 |

The count rose by two because other builders added two Two-Factor frames (`7899:193641`, `7903:879`); this pass created no top-level node. `figma.currentPage` was not always the real page during the session, so every read used page `0:1` by id.

## Dev screenshots opened

`account-overview`, `landing`, `hub` (390); `security-overview` (390, 1280); `club-list`, `club-selected`, `club-saving`, `club-saved`, `club-error`, `club-empty`, `club-loaderror` (390, and 1280 for the desktop frames); `deactivate-intro`, `deactivate-confirm`, `deactivate-busy`, `deactivate-error`, `progress-end` (390, 1280); `delete-empty`, `delete-busy`, `delete-error`, `progress-delete-end` (390, 1280); `inactive-choices`, `inactive-confirm` (390, 1280); `switch-states`, `switch-disabled`, `switch-focus` (1280); `email-sent`, `email-sent-again` (390, 1280).

## Not matched or not checked

- **Shared instances:** the Settings Top Bar, Back Bar and header differ from the Dev header; the logo in the Shell and Top Bar instances sits 8 px left of Dev (an instance child's x cannot be overridden). Out of scope, not fixed.
- **Club no-clubs mobile lead wrap:** Inter in Figma sets the text about 2% narrower than the browser does, so "Join" fitted on the first line. The lead box is 320 wide so the wrap matches Dev. If the shell's text box changes, this width should go back to 326.
- **Measured only (5):** see the table.
- **Not looked at as a pair:** Delete Done desktop, Deactivate Empty, Delete Empty (no Dev shot of their own).
- **Dark mode:** not checked.
- **`--sn-green-tint-28`:** the Figma variable `brand/green-tint-28` exists and the track is drawn with it, but the CSS custom property `--sn-green-tint-28` that `accountActions.css` names is still defined nowhere in `apps/web/src`, so the 4 px track does not show in the running app. A one-line token addition for a Dev builder.
- **Interaction, tablet and sign-out states:** code only, see above.
- The pull request is not merged.
