# TRN-4E: public stage ids and the Build Plan docx catch-up (API and docs)

Decision Log **#808**, no B-ID added (it closes an open item of B-412), register Section **345**. Branch
`trn-4e-public-stage-ids-docx-catchup`, from `main` `e8e74df` (TRN-4D merged; `main` had not moved at the start). No schema change,
no migration, no safeguarding field touched.

## Read these first

1. **Job 1 is ids only (DEFAULT, the founder may veto).** `GET /public/tournaments/:id` now returns `stages: [{ id, name, status }]`.
   Scope, format and every stage setting stay out. I checked what the web reads: `stagesWithId` in `TournamentTabs.tsx` needs only
   the id, and `TournamentStagePage` lets the server decide what is allowed (a knockout stage has no table, a per-area stage needs an
   area) and shows the server's own refusal, so it never reads scope or format.
2. **The public list is unchanged.** It returns stages too, but nothing in the web reads a stage id from a list, so by the brief it
   got none. `shape()` (shared by the list and the detail) is untouched; the detail overrides `stages` and its select asks for the id.
   A spec reads the two `select` objects, because the in-memory test database ignores a nested `select` and could not show the
   difference by itself.
3. **The web needed no change of logic.** The Tables and Bracket tabs appear as soon as one stage has an id (`TournamentTabs`
   spec "adds Tables and Bracket when a stage carries an id" already covered it). I corrected the comments and the README note that still
   called the gap open (comment and Markdown lines only, four files). `api/tournaments.ts` keeps `id?` optional on purpose, because the
   list does not carry it.
4. **Job 2 added 34 rows, plus #808.** Lists below. Four of them (#776, #800, #801, #802) have no row in the register's Section 7 table,
   so their wording is the register Section bullet or the status log bullet, copied as written.
5. **More numbers are missing below #744 and I left them alone** (the brief says from #744). 110 numbers below #744 are absent from
   the docx; the full list is at the end.
6. **Not merged.** The pull request is open for review only.

## Job 1: what changed

| File | Change |
| --- | --- |
| `services/api/src/modules/tournaments/public-tournaments.service.ts` | `detail()` selects `{ id, name, status }` for each stage and returns them in the admin's order; a comment records the rule. |
| `.../public-tournaments.service.spec.ts` | The existing deny-list spec also rejects `note`, `creator` and `organiser`. |
| `.../public-tournament-stage-ids.spec.ts` (new) | Five specs: ids are present, are the stage ids and keep the admin's order; keys are exactly `id, name, status` on the detail and `name, status` on the list, and the answers hold no admin id, creator, organiser, note, scope, format, seed or stage setting (a stage with points, tie-breaks and a seed set is used); the two `select`s; a draft or cancelled tournament still answers 404 and the list is empty; the standings route and the bracket route accept an id taken from the detail response. |
| `apps/web/src/api/tournaments.ts`, `.../TournamentTabs.tsx`, `.../TournamentStagePage.tsx`, `.../README.md` | Comments and the README note only. |

I checked that the new spec fails against the old service (it does not compile there, because `id` is not on the stage type).

## Job 2: what changed

`docs/Soccernity_MVP_Build_Plan_v1.7.docx`, Section 9 table, edited in `word/document.xml`: each row copies the structure of the existing
rows (four cells, the same widths) and is inserted after its predecessor. No existing row was reworded or moved.

- **Compared:** the Decision Log numbers in `docs/build-register.md` (Section 7 table, Section bullets) and `docs/project-status-log.md`
  against the docx table, from #744 to the latest (#807, then #808 from this pass).
- **Missing and added (34):** #744, #745, #758, #759, #760, #761, #762, #763, #764, #765, #772, #773, #774, #775, #776, #777, #778,
  #779, #789, #790, #791, #792, #793, #794, #795, #796, #797, #799, #800, #801, #802, #804, #806, #807. Also added: **#808** (this pass).
- **Wording:** the decision cell is the register row's text with the leading "Yes (date);" removed and, where the row began "stated
  in the task brief of TRN-xx:", turned into "TRN-xx:" (the way the TRN-3D1 rows read); nothing else changed. "Raised in" is the
  branch and the date from the register Section. "Status" names the register row and Section; I did not say whether a pull request is
  merged, because the records do not say for most of these. I did not give an agent name for the added rows (the records do not
  record it); #808 names `backend-api`, which is mine.
- **No Section 7 table row, wording from the Section bullet or the status log:** #776 (Section 324 and the status log), #800
  (Section 337 and the status log), #801 (Section 338 and the status log), #802 (Section 339 and the status log). The older register
  rows #744 and #745 carry their own "2026-12-06 pointer (append only)" text inline, copied as it stands.
- **Numbers I could not find wording for:** none from #744 to #807.
- **#807** carries a status note that #808 closes its open item (the forward-pointer rule in `CLAUDE.md`); the matching pointers were
  appended to the register (#807 row, Section 344).

Checked with python-docx after the edit: 698 numbered rows, no duplicate number, ascending order, every row of the old file present
unchanged and in the same order, the other nine tables and all paragraphs identical, and no gap from #744 to #808. LibreOffice
(`soffice --headless --convert-to pdf`) converted the file to a PDF of 996 pages (the old file: 979).

### Still missing below #744 (outside the brief, not added)

110 numbers: #293-#294, #608-#619, #621-#622, #624-#625, #627-#630, #633-#634, #638, #647, #649-#660, #663, #665-#673, #675-#676,
#678, #680-#730, #736-#743. Of these the register's Section 7 table has a row for #647, #649, #651, #654, #682, #686, #690, #703, #711,
#716-#722, #726, #730 and #737-#743. The register heading says Section 7 covers #737-#745, so #737-#743 are the nearest follow-up.

## Checks run

- `npx tsc --noEmit -p services/api`: clean. `npx tsc --noEmit -p apps/web`: clean.
- API specs (Jest): `public-tournament-stage-ids`, `public-tournaments.service`, `public-tournaments.controller.http` and
  `public-tournament-standings.service`: 4 files, 63 tests, all passing.
- Web specs (Vitest): `src/pages/grassroots/tournaments` and `src/api/tournamentMatches.test.ts`: 8 files, 149 tests, all passing.
- Docx: python-docx re-open and the checks above; LibreOffice PDF conversion.

## Not run

The whole API and web suites, any end-to-end test, the admin app specs, ESLint, the pending-copy check, a browser look at the web
Tables and Bracket tabs (they were read from code and specs only), and any check of the docx in Word itself.
`npm ci --ignore-scripts` and `prisma generate` were run in this container to be able to run the specs; no lockfile changed.
