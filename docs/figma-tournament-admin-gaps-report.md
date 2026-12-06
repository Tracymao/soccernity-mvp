# TRN-2D2: tournament admin gaps and a unique Tournaments icon (Figma and docs only)

Branch `trn-2d2-tournament-admin-gaps-figma`, from `origin/main` `e959dcb`. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, section `TOURNAMENT (phase 2)` (`7775:161943`). Decision Log #745, register rows B-396 (this pass) and B-397 (the code follow-up, TRN-2D3), Section 312.

No application code, migration, route or copy in the app was changed. Two files sit outside `docs/`: the exported icon, `apps/admin/src/assets/icons/nav-tournaments.svg`, which the brief asks for, and one assertion in `apps/admin/src/layout/AdminShell.test.tsx`. That test checked the Tournaments icon for the string `carbon:trophy`, so CI went red on the icon swap; it now checks for `carbon:decision-tree` (the brief says no tests, so this is the one exception, forced by the icon change).

## 1. What was drawn

26 new frames (10 admin, 16 web) and one change to the shared Admin Shell. Everything is built from the existing frames and library components (Button set `6671:27383`, Pill set `6671:27397`), so every fill and stroke stays bound to a "Soccernity Theme" variable. No new colour.

Every frame has a text label 44px above it ("Label — ADMIN 9a …", "Label — WEB 6 …") in the style of the TRN-2B labels.

### Admin (x 2700, below the existing admin column)

| # | Frame | Node id |
|---|---|---|
| 9a | Admin Tournaments / Detail — Areas and Stages, Draft (editable) | `7806:167879` |
| 9b | Admin Tournaments / Detail — Areas, Open (delete refused) | `7806:168306` |
| 9c | Admin Tournaments / Detail — Areas, Open (rename duplicate) | `7806:168686` |
| 9d | Admin Tournaments / Detail — Areas, 200 areas (limit reached) | `7806:169059` |
| 9e | Admin Tournaments / Detail — Read-only, Running | `7806:169593` |
| 9f | Admin Tournaments / Detail — Read-only, Finished | `7806:169935` |
| 9g | Admin Tournaments / Detail — Read-only, Cancelled | `7806:170277` |
| 10a | Admin Tournaments / Detail — Stages, Draft (name required) | `7806:170613` |
| 9h | Admin Tournaments / Detail — Areas, Paste many (over the limit) | `7807:168388` |
| 11 | Admin Tournaments / Entries — Organiser missing and long names | `7807:168828` |

**Areas panel (9a to 9h).** It extends the existing "Teams by {label}" counts table of the Detail frame: name, Submitted, Approved, View entries, then ↑ and ↓ (reorder), Rename and ✕ (delete).

- Add one: an input with an Add button. Paste many: opens the existing paste dialog pattern (9h). The counter reads "3 of 200 added".
- Rename is inline with Save and Cancel (the API changes one area at a time, so there is no "save everything" button for areas). The duplicate error under the field reads "There is already an area called “North”." (9c).
- Delete refusal when the area has entries (9b), in an error line under the row: "This area has entries, so it can’t be removed." The API says "deleted" in its own message; the frame uses the brief's wording (see Section 4).
- 200-area limit (9d): the counter reads "200 of 200 added", Add and Paste many are disabled, and the line "A tournament can have at most 200 areas." explains it. The list is drawn as a scroll viewport with a scrollbar and 10 sample rows, so it works for 200 as well as for 3.
- Paste many over the limit (9h): "12 names found. They will be added to the end of the list." with the refusal "A tournament can have at most 200 areas. Remove some names and try again."
- Rules drawn: the intro line reads "Add, rename, reorder or delete areas while the tournament is a draft or open. An area that has entries can’t be deleted." Rename and reorder are allowed until the tournament is running; add and delete only while it is Draft or Open. Registration closed sits between Open and Running and has no Areas frame of its own (Section 4, item 5).
- Read-only (9e Running, 9f Finished, 9g Cancelled): the controls are gone, the table stays, and one line says "This tournament is running (finished, cancelled), so nothing here can be changed." The copy avoids a plural of the area label, as Decision Log #740 requires.

**Stages panel (9a, 10a).** Editable only while Draft: a card per stage ("Stage 1", "Stage 2") with a name, a Scope choice ("Per area" or "Overall"), a Format dropdown (Knockout, Groups then knockout), ↑ ↓ and ✕, an "Add stage" button with the counter "2 of 20 added", and on a changed card an "Unsaved changes" tag with Save changes and Cancel (the API changes one stage at a time). 10a shows the name-required error ("Give this stage a name."). There are no fields for groups, group size or qualifiers. From Open onwards (9b, 9c, 9d, 9e, 9f, 9g, 9h) the same list is read-only with one line: "Stages can only be changed while the tournament is a draft."

**Organiser column (11).** The column already exists in the TRN-2B entries frames (`7787:169658`, `7787:169866`, `7787:170188`, `7787:170957`); those were checked and still show it. Frame 11 is the case they did not draw: an entry whose organiser is missing ("No organiser on this team", the API's fields are nullable) and long public names and usernames truncated with "…". The column shows the public name and the username only, nothing else about the person. This replaces the omission of Decision Log #739.

### Web (desktop 1440 at x 0, mobile 390 at x 1520)

Two screens, four states each, desktop and mobile. The "Show more" control is a full-width outline button (the shape of the shipped `grassroots-load-more` button), with the `color/border/field` stroke.

| Screen | State | Desktop | Mobile |
|---|---|---|---|
| Tournaments list | More to show | `7808:168667` | `7808:168843` |
| Tournaments list | Loading ("Loading…", button disabled) | `7808:168923` | `7808:169099` |
| Tournaments list | Error ("We couldn’t load more tournaments." and Try again) | `7808:169179` | `7808:169356` |
| Tournaments list | End ("That’s all the tournaments.") | `7808:169437` | `7808:169612` |
| Area team list | More to show | `7809:169183` | `7809:169370` |
| Area team list | Loading | `7809:169471` | `7809:169658` |
| Area team list | Error ("We couldn’t load more teams in this area." and Try again) | `7809:169759` | `7809:169947` |
| Area team list | End ("That’s all the teams in this area.") | `7809:170049` | `7809:170235` |

The end line only appears after at least one Show more, so a handful of rows (no button, no end line) is the existing frame and hundreds of rows are the four states above. Rows already shown stay on screen in the loading and error states.

### Tournaments icon in the Admin Shell

All 14 variants of the Admin Shell set (`6014:12948`) now draw `carbon:decision-tree` in the `Nav — Tournaments` row, in both the active and inactive states, in place of `carbon:trophy`. For example the inactive icon frame is `7772:159733`. The row, the icon frame (24px) and the colour binding are unchanged; only the glyph inside differs.

## 2. The glyph

**Chosen: Carbon `decision-tree`** (`@iconify-json/carbon` 1.2.30), scaled 0.75 into a 24px viewBox so it lines up with the other nav files, filled with `currentColor`. Exported file: `apps/admin/src/assets/icons/nav-tournaments.svg`.

**Why.** It reads as a bracket: two lines feeding one, which is what stages and areas are. Next to the other 11 nav glyphs it is a line drawing with branches, so it is not confused with the solid shapes (Dashboard, Users, Categories, Star) or with the trophy. It stays clear at 24px (the squares and the trunk do not fill in). I compared ten Carbon glyphs against the 12 existing nav icons at 24px and 72px:

- `flow`, `parent-child`, `data-structured`: read as an org chart, which suggests the Users or roles area.
- `network-3`, `schematics`: read as a route or a pipeline.
- `network-2`: three nodes on a line, the closest to the Categories circles.
- `tree-view`, `tree-view-alt`: read as a file list or a folder tree.
- `flag`: reads as "report" or "flagged", which is Moderation.
- `decision-tree`: the only one that reads as rounds leading to a result. It is not in the brief's list of four candidates (flow, network-3, tree-view-alt, flag); it is the closest of the ten I compared.

Check against the existing icons: after the change all 12 `nav-*.svg` files have a distinct md5 (before it, `nav-tournaments.svg` was byte-identical to `nav-contest.svg`). The Figma rows are now: dashboard, document, user-multiple, gavel, username-review, categories, trophy (Contest), star-filled (Talents), chart-column (Competitions), decision-tree (Tournaments), image, activity. No two rows share a glyph.

Two code facts for TRN-2D3, not changed here:

1. `apps/admin/src/layout/adminNav.ts` imports `navCompetitions` from `nav-contest.svg` (a placeholder, with a comment saying the real chart-column glyph is drawn in CSS), so Contest and Competitions share a file in code even though Figma gives them different glyphs.
2. The comment above the Tournaments entry (lines 63 and 64) still says the Tournaments row uses "the same carbon:trophy glyph as Contest". It is out of date after this change.

## 3. Checks

Taken before and after, as in the TRN-2B report (`docs/figma-tournament-shell-report.md`). Another session (CH-F12) added 53 top-level nodes to the same page while this pass ran, so the hashes are taken over the original prefixes.

| Check | Baseline | After |
|---|---|---|
| Top-level count, page `0:1` | 3313 at the start of this pass | 3371: 3313 + the backup set (`7800:187722`, mine) + 57 added by CH-F12 and others |
| Admin hash (djb2-xor over the first 2028 ids, `7230:71662` filtered out) | 1857274486 | 1857274486 |
| Sports Hub hash (FNV-1a, comma separated, first 2057 ids) | `a33a8789` | `a33a8789` |
| FNV-1a over the first 3119 ids | `4935abe4` | `4935abe4` |
| FNV-1a over the first 3311 ids | `92b10762` | `92b10762` |
| Per-100-block descendant counts (instances not entered), 34 blocks over the first 3311 ids | recorded before editing | 33 identical; block 400 is 13189 to 13063 (-126) |

The one difference is expected. Block 400 holds the Admin Shell set: the old `carbon:trophy` glyph was 11 nodes and `carbon:decision-tree` is 2, which is -9 in each of the 14 variants, -126 in total. The backup holds the old glyph (1806 nodes for the set, against 1680 now). The section `7775:161943` now has 7223 nodes (it had 4400); the 26 new frames are all inside it, and the section was resized to hold them (4260 x 53975).

**Standing shell check (all admin frames still show the shell correctly).** Every Admin Shell instance on the page was swept with `skipInvisibleInstanceChildren = false`: 396 instances (50 of them inside hidden or archived frames). In all 396:

- the nav list has 12 rows, in the same order, with Tournaments directly after Competitions;
- the Tournaments icon is `carbon:decision-tree`, one vector, and its fill is bound to the same variable as the neighbouring Competitions icon;
- the icon frame and the row have the same size as the Competitions row;
- the row sits inside the shell frame.

**Scripted audit over the 26 new frames** (1273 text layers, 1506 fill-bearing nodes outside library instances):

- No text under 12px. Nothing outside its frame. No overlapping frames. No duplicate frame names.
- No unbound solid fill or stroke. Every colour is a variable of "Soccernity Theme".
- Contrast: lowest 4.12, the white "!" in the 16px red error icon (a non-text glyph that passes 3:1 and sits beside its error text), the same as TRN-2B. Everything else is 4.5 or better.
- Form controls use `color/border/field`.
- Screenshots were opened inline for the admin frames and the web frames while they were built.

**Backups.** `ARCHIVED — Admin Shell (before TRN-2D2)` (`7800:187722`, the 14-variant component set as it was, at x 20120, y 618000). It is the only existing node that was edited, so it is the only backup. Nothing was deleted. The earlier TRN-2B backup `7772:157871` is untouched.

**Marked complete.** The plugin API here refuses `devStatus` ("set node.devStatus is not yet supported"), so the Ready for dev flag could not be set. The frames follow the convention of the earlier passes: finished frames sit in the section with proper names and no work-in-progress marker, and the 26 ids are listed above.

## 4. What could not be matched, and decisions for you

No tournament editing code exists yet, so nothing was compared pixel by pixel. The visual language is the TRN-2B and TRN-2C frames and the shipped Grassroots page.

1. **Show more now has an API to use, but the web does not call it yet.** When these frames were drawn the public API had no cursor (caps of 100 tournaments and 1000 teams per area). TRN-2D1 (Decision Log #744, merged after this branch was cut) added `limit`, `cursor` and `nextCursor` to both public lists, so the frames can be built as drawn. The web still sends no `limit` or `cursor`; that is part of B-397 (TRN-2D3). The end line ("That’s all the tournaments.") appears when `nextCursor` is null.
2. **Area changes are one call each.** The API renames, reorders, adds and deletes one area at a time (and edits one stage at a time). The frames therefore have inline Save and Cancel and a Save changes button per stage, not one page-wide Save.
3. **"Removed" or "deleted".** The brief's text says "can't be removed"; the API says "deleted". The frame uses the brief's wording. If the API message is shown as it is, one of them has to change.
4. **The area label has no plural.** Copy such as "3 of 200 added" and "nothing here can be changed" avoids it, as #740 requires.
5. **Add and delete after Open.** The brief says add and delete only while Draft or Open, and rename and reorder until running. The frames draw exactly that; Registration closed (between Open and Running) has no frame of its own in the Areas panel, so confirm with TRN-2D3 whether it follows Open.
6. **The 200-area list is a scroll viewport.** Drawn with a scrollbar and 10 sample rows; it is not 200 rows. Whether it scrolls inside the card or the page grows is a code decision.
7. **Organiser column when the person is missing.** Drawn as "No organiser on this team". The API's two fields are nullable but the text is mine, not the founder's.
8. **Ready for dev could not be set** (see Section 3).
9. **Dark mode was not checked.** All fills are bound to variables, so Dark follows by switching the mode, as in TRN-2B.
10. **Contest and Competitions share an icon file in code** (Section 2), and the comment above the Tournaments nav entry is out of date.
11. **The Build Plan docx has no #745 row** (the docx is not edited here), and the Decision Log rows for #739 and #741 got forward pointers in `docs/build-register.md` only.

## 5. Figma gotchas found

- Cloned text keeps `layoutAlign = STRETCH` from its prototype, which pushes captions to the top of a row; set `layoutAlign = 'INHERIT'` and `layoutGrow = 0` on the clone.
- An auto-layout frame resized after creation keeps its old height unless `primaryAxisSizingMode = 'AUTO'` is set after `resize`; an error state's button was clipped until this was done.
- The error-line component has two text layers, a "!" glyph and the message. Write to the layer whose characters are not "!".
- `use_figma` calls that count descendants over several hundred top-level nodes time out; run them 500 at a time and not in parallel.
- `devStatus` cannot be set from the plugin API in this session.

## 6. Numbering

This pass was first written as #744, B-395, B-396 and Section 311 (`origin/main` `e959dcb` had last used #743, B-394 and Section 310). TRN-2D1 merged first with #744, B-395 and Section 311, so after merging `main` this pass is #745, B-396, B-397 and Section 312. If another PR merges first with the same numbers, renumber.
