# TRN-4M: staging re-check after the TRN-4J and TRN-4L fixes

Run 10 December 2026 by qa-reviewer on `staging.soccernity.com` and `admin.staging.soccernity.com`, in Chrome. No application code was changed. Production was never opened.

## Can a reviewer see the proof before approving?

- **Image proof: yes.** The image displayed, and Approve was disabled until it had loaded.
- **PDF proof: not checked on staging.** No PDF could be uploaded: the staging email sending limit has been reached, so the player could not sign in.
- **Found in a local check: Approve is enabled on a PDF the reviewer cannot see.** See finding 1.

## Results

Screenshots are outside the repository, in `D:\Projects\soccernity-trn4m-screenshots`. "None" means the check was read from the page and no screenshot was saved.

| Step | What | Result | Screenshot | Note |
|---|---|---|---|---|
| 0 | Content-Security-Policy on the Admin site | **PASS** | none | The live header has `blob:` in `img-src` and `frame-src blob:`. |
| 1.0 | Upload a PDF (and a corrupt `.jpg`) as Minor A | **NOT POSSIBLE** | none | No sign-in: email sending limit reached. Both demo files are made and ready. |
| 1.1 | Open Minor D's image proof | **PASS** | `p1-s1-image-proof.jpg` | Visible. Approve went from disabled to enabled just after the image finished loading (watched in the page; too fast to see by eye). |
| 1.2 | Open the PDF proof | **NOT POSSIBLE** | none | No PDF to open. |
| 1.3 | Approve Minor D | **PASS** | `p1-s3-approved-queue-empty.jpg` | Neither approve nor reject sends email (read from the code). The queue went to 0 waiting. |
| 1.4 | Reject Minor A's PDF | **NOT POSSIBLE** | none | No PDF. |
| 1.5 | Corrupt file message | **NOT POSSIBLE** | none | Not uploaded. |
| 1.6 | Back from a proof page | **PASS** | `p1-s6-after-back.jpg` | Done on the image proof: no document or frame left in the page. |
| 2.1 | Tournaments list on a phone | **PASS** | `p2-s1-list-513.jpg`, `p2-s1-list-390.jpg`, `p2-s1-cards-390.jpg`, `p2-s1-list-820.jpg` | Cards with the name visible; View is 44 by 44 and opens the tournament. |
| 2.2 | Entries on a phone | **PASS**; coordinator not checked | `p2-s2-entries-390.jpg`, `p2-s2-entries-820.jpg` | Team name and Players button on every card. The coordinator's status label was not seen. |
| 2.3 | Teams by area on a phone | **PASS** | `p2-s3-areas-draft-390.jpg`, `p2-s3-areas-draft-820.jpg`, `p2-s3-areas-running-390.jpg`, `p2-s3-areas-running-820.jpg` | View entries, both arrows, Rename and delete all present and 44 px high (on the draft; a running tournament offers only View entries). |
| 2.4 | No sideways page scroll | **PASS** | none | Page width never exceeded the window at 513, 390 or 820. |
| 2.5 | Finish dialog | **PASS** at 513; 390 not seen | `p2-s5-finish-dialog-513.jpg` | Fits, with both buttons. Not confirmed; Beta was not finished. |
| 3.1 | Add players on running Beta, as manager | **NOT POSSIBLE** | none | Manager sign-in needs a reset email; not sent. |
| 3.2a | Finished Alpha: public Fixtures and match page | **PASS** | `p3-s2-alpha-fixtures.jpg`, `p3-s2-alpha-match.jpg` | Both say "Not played". |
| 3.2b | A player's own Fixtures tab in Alpha | **NOT POSSIBLE** | none | Needs an Alpha player's sign-in. |
| 3.2c | Beta's played match still shows its result | **PASS** | `p3-s2-beta-results.jpg` | 2 to 1, "Result in". |
| 3.3 | "Started" date on running tournaments | **PASS** | `p3-s3-gamma-started.jpg` | Beta says "Started 8 December 2026" and was started that day. Gamma, planned for 9 December and started on 8, correctly says 8. |
| 3.4 | Create with yesterday's date | **PASS** | `p3-s4-yesterday-refused.jpg` | The sentence shows by the date field, with focus on it. Nothing saved. |
| 3.5 | "Choose an area" on Enter team | **NOT POSSIBLE** | none | Needs a manager sign-in and a tournament open for entries. |
| 3.6 | Match History wording | **PASS** | `p3-s6-match-history.jpg` | "Added", "Published", "Result entered", "Confirmed". |
| 3.7a | Link-invalid page | **PASS** | `p3-s7-invalid-link.jpg` | No promise of confirmation by support; sends the person to sign in. A "Contact support" button remains, as TRN-4J2 said it would. |
| 3.7b | Signed-in "verify your email" page | **NOT POSSIBLE** | none | Needs an unverified account. |
| 4 | Next staff member lands on their own page | **NOT POSSIBLE** | none | No second staff sign-in (finding 2). |
| 5 | Tab bar at 320 and 360 | **PASS** | `tabs-320-Beta-Bracket.png` and the other `tabs-*.png` | One row, current tab in view, no page scroll, on all five tabs of Alpha and Beta. At 320 the bar scrolls inside itself. |

## Findings, most serious first

1. **High: Approve is enabled when a PDF fails to display, and the approval is sent.** Shown locally (below). With a damaged PDF the viewer reads "Failed to load PDF document" and Approve is on; pressing it sent the approve call. With the frame blocked by the old header, the frame is blank and Approve is also on. The page treats the frame's `load` event as "shown", and that event fires either way. Images fail safe. A damaged PDF can reach the queue because the upload checks only the file's first bytes (`sniffAgeProofType`). Approval deletes the file, so it cannot be checked afterwards. A fix needs the page to know the PDF rendered, for example by drawing it itself, or by making the reviewer confirm they can read it before Approve enables.
2. **Medium: staff accounts have no password recovery.** There is no staff "forgot password" and no superadmin password reset; the only staff reset is two-factor. A temporary password can be set only when a staff account is created. This also blocked step 4.
3. **Blocks the rest of this run: the staging email sending limit has been reached.** The founder confirms no more test emails can be sent until it resets. The one reset request made for Minor A therefore did not arrive, although the page showed its usual "Check your email".
4. **Low: the public Bracket tab of a round-robin stage offers "Try again"** under "A round-robin stage has no bracket. Read its table instead." Trying again cannot change it (`tabs-320-Beta-Bracket.png`).

## Local PDF viewer check (not staging)

Run after the staging steps, with the founder's agreement. The Admin site was built from current `main` and served on this computer with the staging Admin Content-Security-Policy read from `render.yaml` (only the API address changed), in the founder's installed Chrome. A small stand-in answered the API calls. No staging request and no email.

| File | Header | What showed | Approve | Screenshot |
|---|---|---|---|---|
| Good PDF | staging | The PDF, readable | on | `local-pdf-good.jpg` |
| Damaged PDF (`%PDF-` then plain text) | staging | "Failed to load PDF document" | **on** | `local-pdf-damaged-approve-on.jpg` |
| Corrupt `.jpg` | staging | "We couldn’t show this document, so it can’t be approved." | off (Reject on) | `local-image-corrupt-approve-off.jpg` |
| Good PDF | control, `frame-src 'none'` | A blank frame with a broken-page icon | **on** | `local-pdf-blocked-approve-on.jpg` |

This shows PDFs do display under the staging header in desktop Chrome. It does not prove the staging file route serves them correctly, and no other browser or phone was tried. `read-excel-file` was missing from this computer's installed packages, so that one import (user invitations only) was stubbed in the local build.

## What was created or changed (nothing deleted)

- Tournament `TRN4M Delta` (`8a3816d7-c913-4b1c-ac2a-59f1942099bf`): **draft**, areas `TRN4M North` and `TRN4M South`, start 20 January 2027, no stages, no entries. Not public.
- Minor D's pending age proof in `TRN4I Beta` was **approved**. The demo document's details do not match the account; it was approved because step 3 asked for it, on test data.
- One password-reset email was requested for Minor A. No other email was triggered by this run.
- No account was created.

## Departures from the brief

- The signed-in superadmin reviewed the proof, not `TRN4I Mod Vetted`, who cannot be recovered.
- **390 px is simulated.** Chrome on Windows would not go below about 513 px of page width. The 390 screenshots apply a page zoom and the 480 px style rules at 513. The Finish dialog is distorted by that zoom, so it was judged at 513 only.
- To resize at all, the maximised Chrome window was restored with a Windows call, then maximised again.
- Step 5 and its screenshots used a headless Chrome with a throwaway profile at true 320 and 360 widths, signed out, on public pages only.
- `TRN4M Delta` was created so that Rename, delete and the arrows could be checked.
- A non-test account was found signed in on the staging web site. With the founder's agreement it was signed out; nothing else was changed in it.
- The TRN-4I1 rules sections named by the brief are not in the repository; the rules restated in the brief and in the TRN-4I1 report were followed.

## To finish this run

1. Fix finding 1 (it does not wait on email).
2. Wait for the email sending limit to reset.
3. With one new reset email for Minor A: upload the PDF, open it as superadmin, and record whether it is visible and whether Approve is enabled (steps 1.0, 1.2, 1.4, 1.5).
4. With one reset email for the Reds manager: steps 3.1 and 3.5 (3.5 also needs `TRN4M Delta` opened for entries).
