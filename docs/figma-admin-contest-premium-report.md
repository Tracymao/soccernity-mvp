# Figma: Search follow-up and admin Contest family, premium restyle (Decision Log #622)

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only. No code or CSS changed. Source of truth: `apps/admin/src/pages/contest/*`, `SearchPage.tsx`, `AdminPageHeader.tsx` and the contest and search services at `origin/main` `332583d`.

## Part A: Search follow-up

Founder decision: the shared admin search bar stays as shipped.

| Frames | Search bar before | Search bar after |
| --- | --- | --- |
| `6927:35930`, `6927:36225`, `6927:36374`, `6927:36526`, `6927:36648`, `6928:36566`, `6928:36772`, `6928:37148`, `6928:37372`, `6928:37497`, `6928:37621`, `6947:41433`, `6947:41607` | green tint 12%, no border | `color/background/surface`, 1px `color/icon/inactive` |
| `6927:36077` (Focused) | green tint 12%, 2px navy | `color/background/surface`, 2px `brand/navy` |

Size 740x44, position (302,182) and radius 8 unchanged. No other layer on these frames was touched.

Column reference `6937:38451` (height 1175 to 1153), checked against `SearchPage.tsx`, `ModerationQueuePage.tsx` and the search constants:

- "Reason" to "Reason category"; "column Reason" to "column Reason category".
- Matched-on list: "Target display name" and "Sender email (exact)" removed. Their replacements, "Target username" and "Email address (exact)", were already in the list, so they are not repeated.
- "[N] characters" to "3 characters"; "[N]+" to "20+" (twice).

## Part B: values, before and after

| Item | Before | After |
| --- | --- | --- |
| Page title | inside Content | Montserrat SemiBold 24 at (301,129) |
| Content | x300 y45, 1100 wide | x301 y258, 1098 wide, gap 20 |
| Cards, panels, tables | mixed (code: radius 10) | radius 12, no stroke or shadow; cards padding 20, gap 12 |
| Table header | uppercase | 40 high, green tint, sentence case 12 Medium, navy 70% |
| Rows | no minimum | min 52, 1px `icon-inactive` hairline, 14/22 |
| Pills | about 21 high | 24 high, 12 Medium, full radius |
| Buttons | mixed | 40 high, radius 8; card-head button 32 high, 5/12, 13 Medium |
| Callouts | radius 10 | radius 6, green tint, 3px bar (alert bar on errors), 12/14, 13/20 |
| Inputs | mixed | 44 high, radius 8, green tint, no visible border; 2px alert border when invalid; textarea 90 |

Fills and strokes are bound to variables. Inter body, Montserrat titles. No dialogs and no navy confirm buttons exist in this family. Page-level actions are 40 high even where the code uses `--sm`.

## Frames

Rebuilt (17, frame ids kept; old layers renamed "ARCHIVED Content", hidden, moved to height + 400):

| Frames | States | Heights |
| --- | --- | --- |
| `6643:21602`, `6643:21973` | Create, validation | 2507, 2699 |
| `6644:21820`, `6644:22188` | Edit (week 3 running), save error | 2535, 2591 |
| `6644:22559`, `22852`, `23174`, `23391` | Running, no winner, no contest, load error | 1184, 1339, 1184, 1184 |
| `6645:22444`, `22705`, `22922` | History, empty, load error | 1184 each |
| `6646:22745`, `23097`, `23419` | Before reveal, six finalists, upload window | 1270, 1184, 1318 |
| `6646:23765`, `24345`, `6838:29547` | No finalists, load error, live and locked | 1184, 1184, 1290 |

Archived (1): `6646:23984` "Settings Validation". The code has no inline settings form on this page; `ContestImpressionsPage.tsx` says an Edit link replaces it. Hidden, "ARCHIVED " prefix, moved to y -13431. Nothing deleted.

Renamed (1): `6646:23419` to "... Before Reveal (week 4 uploads, settings locked)". A reveal time only exists in the upload window, when the settings are already locked.

No other "Admin — Contest" frames were found beyond the 18 listed and the already archived set. "Contest Admin Console — Design Notes" `6278:16383` was not touched and was not checked against the code.

## Kept after doubt

- `6646:23097`: the code has no copy for fewer than 9 finalists, so it is the `22745` state with 6 rows. The code comment cites it, so it stays.
- `6646:23419`: kept as the upload-window state, redrawn with locked settings.

## Changed to follow the code

- The brief said the search bar is not drawn unless the code shows one. It does: every Contest page uses `AdminPageHeader`, which renders it. The Admin Shell already draws it (white, 1px border), so each frame has exactly one.
- Titles repeat as coded: page title in the header, then the in-page heading.
- Form: removed week date and phase lines, the per-week followers switch, unit suffixes and the top "5 required fields" banner. Added task errors, week-4 tolerance and daily cap, the locked note and the "Create is blocked until..." line. Header reads "Edit a Contest".
- Overview: code columns and top actions; settings gain "Followers excluded"; weekly winners and week 4 final panels replace the old final card and finalist table.
- History: code columns (Month, Where it is, entry counts, Outcome, "View ›"); the footnote callout also shows on empty and error, as coded.
- Impressions: no inline "Save settings"; "Edit settings" button or locked callout instead. Band reads "1,102 to 1,347".
- Error copy "Couldn’t load contest data." with "Try again"; empty-state copy from code.
- Names, dates, counts and contest titles are sample data.

## Open for the code PR

- `contest.css`: apply the values above. It is imported only through `contestShared.tsx`, so no other page is affected.
- Drop `text-transform` on table heads (uppercase) and pills (lowercase). Frames show sentence case, including raw statuses such as "Active".
- Column widths in the frames differ from CSS, where long cells wrap hard: rounds `48 1fr 150 180 150 150`; history `1fr 130 110 180 150 150 56`; impressions `200 110 1fr 90 160`.
- Invalid inputs need a hook (class or `aria-invalid`) for the alert border.
- A completed contest shows "Completed" twice (status pill and calendar pill). Drawn as coded.
- No frame exists for: past-cycle detail and its not-found state, loading states, "Saved.", edit load error, expanded entries, final standings with a winner.
- Several rules in `contest.css` (judging entries, chips, phase strip, confirm card, finalists) look unused. Not verified.

## Checks

- Top-level count 2028; id hash (djb2-xor, ids joined with no separator, first 2028 excluding `7230:71662`) 1857274486. Both match the baseline. No top-level node added.
- Queue content `5794:8710` 1100x620; Report Detail Content (in `5796:8635`) 1098x1282; Appeal Review Content (in `5796:8753`) 1098x1455.
- 17 Contest and 14 Search state frames: 1440 wide, 1184 or higher, no overlaps, only unbound solid fill "Rectangle 223", no text under 12px, no uppercase label, no "[COPY PENDING" or "[N]", one search bar. Frame 13 (reference) is 1440x1153 with no bar.
- Prototype links: the Contest frames have none (none added). Search links were not changed and point to related screens.
