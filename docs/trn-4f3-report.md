# TRN-4F3: Finish tournament, narrow layouts and missing states (code)

Branch `claude/gifted-feynman-o2ee8z` (the brief names `trn-4f3-finish-and-layout-gaps-code`; the session harness fixes the branch, as for TRN-4F1 and TRN-4F2). **Branched from `main` `43a53fe` after TRN-4F1 (#1157), TRN-4F2 (#1158) and TRN-4E (#1156) had all merged**; While the pull request was open, `main` moved to `6129c4a` (A9-A, A9-B and A9-C took Decision Log #811, #812 and #813 and Sections 348, 349 and 350). Main was merged in and this pass renumbered to the next free ones: **#814** and Section **351** (was #811 and Section 348). No B-ID moved. Decision Log **#814**, register **B-419** built, Section **351**.

Code and specs in `apps/admin` and `apps/web` only. **No backend change, no migration, no new route.** The pull request is not merged.

## 1. Files changed

### Admin Console (`apps/admin/src`)

| File | Change |
|---|---|
| `auth/adminRoles.ts` | `FINISH_TOURNAMENT_GATE` (admin, superadmin) and `can.finishTournament`. The one role helper; no new role string comparison anywhere else. |
| `auth/adminRoles.test.ts`, `auth/adminRolesParity.test.ts` | The new line is pinned, and a parity spec reads the API controller's `FINISHERS` list and both `@AdminRoles(...FINISHERS)` routes so the two cannot drift apart. |
| `api/tournamentMatches.ts` | `FinishCheck` types, `getFinishCheck` (GET `finish-check`) and `finishTournament` (POST `finish`). |
| `pages/tournaments/matches/FinishTournament.tsx` (new) | The button, the check panel and the confirmation. |
| `pages/tournaments/matches/FinishTournament.test.tsx` (new) | 31 specs (section 4). |
| `pages/tournaments/matches/matchShared.tsx` | `isTournamentFinished`, `FinishedNotice`, `WritesClosed`, `WriteLink`. |
| `MatchesPage.tsx`, `MatchFormPage.tsx`, `GenerateFixturesPage.tsx`, `SchedulePage.tsx`, `ProgressionPage.tsx`, `MatchPage.tsx`, `StandingsPage.tsx` | Writes disabled after the finish; Standings tie header, "=" marks and narrow columns; Matches reads the `?status=` filter. |
| `pages/tournaments/matches/matches.css` | Finish classes, the tablet and narrow layouts of Matches and Standings. |
| `pages/tournaments/tournamentShared.tsx` | The Finished chip is the strong (navy) pill. |
| `layout/useNarrowShell.ts` (new), `layout/AdminShell.tsx`, `layout/AdminShell.css`, `layout/narrowShell.test.tsx` (new) | The narrow Admin Shell. |
| `pages/tournaments/README.md` | TRN-4F3 section. |

### Web app (`apps/web/src`)

`pages/grassroots/tournaments/PublicMatchPages.test.tsx` only: specs for the scheduled, postponed and cancelled no-result public match page. **No web source change was needed**: `TournamentMatchPage.tsx` already draws these three states as frames 24a to 24c show. README note in `pages/grassroots/tournaments/README.md`.

### Records

`docs/build-register.md` (B-419 built, #810 forward pointer, #814, Section 351), `docs/project-status-log.md` (bullet), this report.

## 2. Which frame each page came from

| Page or behaviour | Frames |
|---|---|
| Finish button, panel, confirmation, disputed block, error, finishing | 21a to 21h (desktop), 22m and 22n (narrow) |
| Finished tournament: chip, button gone, writes disabled | 21i |
| Coordinator sees no Finish button | 21b |
| Narrow Admin Shell (Menu button, panel under the bar, identity line) | component `Admin Shell — Narrow`, 22b to 22d, 22g, 22h |
| Matches as cards (narrow and tablet) | 22c, 23a |
| Standings: narrow columns, tie header, "=" marks | 22f, 22p, 23c |
| Standings, empty | 21j, 22q (already in code; now pinned by specs) |
| Public match page, scheduled, postponed, cancelled, no result | 24a to 24c (already in code; now pinned by specs) |

## 3. Where the API differs from the frames (the API wins)

Read against `docs/trn-4f1-report.md`.

1. **Effects list.** The frames list three effects. The API also deletes the consent and withdraw links and the age-proof files (consent records stay). The panel has a fourth line for that.
2. **Refusal wording.** The frames' generic error text is replaced by the API's own sentence for `tournament_not_running`, `tournament_disputed_matches`, `tournament_open_matches` and `tournament_changed`. The panel re-runs the check after a refusal, so the counts shown are current, and clears the tick.
3. **Check route.** `openMatches`, `needsAcknowledgement` and `blockers` drive the panel (the tick appears only when `needsAcknowledgement`; a dispute blocks whatever is ticked). The frames took the counts alone.
4. **Match reopen after a finish.** The API keeps it open to an admin and a super admin. The code leaves it enabled; whether it should be is the founder's open question in #809 and is **not** settled here.
5. **Generate fixtures in frame 21i** is drawn enabled; the API refuses it after a finish, so the code disables it like every other write.

## 4. Tests

- Finish shown to admin and super admin only; not to editor, moderator or coordinator; only while running (not open, closed, finished, cancelled).
- Opening the panel never finishes; only the button inside calls `finish`.
- Blocked by disputes (button disabled even with the box, link lands on the Disputed filter); the acknowledgement box is needed for open matches and not shown otherwise; the finish body carries `acknowledgeOpenMatches` only when it was needed and ticked.
- API refusals shown as they come, check re-read, 403 shown, check failure retry.
- Writes disabled after the finish on Matches, Add a match, Generate fixtures, Schedule, Progression, Standings and one match; reopen kept for admin and super admin; a coordinator gets no write controls anyway.
- New states: empty Standings, narrow tie-unresolved (header chip, team count, "=" marks, hidden-column classes and notes), public match page for scheduled, postponed and cancelled with no result.
- Narrow shell: wide vs narrow, Menu open, close, Escape, navigation, per-role rows, coordinator sees Tournaments only, Log Out, resize.
- No browser storage is written by the Finish panel (spec).

## 5. What could not be matched

1. **Set order** stays on the tied rows; the frames put it in the group header. The tie callout keeps the shipped TRN-4D sentence, not the frame's wording.
2. **Matches desktop table** differs from the frame 21a table; desktop was out of scope and was not touched.
3. **Narrow Matches** frame has a "Filters" button and a "Page N of M" pager; the code keeps its wrapped filters and "Load more". The score is not placed between the teams in the card.
4. **Page header** of the narrow frames has no "Tournaments" title or back link; the code keeps its header.
5. **Finish button is on the Matches tab only**, not on Details (#814 line 4).
6. **Standings** hides Set order and the Progression link after a finish instead of drawing them disabled.
7. **Tablet frames 23b (Enter a result) and 23d (Staff roles list)** were not checked against the code or changed.
8. The **search box** is left out at narrow width, as in the frames.
9. **The narrow shell is an unconfirmed founder proposal** (the brief said the pages were already responsive; TRN-4F2 found a fixed 260px sidebar and no media query). It is built and recorded as a DEFAULT with veto instructions (#814 line 3). If the founder vetoes it, remove `useNarrowShell` and the narrow branch of `AdminShell.tsx`; nothing else depends on it.
10. **The Build Plan docx** has no #810 or #814 row; it was not edited (open debt, carried from TRN-4F2).
11. **"Ready for dev" marks** do not exist on the frames (TRN-4F2 could not set them). I took TRN-4F2's statement that every new frame is checked and finished as the "complete" mark.

## 6. What was run, and what was not

Run:

- Admin vitest: `src/auth`, `src/layout`, `src/pages/tournaments`, `src/api/actionLogKinds` (33 files, 516 tests) and the two repo-wide scan specs (5 tests).
- Web vitest: `src/pages/grassroots/tournaments` (7 files, 149 tests).
- `tsc --noEmit` for `apps/admin` and `apps/web`: clean. eslint on the changed admin folders: clean.
- A headless Playwright pass against mocked API responses at 640, 820 and 1440 wide, to look at the narrow shell, Matches cards, Standings and the Finish panel (screenshots kept outside the repo; one Standings "Set order" spacing bug found this way and fixed).

Not run: the whole suite, e2e, a signed-in browser against the real API, dark mode (light mode only by the brief).

## 7. Open items

- Founder: veto or keep the narrow shell and the Finish-on-Matches-only placement (#814 lines 3 and 4).
- Founder: what the match reopen should do after a finish (#809, carried).
- The Build Plan docx rows for #810 and #814.
