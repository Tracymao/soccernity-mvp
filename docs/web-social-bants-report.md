# Bants premium pass (Dev half), report

Decision Log #706, build-register Section 283. Branch `claude/ecstatic-babbage-t71s96` (the brief named `sprint-6/web-social-bants`; the session harness requires this branch, so the work is here). Web CSS only. Date 2026-12-04.

**Scope.** The rooms page `/banter`, the filter dialog (desktop) and panel (phone), Create topic, Add topics, the room page `/banter/:roomId` with its creator controls (kebab menu, deactivate and reactivate, topic editor), the composer and the emoji picker. Geometry, type, borders, focus, hover and motion only.

**Not changed.** Routes, API calls, validation, wording (including every `[COPY PENDING LEGAL REVIEW]` string), the order of anything on any page, schema, dependencies, colour palette. Safeguarding behaviour is untouched: the under-16 message, block and report, sensitive-media blur, media labels, "removed by Soccernity", who-can-message and private-profile gating are not edited and were not restyled beyond the shared inline error bar (see "Changes beyond geometry"). Nothing under `pages/community/` was touched.

## What changed in code

| File | Change |
|---|---|
| `apps/web/src/styles/socialControls.css` (new) | The shared control variables, exactly as the brief gave them: `--social-control-height` 48, `--social-control-compact` 40, `--social-hit` 44, `--social-border` (navy 60% on white), `--social-border-hover` (navy 80% on white), `--social-fast` 150ms, `--social-enter` 240ms, `--social-stagger` 40ms; the three durations are 0 under `prefers-reduced-motion`. `main` did not have this file when I started, so I created it here. Pair 1 has since added a byte-identical copy to `main`, so the merge had no conflict on it. Imported from TSX ahead of each page sheet, never `@import`ed. |
| `pages/banter/BanterPage.css`, `BanterFilterForm.css`, `CreateTopicDialog.css`, `BanterRoomControls.css`, `BanterRoomPage.css`, `EmojiPicker.css` | Rewritten to tokens only. |
| `pages/BanterPage.tsx` | One class, once: `banter-room-list--enter` on the room list for the first successful load only (module flag `roomListEntrancePlayed`, state `animateList`, ref `firstLoadDoneRef`). No other logic. |
| `pages/BanterRoomPage.tsx`, `banter/BanterFilterForm.tsx`, `BanterModal.tsx`, `CreateTopicDialog.tsx`, `EmojiPicker.tsx` | One import line each (`socialControls.css`, before the sheet). |
| `pages/banter/banterPremium.test.ts` (new) | 98 assertions over the six sheets (see "Checks"). |

## Values set

Heights and hit areas (measured as computed styles in the harness at 1280 / 820 / 390, not read from the CSS):

| Element | Size | Radius | Hit area |
|---|---|---|---|
| Search bar `.banter-search` | 48 tall | 8 | whole bar |
| Filters button | 40 tall | 8 | 44 (73 x 44 measured) |
| Category tab | 40 tall | 6 | 44 tall |
| Filter chips (active-filter chips on the rooms page) | 32 tall | pill | remove button 24 with a 44 x 44 hit area |
| "Clear" link in the chip row | 32 tall | none | 67 x 44 |
| Room row | 70 (1280), 161 (820), 181 (390) | 12 | whole row |
| Room avatar | 40 x 40 | 8 | not interactive |
| Join / Leave / Add to My Bants | 40 tall | 8 | 44 tall measured (see note below) |
| Load more | 48 tall, full width | 8 | whole button |
| Hero | 213 / 190 / 220 tall | 12 | |
| Hero "Create a room" | 48 tall (full width at 900 and under) | 8 | |
| Filter dialog | 480 wide | 16 | |
| Filter fields and selects | 48 tall | 8 | |
| Filter chips (in the dialog) | 32 tall | pill | 48 x 44 |
| Filter Search / Clear all / Cancel | 48 tall (52 and full width at 820 and under) | 8 | |
| Create topic dialog | 440 wide at 1280 | 16 | |
| Create topic close and emoji buttons | 40 x 40 | 8 | 44 x 44 |
| Create topic field | 48 tall (description minimum 96) | 8 | |
| Create topic Post | 48 tall (52 and full width at 820 and under) | 8 | |
| Emoji picker | 286 x 182 | 12 | cells 40 x 40, 44 x 44 hit |
| Room page kebab | 40 x 40 | 8 | 44 x 44 |
| Room menu | 192 wide | 12 | items 44 tall, radius 6 |
| Topic chips | 32 tall | pill | remove 24 with a 44 x 44 hit area |
| "+ Add topic" chip | 32 tall, dashed | pill | 44 tall measured |
| Add topics, Deactivate dialogs | | 16 | primary and secondary buttons 48 (52 stacked at 820 and under) |
| Room avatar (room page) | 72 x 72 | 16 | |
| Composer | | 16 | input minimum 48, submit 40 tall with a 44 hit area |

Note on the hit areas: a pseudo-element's `inset` is measured from the padding box, so on a button with a 1px border `inset: -2px` gives 42, not 44. The first measurement run showed exactly that for Filters, Join / Leave / Add to My Bants and "+ Add topic" (42 tall), and the same applied to the topic pick chips in the Add topics popover. Those four now use `inset: -3px` (`-7px -3px` for the 32px chips); see "Checks run" for the re-measure. The borderless controls (kebab, remove buttons, emoji cells, close, tabs, the composer Post) measured 44 the first time.

Type: every font-size, line-height and family comes from the `--sn-text-*` scale and `--sn-font-*` tokens. Titles are Montserrat 600 (`--sn-font-display`): hero 32 / 40 (24 / 32 at 700 and under), filter dialog title 20, modal titles 20, room name 24 / 32 (20 at 700 and under), section title 18. Everything else is Inter. Nothing in the Bants sheets is under 12px (the smallest is the 12px inactive pill).

Borders and focus: control borders use `--social-border` (hover `--social-border-hover`); card and row borders stay `--sn-icon-inactive`. One focus ring everywhere, `outline: 2px solid var(--sn-brand-navy); outline-offset: 2px`, and the hero's green button gets a white ring because navy on navy would not show. The search bar shows the ring on `:focus-within` (the inner input has its outline removed so there is one ring, not two).

Hover and press: 150ms, only `transform`, `opacity`, colour and border-colour. Join and the primary buttons rise 1px on hover and sink 1px on press. The room row's elevation-1 on hover is an `::after` layer faded with `opacity`, so no `box-shadow` is transitioned.

## Motion

- **Room list entrance.** The first 8 rows fade and rise 8px over 240ms, 40ms apart, on the first successful load of the page only. A search, a filter, a tab change, Load more, and coming back to `/banter` in the same visit do not replay it.
- **Room feed entrance.** The first 6 posts rise the same way when the feed mounts. A post you publish mounts at position 1 and enters the same way. Posts added by Load more sit below position 6 on a full page and simply appear.
- **Menus, popovers, dialogs, sheets, the emoji picker.** Fade plus 4px rise, 150 to 240ms, `--sn-elevation-2` (the emoji picker 150ms).
- **Tab underline.** Grows in from the left over 150ms (a `scaleX` on a `::before`). It does not slide between tabs; see "Left out".
- **Reduced motion.** Each of the six sheets ends with its own `@media (prefers-reduced-motion: reduce)` block naming every class that has a transition or animation; the test checks this by selector.

Motion was checked as computed styles (animation name, duration, delay, `animation-play-state`) and with the harness set to reduced motion for the screenshots. **I did not watch any of it play.** See "Not checked".

## Every state restyled

Forty-nine states, each at 1280, 820 and 390, before and after. Before shots are from `main` (a throwaway worktree, web fonts loaded) and after shots from this branch.

Rooms page: `rooms-loading`, `rooms-all`, `rooms-mine`, `rooms-mine-empty`, `rooms-no-results`, `rooms-search-chips`, `rooms-load-error`, `rooms-under16`, `filter-open`, `filter-focus`, `load-more-idle`, `load-more-loading`, `load-more-error`, `join-default`, `join-focus`, `join-joining`, `join-joined`.

Create topic: `create-default`, `create-attachment`, `create-name-rejected`, `create-saving`, `create-error`, `emoji-open`.

Room page: `room-viewer-not-joined`, `room-viewer-joined`, `room-viewer-inactive`, `room-creator-controls`, `room-creator-menu-open`, `room-deactivate-confirm`, `room-deactivate-saving`, `room-deactivate-error`, `room-creator-inactive`, `room-reactivate-menu`, `room-reactivate-error`, `room-creator-no-topics`, `room-composer-typed`, `room-composer-error`, `room-feed-loading`, `room-feed-load-more`, `room-feed-load-more-loading`, `room-not-found`.

Add topics and Remove topic: `add-topics-default`, `add-topics-typed`, `add-topics-saving`, `add-topics-could-not-save`, `add-topics-name-rejected`, `remove-topic-removing`, `remove-topic-error`.

Post page: `bants-post-comments` (`/posts/:id`, screenshot only, no code change; the Community post card is pair 1's).

Remove topic "default" is the topics row in `room-creator-controls`; there is no separate state for it.

Filter panel (phone) is the `filter-open` and `filter-focus` shots at 820 and 390 (the app switches to the full-screen panel at 820 and under); the dialog is the same two shots at 1280. "Attachment" in the brief is read as `create-attachment` (the filled Create topic form with a Club scope and a description); Create topic has no file attachment.

## Colour contrast (computed)

Computed from the real light-theme token values with the WCAG relative-luminance formula (alpha composited on white), by a throwaway script and by `banterPremium.test.ts`. Not read from a tool or from a screenshot.

| Pair | Ratio | Need | Result |
|---|---|---|---|
| Navy on white | 12.58 | 4.5 | pass |
| Navy on the green tint | 11.42 | 4.5 | pass |
| Secondary text on white | 5.01 | 4.5 | pass |
| Secondary text on the green tint | 4.79 | 4.5 | pass |
| Secondary text on the inactive-pill grey | 4.35 | 4.5 | **fail, so the pill text moved to primary** |
| Primary (navy) text on the inactive-pill grey | 9.54 | 4.5 | pass (what ships) |
| On-navy text on navy | 12.58 | 4.5 | pass |
| On-green text on green | 5.28 | 4.5 | pass |
| `--social-border` on white | 3.76 | 3 | pass |
| `--social-border` on the green tint | 3.41 | 3 | pass |
| `--social-border-hover` on white | 6.80 | 3 | pass |
| Navy focus ring on white | 12.58 | 3 | pass |
| On-navy ring on navy | 12.58 | 3 | pass |
| Green (active status dot) on white | 2.38 | 3 | **fail as a lone cue, so the dot has a hairline ring and the inactive dot is a different shape** |
| Alert red on white (the 3px error bar) | 4.12 | 3 | pass (it is a non-text mark; the error text itself is navy) |

## Changes beyond geometry

These are things I changed that a pure "layout" reading would not include. Each one is there for a reason a checker can read; say no and I will revert it.

1. **Inactive pill text** moved from `--sn-text-secondary` to `--sn-text-primary`. Secondary on that grey computes to 4.35:1, under the 4.5:1 text minimum. Same family, darker text.
2. **Status dots.** The active dot is green with a 1px inset hairline in `--social-border`; the inactive dot is a hollow ring (transparent with a 2px inset ring). Green on white is 2.38:1, so colour alone could not carry "active". Shape now does too. Colours are tokens already in use.
3. **Selected filter chip** gets a check mark (`content: "\2713" / ""`, so it has an empty accessible alt; `aria-pressed` already carries the state). The selected chip was told apart by colour alone.
4. **Dialog buttons** (Add topics, Deactivate, filter actions) were pills and are now radius 8, matching the radius scale (controls are 8).
5. **Inline error bar.** Inline errors on this page (`role="alert"` in `.banter-status--inline`, the modal and composer errors) gain a 3px left bar in `--sn-semantic-alert`, with navy text on the green tint as before. The brief says error colour is never the only signal; the text always said what is wrong, the bar adds a visible mark. No wording changed.
6. **Reactivate error layout.** The title row is a grid so the "couldn't change the room status" alert takes its own line below the title. On `main` the alert sat in the same row as the title and the two squeezed each other to a few characters per line at 390 (`room-reactivate-error-before-390`).
7. **Date fields in the filter form** wrap onto two lines at about 320px so the date text is not clipped (found in a 320px sweep). At 390 and up they sit side by side as before.
8. **Hero button focus ring** is white (on-navy), because a navy ring on the navy hero does not show.

## Code only (drawn by no Figma frame, shipped by the code)

These exist in code and have no Figma frame I could find. Screenshot names are the after shots.

- Under-16 message on the rooms page: `rooms-under16`.
- "Room not found. Back to all rooms": `room-not-found`.
- Load errors: `rooms-load-error`, `load-more-error`, `room-reactivate-error`, `room-deactivate-error`, `add-topics-could-not-save`, `add-topics-name-rejected`, `remove-topic-error`, `create-error`, `create-name-rejected`, `room-composer-error`.
- The "Filters apply to All rooms" notice and the club-rooms hint: appear only in specific filter states; not in the 49 shots (see "Not checked").
- The topic skeleton chips in the Add topics popover while topics load: not in the 49 shots.
- The Report trigger on each room row (`ReportAction`) and on posts: visible in `rooms-all`, `room-viewer-not-joined` and others, not restyled here (see "Left out").
- Emoji picker: `emoji-open`.
- `/posts/:id` post page with comments: `bants-post-comments`.

## Decisions I made that you might want to overrule

- **Tab underline** grows in; it does not slide between tabs. A sliding underline needs the active tab's measured position and a script, which this pass does not add (no new logic).
- **The room list's "Leave" state** (joined rooms) is the outline button with the navy-60% border, same size as Join. I did not add a distinct "joined" tick on the list; the room page's "In My Bants" tinted bar carries that.
- **No retry button.** Load errors show the existing text only; I did not add a retry control because that is a behaviour change.
- **The page order at 900 and under** puts the profile and Trending cards above the room list because that is the existing column order. I did not reorder it (order must not change). It makes the list start a long way down on a phone; that is a design question for a later round.
- **Hero radius 12.** It was 12 already; I kept it (the hero is a card, cards are 12).
- **Decision Log numbering.** The brief says #705 and Section 282. Those were free when I started, but the pair 1 Figma half took both on `main` before this PR merged, so this pass is **#706 and Section 283** (the register, the status log, the code comments and this report were renumbered in the merge of `main`).
- **Branch name.** See the top of this report.

## Checks run

Light checks only, as the brief asked: no full test suites, no API tests, no build, no e2e.

- `npx vitest run src/pages/banter/banterPremium.test.ts`: 98 passed. It parses the six sheets with postcss and asserts: no hex or rgb colour literal (tokens only), the radius allow-list, font sizes and families only from tokens, every sheet with a transition or animation has a reduced-motion block covering it (by selector), transitions only on transform / opacity / colour / border-colour / background-colour, a `:focus-visible` rule for each interactive class, `socialControls.css` imported before the page sheet in each TSX file, every `--social-*` variable used is defined, and the contrast table above.
- Re-measure after the hit-area change (computed style of each `::after`, all three widths, the same harness as the first run): every measured control with a hit area now measures 44 tall at 1280, 820 and 390. The topic pick chips in the Add topics popover are not in the harness's measured list; they got the same `-7px -3px` change by the same arithmetic and were **not measured separately**. The pseudo-elements draw nothing, so the screenshots were not re-taken for this change.
- `npx tsc --noEmit` in `apps/web`: clean.
- `npx eslint` on `src/pages/banter`, `BanterPage.tsx`, `BanterRoomPage.tsx`: clean.
- Re-run once more after the last CSS change (the reactivate-error grid fix below): all three still pass.
- Horizontal overflow, measured in the harness: none on any of the 49 states at 1280, 820 and 390, and none on the main states at 1024, 900, 768 and 320. At 320 the filter date inputs were clipped inside their own fields (not page overflow); that was fixed with the wrap, and I confirmed the stacked layout in one 320px screenshot.

## Screenshots

**Timing note.** Both the BEFORE and the AFTER shots were taken before pair 1's Community changes (Decision Log #703 to #705: the Community post card, composer and Post page) merged into `main`. The post cards in the room feed (`room-*` shots, `bants-post-comments`) therefore show the pre-pair-1 card. After the merge those cards will look different; I did not re-take the shots.

`docs/screens/web-social-bants/`, 294 files (49 states x 3 widths x before and after). Taken in a throwaway headless Chrome with a mocked API (`page.route`), reduced motion on, full-page capture, a JWT with `sub: "user-me"`. The harness and the BEFORE worktree were not committed and were removed; Chrome and Vite were stopped. Full-page capture puts the fixed overlay (dialogs, sheets) over the first viewport only; the part of the page below the first viewport in those shots is the page without the scrim.

**What I opened and how.** I did not open all 294 at full size, and I will not say I did.

- At full size: `room-reactivate-error-after-390` and `-before-390`, `room-reactivate-error-after-1280`, `room-creator-controls-after-390`, `load-more-idle-after-1280`, `load-more-error-after-390`, `load-more-loading-after-820` (7 files).
- On contact sheets, every one of the 49 AFTER states at each width (21 sheets, 7 per width, each shot scaled to about half size at 1280 and 820 and 60% at 390, cropped to roughly the top 520px of the scaled page). That means the lower part of tall pages was not seen on the sheets.
- On composite before/after pair sheets and crops made earlier in the session (22 images covering about a dozen states: rooms-all, rooms-search-chips, filter-open, create-attachment, add-topics-typed, room-creator-controls, room-creator-menu-open, room-deactivate-confirm, room-composer-error, emoji-open at 390, and a date-field crop).
- **BEFORE shots:** for most states I did not open the BEFORE file at all. The only BEFORE files I looked at were in the pair sheets above and `room-reactivate-error-before-390`. The BEFORE set exists so a reviewer can compare; I did not compare all 147 pairs myself.
- None of the 1024 / 900 / 768 / 320 sweep shots were opened (they are scratch files, not committed); only the overflow numbers from the sweep and one 12-image sheet of them.

## Fixes made during review that are worth knowing about

- After building the final contact sheets I opened `room-reactivate-error-after-390` and found the kebab drawn over the wrapped room name. The cause was the alert spanning both grid columns, which let the `auto` button column take a share of the alert's width. The button column is now a fixed `--social-control-compact` (40px). All 54 `room-*` after shots were re-taken, and I re-opened the 390 and 1280 reactivate-error shots and the 390 creator-controls shot to confirm. The BEFORE layout of that state was worse (the alert sat beside the title and both wrapped to a few characters per line).
- Active status dot: found at 2.38:1 and given the hairline plus a hollow inactive dot.
- Inactive pill: found at 4.35:1 and moved to primary text.
- 320px: clipped date inputs in the filter form, fixed with wrap.

## Not checked

- A real phone (touch targets, the on-screen keyboard, safe areas, sheet behaviour at 820 and under on a device). Everything here is a desktop Chrome viewport.
- Firefox and Safari. `content: "\2713" / ""` (alternative text in `content`) and `color-mix()` are modern CSS: Chrome handles them; I did not run either browser. If `content` alt text is unsupported the rule is dropped and the chip falls back to colour only; the border is `color-mix`, so an old browser loses the control border (it would use the default).
- A screen reader (the empty-alt check mark, `role="alert"` bars, the kebab menu).
- Keyboard-only use (tab order, Escape on the menu and dialogs, focus return). The focus ring is styled and tested for presence by selector; I did not tab through the pages.
- Forced-colours / high-contrast mode.
- Real API responses and real data volumes (long room names, 300-character descriptions, 5 topics, hundreds of rooms, slow networks). The harness data is short and tidy.
- Motion: not watched. Only the computed animation properties and the reduced-motion end states were checked.
- The "Filters apply to All rooms" notice, the club-rooms hint and the Add topics skeleton chips: no screenshot of any of them.
- The 1024 / 900 / 768 layouts: overflow was measured, but I did not open the shots at full size; only a 12-image contact sheet.
- Page-level heading order and landmarks (no changes made; not audited).

## Noted but left out

- The Report trigger on each room row (`ReportAction`) is outside this pass; it is the small grey "Report" text and is below the 44px hit-area rule.
- The post cards in the room feed, including the like / comment / save row and the Follow button, belong to pair 1 (Community post card). Their look appears in these screenshots as they are on `main`.
- The Bants post page `/posts/:id` has the same card and a comment composer with a "Reply" button that looks like the pre-premium style; screenshot only, as the brief said.
- At 820 and under, the room row is tall (Join full width on its own line, then Report). That is the existing mobile layout; I only restyled it.
- The profile and Trending cards render above the room list on a phone (existing column order, see above).
- The Build Plan docx has no #706 row, and the Decision Log in the docx was not edited; this repo's entry is in `docs/build-register.md` Section 283.
- No earlier Decision Log entry is resolved or superseded, so no forward pointer was added.
- A true sliding tab underline, and a distinct "joined" tick in the room list (see "Decisions").
