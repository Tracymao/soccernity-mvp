# Profile "More options" menu at phone widths (A14-B)

Decision Log #848, register Section 387. Branch `sprint-6/web-profile-menu-position`. Files changed: `apps/web/src/pages/profile/OtherProfilePage.css` (one media block), the new test `apps/web/src/pages/profile/profileMenuPosition.test.ts`, docs and screenshots. No TSX change.

## Where the menu lives
`OtherProfilePage.tsx` is at `apps/web/src/pages/` (not under `profile/`). It has two copies of the menu wrapper: the limited (private) card, entries "Report user" and "Block {name}", and the full view, entries "Copy Profile Link" and "Block {name}". `ProfilePage.tsx` (own profile) has no menu. Both copies use the same CSS classes, so one rule fixes both.

## Measured before (headless Chrome, API mocked with `page.route`, reduced motion)
Viewport widths 320, 360, 390, 820, 1280; menu `getBoundingClientRect()` against the viewport. Left edge of the menu (negative = off screen):

| Width | Full view left edge | Limited view left edge |
|---|---|---|
| 320 | -71 (clips 71px) | -123 (clips 123px) |
| 360 | -71 | -123 |
| 390 | -71 | -123 |
| 820 | 265.6 | 213.6 |
| 1280 | 745.3 | 745.3 |

Cause: at 820px and below the profile header stacks (`ProfilePage.css`), so the actions row, and the "..." button, sit at the left (button at x=105 in the full view, x=53 in the limited view). A 220px menu right-aligned to it needs 220px to its left. Above 820 the actions sit at the right and the menu has room. If the button had been at the right at phone widths this would not occur; it is not.

## Fix
In `OtherProfilePage.css`, inside `@media (max-width: 820px)`:
- `.other-profile__actions { position: relative }` and `.other-profile__menu-wrap { position: static }`, so the actions row is the positioning parent.
- `.other-profile__menu { left: 0; right: auto; top: calc(100% + 6px); max-width: calc(100vw - 72px) }`.
Unchanged: entries and order, `role="menu"` / `role="menuitem"`, elevation 2, radius, item padding, hover, focus-visible, open/close, Escape and click-outside (TSX untouched). Above 820px the old rule (`right: 0; top: 50px`) still applies.

The 72px cap assumes the actions row starts 53px from the screen's left edge, which was measured at 320, 360 and 390. It leaves at least 19px. It would need revisiting if the page padding changes.

## Measured after
| Width | View | Left edge | Right margin |
|---|---|---|---|
| 320 | full / limited | 53 / 53 | 47 / 47 |
| 360 | full / limited | 53 / 53 | 87 / 87 |
| 390 | full / limited | 53 / 53 | 117 / 117 |
| 820 | full / limited | 389.6 / 389.6 | 210.4 / 210.4 |
| 1280 | full / limited | 745.3 / 745.3 | 314.7 / 314.7 |

Every width keeps at least 47px of margin on both sides. Entries in the same order as before (read from the DOM).

## Audit of the same pattern (after only, 390 and 320; smallest margin in brackets)
- `report-action__menu` via the post "Report" menu: inside (49px right, 51px left at 320; absolute, right-anchored to the post header, already capped by `max-width: 100%`, Decision Log #721).
- Own post menu ("Post options"): inside (same box).
- Bants room menu ("Room menu"): inside (32px right margin).
- Message menu and conversation menu: inside (32px). Positioned by existing JavaScript that clamps to 8px; not changed.
None needed a change. No horizontal scroll was seen on those pages (scrollWidth equals viewport).

## Tests and checks (light, one process, one worker)
`profileMenuPosition.test.ts` (6 tests: width cap, not `right: 0` alone below the breakpoint, row anchor, base rule/elevation/radius/padding kept, focus-visible present, no font under 12px) plus `OtherProfilePage.test.tsx`, `OtherProfilePage.private.test.tsx` and `pagesSweepAccount.test.ts`: all passed. `tsc --noEmit` for `apps/web` clean; eslint clean on the new test. The test file checks the area's menu rules only; it does not re-test tokens or reduced motion for the whole sheet, because this change adds no colour, transition or animation.

## Screenshots
`docs/screens/web-profile-menu-position/`: `profile-{full,limited}-{before,after}-{320,360,390,820,1280}.png` (20 files; before shots taken on unchanged CSS) and `audit-*-after-{390,320}.png`. I read 9 at full size (profile full and limited before/after at 390, both after at 320, three audit shots) and the remaining profile shots (360, 820, 1280, before and after) on one contact sheet only. The other audit shots were not opened; their numbers come from the measurements.

## Figma
The Figma mobile frame (6669:27188) draws the menu inside the screen, so no Figma change is needed. I did not re-open Figma in this pass; the Figma builder should re-check it.

## Code only (not in Figma)
Nothing new. The menu opening below the row's left edge at phone widths is the same menu with a different anchor.

## Not checked
A real phone, Safari, Firefox, a screen reader, keyboard-only use, forced colours, right-to-left, real API responses and real data volumes. A very long display name was not tried in the menu (the item wraps, as before). Contrast was not recomputed: no colour changed.

## Noted but left out
- The "Block {name}" item wraps onto two lines at 220px for long names; pre-existing, left.
- The menu overlaps the bio when open; normal for a dropdown.
- The audit's Conversation title showed "?" because my mock participant did not match the real shape; it does not affect the menu.
