# Figma: Tournament shell frames (TRN-2B, phase 2)

Date: 2026-12-05. Branch `trn-2b-tournament-shell-figma`. Figma file "Soccernity-MVP" (`weZWWqggy9j13eX8bhFgs6`), page `0:1`. Figma and docs only: no application code, test or migration.

Decision Log #736, register row B-393, Section 305. See "Numbering" at the end.

## 1. What was drawn

All new frames sit in one section, **`TOURNAMENT (phase 2)`** (`7775:161943`, x 123000, y 0). Web frames are in the left column (desktop at x 0, mobile at x 1520, note boxes at x 1970). Admin frames are in a column at x 2700. Every row has a label 44px above its frame. 74 frames in total: 48 web (24 desktop and mobile pairs), 24 admin, and 2 note boxes (the two many-areas frames). No two frames share a name; no two frames overlap.

Everything is generic. No frame names Lagos, local governments, a number of areas or a stage format. The area label is data: the small sample says "Area", the large one says "County" and "Counties", and the 120-area frame says "Local government" to show the long-list case. All names are invented. No player, age, consent or result appears on any web frame. The only age on any frame is the admin "Maximum player age on the start date" field (brief item 6) and the matching read-only line on the admin detail page.

### Sample data (invented)

- Small: "Riverside Community Cup", Riverside State, Northland; areas North 5, Central 4, South 3 approved teams; one stage, "Area knockout" (per area, knockout).
- Large: "Highland Grassroots Cup", Highland Province, Southland; area label County; 20 invented counties (Alder to Thornley) with 164 approved teams (one county has "1 team", one "No teams yet"); two stages, "County knockout" (per county, knockout) and "Final stage" (overall, groups then knockout).
- Also: "Marlow Summer Cup" (a district one), "Eastgate Neighbourhood Cup" (finished) and "National Grassroots Cup" (120 "Local government" areas, 36 drawn, for the search box).
- Teams: Northgate Rovers (Wexley), Millside United (Tarnby), Park End FC (Colbury), Red Lane Athletic (Fenwick), Harbour Town Stars (Oakley), and a few more on the admin entries list.

### Web, Grassroots tab (desktop id / mobile id)

| Frame | Desktop | Mobile |
|---|---|---|
| 1 Tournaments list, populated (open, running, finished) | `7775:161944` | `7775:162089` |
| 1 Tournaments list, empty ("No tournaments yet") | `7775:162142` | `7775:162261` |
| 2 Tournament page, open, small | `7776:162201` | `7776:162345` |
| 2 Tournament page, open, large, start date to be confirmed | `7776:162401` | `7776:162603` |
| 2 Tournament page, registration closed | `7776:162716` | `7776:162860` |
| 2 Tournament page, running | `7776:162916` | `7776:163118` |
| 2 Tournament page, finished | `7777:162717` | `7777:162861` |
| 2 Tournament page, cancelled | `7777:162917` | `7777:163061` |
| 2 Tournament page, many areas with search (120 areas) | `7777:163117` | `7777:163372` |
| 2 Tournament page, many areas, no search match | `7777:163541` | `7777:163690` |
| 3 Area page, public | `7778:163233` | `7778:163382` |
| 3 Area page, signed-in organiser ("Enter your team") | `7778:163445` | `7778:163607` |
| 3 Area page, empty, public | `7778:163681` | `7778:163797` |
| 3 Area page, empty, organiser | `7778:163827` | `7778:163956` |
| 3 Area page, registration closed | `7778:163997` | `7778:164160` |
| 4 Enter your team, form (team, area, confirm) | `7779:163838` | `7779:163993` |
| 4 Enter your team, success ("submitted, waiting for approval") | `7779:164060` | `7779:164189` |
| 4 Enter your team, team already entered | `7779:164230` | `7779:164390` |
| 4 Enter your team, tournament not open | `7779:164462` | `7779:164586` |
| 4 Enter your team, not signed in | `7779:164622` | `7779:164735` |
| 4 Enter your team, no teams yet (link to Register a team) | `7779:164762` | `7779:164886` |
| 5 My entries, populated (submitted, approved, rejected with note, withdrawn) | `7780:164592` | `7780:164765` |
| 5 My entries, Withdraw confirmation | `7780:164850` | `7780:165022` |
| 5 My entries, empty | `7780:165106` | `7780:165243` |

The areas on the tournament page are a wrapping grid with approved-team counts. The search box appears only above 24 areas (the 120-area frames). Column width is 760 on desktop and 326 on mobile (390 frame, 32 side padding), the same as the existing Grassroots frames.

### Admin Console (desktop, 1440 wide)

| Frame | Id |
|---|---|
| 6 List, populated | `7781:167286` |
| 6 List, empty | `7781:167425` |
| 6 List, error (banner, "Try again") | `7781:167568` |
| 6 List, moderator (no Create button, role "Moderator") | `7781:167807` |
| 6 Create, empty (age 17 and the suggested stages offered, nothing forced) | `7785:167800` |
| 6 Create, filled (small sample) | `7785:168083` |
| 6 Create, Paste many (20 names pasted, dialog) | `7785:168325` |
| 6 Create, validation errors | `7785:168635` |
| 7 Detail, Draft, Open blocked (no start date, no area, no stage) | `7786:168313` |
| 7 Detail, Draft, Open blocked by the start date only | `7786:168537` |
| 7 Detail, Draft, ready to open | `7786:168756` |
| 7 Detail, Open (Close registration, Cancel tournament) | `7786:168975` |
| 7 Detail, Registration closed (Reopen registration, Cancel tournament) | `7786:169199` |
| 7 Detail, Cancelled (no actions) | `7786:169411` |
| 7 Detail, Cancel confirmation dialog | `7786:169643` |
| 7 Detail, large sample (20 counties, 2 stages) | `7786:170022` |
| 7 Detail, moderator (pages visible, no action buttons) | `7786:170229` |
| 8 Entries, populated | `7787:169658` |
| 8 Entries, filtered (Area North, Status Submitted) | `7787:169866` |
| 8 Entries, Reject dialog (optional note, 300 characters) | `7787:170188` |
| 8 Entries, empty | `7787:170349` |
| 8 Entries, empty after filtering | `7787:170511` |
| 8 Entries, error loading | `7787:170674` |
| 8 Entries, moderator (read only) | `7787:170957` |

The Create form has: name, country, region name, time zone, area label (singular and plural), maximum player age on the start date (17 suggested, editable), optional start date, an area editor (add one, paste many, rename, reorder with arrows, remove) and a stage editor (name, scope per area or overall, format knockout / groups then knockout / round robin). There is no field for numbers of groups, group size or qualifiers (phase 4). The two suggested stages (a knockout in each area, then an overall groups then knockout) are offered in a callout with a "Use suggested stages" button and are not pre-filled.

Open is drawn disabled with an alert callout that lists exactly what is missing (start date, areas, stages).

### 5a. The Admin Shell row

The shared Admin Shell component set (`6014:12948`) gets a "Tournaments" row after Competitions, with the same `carbon:trophy` glyph as the Contest row and the same active and inactive treatment.

- One `Nav — Tournaments` row was added to each of the 13 existing variants (`7772:159719`, `7772:159732`, `7772:159745`, `7772:159758`, `7772:159771`, `7772:159784`, `7772:159797`, `7772:159810`, `7772:159823`, `7772:159836`, `7772:159849`, `7772:159862`, `7772:159875`) and a new variant `Active=Tournaments` (`7772:159888`) was added. The set now has 14 variants.
- Stacked rows went from 11 to 12, with the Settings row still pinned to the bottom. The nav list is 638 high (was 584).
- Standing check, scripted: 368 shell instances on the page (133 + 194 + 41, including about 50 in hidden ARCHIVED parents) all show 12 rows with Tournaments directly after Competitions and no overlap with Settings. The page shows the row in every admin frame I opened.
- The moderator sees the pages and no action buttons (frames `7781:167807`, `7786:170229`, `7787:170957`). The editor and superadmin see the buttons.

## 2. Backups

- `ARCHIVED — Admin Shell (before TRN-2B)` (`7772:157871`, component set of the 13 original variants, at x 0, y 618000). It is the only existing node that was touched, so it is the only backup. Nothing else on the page was edited.
- No frame was deleted.

## 3. Checks

Taken before and after, as in the CH-F6 to CH-F8 reports.

| Check | Baseline | After |
|---|---|---|
| Top-level count, page `0:1` | 3311 | 3313 (backup set and the section; no stray nodes) |
| Admin hash (djb2-xor over the first 2027 ids, `7230:71662` filtered out) | 1857274486 | 1857274486 |
| Sports Hub hash (FNV-1a over the first 2057 ids) | `a33a8789` | `a33a8789` |
| FNV-1a over the first 3119 ids | `4935abe4` | `4935abe4` |
| FNV-1a over all original 3311 ids | `92b10762` | `92b10762` (original ids unchanged and in order; the two new ones are last) |
| Per-100-block descendant counts (instances not entered) | 34 blocks | 32 identical; block 400 is +298 and block 3300 is 364 to 6272 |

The two differences are the expected ones. Block 400 holds the Admin Shell set (index 447): it went from 1508 to 1806 nodes, which is +298 exactly (the set now has 14 variants with 12 rows each). Block 3300 holds the 11 original last nodes (364) plus the backup set (1508) and the section (4400) = 6272.

Scripted audit over the 74 frames (2654 visible text layers, 4072 fill-bearing nodes outside library instances):

- No text under 12px. No text outside its frame. No overlapping frames.
- No unbound solid fills or strokes. Every colour is a variable of "Soccernity Theme" (no new brand colour).
- Contrast: lowest ratio 4.12. Two kinds sit under 4.5: the white "!" in the 16px red error icon (4.12, a non-text glyph that passes 3:1, with the error text beside it), and the label of the disabled Open button (4.17, a disabled control, which the library draws this way). Everything else is 4.5 or better.
- Form controls use `color/border/field` where they have a border, for 3:1.
- Screenshots were opened for the admin list, Create (empty and paste dialog), Detail (blocked, large, cancel dialog), Entries (populated, reject dialog, error, moderator), and the web frames when they were built.

## 4. What could not be matched, and decisions for you

No tournament code exists in `apps/web` or `apps/admin` yet, so there was nothing to match for the new screens. The visual language was matched to the shipped Grassroots page, the roster frames from Decision Log #674 and the admin Cycle History and Competitions pages. Candidates for the Decision Log (none decided here):

1. **Plural of the area label.** "Area" in the singular is not enough: copy such as "20 counties" needs a plural. The Create form draws Singular and Plural fields. If the API only stores one label, the web copy must avoid plurals. Check against TRN-2A.
2. **"Draft" as a status.** Open is only blocked if there is a state before it. The frames draw Draft, Open, Registration closed, Running, Finished and Cancelled. Confirm the status names against the API.
3. **Cancelled and Draft tournaments are not listed publicly.** Drawn that way on the web list. A cancelled tournament still has a page (frame 2, cancelled) for people who have a link.
4. **Withdraw is offered on submitted and approved entries.** Admin Approve and Reject appear only on submitted rows; approved rows have no Reject.
5. **The Contest row and the Tournaments row share the `carbon:trophy` glyph.** The brief suggested it. They are now indistinguishable except by label. Another Carbon glyph is a one-line change.
6. **The age cap field exists only in the admin Create form** and the read-only line on admin detail. The web frames show no age anywhere.
7. **Light mode only was drawn.** All fills are bound to variables, so Dark follows by switching the mode, but no Dark frames were checked.
8. **New inputs use `color/border/field`** (3:1), while the shipped Grassroots search box uses `color/icon/inactive`. The new web forms use the stronger one.
9. The "Create tournament" button of the shell stays visible on the admin detail and entries pages in the frames where I left it on the shell (detail pages); it is hidden on Create and Entries. Decide whether it belongs on detail pages.
10. A cancelled tournament is drawn as final ("It cannot be reopened") because the brief lists no Reopen for Cancelled. Confirm against the API.
11. Stage names in the large sample are invented ("County knockout", "Final stage") and "Area knockout" in the small one. Real names are admin data.
12. Date style "14 March 2027" and the time zone as an IANA name are drawn for the admin. Confirm the web date style.

### Strings for counsel (not tagged in the frames: organiser-facing only)

None of the copy is safeguarding copy, so no counsel tag was drawn. Worth a look anyway:

- The admin's rejection note is free text the organiser sees ("Note: Please enter the team in the area where it plays."). A note field that reaches a member of the public is moderated content.
- The Entries list shows the organiser's name and username to admins.
- Nothing about an under-age organiser is drawn. The TRN-2A row for B-391 mentions a plain placeholder for an under-age organiser refusal; that state has no frame here because the brief lists none. If the rule stays, it needs a state and counsel-reviewed copy.

## 5. Figma gotchas found (for `docs/figma-notes.md`)

- **`variant.clone()` of a component-set child lands on the page as a loose COMPONENT.** Put it back with `set.appendChild(clone)`, set its `x`, then `set.resizeWithoutConstraints(newWidth, h)`.
- **The server-side `get_screenshot` can show a stale render of nested instances** (the shell nav rows looked overlapped while the model was right). `node.screenshot()` inside `use_figma` showed the real layout. Check layouts with both before trusting either.
- **`figma.skipInvisibleInstanceChildren = true` hides the instances inside hidden ARCHIVED parents** from a shell-instance sweep. Set it to `false` to count all of them.
- **A library instance moved into a second table is moved, not copied.** Pill instances reused across two tables ended up in the second one. Create fresh instances per table.
- **Empty auto-layout frames keep a 100px height.** An empty "Actions" cell made every row 129px high until it was set to a fixed 20px height.
- **Corner radius properties are `topLeftRadius` and so on**, not `topLeftCornerRadius`.
- **A script that throws is rolled back**, so nothing was left on the page by the two failed runs.
- The library Dialog has Secondary Large and Primary Large buttons only (no Secondary Dialog size). The Banner action text defaults to "Action" and has to be set.

## 6. Numbering

`origin/main` was `d630eb1` when this was written. Taken: Decision Log #736, register row B-393, Section 305. Already claimed by open pull requests and avoided: Decision Log #722 to #724, #729, #730 and #731 to #735, Sections 295 to 297, 302 to 304, B-390 to B-392.

Open pull request 1114 (TRN-2A) already registered B-391 as the planned Figma pass for this feature and B-392 as the planned web follow-up. This pass is that work, so it has one register row (B-393) that points at B-391, and no second row for the follow-up, because B-392 already is that follow-up. After TRN-2A merges, B-391 should be marked "Done by B-393 (Decision Log #736, Section 305)". The size line here goes 365 to 366 on top of `main`; once TRN-2A (368) is also merged the combined size is 369.
