# TRN-4F2: finish tournament, narrow Admin Shell, tablet widths and missing states (Figma and docs only)

Branch `claude/trn-4f2-tournament-layout-n1r5vk` (the brief names `trn-4f2-finish-and-layout-gaps-figma`; the session harness fixes the branch), from `main` `e8e74df`, then merged with `main` `aea633e` (TRN-4E) and `d54e644` (TRN-4F1). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, section `TOURNAMENT (phase 4)` (`7843:177126`, resized from 5940 x 107378 to 7400 x 123518). Decision Log **#810**, register **B-418** (this pass) and **B-419** (TRN-4F3, the code), Section **347**.

No application code, test, migration, route or app copy was changed. Only files under `docs/` changed. The pull request is not merged.

**Numbers.** TRN-4E (pull request #1156) merged while this pass was open and took #808 and Section 345; TRN-4F1 (pull request #1157) merged too and took #809, B-417 and Section 346. This pass takes the next free ones. No renumbering was needed.

**TRN-4F1's report did not exist when the frames were drawn** (the brief said it might not), so the Finish tournament frames follow the founder default. TRN-4F1 has since merged; the frames were checked against `docs/trn-4f1-report.md` and the differences are in section 7.

## 1. What was drawn

86 new top-level children of the section (47 frames, 1 component set and 38 labels; 8,402 nodes with their contents, not counting what sits inside shipped component instances). Everything is built from the shipped tokens (the `Soccernity Theme` variables), the shipped Pill, Button, Admin Shell and public Navbar components, or clones of shipped frames. No colour, variable or style was added. Light mode only.

| # | Brief item | Frames |
|---|---|---|
| 1 | Finish tournament: the button, the panel and its states, the coordinator view | 21a to 21i (desktop) |
| 2 | Narrow Admin Shell, and the retrofit of the earlier frames | component `Admin Shell — Narrow`, 22a to 22o |
| 3 | "Name on the account" row on the six TRN-3B Review frames | edited in place (section 4) |
| 4 | Tablet (820) | 23a to 23d; the public Fixtures and Results frames hold (see 5) |
| 5 | States not drawn in TRN-4C | 21j, 22p, 22q, 24a to 24c |

## 2. Node ids

### 2.1 Finish tournament (desktop, 1440 wide, x = 0)

| Label | Node | Frame |
|---|---|---|
| 21a | `7898:187746` | Tournament, running, Finish tournament button, admin |
| 21b | `7898:188160` | Tournament, running, no Finish tournament button, coordinator |
| 21i | `7898:188420` | Tournament, finished: Finished chip, button gone, writes disabled, admin |
| 21c | `7899:433` | Panel, ready, nothing open |
| 21d | `7899:752` | Panel, open matches, box not ticked |
| 21e | `7899:1080` | Panel, open matches, box ticked |
| 21f | `7899:1409` | Panel, blocked by disputed matches |
| 21g | `7899:1736` | Panel, finishing |
| 21h | `7899:2058` | Panel, error |

Frame names start with `Admin Tournaments / Tournament` or `Admin Tournaments / Finish tournament`. The panel follows the shipped dialog and scrim pattern (`7848:180877`, `7848:180889`) on the tournament page.

### 2.2 Narrow Admin Shell (640 wide, x = 1560, and the component at x = 4420)

| Label | Node | Frame |
|---|---|---|
| component | `7895:187736` | `Admin Shell — Narrow` (four variants: Role = Coordinator or Full, Menu = Closed or Open: `7895:187529`, `7895:187555`, `7895:187582`, `7895:187614`) |
| 22a | `7896:433` | Matches, the window at 640 as the code draws it today |
| 22b | `7897:433` | Coordinator landing |
| 22c | `7897:512` | Matches, populated, menu closed |
| 22d | `7897:645` | Matches, menu open |
| 22e | `7897:786` | Enter a result |
| 22f | `7897:886` | Standings |
| 22g | `7897:1041` | Age proofs, Review |
| 22h | `7897:1120` | Age proofs, Review, menu open |
| 22i | `7899:190945` | Staff, Add role, role picker open, super admin viewing |
| 22j | `7899:191101` | Reopen dialog (super admin) |
| 22k | `7899:191252` | Stage settings, group stage (super admin) |
| 22l | `7899:191511` | Tournament settings (super admin) |
| 22m | `7899:191676` | Tournament, running, Finish tournament button, admin |
| 22n | `7899:191819` | Finish tournament panel, open matches, box ticked |
| 22o | `7899:191970` | Staff, Add role, role picker open, admin viewing |
| 22p | `7899:193146` | Standings, tie unresolved (new) |
| 22q | `7899:193401` | Standings, empty (new) |

### 2.3 Tablet (820 wide, x = 4300)

| Label | Node | Frame |
|---|---|---|
| 23a | `7899:192262` | Matches, populated |
| 23b | `7899:192352` | Enter a result, empty |
| 23c | `7899:192409` | Standings, group |
| 23d | `7899:192635` | Staff, roles list, super admin viewing |

### 2.4 Missing states

| Label | Node | Frame |
|---|---|---|
| 21j | `7899:192857` | Admin Standings, empty: "No table yet" (desktop) |
| 22p, 22q | see 2.2 | Narrow tie unresolved and narrow empty |
| 24a | `7899:193830` (desktop), `7899:193990` (mobile) | Public match page, scheduled, no result |
| 24b | `7899:194064` (desktop), `7899:194224` (mobile) | Public match page, postponed, no result |
| 24c | `7899:194298` (desktop), `7899:194458` (mobile) | Public match page, cancelled, no result |

### 2.5 Notes, backups and the six retrofitted frames

- Notes (x = 5200): `7899:194532` Finish tournament, `7899:194535` Narrow Admin Shell, `7899:194538` Tablet, `7899:194541` Missing states.
- Backups of the six edited frames, taken before the first edit, at x = 5760 in this section: `7894:186669`, `7894:186715`, `7894:186762`, `7894:186822`, `7894:186893`, `7894:186941`.
- The six TRN-3B Review frames, edited in place in the section `TOURNAMENT (phase 3)` (`7820:169720`): `7828:174765`, `7828:174959`, `7828:175154` (now 1267 high), `7828:175362` (now 1468 high), `7828:175581`, `7828:175777`.

## 3. What the code does at a narrow width (checked first)

The brief said the code collapses the navigation at a narrow width. It does not. In `apps/admin/src/layout` (`AdminShell.tsx`, `AdminShell.css`, `adminNav.ts`):

- The sidebar is a fixed 260px column and the shell has no media query. At 640 wide the content gets about 380px.
- Tables scroll sideways inside their wrapper. The only things that stack are `.tn-two` and `.tn-stage-card__fields` (700px and below) and `.tn-review` (960px and below), all in the tournament screens.

Frame **22a** draws that as it is. Frames 22b onward are a **proposal**: below 1024 the sidebar is replaced by a Menu button in the top bar, the menu opens as a panel under the bar (22d, 22h), and the signed-in name and role sit under the bar. The search box is left out of the narrow frames (a stated difference from the desktop shell). The 1024 breakpoint is a suggestion. This is a Decision Log candidate (#810 line 4) and a code gap for TRN-4F3.

## 4. The Name on the account row

The six TRN-3B Review frames got the same row and hint as the TRN-3D2 frames (`7843:176949`): the label "Name on the account" and the line "Check it matches the document.", between the existing rows, staff view only. Each frame was backed up first (2.5), edited in place and kept at its position; the other four fit in the space they had (1184 high before and after), and the two with the reason box (`7828:175154` and `7828:175362`) grew by 70 (1197 to 1267, 1398 to 1468). Nothing near them in that section overlaps.

## 5. Tablet: where the layout changes

The shell is the collapsed one at 820, so content is 780 wide.

- **Matches (23a):** the card list from the narrow layout holds and fills the width. A table would need about 1,000px.
- **Enter a result (23b):** the two team names sit on one line in the match header (the form's `.tn-two` already stays side by side above 700).
- **Standings (23c):** GF and GA show; Form stays hidden until the full shell and the note says so.
- **Staff (23d):** the table keeps all five columns, with the widths tightened (Name 120, Role 162, Status 92, Two-factor 88) so "Tournament coordinator" and "Remove account" do not clip.
- **Public Fixtures and Results:** the desktop frames hold. Their content column is under 700 wide, so it fits at 820 as drawn; only the site navbar changes at that width, and the navbar is not part of this pass. No frame was drawn.

## 6. Missing states

- **Empty Standings (21j, 22q):** the shipped words from `StandingsPage.tsx`: "No table yet" and "A table appears once fixtures exist for this stage."
- **Narrow tie unresolved (22p):** Group C with the two teams level, the callout, "Tie unresolved" and Set order; GF, GA and Form are hidden as in 22f.
- **Public match pages with no result (24a to 24c):** follow `TournamentMatchPage.tsx`: "v" instead of a score, no scorers and no team sheets, the chip from the Fixtures list (Scheduled grey, Postponed and Cancelled outline). The date line is kept, as the code draws it when a kick-off time is held. No new copy.

## 7. What could not be matched, and flags for TRN-4F3

1. **The narrow shell is a proposal, not the code** (section 3). If the founder wants the shell to stay as shipped, 22b onward are void and only 22a describes the product.
2. **API differences, against TRN-4F1's report (the API wins):**
   - The panel lists three effects (results locked, stages marked finished, emergency contacts and guardian phones deleted). The API also clears the consent and withdraw links and the age-proof key, and deletes the proof files (marked DEFAULT in #809). The panel needs a line for them if the founder keeps it.
   - The check route returns `openMatches` and `needsAcknowledgement` and names the disputed count; the frames take the counts from it as drawn. The refusal words (`tournament_open_matches`, `tournament_disputed_matches`, `tournament_changed`) are the API's, not the frames'; the error frame (21h) says nothing was changed, as the API does.
   - **The reopen after a finish.** The finished page (21i) says results can no longer be entered or changed. TRN-4F1 leaves the match reopen allowed to an admin and a super admin and asks the founder (options a, b, c) what else should be. 21i does not draw a reopen; it follows whatever the founder picks.
3. **The Waves table** in the register's Section 1 still reads 388 and was not touched (it has not been updated by the last passes either).
4. **Ready for dev** could not be set from here, so no frame carries the mark. Every new frame is checked and finished; none is a draft.
5. **Not drawn:** Dark mode (a single coordinated pass after launch, founder decision 2026-11-22; since replaced: before launch, Decision Log #998, web app built in #1048), the public Tables and Bracket tabs at tablet width, and the search box at narrow width.

## 8. Checks

- **Top-level hashes** (FNV-1a over the ids joined with no separator, the function the earlier reports use): the first 3119 ids `b55df59a`, the first 3311 `70b6adec`, the first 3412 `3b4ef625`, all unchanged; the section's first 247 children `43ed7506`, unchanged. All of the 86 new nodes sit inside the section. The page's top-level count moved from 3435 to 3436 during the pass: the one extra node is `7899:193641`, "Settings — Two-Factor Auth — Get new backup codes", added by another session at the end of the list; with it left out the hash over all ids is `c3d09681`, the baseline.
- **Overlaps:** a pairwise scan of all 383 children of the section found none after two fixes (the Stage settings and Tournament settings narrow frames were moved apart, and the component set moved from x = 4300 to 4420 to clear an older label).
- **Contrast** over 2,282 texts in the new and edited frames: the lowest is 4.12, the "!" glyph in the alert marker on the TRN-3B Review frames (the same value in the original and in its backup, so not new); every other text is 4.5 or more. Disabled-button labels are the shipped look.
- **Overflow:** nothing sticks out of its frame in the new frames except the shipped mobile Navbar instance (428 wide in a 390 frame) on the three mobile public match pages, as in the shipped mobile match frame it was cloned from.
- **Names:** every frame, label and note I created has a plain name; no two section children share a name. Generic layer names (`Vector`, `Frame 5880`) inside cloned shipped content, such as the Navbar, were inherited, not added.
- **Existing frames did not move,** except the six retrofitted ones (two of them 70 taller) and the section (bigger). The two Review frames that grew leave their neighbours clear.
- **Screenshots** were looked at for each group: the finish frames (desktop and narrow), the shell with its menu open, the retrofits, the tablet frames, the empty and tie states and the public match pages.
