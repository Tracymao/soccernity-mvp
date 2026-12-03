# CH-F9: guardian page states, roster load failure and Schedule Fixture frames (2026-12-03)

Branch `figma-guardian-states-schedule-fixture` from `2d4fa46`. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, Light mode. Decision Log #686, register B-380, Section 262. Figma and docs only, no application code.

Source: `GuardianTeamPage.tsx`, `TeamRoster.tsx`, `GrassrootsScheduleFixturePage.tsx`, `SensitiveContentWarning.tsx`, their CSS, `roster.constants.ts` and `grassroots.service.ts`. `apps/web` was built once and screenshotted with Playwright and local Chrome at 1440px and 390px with the API mocked; browser and server were stopped afterwards.

## Added (42 frames, ids `7607:`)

| Frame (desktop / mobile) | Ids | Text drawn |
|---|---|---|
| `Guardian team approval / Cannot approve` | 138418 / 138474 | This request can’t be approved right now. |
| `Guardian team approval / Could not save answer` | 138446 / 138502 | Couldn't save your answer. Please try again. |
| `Grassroots / Team roster — Error — could not reload players` | 136590 / 136758 | Couldn’t load this team’s players. + Try again, with Couldn't reach the Soccernity server. |

`Grassroots / Schedule fixture — <State> / Desktop|Mobile`:

| State | Desktop / mobile |
|---|---|
| Empty | 138765 / 141500 |
| Searching | 138926 / 141572 |
| Search results | 139092 / 141649 |
| No teams found | 139273 / 141741 |
| Other team, empty | 139436 / 141815 |
| Other team, filled | 139596 / 141886 |
| Submitting | 139756 / 141957 |
| Server error | 139923 / 142035 |
| Server unreachable | 140091 / 142114 |
| Date or time invalid | 140259 / 142193 |
| Awaiting guardian consent | 140427 / 142272 |
| Sensitive content warning | 140595 / 142351 |
| Sensitive content publishing | 140767 / 142434 |
| Loading | 140939 / 142517 |
| Team not found | 141055 / 142544 |
| Could not load team | 141169 / 142569 |
| Not the organiser | 141283 / 142594 |
| Not logged in | 141397 / 142619 |

Positions: guardian desktop at y=11400 from x=20660, guardian mobile at y=14378 from x=20540, roster at (18660, 50100) and (15250, 52800), schedule at y=85500 to 90600 from x=7900.

## Changed (24 frames), each copied first to `ARCHIVED — <name> (before CH-F9)` at y=586000 and below

| Frame → backup (`7607:`) | Change |
|---|---|
| `6369:16675`→134399, `6376:17631`→134466 | 3 Schedule Fixture: redrawn as filled, registered opponent chosen |
| `6371:16908`→134525, `6376:17711`→134578 | 4 (Opponent TBD): redrawn as "Decide later"; name kept |
| `6368:16610`→134629, `6377:17671`→134663 | 5 Fixture Scheduled: redrawn |
| `7588:123545`→134696, `123570`→134721 | Guardian Ask |
| `7588:123595`→134746, `123610`→134761 | Guardian Loading |
| `7588:123625`→134776, `123641`→134792 | Guardian Approved |
| `7588:123657`→134808, `123673`→134824 | Guardian Declined |
| `7588:123689`→134840, `123705`→134856 | Guardian Link expired or used |
| `7588:123721`→134872, `123736`→134887 | Guardian Could not load |
| `7587:122231`→134902, `122397`→134959 | Roster Member: position now "Not set" |
| `7590:128603`→135016, `129574`→135074 | Roster Position saved: same |
| `7597:137898`→135132, `138065`→135190 | Roster Something went wrong: same |

`7588:123570` also moved from y=14378 to 14358: it grew taller and needed the 80px gap below.

## Guardian page against the code

- Expired frame `7588:123689`: **wording matched, layout did not.** The gap under the heading was 28px (page 40px) and the mobile top bar 64px (page 90px). Both corrected.
- Same page, same fixes on the other guardian frames, plus: buttons 48px with 14px text (page 64px desktop, 52px mobile, 16px), mobile button gap 12px (16px), mobile card padding 20px (28px), "Could not load" message 16px too high.
- Layers added: a `Heading` or `Alert` wrapper for the extra spacing.

## Schedule Fixture: where the old frames differed

- Opponent: a checkbox; the page has a three-way segmented control with its own field and hint per choice.
- Own team showed a "Change" link and select; the page has a read-only chip. "Informal" is "Informal team".
- Search placeholder, hint and result rows differed. "Opponent name (optional)" label and the "How this shows" callout are not on the page.
- Calendar component; the page uses native date and time inputs. Kick-off and venue were side by side; the page stacks them.
- Widths and type: content 772px (page 720px), mobile 350px (326px), mobile title 25px (26px). Page background was off-white; the page is white.
- Fixture Scheduled: different sentence, a summary card and "Schedule another fixture". The page has no card and offers "Manage this fixture" and "Back to team page".

## Layers hidden (nothing deleted)

The whole old content frame in each of the six, which holds the design notes and the calendar instance: `6369:16767`, `6376:17653`, `6371:16910`, `6376:17713`, `6368:16702`, `6377:17693`.

## What could not be matched or is worth knowing

- **The shipped guardian page and roster show the text "[COPY PENDING LEGAL REVIEW]" on screen**, to guardians too. The frames leave the tag out, as asked. Check this before launch.
- "Couldn't save your answer. Please try again." cannot be reached today: the API client always throws an `Error` with its own message. Drawn as asked. A network failure there shows "Couldn't reach the Soccernity server." (not drawn).
- `DEAD_GUARDIAN_LINK_MESSAGE` not drawn: the page never shows it.
- Roster load failure on first load was already drawn (`7587:122848`, `122982`) and matches, curly apostrophe included. The new frame is the other case: an action fails and the reload fails too, so the old list stays. The single-line error frame (`7597:138143`) is unchanged.
- Native controls are approximations: date and time shown in US format as the test browser rendered them (it follows the user's locale), simple calendar and clock icons, search clear in navy (the browser draws blue). The browser pickers are not drawn.
- "Date or time invalid" is in the code but hard to reach with native inputs.
- Not drawn: success sentence with a typed or undecided opponent; "Couldn't schedule that fixture" fallbacks; other server refusal wordings; hover, focus and the top progress bar.
- The navbars are the existing Figma components, not redrawn (their placeholder and avatar differ from the live header). The spinner is a copy of the Match Centre one.
- Under 44px on mobile, in code too, accepted as before: "Cancel" (17px), "Change" (17px) and the inline "Check your consent status" and status-page links.
- Roster frames still sit on off-white; the live page is white. Not changed.
- Seen on the live mobile page, drawn as shipped: the chosen opponent's name truncates ("Ikorodu Ran…") and "Registered team" is tight in its segment.

## Standing checks

| Check | Result |
|---|---|
| Admin baseline (djb2-xor, first 2027 ids without 7230:71662) | **1857274486** before and after |
| Sports Hub baseline (FNV-1a, first 2057 ids) | **a33a8789** before and after |
| Top-level count | 2620 → 2694 (24 backups, 42 new) |
| 66 touched frames: text under 12px (outside component instances) | none |
| 66 touched frames: unbound solid fills or strokes (outside component instances) | none |
| 66 touched frames and 24 backups: overlaps or gaps under 80px between top-level nodes | none after the move above |

No new colours, variables or styles. Sign-in badges, tablet, dark mode and admin frames not touched.

## Copy shown that the code tags [COPY PENDING LEGAL REVIEW]

Drawn as shipped, without the tag.

- "Can ayo_7 join Ring Road Rovers?" and "ayo_7 has asked to play for Ring Road Rovers (Ibadan), a grassroots team run by coach_bayo. The organiser has said yes."
- "Their username, profile picture and playing position if they add one. Anyone signed in to Soccernity can see the list. It never shows their age, real name, email address or your details."
- "Nothing changes unless you approve. They can leave the team at any time."
- In copied or changed frames: the Approved, Declined and expired-link sentences, and "Anyone signed in to Soccernity can see this list."

All handles and team names are invented sample data.

## Records

PR #1061 (Section 260) and PR #1060 (Decision Log #684, B-379, Section 263) merged first. Open PR #1063 claims Decision Log #685 and Section 261. This uses #686, B-380 and Section 262. The Build Plan docx was not edited, so #686 has a row only in the register's Section 7. The register size line and wave totals are raised by one for B-380.
