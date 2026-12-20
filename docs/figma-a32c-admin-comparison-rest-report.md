# A32-C: Figma admin comparison (rest), three admin lists drawn, five small fixes

Date 2026-12-20. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No code changed in the first round; the follow-up pass changed two admin pages (see the end). Decision Log #955, register Section 496.

**Read this first: what was not reached (updated by the follow-up pass, see "Follow-up pass" at the end).** After the follow-up pass, 25 pairs are measured. Not reached or not measurable: **no frame in Figma** for the Users list, Categories, Create competition, Create tournament, Tournament detail, Entries, Entry players, Fixtures and schedule, Standings, Progression, Age proofs, Match add, edit and results; **frame exists but not measured** for Login and two-factor, Reset password, Admin profile and Media review item (Login and Reset password only have low-confidence map scores). The first round (below) is kept as it was written.

Ledger line (after the follow-up): pairs measured 25; families matched without change 14; frames fixed at most 74; text edits 48; frames drawn 13; frames archived 7; frames with no shot 103 (11 of them 390 px, 6 documentation frames); shots with no frame 603; families not reached 12 with no frame plus 4 with a frame; hash 3527024778 before and after; count 4622 before, 4648 after (archiving renames and hides, it does not delete); opened both 33; measured 25; rule only 2; no screenshot 0; not reached see above.

Ledger line (first round, as first reported): pairs measured 6; families matched without change 0; frames fixed at most 56; text edits 9; frames drawn 13; hash 3527024778 before and after; count 4622 before, 4648 after.

## Dev numbers seen

On `main` at `1bc2b30` (PR 1364 merged): last Decision Log #953, last register Section 494. This pass first took #954 / Section 495; another pull request merged first and took them, so after merging `main` (last Decision Log #954, last register Section 495) this pass is **#955 / Section 496**, no B-number.

## Job 1: five small fixes

1. **Deletion-requested email `7008:57079`.** The sentence in the Figma frame was "Your account is now closed: you have been signed out everywhere and can no longer sign in." The code says "Your account is now closed and you have been signed out everywhere. If you change your mind, sign back in with your password within 30 days and the deletion is cancelled." Both text nodes (`7710:147604` visible, `7008:57081` hidden legacy copy) now read as the code. The other paragraphs already matched.
2. **Off-white fills.** Three visible admin frames still have `#f4f5fb`, all bound to `brand/off-white`, all spec or notes frames: `6650:25260`, `6937:38451`, `7230:71662`. Left alone.
3. **Requested profile frames `8271:261442` (desktop) and `8271:262319` (mobile).** Header avatar now the default avatar (green tint 12% with navy silhouette, clone of `8272:261571`, overlays `8324:263644` and `8324:263650`); Message button shows a navy vector envelope (`8324:263647`, `8324:263653`) instead of the `✉` glyph, which Inter lacks; a third difference not in the brief: the More button's `⋯` glyph rendered pale grey, replaced by three navy dots (`8324:263656`, `8324:263660`). Opened both against `requested-line-1280.png` and `requested-line-390.png`. Frames that share the same source and still have the problem (listed, not edited): `6706:26750`, `6707:26595` (photo avatar), `7015:58577`, `7015:58750` (`⋯`), `7016:59292`, `7016:60071`, `8158:257619`, `8158:258491` (avatar, `✉` and `⋯`).
4. **Clubs table columns.** On the 11 Clubs frames with a table, Name/League/Country cells are 252/237/143 wide, Members fills the rest, Actions 166. Columns start at 58, 322, 571, 726 (sidebar excluded) against 57, 322, 571, 726 in the shot.
5. **Stroke-inside-box census.** Users, Roles, Search, Articles, Media review and Contest: 0 hug-sized frames with strokes excluded from layout in all six families. The excluded-stroke frames found were all fixed-size, so the flag does not change their size. Not a repeating mechanism; no edits.

## Job 2: three lists drawn (13 frames, 13 labels)

All cloned from the Clubs list shell, 1440 x 1184, each with a `Label — <name>` text node 48 px above; appended last in page order (indices 4622 to 4647); no overlap with any top-level node.

| Family | Frames | Ids |
| --- | --- | --- |
| Articles | List, Load more, Empty, Loading, Load error | `8327:263644`, `8328:263776`, `8328:263862`, `8328:263948`, `8328:264034` |
| Competitions | List, Empty, Loading, Load error | `8331:264285`, `8331:264749`, `8331:265102`, `8331:265454` |
| Tournaments | List, Empty, Loading, Load error | `8332:264789`, `8332:265267`, `8332:265620`, `8332:265972` |

Measured against the populated shots (sidebar excluded): Articles title x 41, tab row y 298, Create Article 135 x 40, table y 358, header 40, rows 52, Publish 72 x 32. Competitions: top row y 298, button 171 x 40, filters y 358, table y 446, rows 53. Tournaments: tabs y 298 (42 high), button 169 x 40, table y 508, rows 53. Select chevrons drawn as vectors (the `⌄` glyph does not render).

**The brief's premise was wrong in part.** Competitions and Tournaments list frames already existed inside sections (`7562:112043`, `7562:112315`, `7562:112451`, `7562:112588`; `7781:167286`, `7781:167425`, `7781:167568`, `7781:167807`, `7827:174974`, `7827:175217`, `8016:241831`, `8013:241771`, `8013:241981`). They are older: off-white fill, "Superadmin", a Teams column, no tabs or filter, "Create Competition". They were not touched and not archived. For the founder: archive them, or keep them as history. They were also never covered by A32-B's white fill and "Super admin" sweep, because frames inside sections are not top-level. Only the Articles list was truly missing.

States with no frame (shot exists, nothing drawn): Articles filter-draft, filter-empty, forbidden, load-more-busy, publish-busy, publish-error (6); Competitions moderator, filter-open, empty-filtered, load-more-busy (4); Tournaments editor, moderator, empty-moderator, empty-filtered, filter-running, load-more-busy (6). Total 16.

## Pass A: string and state sweep

**Strings.** 409 visible non-archived admin frames, 26,537 text nodes, 7,854 visible texts of 12 or more characters, **1,360 unique strings**. Each was normalised (lowercase, alphanumeric only) and hashed against 2,375 hashes of 2,689 code strings (`apps/admin/src`, `services/api/src/modules/admin`). 1,327 strings have 10 or more alphanumerics and could be hashed; 641 did not match. I read all 641 and checked every real UI sentence in them against the source with `grep`:

- Sample data (names, emails, dates, ids, counts, club and contest names): not comparable.
- Templates whose code is split or interpolated ("Only 7 of 10 slots are filled…", "Send 3 invitations", "Enter a whole number from 0 to 20…", "Showing the first 20…", "Appeals are reviewed by a **different** admin…" with markup): matched by reading the code, no drift.
- Spec and notes frames (`6650:25260`, `6937:38451`, `7204:71662`, `7205:71662`, `7230:71662`): documentation, not compared. Note: `7204:71662` still says "Search the admin console" and "Search by email or username"; the shell search bar in code (`AdminSearchBar.tsx`) says "Search Soccernity", and the 350 shell instances already do. Documentation frame, left alone (listed here for the founder).
- **Plain wording drift found and fixed (code wins): 2 places, 7 text nodes.**
  - Staff list and role pages note: old "Reassigning a role takes effect the next time that admin signs in. An already-active session keeps its current permissions until it refreshes. Demoting the last active superadmin is rejected, …" → new (from `SettingsRolesPage.tsx`) "A role change applies at the person’s next sign-in. An already-active session keeps its current permissions until it refreshes. Only a super admin can create, change or deactivate an admin or super admin account. Demoting the last active superadmin is rejected, since there would then be no way to promote anyone back." Nodes: `7403:69138` (`6909:34859`), `6909:34991` (hidden), `7403:69242` (`6991:56553`), `7403:70050`, `7403:70171`, `7403:70295`. The text box stays 2 lines (height 40).
  - Edit role success callout `7405:70345`: "Role updated." → "Role updated. It applies at Amara Okafor’s next sign-in." (code: `Role updated. It applies at {admin.fullName}’s next sign-in.`).
- Left and flagged: "Retry" in the Articles load-error frame is the code's link text (rule says "Try again" on load errors; the code uses "Retry"; code wins, founder to decide). The Articles error sentence is the API's words.

**Map (family level only; per-frame map not reached).** 906 admin shots (`*-after-1280.png`; no 390 admin shots) against 409 visible admin frames (the `INDEX.md` "Figma frame" column holds no ids, only "not mapped" or prose, so it cannot give a per-frame map). Figma frames per family (visible, non-archived): Report detail 40, Admin sign-in 31, Contest 28, Media review 23, Clubs 23, Profile 21, Suspected illegal imagery 21, Articles 20, Talents 19, Search 15, Username reviews 15, User detail (minor) 13, plus about 35 smaller families. Shots per family (by file-name prefix): report-detail 50, tournament-detail 43, media-review 34, user-detail 33, suspected-illegal 25, age-proof 25, edit-role 21, tournament-entries 18, username-review 17, talent-week 16, contest-form 15, contact-enquiry 15, article-create 15, and about 100 smaller ones. Matched families (frames exist, counts differ, so some states have no frame): Report detail, Media review, Clubs, Contest, User detail, Username reviews, Search, Audit log. Families with many shots and few frames (so mostly no frame): Tournament detail, entries, age proofs, emergency contact, match and result. Figma only (open: is this a feature?): the 13 older section frames above. Treat all of this as heuristic.

## Pass B: pixel checks

Shots are 1280 wide, frames are 1440; the content block starts at x 301 in both, so vertical positions compare directly and widths only where fixed. Text wrap differs because the content is narrower in the shot, so wrap is not counted as a mismatch.

- **Articles, Competitions, Tournaments lists:** measured, matches (see Job 2).
- **Clubs list (`7955:218821` and 10 siblings): measured, fixed.** Row buttons: shot Edit 50 and Disable 72 wide (8 apart, 32 high), Figma 55 and 77 (padding 14); now padding 12 → 51 and 73. Add club: shot 102 x 40, Figma 101 x 37; now 101 x 40 (7 frames). Pattern across siblings: 188 row buttons, 7 Add club buttons.
- **Select chevron (pattern, 36 frames, 63 vectors, rule only):** the `Chevron (select)` vector was a 16 x 16 "V"; the shot's caret is about 8 x 4. Redrawn 8 x 4, round 1.6 stroke, same position rule as the drawn frames. Seen on the Media review queue first.
- **Media review queue `6851:29675`: measured, matches except the chevron.** Header 40 high, rows 52 high as in the shot. Header y differs (652 in Figma, 671 in the shot) only because the intro sentence wraps to two lines at 1280. Sample data differs (counts 412/9/17/6 against 112/9/14/3, "4 pending" against "5+ pending", first row "Automatic check"/kemi_gk against "User report"/Soccernity member); left.
- **Contest history `6645:22444`: measured, does not match, left open.** Header y 386 and height 40 match. Rows are 91 high in the shot (the Contest name wraps to three lines and the "Contest" header overlaps the "Month" header at 1280) against 52 in Figma, and the sample rows differ. This looks like a narrow-column defect in the page at 1280, not a Figma gap; I did not copy it. Founder to decide whether the page needs a fix before Figma follows.

## Standing checks

| Check | Result |
| --- | --- |
| Standing hash (first 2027 ids without `7230:71662`) | 3527024778 before and after |
| Top-level count | 4622 before, 4648 after (13 frames + 13 labels) |
| Queue `5794:8710` | 1100 x 620 |
| Text under 12 px | 0 on 33 frames (13 drawn, 20 edited; 1,974 text nodes). The remaining chevron-only frames changed a vector, not text, and were not rescanned |
| String check (12+ characters vs code) | Done in Pass A on all 409 frames including the 13 drawn; the edited role notes now equal the code. Not re-run after the edits |
| Overlap | 0 for the 13 frames and 13 labels against all top-level nodes; all at indices 4622 to 4647 |

Figma versions saved: `A32-C job 1`, `A32-C job 2`, `A32-C pass A` (this one also holds the Clubs and chevron edits). Not saved: `A32-C group 1` (its edits are inside `A32-C pass A`), `A32-C group 2`, `A32-C group 3` (not reached).

## Not matched or not checked

- Per-frame map, and content/control comparison pair by pair: not done beyond the pairs above.
- Group 1 families not measured: Moderation appeals, Users, Settings Roles, Search, Activity, Talents weeks. Groups 2 and 3: not reached.
- Contest history rows (see above), the older Competitions and Tournaments frames, the eight frames that still have the `✉`/`⋯`/photo-avatar issues, the "Retry" wording, the spec frame search placeholder.
- Sample data differences were not edited anywhere.
- Hidden legacy text nodes were not swept.

## Follow-up pass (founder request 2026-12-20)

Asked: archive the older Competitions and Tournaments list frames if nothing uses them; fix the "needs your eye" items; do a follow-up pass on the "not reached" part.

### Archive
Seven superseded list frames renamed `ARCHIVED — <name> (superseded by <new name>, <id>)` and hidden (nothing deleted): Competitions `7562:112043`, `7562:112315`, `7562:112451`, `7562:112588` (replaced by `8331:264285`, `8331:264749`, `8331:265454`, `8331:265102`); Tournaments `7781:167286`, `7781:167425`, `7781:167568` (replaced by `8332:264789`, `8332:265267`, `8332:265972`). Checked first: no components inside, no prototype link in the four sections or in the 409 admin frames points at them, only code comments cited them (`TournamentListPage.tsx` header comment now cites the new frames). **Kept**, because nothing replaces them: `7781:167807` (Moderator list), `7827:174974` and `7827:175217` (Tournaments tab row, Moderator and Editor), `8016:241831` (List — Table 1280), `8013:241771` (Cards 390), `8013:241981` (Cards 820).

### "Needs your eye" items
- **Contest history (code fix).** The shot's squeezed Contest column was a real page defect: fixed widths left the Contest column about 25 px at a 1280 window. `contest.css` now uses `minmax` columns for `.ct-history .ct-table__row`. Figma (1440) unchanged. Not run in a browser; the sweep shots were not regenerated.
- **Articles load error (code and Figma).** "Retry" became "Try again" in `ArticlesPage.tsx`, the test `articlesCategories.test.tsx` looks for "Try again", and Figma `8328:264625` says it too. The vitest suite could not run in this container (no node_modules); CI runs it. Other admin pages still say "Retry" (Media library, Audit log, Users, Competition results); not swept, only the flagged page changed.
- **Spec frame `7204:71662`**: three texts now say "Search Soccernity" (the code placeholder).
- **Eight profile frames** (`6706:26750`, `6707:26595`, `7015:58577`, `7015:58750`, `7016:59292`, `7016:60071`, `8158:257619`, `8158:258491`): photo avatar replaced by the default avatar, and the `✉` and `⋯` glyph texts (hidden, not deleted) by the envelope and dots vectors (18 new overlay nodes). Checked by screenshot on `8158:257619`.
- **Roles list wording (found in this pass).** The code's row button is "Deactivate account" (Decision Log #876) and the role pill says "Super admin". Eight frames said "Remove account" (34 texts) and "Superadmin" (1). Fixed; the buttons were too narrow for the longer label, so each was widened to the text and the neighbouring "Send password reset link" button moved right (30 buttons; 4 buttons in `6909:34859` hug already). The Edit role "Remove account" card is correct and was not touched. Limit of Pass A: its hash check cannot catch a string that exists elsewhere in the code but is wrong in this context, so other cases like this one may exist.

### Pass B, follow-up pairs
Method: shot features (title band, header tint band, row dividers, via `feat.py`) against Figma positions at the same content offset (x 301). Tolerance 2 px.

- **Group 1.** Moderation appeals `5794:8635` vs `admin-moderation-open-populated`: title 129, header 40, rows 52/80 match; header y is +20 in the shot from intro wrap: measured, matches. Settings Roles `8057:247936` vs `admin-settings-roles-populated`: "Daily point caps" link and Add Role present; wording fixed (above); shot rows 92 high only because the reset button wraps at 1280. Search `6928:36772` vs `admin-search-results-all-groups`: header 40/39, groups present; row heights not measured one by one. Activity `6939:39109` vs audit log: row minimum 52 as in the CSS and Figma; the shot rows 61/83 against 52/73 come from the two flexible columns wrapping at 1280 (fixed columns take 640 of 937): measured, matches. Talents weeks `7501:101595`: header 40/38, rows 53/52. Users list: **no frame**.
- **Group 2.** Held investigations, Username reviews, Contact enquiries list: header y equal and 40 high: matches. Incorrect-details reports: rows 474/527/580 against 476/528/580, header 382 against 385 (3 px, not explained). Report detail, Appeal review, Enquiry detail: title and first block y match (title only). **Suspected illegal list** `7074:64435`: table header y 530 in Figma against 522 in the shot, 8 px, cause not found (not fixed). **User detail** `6647:25540`: row lines 69 apart in both, but 30 px lower in Figma, cause not found (not fixed). Media review item: not decided.
- **Group 3.** Invitations list: rows 482/539/596/653/710 are identical to the shot. Create contest form: lines 466/570/800/873/1157 identical. Add role and Edit role: card top 338 in Figma, card title at 358 in the shot (card padding 20): matches. Daily point caps loaded `8031:245528`: form 14 px lower in the shot, probably the note wrapping at 1280, not verified. Profile `5403:7327`: not decided.

### Per-frame map
`docs/figma-a32c-admin-frame-shot-map.tsv` (columns frame id, frame name, shot file, status, score). It is a **heuristic** map: `INDEX.md` carries no frame ids. 306 rows `matched` (179 with score at least 0.75 and name-checked, 110 `matched (check)` between 0.5 and 0.75 that are probable not certain, 17 measured by hand), 103 `no shot` (11 are 390 px frames the sweep does not shoot, 6 documentation frames), 603 rows `no frame` (shots with no Figma frame).

### Checks after the follow-up
Hash 3527024778 (first 2027 ids without `7230:71662`), count 4648, queue `5794:8710` 1100 x 620. Text under 12 px on the 18 frames edited this pass: 0 on the Roles, Articles and spec frames; the three desktop profile frames hold 67 small texts each (8 to 10 px, news-card thumbnails inside the page) and two frames hold the 11 px `[COPY PENDING LEGAL REVIEW]` tag; all were there before and were left (the tag by rule). The string check was not re-run on the edited frames beyond the Roles and Articles texts. No new frame was drawn, so no overlap check was needed.

Figma versions saved: `A32-C follow-up 1`, `A32-C follow-up 2` (Roles). `A32-C group 1`, `group 2` and `group 3` were not saved separately: groups 2 and 3 changed nothing in Figma, and the group 1 change (Roles) is in `follow-up 2`.

### Still not matched or not checked
- Suspected illegal list (8 px), User detail (30 px), Daily point caps (14 px), Incorrect-details header (3 px): differences recorded, not fixed.
- Media review item, Admin profile, Login, Reset password: not decided.
- No Figma frame: Users list, Categories, Create competition, Create tournament, Tournament detail, Entries, Entry players, Fixtures and schedule, Standings, Progression, Age proofs, Match add, edit and results. Per the brief these are listed, not drawn.
- Search row heights, and every comparison above, use one populated state per family; other states are in the map only.
