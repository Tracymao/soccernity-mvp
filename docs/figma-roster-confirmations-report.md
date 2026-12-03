# CH-F8: roster confirmations, remaining refusals and the Verified badge padding (2026-12-03)

Branch `figma-roster-confirmations` from `ae683a7`. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, Light mode. Decision Log #682, register B-378, Section 257. Figma and docs only, no application code.

Source: the merged code (`TeamRoster.tsx`, `MyTeamsSection.tsx`, `GuardianTeamPage.tsx`, `Roster.css`, `GrassrootsPage.css`, `roster.constants.ts`, `roster.service.ts`, `api/grassrootsRoster.ts`). The web app was not built or run, so frames were not compared with a running page.

## Added (30 frames, ids `7597:`, desktop / mobile)

Named `Grassroots / Team roster — <State> / Desktop|Mobile`; the two marked * are `Grassroots / My teams and invitations — <State>`. Desktop at y=47600 and y=50100, mobile at y=52800, from x=7900.

| State | Ids | Text drawn |
|---|---|---|
| Joined the team | 133907 / 134082 | You have joined the team. |
| Joined the team * | 134168 / 134389 | You have joined the team. |
| Invitation declined | 134520 / 134682 | Invitation declined. |
| Invitation declined * (only invitation; section stays) | 134755 / 134976 | Invitation declined. |
| Request withdrawn | 135107 / 135269 | Your request has been withdrawn. |
| Request withdrawn while waiting for a guardian | 135342 / 135505 | Your request has been withdrawn. |
| Organiser — request approved | 135579 / 135817 | Request approved. |
| Organiser — request declined | 135966 / 136193 | Request declined. |
| Organiser — player removed | 136331 / 136558 | Player removed. |
| Error — cannot join | 136696 / 136858 | You can’t join this team right now. |
| Error — no guardian to ask | 136931 / 137094 | We cannot ask your guardian about this at the moment, so you can’t join a team yet. |
| Error — cannot approve | 137168 / 137395 | This request can’t be approved right now. |
| Error — already on the roster | 137533 / 137760 | There is already a place, invitation or request for this account on this team. |
| Error — something went wrong | 137898 / 138065 | Something went wrong. Please try again. |
| Error — server unreachable | 138143 / 138308 | Couldn't reach the Soccernity server. |

The last text is the second generic string the roster can show (`api/grassrootsRoster.ts`, network failure). Lists, counts and rows follow each action. All handles are invented.

The two "My teams" pairs are copies of the Browse Teams frames with the design notes and empty-state samples hidden.

## Changed (54 frames)

Each was first copied to `ARCHIVED — <name> (before CH-F8)` at y=570000 and below.

- **Badge, 52 roster frames** (36 from CH-F6, 16 from CH-F7): padding 4px/12px to **5px/8px**, text still 12px. Letter spacing also set from 0 to **0.6px**, as `.grassroots-badge` has it. All are Verified badges; none of these frames draws an Unverified one, and the older Unverified badges were already 5px/8px.
- **Browse Teams** `6402:18078` and `6404:18180`: the `[STATE]` note (`7586:125264`, `7586:125308`) now says the section stays visible after the last invitation is declined.

Frame → backup (frame ids `7587:` or `7590:`, backup ids `7597:`):

- `7587:` 121048→126260, 121209→126312, 121281→126364, 121443→126417, 121516→126470, 121679→126524, 121753→126578, 121917→126633, 121992→126688, 122156→126743, 122231→126798, 122397→126855, 122474→126912, 122609→126938, 122655→126964, 122796→126996, 122848→127028, 122982→127053
- `7587:` 123027→127078, 123190→127132, 123264→127186, 123490→127303, 123627→127420, 123851→127535, 123986→127650, 124209→127764, 124343→127878, 124568→127994, 124704→128110, 124869→128166, 124945→128222, 125172→128340, 125310→128458, 125537→128576, 125675→128694, 125902→128812
- `7590:` 127430→128930, 127592→128983, 127756→129038, 127979→129152, 128202→129266, 128441→129396, 128603→129449, 128770→129507, 128935→129563, 129008→129616, 129083→129671, 129217→129785, 129351→129899, 129501→130029, 129574→130082, 129652→130140
- `6402:18078`→130196, `6404:18180`→130307

## Layers hidden (all in new frames; nothing deleted)

All `7597:`.

- Design notes: 134213, 134263, 134265, 134266, 134267, 134268, 134273, 134434, 134484, 134486, 134487, 134488, 134493, 134800, 134850, 134852, 134853, 134854, 134855, 134860, 135021, 135071, 135073, 135074, 135075, 135080
- Accept/Decline actions after joining: 134184, 134405. Empty list after declining: 134765, 134986
- Waiting row and divider (approve, decline): 135639, 135652, 135877, 135890, 136026, 136039, 136253, 136266
- Removed player row and divider: 136378, 136377, 136605, 136604

## Mobile targets under 44px (listed by CH-F7)

| Target | Shipped page | Result |
|---|---|---|
| Back links (8 frames) | `.grassroots-back` and `.grassroots-linkback`: no padding or minimum height | Under 44px in code too. **Accepted**, not changed |
| "Change", "Cancel" (`6376:17631`, `6376:17711`) | `.grassroots-linkback`, same | **Accepted**, not changed |
| Checkbox rows' 17px boxes (same two) | The page has **no checkbox**. It has a three-way segmented control, about 45px tall by its CSS | Not changed. In Figma the whole row (57px or more) is the target |

## What could not be matched

- **`DEAD_GUARDIAN_LINK_MESSAGE` is not drawn.** The roster never receives it, and `GuardianTeamPage.tsx` turns that 404 into its own expired state without showing the string. The expired frame (`7588:123689`) matches the page's heading and body, which are worded differently from the constant.
- `NOT_FOUND_ROW_MESSAGE` skipped, as asked.
- The guardian page can also show `CANNOT_APPROVE_MESSAGE` under its buttons, and has its own fallback "Couldn't save your answer. Please try again." Neither is drawn.
- If the server stays unreachable the page also shows "Couldn’t load this team’s players." with Try again. The frame shows the single error line only.
- "Cancel invitation" still gives no message in code, so none was drawn.
- **Schedule Fixture frames are behind the page** (`6369:16675`, `6371:16908`, `6376:17631`, `6376:17711`): they draw an "Opponent to be confirmed" checkbox where the page has the segmented control. Needs its own pass; the rest of those frames was not compared.
- The CH-F6 Member frame (and copies) shows "Defender" selected while no listed player is a Defender. Sample data, not changed; the new "Joined the team" frame shows "Not set".

## Standing checks

| Check | Result |
|---|---|
| Admin baseline (djb2-xor, first 2027 ids without 7230:71662) | **1857274486** before and after |
| Sports Hub baseline (FNV-1a, first 2057 ids) | **a33a8789** before and after |
| Top-level count | 2536 → 2620 (54 backups, 30 new) |
| 84 touched frames: text under 12px | none |
| 84 touched frames and 54 backups: overlaps or gaps under 80px between top-level nodes | none |
| 84 touched frames: unbound solid fills or strokes (outside component instances) | none |

No new colours, variables or styles. Sign-in badges, tablet, dark mode and admin frames not touched.

## Copy shown that the code tags [COPY PENDING LEGAL REVIEW]

Drawn as shipped, without the tag.

- "We cannot ask your guardian about this at the moment, so you can’t join a team yet."
- In copied frames: "If the organiser says yes, we will ask your parent or guardian before you appear on the team.", "Anyone signed in to Soccernity can see this list.", "You can invite adults by username. Anyone under 18 has to ask to join themselves.", "You approved this. Waiting for final confirmation.", "Waiting for your parent or guardian".

## Records

Decision Log #680, B-377 and Section 255 are claimed by open PR #1055, so this uses #682, B-378 and Section 257. The Build Plan docx was not edited, so #682 has a row only in the register's Section 7. The register size line and wave totals are raised by one for B-378 only (B-376 was never counted).
