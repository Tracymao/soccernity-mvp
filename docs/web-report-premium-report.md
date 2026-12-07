# Report premium pass: the Report dialog, the shared report fields, the message context step and the public Report page (A11-A, Dev)

Decision Log #822, register Section 359. Branch `claude/dreamy-ptolemy-8lqzzi` (the brief names `sprint-6/web-report-premium`; the session harness fixes the branch). Screenshots: `docs/screens/web-report-premium/`. Area test: `apps/web/src/components/report/reportPremium.test.ts`. Web CSS only, plus one import line in `ReportPage.tsx`. No API call, route, copy string (no `[COPY PENDING LEGAL REVIEW]` string is on these surfaces), category, rule about when a report can be sent, button order or focus handling changed. The pull request is not merged.

**Numbers.** The brief assigned #817 / Section 354. On `origin/main` (95d3969) #817 and Section 354 are TRN-4H's, and #820 / Section 357 are A10-B's, and #821 / Section 358 are CH-H49's (merged to `main` while this PR was open, so the pass was renumbered once more), so this pass takes the next free ones: **#822 and Section 359**. #818 / Section 355 (A11-B) and #819 / Section 356 (A11-C) are left free for the two Figma builders. Other sessions may renumber.

## 1. What the surfaces were, and what they are now

Look only. The dialog now follows the shipped Blocked users "Unblock" dialog (`pages/settings/BlockedUsersPage.css`: `.blocked-users__scrim`, `__dialog`, `__dialog-title`, `__dialog-body`, `__dialog-actions`, `@keyframes blocked-fade-in` and `blocked-dialog-in`), with its own `report-*` keyframes.

### Values set

| Part | Before (main) | After |
|---|---|---|
| Scrim | no animation | fades in over `--social-fast` (`report-fade-in`); `padding: 24px 16px`, `z-index: 100`, `overflow-y: auto` kept |
| Card | radius 12, hand-written shadow, gap 14 | radius `--sn-radius-xl` (16), `--sn-elevation-2`, padding 24, gap 16, rises 4px and fades in over `--social-enter` (`report-dialog-in`); `max-width: 440px`, `max-height: calc(100vh - 48px)` with scrolling kept |
| Title | raw "Inter" 600 20/24 | `600 var(--sn-text-title-sm-size) / var(--sn-text-title-sm-line) var(--sn-font-display)` (Montserrat 20/28) |
| Line under the title | raw "Inter" 600 12/15, secondary | Inter 400 14/22 (`--sn-text-body`), secondary; sits 8px under the title |
| Error line | raw "Inter" 500 13/1.4, navy | Inter 500 `--sn-text-body-sm` (13/20), navy (never red) |
| Buttons | 999px pills, `10px 18px`, raw 12/15 text, 37px tall | 48 tall (`--social-control-height`), radius `--sn-radius-md`, Inter 600 `--sn-text-body` (14/22), `flex: 1 1 96px`, gap 12, side by side |
| Submit | navy, raw `#fff` | navy fill, `--sn-text-on-navy` (the stale "no such token" comment is deleted) |
| Cancel / Back | outline, navy border | outline, 1px **navy** border (literal reading of the brief; see 8.4) |
| Disabled button | `--sn-text-secondary` on grey (3.8:1); Cancel used opacity 0.6 | navy text on `--sn-icon-inactive`, not-allowed, no opacity (9.54:1) |
| Hover, press, focus | none for the dialog buttons beyond the ring | hover (inside `hover: hover`): Submit lifts 1px on elevation 2, Cancel gets elevation 1; press pushes 1px; navy 2px ring offset 2; same transitions as `.blocked-users__unblock` |
| Forced colours | none | 1px `CanvasText` card border; Submit `ButtonText` / `ButtonFace`; disabled `GrayText` |
| Reduced motion | none | enter animations, transitions, press and hover lift all off |
| Category row | 8px radius, no border, 11px padding (42 tall) | min height 48, radius `--sn-radius-lg` (12), 1px `--sn-icon-inactive` card border; chosen row = `--sn-green-tint-12` fill on a `--social-border` (navy 60%) border; label Inter 500 14/22 navy |
| Radio | 20px, 2px navy ring, 10px navy dot | unchanged, plus a 150ms dot transition (off under reduced motion); focus ring kept |
| Legend, labels | raw "Inter" 600 13/1.2 | Inter 600 `--sn-text-body-sm` |
| Textarea | green tint fill, transparent border, radius 8, min 110, raw 14/1.25 | white fill (`--sn-background-page`), 1px `--social-border`, radius `--sn-radius-md`, min 96, Inter 400 14/22; focus ring unchanged (2px navy, offset 1; border goes navy) |
| Hint, counter | raw 600 12/1.25 and 600 **10px** | hint Inter 500 13/20, counter Inter 500 12/16; nothing under 12px; the details counter stays `aria-hidden` and the context counter keeps its `aria-live="polite"`, both unchanged |
| Sending (fieldset disabled) | opacity 0.7 on rows and radios | **no opacity**; rows keep their look (the chosen row stays tinted so what is being sent stays visible); textarea takes the grey fill with navy text; buttons grey |
| Context step rows | 8px radius, no border, 10px padding | min 48, radius 12, 1px card border; chosen row = green tint on the control border; the reported row keeps its 2px navy edge and its "Reported message" pill |
| Context pills, time | **11px** pill, raw 12 time | caption 12/16 (`--sn-text-caption`); reported pill uses `--sn-text-on-navy` (raw `#fff` deleted) |
| Context counter, limit line | raw 13, 12 | `--sn-text-body-sm` (13/20); "Clear selection" caption 12/16 with a 44px reach and a new focus ring |
| "Include the messages shown" | dialog pill | the dialog's outline button, compact: 40 tall, radius 8; takes its own row at 480px and below |
| Public page card | radius 12, padding 28 | radius `--sn-radius-xl` (16), 1px card border kept, padding 28 (24 at 560px and below) |
| Public page fields | green tint fill, transparent border, radius 8, raw 15px | 48 tall, white fill, 1px `--social-border`, radius 8, Inter 400 16/24 (stops iOS zooming in); the select carries the same class; textarea min 96 |
| Public page title, lede | raw "Inter" 700 32/1.25; 15/1.55 | Montserrat 600 24/32 (`--sn-text-title`); Inter 400 16/24 (`--sn-text-body-lg`) |
| "Involves a child" row | radius 8, 16px checkbox | radius 12, min 48, 20px checkbox, ring added |
| Public primary button | raw `#fff`, 15px, padding 16/24, opacity 0.6 when disabled | 48 tall, radius 8, Inter 600 16/24, `--sn-text-on-navy`, grey fill when disabled, hover / press / ring as the dialog |
| Success disc and button | raw 26px glyph | green fill disc 56px (green is only a fill), glyph at `--sn-text-title-size`; the "Back to Soccernity" link is the same 48 tall button |

`ReportPage.tsx` gains `import "../styles/socialControls.css";` before `./ReportPage.css` (the page never loaded the shared control variables; `ReportFields` on the page needs `--social-border`). The class names in all four TSX files are unchanged, so no existing test assertion moved.

### Fonts

`--sn-font-display` (Montserrat 400 to 700) is imported once in `main.tsx` for the whole app, so every report entry point has it. Computed title font in headless Chrome: `600 20px / 28px Montserrat, Inter, ...`.

## 2. Entry points and states (all in `docs/screens/web-report-premium/`)

36 states, each at 1280 and 390, before (from `main`, taken before any line changed) and after: 144 files, named `<state>-before-1280.png`, `-after-1280.png`, `-before-390.png`, `-after-390.png`. The harness mocked every API call with `page.route` and ran the real app (Vite dev server, headless Chromium, reduced motion on, scale factor 1).

| Entry point (real page) | Reason step | Other states |
|---|---|---|
| Post (Community feed card, "Report post") | `post-reason` | `post-selected`, `post-other-needs-details`, `post-childsafety-selected`, `post-error`, `post-sending`, `post-done`, `post-reported-note` |
| Comment (post page) | `comment-reason` | |
| User (private profile card, "Report user") | `user-reason` | `user-sending`, `user-done` |
| Bants room (Bants list, "Report room") | `bants-reason` | `bants-sending`, `bants-done` |
| Message, no context step (chat with one message) | `message-plain-reason` | `message-plain-done` |
| Message, with the context step | `message-reason-next-disabled`, `message-reason-next-enabled` | `message-context-default`, `-selected` (3), `-20-of-20`, `-long-list-default`, `-sending`, `-error`, `-done-with-messages` |
| Media daily-limit sheet, "Report the post or person" then "Report post" (`startOpen`) | `limit-sheet-post-reason` | |
| Public Report page (`/report`, full page) | `public-empty` | `public-filled`, `public-childsafety`, `public-other-needs-details`, `public-error`, `public-sending`, `public-success` |
| Media report panel (read only, not changed) | | `media-panel-open`, `media-limit-sheet` |

The user target is reached only from the private profile card, the one place `OtherProfilePage` offers "Report user" (the normal profile menu offers Copy link and Block only).

The six context-step states of the brief: default, some selected, 20 of 20 and sent with messages are screenshotted. **Loading and load error do not exist in the code**: the rows come from the chat the page already loaded (the component's own header says so), so there is nothing to screenshot and no retry button to size; nothing was added. The Figma file does draw both (`7025:59944`, `7025:60050`, per `docs/figma-message-report-context-report.md`); see section 6.

### How many screenshots I opened

- Full size, by eye: 11 files: `post-selected-after-1280`, `post-sending-after-1280`, `post-reason-after-390`, `post-error-after-390`, `message-context-selected-after-1280`, `message-context-20-of-20-after-1280`, `message-context-20-of-20-after-390`, `message-context-error-after-390`, `public-filled-after-1280`, `media-panel-open-after-1280`, and `message-context-selected-before-1280`. (A few more were opened and then superseded by a re-take; they are not counted.)
- On contact sheets (390 only, before and after side by side at half size): 24 states: `post-reason`, `post-error`, `post-sending`, `post-done`, `post-other-needs-details`, `post-childsafety-selected`, `post-reported-note`, `user-reason`, `user-sending`, `bants-reason`, `comment-reason`, `limit-sheet-post-reason`, `message-plain-done`, `message-context-default`, `message-context-error`, `message-context-done-with-messages`, `media-panel-open`, `media-limit-sheet`, `public-empty`, `public-filled`, `public-childsafety`, `public-error`, `public-sending`, `public-success`.
- Not opened by eye at all: the remaining 1280 files and the remaining before files (`bants-done`, `bants-sending`, `user-done`, `message-plain-reason`, `message-reason-next-*`, `message-context-sending`, `message-context-long-list-default`, `public-other-needs-details`, and the 1280 twin of every contact-sheet state). Their geometry is covered by the measurements in section 4, not by looking.

## 3. Contrast (computed from the light tokens; also asserted in the area test)

| Pair | Ratio | Needs |
|---|---|---|
| Disabled button text, navy on `--sn-icon-inactive` (navy 15% on white) | 9.54:1 (was 3.80:1, `--sn-text-secondary` on the same fill) | 4.5:1 text |
| Chosen row text, navy on the green tint 12% | 11.42:1 | 4.5:1 |
| Radio ring, navy on white / on the green tint | 12.58:1 / 11.42:1 | 3:1 |
| Field border on white (`--social-border`, navy 60% mix) | 3.76:1 (hover 80% mix 6.80:1) | 3:1 |
| Chosen row border on its tint | 3.41:1 | 3:1 |
| Secondary text on white / on the tint | 5.01:1 / 4.55:1 | 4.5:1 |
| `--sn-text-on-navy` on navy (Submit, reported pill) | 12.58:1 | 4.5:1 |
| Card border and unchosen row border (`--sn-icon-inactive` on white) | 1.32:1 | decoration only; the radio ring and label identify the control, same as the shipped Settings rows |

## 4. Measured in headless Chrome (reason step on a post, context step on a 26-message chat, public page)

Run at 1600, 1440, 1280, 1024, 820, 768, 390, 360 and 320 wide, plus 640 x 400 (what a 1280 x 800 screen shows at 200% zoom) and 320 x 256 (400% zoom, reflow). At every size: no horizontal overflow of the page or the card (`scrollWidth <= clientWidth`), every text in the reason-step card 12px or more (the test asserts no smaller size in any sheet), rows 48, radio 20 x 20, textarea 96, Submit and Cancel 48, radius 16, padding 24, "Include the messages shown" 40; public page fields, select and button 48, card radius 16, padding 28 (24 at 390 and below), title Montserrat 600 24/32.

- **Card height.** 767 before, 850 after (rows 42 to 48, buttons 37 to 48). At 1280 x 900 and wider it still fits; at 1280 x 800 and 1024 x 768 it scrolls inside its own `max-height` (it also did at 800 before). At 390 x 844 it now scrolls (796 cap); it did not before.
- **Buttons stay reachable at every size** (320 x 568, 320 x 256 included): measured, the Submit and Cancel rectangles are inside the viewport at all 11 sizes. This is because the button row is now sticky (8.1).
- **Side by side.** True at every size for "Submit report" / "Cancel". The context step's "Submit with 20 messages" and its Back button wrap to two rows at 390, 360, 320 and 320 x 256 (measured `sameRow: false`); at 768 and wider, and at 640 x 400, they sit side by side. With 1 message ("Submit with 1 message") they stay side by side at 390 (contact sheet).
- **"Largest browser text size":** not meaningful here. Every report size is set in `px`, so the browser's font-size setting does not move it (only page zoom does, which the 640 x 400 and 320 x 256 runs cover). Not tested with a real browser setting.

## 5. Focus handling: read, not changed

`ReportAction.tsx` handles Escape and Tab itself (`onDialogKeyDown`, local `FOCUSABLE`); `lib/useFocusTrap.ts` is the shared hook (Decision Log #795).

1. Escape not mid-send: the hook calls the caller's `onEscape`, so the `if (submitting) return` guard moves across unchanged. Covered.
2. Focus back to the trigger: the hook returns to the remembered opener or a `returnTarget`; `ReportAction` returns with `setTimeout(() => triggerRef.current?.focus(), 0)` and leaves it to the caller when `startOpen` hands over. Covered only with a `returnTarget` and `fallbackTarget` wired per case.
3. The confirmation taking focus, the context step taking focus on the dialog itself, and Back landing on the chosen radio are driven by the `stage` effect while the dialog stays mounted. The hook focuses once on activation and not per step, so this stays custom code. **Not covered.**
4. `startOpen`: the first radio is focused by `ReportCategoryField autoFocus`; for two targets the first stage is the target menu, which is not a dialog. The hook has no part in either.
5. The hook also pulls back focus that lands outside the card; `ReportAction` does not (a click outside closes it). Replacing one with the other is a behaviour change on a safeguarding path: a note here, not a change.

**One finding, same on `main` and not caused by this pass:** with a category other than the first chosen, Shift+Tab from the checked radio leaves the dialog (measured in headless Chrome: focus went to the chat list behind it, then its search box). The browser treats the nine radios as one tab stop, so "first focusable" never matches. The hook has the same list logic. See section 9.

## 6. The code-only list (what the code ships and the Figma frames do not draw)

Checked against the frame tables in `docs/figma-report-reason-categories.md` (in-app 01 to 09, public 01 to 05) and `docs/figma-message-report-context-report.md` (context step 01 to 06); not against the live Figma file, which I did not open (the A11-B and A11-C builders will). Names are screenshot names.

| State the code ships | Screenshot |
|---|---|
| Report this room (Bants room target): reason step, sending, sent | `bants-reason`, `bants-sending`, `bants-done` (the in-app frames draw post, comment and user only) |
| Sending on the user target, and sent on the user target | `user-sending`, `user-done` |
| Sending on the comment target (the frame set has one sending frame, on the post) | state exists, same dialog; no separate screenshot |
| Child safety concern chosen in the dialog (the minor flag is set, no visible change) | `post-childsafety-selected` |
| The plain "Reported" note that replaces the Report trigger after Close | `post-reported-note` |
| Message report with no context step (a chat with no other messages): "Submit report" instead of "Next" | `message-plain-reason`, `message-plain-done` |
| Message report with the context step: step one with "Next" disabled and enabled | `message-reason-next-disabled`, `message-reason-next-enabled` |
| Context step: submitting ("Submitting…"), send error | `message-context-sending`, `message-context-error` (the six frames draw default, some selected, 20 of 20, loading, load error, sent) |
| Context step: a long list scrolled to the reported message, with the counter and "Include" button | `message-context-long-list-default` |
| Sent with messages included | `message-context-done-with-messages` (drawn as `7027:59162` / `7027:59171`; listed so the builder can check the line) |
| Daily-limit sheet leading to the report dialog | `limit-sheet-post-reason` (the dialog is the post dialog; the sheet itself is the earlier media round) |
| Public page: Child safety concern chosen (the "involves a child" box ticked and locked) | `public-childsafety` |
| Public page: sending ("Submitting…", form disabled) | `public-sending` |
| Public page: error | `public-error` (drawn as public 04; listed for the new look) |
| Disabled textarea and rows while sending | seen in `post-sending`, `public-sending` |
| Hover, press, keyboard focus on rows, buttons, fields | not drawn anywhere; no screenshot (the harness mouse pointer rests on a row in some shots, which shows the row hover) |

**Drawn in Figma but not shipped by the code:** the context step's Loading (`7025:59944`) and Could not load (`7025:60050`, with a "Try again" button) frames. The code has no such states; nothing was built. Flag for the founder: either the frames are archived or the states are specified later.

## 7. Media panel next to the dialog (read, not changed)

Opened at 1280 and 390 (`media-panel-open`, `media-limit-sheet`), computed values read in headless Chrome.

| | Media panel (inline card) | Report dialog (modal), now |
|---|---|---|
| Surface | radius 12, 1px card border, white | radius 16, elevation 2 |
| Buttons | 40 tall, radius 8, Inter 500 13/20, Cancel border navy 60% mix | 48 tall, radius 8, Inter 600 14/22, Cancel border navy |
| Field | radius 8, 1px control border, Inter 400 16/24 | radius 8, 1px control border, Inter 400 14/22 |
| Label | Inter 500 12/16 | Inter 600 13/20 |
| Counter | Inter 400 12/16, secondary | Inter 500 12/16, secondary |

One family in colour and radius (navy fill, outline, 8px buttons, the control border on the field). Not one in size: 40 against 48 buttons, 13/500 against 14/600 text, a 16px against a 14px field, and a 12px against a 13px label. The panel is an inline card and the dialog a modal, so the larger controls are defensible in the dialog, but the field text size and the Cancel border differ for no reason. Left alone, as the brief says; a follow-up could take the panel to 48 and Inter 600 14/22.

## 8. Choices the brief did not spell out (all adjustable)

1. **Sticky button row, and a sticky error line.** The taller rows made the card scroll at 390 x 844 with the buttons hidden below the fold (screenshot `post-reason-after-390` before the fix showed Submit cut in half). `.report-dialog__buttons` is now `position: sticky; bottom: -24px` inside the card's own scroll area, reaching into its padding, and `.report-dialog__error` sticks 56px above it, so on a short screen Submit and a failed-send message stay in view. Where the card does not scroll, nothing moves. Needs `scroll-padding-bottom: 96px` so a field tabbed into view clears the row. If the error and a wrapped (two-row) button pair are both present, the error sits under the taller row until scrolled; not hit in the screenshots.
2. **Buttons wrap instead of shrinking.** `flex: 1 1 96px; min-width: max-content` on a wrapping row, so a long label such as "Submit with 20 messages" at 390 wraps Back under it instead of breaking the words.
3. **Keyboard ring on the card.** The card takes focus itself on the context step; it now draws the navy ring for keyboard focus (`:focus-visible`), as the Blocked dialog does, where `:focus { outline: none }` drew nothing.
4. **Cancel border.** The brief says "outline button with the navy border", so it is the full navy 1px. The shipped Blocked "Keep" button and the media panel's Cancel use the 60% control border. One line (`border: 1px solid var(--social-border)`) moves it, if the family should match.
5. **Field fill.** The brief lists radius, border and heights, not the fill. The old green tint fill is replaced by white (`--sn-background-page`) with the control border, the fill the media panel's textarea and the auth fields use. Green stays a fill only for the chosen row, the context callout and the "involves a child" row.
6. **Public title is 24/32, not 32.** "The type-scale title size" read as `--sn-text-title` (24/32); the old title was 32/700. If the page should keep a headline size, `--sn-text-headline` (32/40) is one token.
7. **Row hover** takes the control border (inside `hover: hover`), a small addition.
8. **Native select kept.** The public page's select has its browser arrow; the chevron on a wrapper that the auth selects use needs markup, which "classes only" does not allow.

## 9. Noted but left out

- **Shift+Tab escapes the dialog from a checked radio** other than the first (section 5). Same on `main`. A safeguarding-path fix (for example a hook that treats the radio group as one stop) belongs to its own task with tests.
- **`ReportAction.tsx` Tab and Escape handling versus `useFocusTrap`:** a note only (section 5).
- **The media report panel** is a size smaller than the dialog (section 7).
- **The target menu (Report post / Report user) and the trigger** were not touched (the social fixes round). They look consistent with the dialog (12px popover, 44px items) in the screenshots.
- **A failed send in the plain reason step** is announced (`role="alert"`) and now stays in view, but nothing scrolls it into view or moves focus to it; that is logic.
- **"Skip to main content"** appears in the full-page public screenshots (before and after alike): the harness focuses the page's skip link during a full-page capture. Not a change.
- **Context rows count:** the harness's 26-message chat offered 20 (10 before, 10 after the reported one), so "20 of 20" is the whole shown list.
- **Dark mode:** none of these sheets has a dark variant; all colours are tokens, so a dark theme will carry through (not looked at).

## 10. Tests and checks (light run only)

- New: `apps/web/src/components/report/reportPremium.test.ts` (91 tests): reads the four sheets (the dialog section of `ReportAction.css` only) and asserts tokens only (no hex, rgb, color-mix), the radius scale, no font under 12px and no literal font name, no opacity anywhere (the grey fill instead), a reduced-motion block for every transition and animation, only opacity and transform in keyframes, every `:hover` inside `hover: hover`, a `:focus-visible` navy 2px ring on every interactive class, the geometry (radius 16, elevation 2, padding 24, 48 and 40 tall controls, 48 rows, 20px radio, 96 min textarea, sticky row and error, card padding 28 and 24), the load order (`socialControls.css` before the page sheet in `ReportAction.tsx` and `ReportPage.tsx`), that the trigger and target menu above the dialog section are untouched, and the contrast pairs of section 3.
- Run in one process: `reportPremium.test.ts`, `ReportAction.test.tsx`, `ReportPage.test.tsx`: 3 files, 173 tests passed. `tsc --noEmit` and ESLint on `apps/web` report nothing. No full suite, API test, build or e2e was run.

## 11. Not checked

Real phone; Safari; Firefox (sticky inside a scrolling flex card, `:focus-visible`, `color-mix` are the points to look at); a screen reader reading the radio group, the live counter and the alert; forced colours (the rules are written and not emulated); a keyboard-only pass of the whole flow (only the Shift+Tab case in section 5 was driven); real API responses (all calls were mocked; the send error text is the mock's); real data volumes (a chat of 26 messages was the longest); the browser's own text-size setting; dark mode; the Figma file.
