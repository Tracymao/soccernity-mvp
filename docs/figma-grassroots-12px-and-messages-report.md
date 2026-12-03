# CH-F7: Grassroots frames to 12px, and the roster messages CH-F6 did not draw (2026-12-03)

Branch `figma-grassroots-12px-and-messages` from `6f031fd` (CH-H36 merged). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, Light mode. Decision Log #677, register B-375, Section 251. Figma and docs only, no application code.

Source: the merged code (`GrassrootsPage.css`, `Roster.css`, `TeamRoster.tsx`, `MyTeamsSection.tsx`, `GuardianTeamPage.tsx`, the API's `roster.constants.ts`). The web app was not built or run, so frames were not compared with a running page.

## Text sizes (23 frames changed)

156 visible text layers under 12px raised to 12px. All were in the older `Grassroots — …` frames; the CH-F6 roster, guardian team-approval and notification frames already had none. The design annotations ([SCHEMA] and the like) were raised too.

Spacing changed with it, to match the CSS after CH-H36:
- 14 team badges: padding 5px/8px, letter spacing 0.6px.
- 20 fixture status pills: padding 5px/11px, letter spacing 0.6px.
- Mobile `GRASSROOTS` eyebrows: letter spacing 1.4px.
- 4 mobile browse team cards (`6404:18180`): padding 16px/12px.
- Mobile date pickers in `6376:17631` and `6376:17711`: side padding of the Sunday header cell set to 0 (an instance override) so "SUN" stays on one line.

No badge, pill or button label wraps or clips. Some annotation paragraphs run one line longer, so frames grew by 2 to 48px.

Each frame was first copied to `ARCHIVED — <name> (before CH-F7)` at y=565000:

| Frame → backup |
|---|
| 6367:16407→7590:123499, 6368:16495→123535, 6368:16610→123560, 6369:16675→123594, 6371:16908→123661 |
| 6372:17141→123714, 6372:17259→123742, 6373:17321→123788, 6373:17444→123821, 6374:17501→123955 |
| 6402:18078→123983, 6375:17591→124094, 6375:17646→124129, 6376:17631→124154, 6376:17711→124213 |
| 6377:17671→124264, 6377:17724→124297, 6378:17711→124323, 6378:17776→124368, 6379:17751→124402 |
| 6379:17868→124530, 6404:18180→124558, 6380:17791 (design notes)→124668 |

No layer was removed or hidden.

## Messages added (16 frames)

Named `Grassroots / Team roster — <State> / Desktop|Mobile`, desktop at y=43600 and mobile at y=45220, from x=7900. Ids are desktop/mobile, all `7590:`. Each is a copy of a CH-F6 roster frame with the message placed where the page puts it: below the player's own controls, above "Anyone signed in…". Search errors sit under the search form.

| State | Frames | Text drawn |
|---|---|---|
| Error — 20 requests waiting | 127430/128935 | You have 20 requests waiting. Wait for some to be answered or withdraw one. |
| Error — could not load more players | 127592/129008 | Couldn't load more players. |
| Organiser — search too short | 127756/129083 | Type at least 2 letters of a username. |
| Organiser — search failed | 127979/129217 | Couldn't search just now. Please try again. |
| Organiser — invitation sent | 128202/129351 | Invitation sent to tunde_st. |
| Left the team | 128441/129501 | You have left the team. |
| Position saved | 128603/129574 | Position saved. |
| Guardian email sent again | 128770/129652 | We have sent the email again. |

"Invitation sent" also shows the new person in the Waiting list and the search result still open, as the page does. All handles are invented.

## What could not be matched

- **No success message exists for approve, decline or remove** (organiser), nor for withdraw, accept or decline an invitation. `TeamRoster.tsx` passes no message for them; `MyTeamsSection.tsx` has no success messages at all. Nothing was drawn or invented. The page only refreshes the lists.
- Verified badge side padding is 12px in the CH-F6 roster frames (and the 16 copies) and 8px in code. Text size agrees at 12px. Not changed.
- Mobile targets under 44px in the older frames, all text links or checkboxes: Back links (`6375:17591`, `6375:17646`, `6377:17671`, `6377:17724`, `6378:17711`, `6378:17776`, `6379:17751`, `6379:17868`), "Change" and "Cancel" (`6376:17631`, `6376:17711`), the checkbox rows' 17px boxes (same two). Not changed. The 16 new frames add none.
- Other server refusals the roster can show and that are still undrawn: cannot join, no guardian to ask, cannot approve, already on the roster, and the two generic fallbacks.

## Standing checks

| Check | Result |
|---|---|
| Admin baseline (djb2-xor, first 2027 ids without 7230:71662) | **1857274486** before and after |
| Sports Hub baseline (FNV-1a, first 2057 ids) | **a33a8789** before and after |
| Top-level count | 2497 → 2536 (23 backups, 16 new) |
| 39 touched frames: text under 12px | none |
| 39 touched frames: overlaps or gaps under 80px | none |
| 39 touched frames: unbound solid fills or strokes (outside component instances) | none |

No new colours, variables or styles. Nothing deleted. Sign-in badges, tablet, dark mode and admin frames not touched.

## Copy shown that the code tags [COPY PENDING LEGAL REVIEW]

None of the eight new messages is tagged. The copied roster frames carry these tagged lines, without the tag: "Anyone signed in to Soccernity can see this list.", the waiting-for-guardian line, "You can invite adults by username…" and "You approved this. Waiting for final confirmation."

## Records

#675 and #676 have no rows in the Build Plan's Decision Log table; only #677 is added, with a pointer on #674. The register size line and wave totals are raised by one for B-375 only (B-359 to B-372 and B-374 were never counted).
