# CH-F19 (Grassroots and Tournament frames closed out against the shipped code): empty panels, loaders, widths, buttons, states (2026-12-08)

Branch `figma-f19-grassroots-tournament-closeout` from `origin/main` (`64a9e97b`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, Light mode, desktop 1440 and mobile 390. Decision Log #842, register B-439, Section 381. Figma and docs only: no application code, test, route or colour changed. The code is the truth (Option C). Existing variables and styles only; invented names only. Not touched: sign-in badges (`#55acee`), tablet frames, dark mode, admin frames. The Build Plan docx was not edited (it has no #842 row).

## 1. Standing hashes (before and after, all unchanged)

| Check | Before | After |
|---|---|---|
| Admin, first 2028 ids without `7230:71662`, ids joined with no separator, `h = (h*33) ^ c`, seed 5381 | 3527024778 | 3527024778 |
| Sports Hub, FNV-1a over first 2057 ids joined by "," | 06d6918e | 06d6918e |
| Originals, first 3119 ids | aa78acaa | aa78acaa |
| Top-level count | 3715 | 4020 (272 backups + 33 new frames) |

Every CH-F19 node sits at index 3715 or later, so the earlier top-level order is untouched. (My first attempt at the admin hash joined the ids with a comma and gave a different number; the recorded value is reproduced with the variant above.)

## 2. Task 1: Tables and Bracket empty panels

Cloned from the nearest loaded frame (`7859:183745` for Tables, `7859:185817` for Bracket), body replaced by the code's `tn-panel` from `TournamentStagePage.tsx`: heading "No table yet" with "A table appears once a result has been published."; "No bracket yet" with "The bracket appears once its matches have been published." Desktop and mobile:
- Tables `7979:213413` (D), `7979:213685` (M). Bracket `7979:213832` (D), `7979:214055` (M).

## 3. Task 2: loaders

`LoadingState` has three variants (`page`, `section`, `inline`). Greps over `pages/grassroots`: `page` is used on 10 pages with the label as screen-reader text only (`.sn-visually-hidden`), so every page render is the same spinner alone. `inline` is not used on these pages.
- Page loader, one frame for all: `7979:214188` (D), `7979:214304` (M). Named after Overview, Area, Match, Fixtures and Results, Tables and Bracket, Enter team, Add players, Age proof, Adult consent and My tournaments (labels "Loading tournament…", "Loading match…", "Loading your teams…", "Loading the roster…", "Loading your tournaments…", "Loading…").
- Spinner 36 to 32px (`.sn-spinner`), on the CH-F18 loaders and the new ones.
- Section loaders, existing: Public Fixtures, Results, Tables, Bracket (`7858:183206`, `7974:206294`, `7974:206500`, `7974:206658` and mobile pairs), roster, Schedule fixture.
- Section loaders drawn here (D / M): Tournaments list `7980:241138` / `7980:241264`; My entries `7980:241301` / `7980:241442` (`MyEntriesSection`; the in-page copy is the same section); Manager Players `7980:241494` / `7980:241633`; Manager Fixtures `7980:241683` / `7980:241822` (`EntryMatchesPanel`); Team sheet `7980:242116` / `7980:242316` (`TeamSheetEditor`).

## 4. Task 3: content column against the real max-width

Code: `.grassroots-page` and `.grassroots-team` 760, `.grassroots-form` 720, `.grassroots-success` 660, bare status and loader full width.

| Frames | Old | New |
|---|---:|---:|
| 19 Public / CH-F16 desktop frames (Fixtures, Results, Tables, Bracket families) | 900 | 760 |
| 7 older public tournament desktop frames | 1100 | 760 |
| 26 form-page desktop frames: Enter your team (7), Add players (5), Age proof (10), Adult consent (4), at x 340 | 760 | 720 (x 360) |
| Grassroots 3 and 4 Schedule fixture `6369:16675`, `6371:16908` (Content) | 772 | 720 (x 360) |
| 5 older Grassroots Content frames | not tabulated here (old values are in the backups) | the code's width |

Already right and left: Grassroots 1, 6, 7 (720), 2, 5, 8 (660), 9, 10, 11 (760); the Schedule fixture family `7607:*` (720). The Tables redraw follows `StandingsTables.tsx` (no avatar, shading or legend) and the bracket follows `BracketView.tsx` (240px round columns, scroll at 900px and up).

## 5. Task 4: every button against its real class

Every `Button` frame on a Grassroots or Tournament frame was classified by label and class and redrawn to the CSS. Chrome rounds `line-height: normal` to 17 at 14px, 19 at 15px, 20 at 16px, so `.grassroots-btn` is 53 high and `--inline` 45 (CH-F18's 46 is corrected). All fills and strokes are bound variables (surface, inactive line, navy, green, on-green, on-navy). Buttons at spec now, from a read-only audit: `roster-button` 413 (default), `--primary` 89; `grassroots-btn--inline` primary 142, secondary 69; `grassroots-btn` primary 76, secondary 35; `grassroots-load-more` 23; `tp-btn` 10 (secondary, primary, green).

| Class | Text | Padding | Radius | Fill, border | Height |
|---|---|---|---|---|---|
| `roster-button` | 14 / 600 | 10 x 16 + 1px | 8 | surface, inactive line | 44 |
| `roster-button--primary` | 14 / 600 | same | 8 | green, green, navy text | 44 |
| `roster-button--navy` | no CSS rule: dead modifier, renders as the default | | | | 44 |
| `grassroots-btn--inline` | 15 / 600 | 12 x 20 + 1px | 8 | navy or surface | 45 |
| `grassroots-btn` | 15 / 600 | 16 x 24 + 1px | 8 | navy or surface | 53 |
| `grassroots-load-more` | 15 / 600 | none | 6 | transparent, inactive line | 50 |
| `tp-btn` | 15 / 600 | 10 x 20 | 10 | navy border; primary navy, green, secondary surface | 44 |
| `grassroots-stepper__btn` | 20 / 600 | 44 x 44 | 8 | surface, inactive line | 44 |

Tap areas stay at or above 44px. Changes in this task: 24 "Add" buttons drawn with `roster-button--navy` are now the default style; the guardian "Approve" and "Decline" follow the shared `EmergencyContactForm` look (`tp-btn`); disabled buttons keep opacity 0.6. The audit flags 16 Approve/Decline buttons only because its label rule sorts 15px as `roster-button`; they are at `tp-btn` spec by design.

## 6. Task 6: month abbreviation and two sizes

(a) `matchTime.ts` formats with `Intl.DateTimeFormat("en-GB", {month: "short"})`; `tournamentShared.tsx` uses `toLocaleDateString("en-GB", {month: "long"})`. Assumption: current Chrome and Safari (CLDR 38 and later) print September as "Sept" in `en-GB` and every other month in three letters. The Fixtures frame `6379:17751` now reads "Sept" on its three dates (was "Sep"). Not checked on a real device.

(b) Stepper (`GrassrootsPage.css`): button 44 x 44, gap 10, value min-width 68 and padding 10 (34px text, 61 high) on desktop, 52 wide at 26px (51 high) at 560px and below, so one stepper is 176 wide on desktop and 160 on the phone, as the CH-H50 comment says. Log Result desktop `6372:17259` was 44 / 76 x 66 / 44; now 44 / 68 x 61 / 44. Mobile `6378:17711` was a 36px row at 130px; now stacked scorers (monogram 48, name 14/600, stepper 160 wide) as the code does below 460px. The "about 30px" stepper width from CH-F15 is therefore 44. Fixture date: `.tm-row__time` is 14px/600 in a 150px column; the 13px date text on 21 rows in 6 frames (`7856:181036`, `7858:182455`, `7858:182687`, `7858:182877`, `7858:183362`, `7974:206294`) is now 14/600.

## 7. Task 5: state completeness (D / M ids; gap states drawn here marked **new**)

| Page | States and frames |
|---|---|
| Guardian approve | ask `7824:173510`/`173571`; validation `173633`/`173706`; error saving `173780`/`173845`; loading `173911`/`173927`; link dead `173944`/`173961`; approved `173979`/`173996`; declined `174014`/`174031`; could not load **new** `7984:225833`/`225937` |
| Guardian withdraw | confirm `7824:174049`/`174069`; done `174090`/`174107`; dead `174125`/`174142`; ready `7843:180743`/`180797`; loading `180851`/`180867`; already `180883`/`180900`; dead link `180917`/`180934`; result `180951`/`180968`; could not load **new** `7984:225850`/`225954` |
| Add players | roster list `7821:172920`/`173121`; refusal `173234`/`173440`; success `173558`/`173755`; closed `173864`/`174070`; nothing left `174188`/`174312`; loading: page loader; entry not found **new** `7983:224537`/`225296`; could not load **new** `7983:224748`/`225418`; signed out: the shared `SignInPrompt`, not drawn |
| Age proof | empty to wrong type, 10 frames `7823:171526`/`171665` to `173276`/`173424` (including error); loading: page loader |
| Adult consent | ask `7824:172816`/`172977`; approved `173050`/`173171`; withdraw confirm `173204`/`173328`; withdrawn `173364`/`173481`; loading: page loader; could not load **new** `7983:224958`/`225539` |
| Enter your team | form `7779:163838`/`163993`; success `164060`/`164189`; already entered `164230`/`164390`; not open `164462`/`164586`; not signed in `164622`/`164735`; no teams `164762`/`164886`; not found `7942:198585`/`198814`; could not load **new** `7984:225674`/`225867`; loading: page loader |
| My tournaments | populated `7822:171139`/`171327`; empty `171427`/`171546`; awaiting guardian `171577`/`171700`; signed out `7942:198206`/`198702`; loading `198333`/`198740`; error `198459`/`198777` |
| Public match | names shown `7858:184498`/`185964`; names off `184656`/`186035`; scheduled, postponed, cancelled `7899:193830` to `194458`; loading: page loader; not found **new** `7983:225079`/`225571`; could not load **new** `7983:225187`/`225592` |
| Tables, Bracket | loaded (6 and 4 frames); loading `7974:206500`/`206924`, `206658`/`206993`; not found, could not load, not available (`7951:*`); no table yet, no bracket yet (task 1); Bracket 4 teams mobile **new** `7980:242427` |
| Manager | players populated, empty, remove, guardian link sent, rate limit, cannot ask (`7821:169849` to `171391`); players loading **new**; fixtures `7856:181036`/`181350`; fixtures empty `181214`/`181430`; fixtures loading **new**; team sheet (4 states); team sheet loading **new**; result and report (5) |
| Tournaments list, My entries | list populated, empty, show more (4 states); list loading **new**; My entries populated, withdraw, empty; My entries loading **new** |

Impossible states, not drawn: Guardian pages signed out (they use a link token, no sign-in); Match, Fixtures, Results, Tables and Bracket signed out (public pages). Pages from other families (Team roster, Schedule fixture, Area, Account, Browse) were counted but not re-swept; their gaps were closed by CH-F6, CH-F15 and CH-F16.

## 8. Task 7: register housekeeping

The Waves table and the Section 3 W0 and W8 lists now include B-417 to B-439: W0 gains B-422 (78 to 79), W8 gains 22 IDs (84 to 106), Total 388 to 411. B-434 and B-436 carry no wave cell in their rows; they are counted in W8 like B-433, B-435, B-437 and B-438. Still behind: the register size is 414, so the Waves total is three short, and 24 older IDs (B-357 to B-367, B-369 to B-372, B-374, B-376, B-379, B-381, B-383 to B-387) are in no wave list; not investigated. The Build Plan docx is not edited.

## 9. `[COPY PENDING LEGAL REVIEW]` strings

The code ships none on these pages (founder decision, `pages/grassroots/README.md`). The string `[COPY PENDING LEGAL REVIEW]` was drawn 240 times in 52 frames (My tournaments, Age proof, Adult consent, Guardian approve and withdraw, Add players and Manager Players frames); it is removed from the frame text and nothing is added. Legally sensitive wording drawn as shipped, for counsel: the guardian approve and withdraw copy, the age-proof wording and the adult-consent wording.

## 10. Backups and checks

272 `ARCHIVED — <name> (before CH-F19)` frames, ids `7979:206629` to `7984:225339`, x from 6000, 80px gaps, y 684000 to 690685, below CH-F18's rows (bottom 683721). New frames (33) at y 692100 and below, 80px apart, no overlaps. No frame or layer deleted. On every touched or added frame: no text under 12px (0), no unbound solid fills on the new frames (0), no new colour. A repair pass fixed 78 button paints that had picked up black from a first bind attempt. Screenshots looked at: a navy-button frame `6375:17646`, Log Result mobile `6378:17711`, Players loading `7980:241494`, Add players error `7983:224748`, Guardian error `7984:225833`, Bracket 4 teams mobile `7980:242427`.

## 11. Found, not changed, and not matched

- "Report a problem with this result" is an h2 in the code and a button on 2 frames; "The match has already been played. Log the result" has no class match; both left. The `tm-link` text links were not audited. Stepper glyph buttons (4) were set to 44 x 44 in task 6.
- Mobile Tables frames `7859:184927`, `7859:185508` still carry an avatar, shading and legend the code has not; the Bracket 4 teams mobile frame was cloned from the 8 team one, so Match 2 shows its winner styling and no scores.
- The new error frames reuse the Public error status block, so the text is centred as there.
- Not browser-checked or checked on a real device; "Sept" is an assumption (section 6).
