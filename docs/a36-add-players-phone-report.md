# A36-A: Add players, phone number label on narrow screens

2026-12-31. Register Section 586, Decision Log #1058. Branch `claude/a36-add-players-phone`, cut from `origin/main` at `f27e9186`. No open pull requests when the numbers were taken.

## What was seen before the change

The row was rendered in headless Chromium with the app's real stylesheets (tokens, global, app shell, Grassroots, Roster, tournaments) and the Inter font files, at 320, 360, 390, 480, 560, 600, 700, 701 and 900px, with four names: two short, a long one with spaces and a 64-character one with none. The label has one fixed text, so it was at its longest in every row.

**The overlap was not reproduced.** At no width did the label box touch the name, the field, the Add button or the hint. No label text ran past its box and the page never scrolled sideways.

One thing was inconsistent: at 600px and 700px, rows with a short name had the form beside the player and rows with a long name had it underneath.

## What changed

`apps/web/src/pages/grassroots/tournaments/tournaments.css`, lines 516 to 550. The media query is now `max-width: 700px` (was 560px), and inside it:

- `.tp-add-row`: `min-height: 0` and `align-items: stretch`.
- `.tp-add-row > .tp-chip`: `align-self: flex-start`.
- `.tp-add-row > .tp-add-form`: `flex: 1 1 100%` (as before).
- `.tp-add-form .roster-field`: `min-width: 0`.
- `.tp-add-form .roster-field__label`: `display: block`, `position: static`, `min-width: 0`, `margin: 0`; `line-height: normal` and `overflow-wrap: anywhere` as before.
- `.tp-add-form .roster-button`: `flex: none` (as before).

`Roster.css` and `AddTournamentPlayersPage.tsx` are unchanged. No wording changed. The hint already wraps in the flow and needed no rule.

The same render after the change: every row up to 700px is stacked, with 12px between the player and the label, 6px between label and field, a 44px field and Add button, and no overlap. At 701px and 900px the measurements are the same as before.

## Test

`apps/web/src/pages/grassroots/tournaments/addPlayerRow.css.test.ts`: the media query is now 700px, with two new cases for the row height, the chip and the label. The file has 5 tests and all pass. The web type-check (`tsc --noEmit`) passes. Nothing else was run.

## Differences from the task

- **One rule added for the "Added" chip.** `align-items: stretch` on its own would make the chip as tall as the avatar beside it. It keeps its own 28px height.
- **Side effect of `min-height: 0`:** on screens up to 700px an "Added" row is 60px tall instead of 64px.
- **The new label and field rules are inside the media query**, so wider screens stay as they were.
- **The render was driven with the installed Playwright library**, to set exact viewport widths. No Playwright or e2e test was run.
- **Dependencies were installed** (`npm ci --ignore-scripts`), as the container had none.
- **The Decision Log entry is a row in register Section 7**, as for recent entries. The Build Plan Word file is not edited.
- Real phones were not tested, and neither was a phone with enlarged text.
