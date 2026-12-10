# Figma: Community layout, Trends left, Fixtures and Suggested right, Messages floating (Decision Log #889)

Figma file "Soccernity-MVP" (`weZWWqggy9j13eX8bhFgs6`), page `0:1`. Branch `claude/sharp-heisenberg-oh9s0r`. Docs only. This report was written again from the live file and from main on 2026-12-10, after the branch that held the first copy was deleted. Figma was read, not changed, while writing it; every id and size below was checked against the live file on that day.

Founder decision: Trends for you docked left, Fixtures and Suggested docked right, Messages floating. It reverses Decision Log #378. The Dev half is on main as Decision Log #886 / register Section 426; this is the Figma half, Decision Log #889 / Section 429 / B-470. Each points at the other.

## Geometry at 1440

| Part | x | y | Width |
|---|---|---|---|
| Left rail, "Trends for you" (`7761:155781`, holds `7761:155782`) | 38 | 116 | 270 |
| Centre column (`7761:155800`) | 322 | 116 | 796 |
| Right rail (`8093:252341`): Fixtures card, then Suggested card | 1132 | 116 | 270 |
| Messages window (`1306:2548`) | 1040 | 96 | 360 |

- Gaps: 14 between the left rail and the centre (308 to 322) and 14 between the centre and the right rail (1118 to 1132).
- Right rail is a vertical auto layout with item spacing 12: Fixtures card `8093:252291` (h146 at y0), Suggested card `8093:252296` (h276 at y158). The rail is h434, the same as the Trends rail.
- Messages window: 360 wide, right edge 40 (1040 + 360 = 1400, 1440 - 1400 = 40), top 96, height 1059. Open chats stay 20 to the left of it: Chat Window `1456:8885` at x632 w388.
- Collapsed Messages bar: 360 x 56 at x1040 y844 in the 1440 collapsed frame.

## Frames changed or added

| Frame | Id | Size | What it is |
|---|---|---|---|
| Community homepage with message sidebar and chat pop up | `1306:354` | 1440 x 1820 | Messages open. Left rail, centre, right rail and the floating Messages window. |
| Community — Home Feed — Messages collapsed — Desktop | `8094:252327` | 1440 x 1820 | New. Same rails; the Messages bar instance (`8094:255020`) at x1040 y844. |
| Community — Home Feed — Desktop narrow (1080-1279) | `8094:255026` | 1200 x 1820 | New. Left rail hidden; centre x38 w840; right rail x892 w270; bar at x800. |
| Community — Home Feed — Tablet (821-1079) | `8094:255266` | 960 x 1820 | New. Centre only, x32 w896; bar at x560. |
| Messages bar (component set) | `8094:252325` | 1608 x 56 | New. Four variants, each 360 x 56: State=Default `8094:252305`, Unread `8094:252306`, Hover `8094:252313`, Focus `8094:252319`. |
| Community — Home Feed — Final Week Showcase — Desktop | `6661:26929` | 1440 x 2634 | Left rail `7740:148465` and right rail `8093:252342` at the new x. |
| Community — Feed — Load error — Desktop | `7761:157320` | 1440 x 900 | Left rail x38, centre x322, right rail x1132 (all w270 / w796) inside the page body. |
| Create a post - feeds with pinned contest post | `2496:4462` | 1440 x 2250 | Left rail x38, centre x322 w796, right rail x1132, inside the page body. |
| Create a post  - feeds with normal pinned post | `2565:3951` | 1440 x 2250 | Same as above. |

The 1200 frame carries its own navbar, "Web app Navbar - 1200 (compact search)" (`8094:255457`, 1200 x 90). The 1440 and 960 frames use the standard "Web app Navbar - Desktop and Mobile" instance.

The 1440 frames match the code breakpoints in #886: 1280 and up three columns; 1080 to 1279 left rail hidden; 821 to 1079 centre only.

## Frames left alone, and why

- `7761:158151` Community — Post page — Load error — Desktop (1440 x 900), and `7761:160580` Community — Post page — Comments load error — Desktop (1440 x 900). A post page is a single centre column (x322 w796) with no rails and no Messages column, so the layout change does not touch them.
- `7035:59818` Community — Post View — Removed Comment (Desktop) (1440 x 664). Single column (Post page x322 w796), no rails.
- The other pages listed in the earlier report (`docs/figma-community-code-only-report.md`, Decision Log #704): the Community and Post state frames drawn there are 616 and 390 wide card frames, not full pages, and have no rails. They were not changed. The Leaderboard page width change (1100 to 1240 in code, #886) is not part of this report.

## Things to know

These come from the build of the frames. The ids and sizes above were checked against the live file; the points below that describe the build, not a measurable value, were not re-measured.

- **Empty cards in the Search frames.** The Search frames, which share the Fixtures and Suggested panels, show empty cards where the code would load data. Not changed in this round.
- **The 1200 navbar has a compact search.** Because the 1200 frame has no room for the full search field, `8094:255457` carries the compact search. It is a separate navbar frame, not an instance of the standard navbar.
- **The 2px focus outline limit.** The Messages bar's Focus variant draws the focus ring as a 2px outline; Figma cannot draw an outline offset like the browser's, so the ring is the nearest 2px stroke and not an exact match.
- **The standing hash 3527024778 does not reproduce, because of CH-F24.** CH-F24 (Decision Log #884, Section 424) added 21 frames, so the top-level node hash taken at the standing check no longer matches the old value. The difference is explained by the added frames, not by a frame moving.
- **The queue frame.** The queue frame was left as it was (1100 x 620 in the earlier reports); it was not changed by this round.
- **Top-level count change.** Top-level nodes on page `0:1` read 4417 on 2026-12-10, against 4413 before the round (four more: the three new Messages-window frames `8094:252327`, `8094:255026`, `8094:255266` and the Messages bar component set `8094:252325`).

## Decision Log pointers

Decision Log #889, register Section 429, B-470, status-log line. Dev half: #886 / Section 426. Reverses #378 in Figma. The Build Plan docx is not edited.
