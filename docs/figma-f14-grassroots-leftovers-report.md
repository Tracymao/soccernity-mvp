# CH-F14: Figma leftovers from CH-F9 and CH-F10 (2026-12-06)

Branch `figma-f14-grassroots-leftovers` from `ed7477ae` (CH-H48 merged; the brief expected `f6b280dd` or later). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, Light mode. Decision Log #774, register B-406, Section 322. Figma and docs only, no application code.

Source: the merged code (`TeamRoster.tsx`, `Roster.test.tsx`, `GrassrootsPage.css` `@media (max-width: 560px)`, `consentStatusLink.css`, the five Grassroots page components), the CH-F10 report and the CH-H48 section of the register. No browser was used.

## 1. "Invitation cancelled." (B-379, CH-H38)

| Frame | Id | Position | Size |
|---|---|---|---|
| `Grassroots / Team roster — Invitation cancelled / Desktop` | 7835:176419 | 21700, 47600 | 1440 x 1365 |
| `Grassroots / Team roster — Invitation cancelled / Mobile` | 7835:176646 | 23220, 47600 | 390 x 1614 |

- What the code does: `act()` clears the old message, runs the call, sets "Invitation cancelled." and reloads the roster. The message is `<p class="roster-panel__text" role="status">` (Inter 400 14px, secondary text colour), under the Players header and above "Anyone signed in to Soccernity can see this list.". It stays until the next action (no timer). The reload removes the invitation row.
- Drawn: copies of the "Organiser" frames (`7587:123264`, `7587:123490`), which already show the pending list with the invited row `ife_lw` and its "Cancel invitation" button. The message is a copy of the "Request declined." text node (`7597:136192`, `7597:136330`) with the characters changed, so style, 150% line height and the existing text variable (`VariableID:5096:9`) are the same. New text nodes: `7835:176645` (desktop), `7835:176784` (mobile).
- Row removed as CH-F9 did for declined: hidden, not deleted. Hidden: row `7835:176493` and divider `7835:176504` (desktop); row `7835:176721` and divider `7835:176732` (mobile). Waiting still lists `bola_cb` (Approve, Decline) and `sade_cm` (Decline). Heights match the "request declined" frames (1365, 1614), which is the expected row-for-message trade.
- Not drawn: the 20-invitation limit state, the server error state (already drawn as "Error — …" frames).

## 2. 44px tap areas on status-sentence links

| Item | Result |
|---|---|
| "Log in" `7607:142619` (Schedule fixture — Not logged in / Mobile) | tap area `7626:154318` 43 x 47 now **44 x 47**, centred on the link (x 241.9 to 241.6). Backup `7836:176548`. |
| "Back to all teams" `7607:142544` | 120 x 47, unchanged (CH-H48: about 120px) |
| "Back to Surulere United" `7607:142594` | 167 x 47, unchanged (over 44px) |
| "Check your consent status" `7607:142272` | 123 x 46 and 37 x 46, unchanged: see below |

- Only "Log in" is under 44px in the CH-H48 report, so only it changed.
- The consent link is not in `.grassroots-status` (CH-H39's `.consent-status-link` has vertical padding only). Its second line "status" is a 37px wide box as shipped. CH-H48 did not cover it. Listed as open, not changed. **Done in CH-F15 (#823):** the mobile frame `7607:142272` now shows the link on one line with a 165 x 46 tap area; the desktop frame was left as it was because the code rule is phone-only.
- **Done in CH-F15 (#823), frames `7934:190792` to `7934:191197`.** The signed-out frames for Browse ("Log in to browse grassroots teams"), Team ("view this team"), Register Team ("register a team") and Fixture ("manage this fixture") do not exist in the file: a text search over all 73 mobile `Grassroots` frames found "Log in" only on the Schedule fixture frame. Nothing to fix; they would be new frames (not in this brief).

## 3. Older fixture-management mobile frames

Method: top-level frames with width 390 and name prefix `Grassroots` (73 live, none ARCHIVED), minus the 113 CH-F10 originals. The brief's prefix `Grassroots /` misses the older frames, which are named `Grassroots — N …` (em dash). They are the 9 at y 35600 plus 5 later ones. `6376:17631` and `6376:17711` are in CH-F10's list and already have Change and Cancel tap areas, so they were not touched.

Changed (frame, node ids, backup):

| Frame | Change | Backup |
|---|---|---|
| `6375:17591` 1 Register Team | card `6375:17618` padding 20/18 to 24/16; segmented gap 8 (was 8), options padding-inline 0 to 4, height 39 to 44, labels one line (100.7 wide each); "Back" tap area `7836:176931` 44 x 44, centred on the 31px link. Frame 940 to 953 | 7836:176554 |
| `6378:17711` 7 Log Result | score card `6378:17742` padding to 24/16; "← Surulere United" tap area `7836:176932` 114 x 44. Frame 824 to 832 | 7836:176589 |
| `6377:17724` 6 Fixture Manage | "← Surulere United" tap area `7836:176933` 114 x 44 | 7836:176634 |
| `6379:17751` 9 Public Team Page | "← Teams" tap area `7836:176934` 58 x 44 | 7836:176660 |
| `6379:17868` 10 Public Team Page | "← Teams" tap area `7836:176935` 58 x 44 | 7836:176788 |

Backups are named `ARCHIVED — <name> (before CH-F14)`, appended at the page end below CH-F13's row (ends 627907): row 1 at y 628000 (the "Log in" frame), row 2 at y 628924 (the five above), x from 6000 with 80px gaps.

Not changed, with the reason:
- `6375:17646` Team Registered, `6377:17671` Fixture Scheduled (its old `Content` is hidden; the visible `Page` is CH-F9's), `6378:17776` Result Confirmed: full-width buttons only, no CH-H39 item.
- `6404:18180` Browse Teams: no form, back link or segmented control.
- `7597:134389`, `7597:134976` (My teams): `.roster-button`; `Roster.css` has no phone rule.
- `7607:142517` Loading, `7607:142569` Could not load team: status text, no link. `7626:154551`: CH-F10's own frame.

Not matched:
- These frames are the sprint-era layout (350px column against 326px on the page, 47px buttons against 53px, `[SCHEMA]` and `[TRANSITION]` dev notes). Only the CH-H39 geometry was applied; redrawing them to the shipped pages is a separate task. **Done in CH-F15 (#823):** ten older mobile frames were redrawn (report `docs/figma-f15-older-grassroots-frames-report.md`).
- No frame has a team chip, picker row or opponent segmented control, so the name wrapping, chip padding and "Other team" / "Decide later" fit have nothing to apply to. Log Result's team names (single line, 128px) are not clamped by any CSS.
- Not CH-H39 items, so not applied: `.grassroots-card` padding 16/12px, the 26px form title, scorers gap 8 and stepper value 52px/26px.
- "Back to my teams", "Back to team page" and "Back to fixtures" on the success frames are text links in Figma; the page draws them as full-width buttons. Left as is.

## Standing checks

| Check | Result |
|---|---|
| Admin baseline (djb2-xor, first 2027 filtered ids without 7230:71662) | **1857274486** before and after |
| Sports Hub baseline (FNV-1a, first 2057 ids, comma joined) | **a33a8789** before and after |
| The 3119 originals (FNV-1a, comma joined) | **4935abe4** before and after |
| Top-level count | 3399 to 3407 (2 new frames, 6 backups; all appended at the page end) |
| 8 touched or new frames: visible text under 12px outside instances | none |
| 8 touched or new frames: unbound solid fills or strokes outside instances | none |
| New and backup frames: overlaps or gaps under 80px to other top-level nodes | none; the 6 enlarged originals overlap nothing |

Screenshots checked inline: `7835:176419`, `7835:176646`, `6375:17591`, `7607:142619`. No new colours, variables or styles. Sign-in badges, tablet, dark mode and admin frames not touched. Names are the invented sample names already in the frames. No frame text carries `[COPY PENDING …]` (scanned in all 8); nothing was tagged or untagged.

## Records

Decision Log #774 (register Section 7 only, the Build Plan docx was not edited), B-406 (W0), Section 322. Register size 381 to 382, W0 77 to 78, Waves total 377 to 378 (numbered #773, B-405 and Section 321 first; PR #1135 took them, so this was renumbered). B-379 and the CH-F10 open items (Section 267, `docs/figma-f9-followups-report.md`) got dated pointers for what is done: the "Invitation cancelled." frames, the "Log in" width and the Register Team, Log Result, Fixture Manage and Public Team Page links. Still open on them: the consent link's second line (37px), the missing signed-out Browse, Team, Register and Fixture frames, and the full redraw of the older frames.
