# TRN-3D3: tournament player follow-ups in the web app and the Admin Console (code)

Branch `trn-3d3-tournament-player-followups-web-admin`, from `main` `ddf628a`, **after TRN-3D1 (the API) and TRN-3D2 (the Figma frames) were merged**. `main` had not moved when the branch was finished. Decision Log #791 to #794, register B-410 (built; the register size does not change because B-410 was already counted), Section 331. Agent: `figma-to-code`.

No backend change: nothing under `services/api` was edited. The frames were read from Figma page `0:1`, section `TOURNAMENT (phase 3)`, and each page follows the shipped API where the two differ (section 3).

## 1. Files changed and the frame each came from

| Area | Files | Frame |
|---|---|---|
| Admin API | `apps/admin/src/api/tournaments.ts` (`accountName`, `setAsideAgeProof`, constants), `suspectedIllegal.ts` (reason bounds as arguments, optional tournament and team names), `adminActionLog.ts` (labels for `tournament`, `tournament_player`) | n/a |
| Admin Review | `AgeProofReviewPage.tsx`, `tournamentShared.tsx` (`NotVettedNotice`), `tournaments.css` | Review with the Name on the account row and set-aside button, the dialog (empty, reason entered, setting aside, 409, generic error), the confirmed state, the not-vetted Review |
| Admin queue | `AgeProofsQueuePage.tsx` | the Age proofs queue, not vetted |
| Shared dialog | `media-review/SetAsideDialog.tsx`, `suspectedIllegal.css` | the media-review set-aside dialog (reused, see section 4) |
| Admin record | `suspected-illegal/suspectedIllegalShared.tsx`, `SuspectedIllegalDetailPage.tsx` | the suspected-illegal record opened from an age proof (`7843:178913`) |
| Web API | `apps/web/src/api/tournamentPlayers.ts` (`getGuardianWithdraw`, optional `cache`) | n/a |
| Web Withdraw | `GuardianTournamentWithdrawPage.tsx`, `tournaments.css` | Guardian Withdraw: ready (`7843:180743` desktop, `7843:180797` mobile), loading, already withdrawn, dead link, result |
| Web hint | `AgeProofPage.tsx` | n/a (founder decision of 2026-12-06) |
| Specs | `AgeProofSetAside.test.tsx` (new, 29), `ClearanceAdmin.test.tsx`, `actionLogKinds.test.ts`, `auditLog.test.tsx`, web `TournamentPlayers.test.tsx`, `api/tournamentPlayers.test.ts` | n/a |
| Records | `docs/build-register.md`, `docs/project-status-log.md`, the two folder READMEs, this report | n/a |

## 2. What was built

- **Name on the account.** A row on Review from `accountName`, with the hint "Check it matches the document." It is on the detail only; the queue list does not read it. It is not logged and not put in a URL, a title, an error message or any storage.
- **Set aside.** A secondary button, a confirmation dialog with the three effect lines, a required reason of 1 to 500 characters with a counter, a success banner and a link to the record. On success the object URL of the document is revoked and the file area shows a cleared state, the decision buttons go. A 409 and a 403 end the dialog (Confirm stays off); any other failure keeps the reason so the reviewer can retry.
- **Not vetted.** The list, detail and file routes are read for the coded 403 `child_safety_vetting_required` (`isChildSafetyVettingRequiredError`). The queue and Review show the full-page message, with no rows, filters or retry loop and no guess from the role. A 403 without the code is an ordinary error.
- **Record variant.** Kind `tournament_age_proof` has its own label, no review-item link, and the Tournament and Team rows only when the response has them. Unknown kinds render as before.
- **Action log.** The `tournament` and `tournament_player` targets have labels. Age-proof actions are child-safety rows only a vetted admin sees; nothing in the page assumes a row is listed (the specs cover a log with and without them).
- **Withdraw page.** Reads the link on open (`GET /public/tournament-consent/withdraw?token=`, `cache: "no-store"`, no Authorization header) and names the tournament, the team and the child's public username. Only the "Withdraw approval" button POSTs. States: loading, ready, done, already withdrawn, dead link and a retryable load error. The token is read with `useSearchParams`, as the consent page does, and kept out of storage, analytics, the title and the page text.
- **Hint.** The player's upload page now says: "A photo or PDF of any legal document that shows your name and date of birth, for example a passport, a birth certificate or a school ID." There is no document-type picker and no legal-review tag.

## 3. Where the API differs from a frame (the API won)

1. **Record detail has no tournament or team name.** `GET /admin/suspected-illegal/:id` does not return them, so the two rows draw only when a response carries them. **A backend follow-up is needed** to add them; no backend was changed here.
2. **"Already withdrawn" is reached only after a press.** The read route cannot report it (the POST clears the withdraw hash, so a used link is dead). On open a 404 shows "This link can't be used"; the already-withdrawn frame shows only when a press is answered 404 after a good read. Decision #793.
3. **Button label.** The frame says "Withdraw approval"; the old code said "Withdraw". The frame is followed.
4. **Player name.** Drawn as the API writes it (`@kai_9`); the frame shows `kai_9`.
5. **Reason length.** 1 to 500 characters here; the media-review dialog keeps 10 to 500.
6. **Unframed 404 line.** A 404 on set-aside (the proof is gone) has no frame; it shows a plain sentence in the dialog.
7. **No guardian upload page.** A guardian only reads and answers the consent link, so there is no guardian-facing equivalent of the hint to change.
8. **No Team filter** on the queue and the other TRN-3C differences recorded in #770 stand.

## 4. The shared dialog

`SetAsideDialog` is shared, not copied. It gained optional props (`title`, `effects`, `reasonMin`, `reasonMax`, `help`, `showCounter`, `refusalFor`); every default is the old behaviour, so the media-review page is unchanged. `validateSetAsideReason` takes the bounds as arguments with the old values as defaults. The media-review specs run unchanged and pass.

## 5. The word "Decline"

The consent email and the consent page agree on "Decline". The web has no constant for it: it is a literal in `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` (the button, line 122), and the API spec `tournament-consent-wording.spec.ts` reads that file to check it. No `[COPY PENDING LEGAL REVIEW]` tag was added, and `pendingCopyManifest.test.ts` passes.

## 6. Checks run

- `apps/admin`: `tsc --noEmit` clean; eslint clean on `src/pages/tournaments`, `media-review`, `suspected-illegal`, `src/api`; vitest on `src/pages/tournaments`, `media-review`, `suspected-illegal`, `activity` and `src/api`: 21 files, 342 tests passed.
- `apps/web`: `tsc --noEmit` clean; eslint clean on `src/pages/grassroots/tournaments`, `src/api/tournamentPlayers.ts` and its test; vitest on `src/pages/grassroots/tournaments`, `src/api/tournamentPlayers.test.ts` and `src/pendingCopyManifest.test.ts`: 6 files, 106 tests passed.

## 7. Not run

The whole admin and web suites, the API suite and any e2e; a real browser, a mobile device and a live API (so the layouts at mobile width, the 44px targets, the 12px text floor and reduced motion are held by the CSS and by code review, not by a rendered check); the Figma "Ready for dev" status (it cannot be set through the API); the Build Plan docx (no Decision Log row was added for #789 to #794; it also lacks #758 to #765, #772 to #779 and #789, #790, as TRN-3D1 and TRN-3D2 reported).

## 8. Defaults for the founder to veto

#791 (the shared dialog and the 1 to 500 reason), #793 ("already withdrawn" only after a press; the dead-link sentence on open). #792 and #794 follow the brief.
