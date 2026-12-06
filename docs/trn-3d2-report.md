# TRN-3D2: tournament player follow-up frames (Figma and docs only)

Branch `trn-3d2-tournament-player-followups-figma`, from `main` `0342de3d`, then merged with `main` `fc69ce4d` (TRN-3D1). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, section `TOURNAMENT (phase 3)` (`7820:169720`, resized to 68700 high). Decision Log #789, register B-409 (this pass) and B-410 (TRN-3D3, the code), Section 329.

No application code, test, migration, route or copy in the app was changed. Only files under `docs/` changed. The API half of these follow-ups is TRN-3D1 (Decision Log #780 to #788, register B-408, merged while this pass was open; it took the numbers this pass first used, so this pass was renumbered); the code half is TRN-3D3.

## 1. What was drawn

24 frames, 2 note boxes and 25 text labels (51 new top-level children of the section, 1006 nodes in all). Every group has a label above it in the style of the TRN-3B labels. Everything is built from the shipped tokens (the `Soccernity Theme` variables) and shipped components or clones of shipped frames. No colour was added.

| # | Brief item | Where |
|---|---|---|
| 1 | Review page, "Name on the account" row with "Check it matches the document." (staff only) | Review, name on the account and set-aside button; Review, rejecting, reason menu open |
| 2 | Secondary button "Report suspected illegal imagery", the dialog, the confirmed state and the errors | Review, set aside dialog (4 states), Review, set aside, confirmed |
| 3 | Not-vetted state | Age proofs queue, Admin not vetted; Review opened directly, admin not vetted |
| 4 | Suspected-illegal record opened from an age proof | Record, not filed, from a tournament age proof |
| 5 | Guardian Withdraw page, no sign-in | Guardian, Withdraw (5 states, desktop and mobile) |
| - | Narrow layout of the Admin Console | Review, set aside dialog and not-vetted page, 640 wide |

## 2. Node ids

### Admin Console, desktop (11 frames, 1440 wide)

| Node | Frame |
|---|---|
| `7843:176949` | Admin Tournaments / Age proofs: Review, name on the account and set-aside button |
| `7843:178538` | Admin Tournaments / Age proofs: Review, rejecting, reason menu open, name on the account |
| `7843:177535` | Admin Tournaments / Age proofs: Review, set aside dialog, reason required |
| `7843:177609` | Admin Tournaments / Age proofs: Review, set aside dialog, reason entered |
| `7843:177680` | Admin Tournaments / Age proofs: Review, set aside dialog, setting aside |
| `7843:177751` | Admin Tournaments / Age proofs: Review, set aside dialog, error already decided |
| `7843:177831` | Admin Tournaments / Age proofs: Review, set aside dialog, error could not set aside |
| `7843:178735` | Admin Tournaments / Age proofs: Review, set aside, confirmed |
| `7843:178913` | Admin Suspected illegal imagery / Record: Not filed, from a tournament age proof |
| `7843:179173` | Admin Tournaments / Age proofs queue: Admin not vetted |
| `7843:179410` | Admin Tournaments / Age proofs: Review opened directly, admin not vetted |

### Admin Console, narrow layout (3 frames, 640 wide, content only)

| Node | Frame |
|---|---|
| `7843:179603` | Review, narrow layout |
| `7843:179665` | Review, set aside dialog, reason entered, narrow layout |
| `7843:179655` | Review opened directly, admin not vetted, narrow layout |

### Guardian Withdraw, no sign-in (10 frames)

| Desktop (1440 x 900) | Mobile (390) | State |
|---|---|---|
| `7843:180743` | `7843:180797` | Ready, with tournament, team and player |
| `7843:180851` | `7843:180867` | Loading |
| `7843:180883` | `7843:180900` | Already withdrawn |
| `7843:180917` | `7843:180934` | Dead link |
| `7843:180951` | `7843:180968` | Withdrawn, result |

### Notes

`7843:181010` (Set aside from an age proof, name row and not-vetted page) and `7843:181013` (Guardian Withdraw page). The first says in words that the player and the guardian see only a normal rejection; the second says opening the link changes nothing.

## 3. What was reused

- Review `7828:174765`, the reject menu `7828:175362`, the already-decided frame `7828:175581` and the Age proofs queue `7827:173898` (TRN-3B), cloned and edited, not retouched in place.
- The media-review set-aside pattern: frames `7092:67168`, `7094:67304`, `7094:67493`, `7094:67685` (the dialog and its states), the live Restricted card `7372:70305` and the set-aside button `7369:69929`; the suspected-illegal record frame `7077:65267`.
- The TRN-3B guardian Withdraw frames (`7824:174049`, `7824:174069`, `7824:174090`, `7824:174107`, `7824:174125`, `7824:174142`, loading `7824:173911` and `7824:173927`), the approve card `7824:173527`, the note `7824:175094` and the label `7821:170251`.

## 4. Copy

- Admin copy is not marked. Guardian strings carry no pending-legal-review tag; none was added.
- "Illegal" and "imagery" appear only on the staff screens (the button, the dialog, the record and the notes). The guardian page, the player pages and the manager pages do not use either word.
- The feature is general: no "Under-18", Nigeria or Lagos. The sample tournament, team and player are neutral. A username is the only name shown to anyone but the reviewer, and the reviewer sees the name on the account only on Review.
- New lines (not in the shipped code): the one-line effect text in the dialog, the counter, the confirmed sentence, the not-vetted sentence, and the Withdraw page's line saying what withdrawing does and its already-withdrawn sentence. They are drafts for the code to confirm against the API's words.

## 5. Checks

- Backups: none needed; no existing node was edited, moved, renamed or deleted.
- Standing hashes: admin 1857274486, Sports Hub a33a8789, FNV-1a over the first 3119 ids 4935abe4 and over 3311 ids 92b10762, all unchanged. The TRN-3B frames did not move.
- Counts: the section holds 51 more top-level children and 1006 more nodes than before. During the pass another session added the section `TOURNAMENT (phase 4)` (`7843:177126`), which raised the page's top-level count to 3410; the block counts show +1006 from this pass (block 33) and +1796 from the other (block 34). A sweep of every instance on the page was not done (it times out).
- Contrast: lowest 4.35, from the disabled-button labels as shipped; every other text is 4.5 or more.
- Screenshots were checked for the Review, dialog, confirmed, error, record, not-vetted, narrow and Withdraw frames. Names are the frame names above; no duplicate or generically named layer was left.
- Not marked complete: Ready for dev could not be set from here.

## 6. What could not be matched, and flags for TRN-3D3

1. There is no danger-styled or icon button in the media-review pattern. The set-aside button is the shipped Secondary Medium without an icon, as in the media review; the brief's "same label and icon" has no icon to copy.
2. The reason is 1 to 500 characters as briefed; the media-review reason elsewhere is 10 to 500.
3. No narrow Admin Shell exists, so the 640 wide frames are content only.
4. No vetting explainer page exists, so the not-vetted page has no link.
5. A 403 on confirm is covered by the full-page not-vetted message.
6. The six TRN-3B Review frames were not retrofitted with the Name on the account row; only the new frames and the reject-menu clone have it.
7. The set-aside button is hidden while the reject menu is open.
8. The page heading says "Withdraw approval" where the shipped code button says "Withdraw"; the button styling is kept.
9. The shipped "Uploader under 18" row is kept on the record.
10. Light mode only; no full Admin Shell sweep.
11. The withdraw read route of TRN-3D1 (`GET /public/tournament-consent/withdraw`, #786) returns the names but cannot say a link was already withdrawn. The "already withdrawn" frames therefore need a decision in TRN-3D3: draw it only as the result after the button, or add it to the API.
12. TRN-3D1 also says any legal document is accepted as age proof and the web age-proof page still lists "birth certificate, passport or school record"; that wording is TRN-3D3's, and these frames do not draw the upload page.
