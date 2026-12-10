# CH-F24: Figma frames for the Contest late start

Figma and docs only, no application code. Branch `figma-f24-contest-late-start`, base `origin/main` `c9d0124a` (CH-H54 merged; the brief expected `f58b05a9` or later). Decision Log #884, B-468, register Section 424. The pull request is not merged. Code is the truth (Option C): wording read from `ContestFormPage.tsx`, `ContestConsolePage.tsx`, `ContestHistoryPage.tsx`, `CycleOverview.tsx`, `contestLateStart.ts`, `contest-admin.service.ts` (the refusal), web `ContestPage.tsx`, `ContestBoard.tsx`, `PastContestPage.tsx`, `contestTime.ts` and `PostComposer.tsx`, and `docs/contest-spec.md` section 5a.

## 1. Where things are (page `0:1`, light mode, existing variables and styles only)

New frames sit at the page end, x from 6000, 80px or more apart. The CH-F23 backup row (y 729275) is boxed in by CH-F23's own frames below it (y 731600 to 734400), so this pass's rows start past the page end instead. Rows: Create form y 755500, admin console y 758300, Contest page y 759700, Leaderboard y 761100, Past month y 762400, backups y 764100. Sample month is June 2026 (matches the existing "Monday 1 June" Contest frames).

## 2. Node ids by task

| Task | Frames |
|---|---|
| 1a Create, created day 2 to 8 (week 1 will not run) | `8082:250138` |
| 1b Create, created day 8 to 15 (weeks 1 and 2 will not run) | `8082:250569` |
| 1c Month picker open, current month offered (13 months, June 2026 to June 2027) | `8082:251001` |
| 1d Refusal after the cutoff | `8082:251459` |
| 2 Console banner, "would begin with week 2" / "week 3" / cutoff passed | `8085:250638`, `8085:250800`, `8085:250962` |
| 2 Overview with "Did not run" on week 1; Cycle History with "Did not run · 2 · 9 · 0" | `8085:251124`, `8085:251506` |
| 3 Contest page before the first running week: week 2 / week 3, desktop | `8085:251924`, `8085:251953` |
| 3 Same, mobile 390 | `8085:251982`, `8085:252022` |
| 4 Leaderboard Contest tab, week 2 / week 3, desktop | `8085:252292`, `8085:252452` |
| 4 Same, mobile 390 | `8085:252612`, `8085:252683` |
| 5 Past month, "Week 1 did not run." / "Weeks 1 and 2 did not run.", desktop | `8085:252754`, `8085:252946` |
| 5 Same, mobile 390 | `8085:253138`, `8085:253241` |

Wording drawn exactly as coded: "Week 1 will not run. The first week opens on 08 Jun 2026 at 08:00." ("Weeks 1 to 2 will not run." for two), the tally hint "Fewer weeks run this month, so there will be fewer finalists. A lower minimum tally may suit.", the week note "Did not run. This contest was created after the week opened, so it has no task or watch limit.", the refusal "That month’s contest can no longer be started. Choose a later month.", both banners, "Week N opens at 08:00" with "The first weekly challenge opens on Monday 8 June at 08:00. Check back then to join.", "No weekly winners yet this month.", and the two past-month lines. No forfeit wording and no Between Weeks on any new frame.

## 3. Task 6, day 25 badge

The "1" badge was shown on the Contest tab of all four closed frames (it sits on the tab label, not beside the banner text). The code hides it when the final is closed or the caller cannot enter. Backed up each frame, then hid the badge layer (nothing deleted): `7737:148294` (`6660:31044`), `7737:148372` (`6660:33353`), `7736:150944` (`6660:35699`), `7740:148208` (`6660:35737`). Backups `8085:253344`, `8085:253887`, `8085:254430`, `8085:254485`, named `ARCHIVED — <name> (before CH-F24)`. The Upload Open (finalist) frames keep the badge, as coded.

## 4. Checks

Hashes of the ids of page `0:1` top-level nodes, same algorithms as CH-F23 (FNV-1a over comma-joined ids for the first two; `h = (h*33) ^ c`, seed 5381, unsigned 32-bit, ids joined with no separator, for admin):

| Hash | Before | After |
|---|---|---|
| Sports Hub, first 2057 ids | 06d6918e | 06d6918e |
| Originals, first 3119 ids | aa78acaa | aa78acaa |
| Admin, first 2028 ids without `7230:71662` | 241387497 | 241387497 |

CH-F23 quoted 3527024778 for admin. Four variants of the loop (float multiply, int32 shift, per-step unsigned, none) all gave 241387497, the value the CH-F20 and CH-F21 reports got. Same value before and after here. Top-level count 4388 to 4413 (+25 = 21 new frames + 4 backups).

Text under 12px on the 25 added frames: 0 visible. Overlaps (80px test): 0. Fills and strokes are the existing `brand/*`, `color/*` and `semantic/alert` variables; the dropdown and callouts are clones of bound paints; no new colour. Names are invented. Screenshots viewed: Create (picker open and refusal), banner (week 2), Overview with "Did not run", Contest page desktop and mobile, Leaderboard desktop and mobile, Past month desktop and mobile, a closed-tab frame after the fix.

## 5. What could not be matched, and judgment calls

- **Backups placement.** Not directly under the CH-F23 row (see section 1).
- **Banner base.** The three banner frames are clones of `Overview — No Contest` (`6644:23174`) with the callout cloned from the CH-F22 banner frame (`8025:246893`). The CH-F22 frame shows a running October contest, which cannot honestly sit under "This month has no contest". The "No contest yet" note on the new frames carries the shipped wording ("... (or, if you start it late, from the next weekly opening, until 08:00 on day 15)"); the existing No Contest frame has the older sentence and was not edited.
- **Admin sidebar name.** The shell instance in the existing admin frames shows a person's name. On the nine new admin frames it reads "Sam Adeyemi" / "SA". The existing frames still carry the inherited name; not touched.
- **Create form hints.** The old Create frame's month hint is stale against the code ("A month that has started..."); the new frames use the shipped "A month can be created until 08:00 on day 15." The disabled-Create line on them lists only the weeks that run, as coded.
- **Month picker.** Drawn as a list of the 13 months `creatableMonths` offers (current month first); a real browser draws its own list. The code pre-selects the next month, so frame 1c shows June chosen to make the point.
- **Dates.** Admin dates use the admin's `dd Mon yyyy` ("08 Jun 2026"); the web uses "Monday 8 June". Both from the code.
- **Overview.** Week 2 still reads "Forfeited" in that sample (existing content), week 1 reads "Did not run" with "—" in the Phase 1, Phase 2 and Entries cells, and the weekly winners panel shows its empty state.
- **Past month.** With week 1 not run the sample monthly winners are drawn from weeks 2 and 3 only (Maya Ellison, Jonas Berg, Aisha Bello; for weeks 1 and 2 not run, Chloe Dubois, Jonas Berg, Ravi Menon). Month title "November Contest" kept from CH-F23.
- **Past contests link.** New Contest and Leaderboard frames carry "Past contests ›" as the code has it; the older frames still lack it (CH-F23 open point).
- Not drawn: admin mobile or tablet; the Edit form of a late-start contest; dark mode. Not checked in a browser or on a real device.
- No `[COPY PENDING ...]` tag found in any of these pages; none drawn.
