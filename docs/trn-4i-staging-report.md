# TRN-4I1: tournament staging pass in Chrome

Run 7 and 8 December 2026 by qa-reviewer on `staging.soccernity.com` and `admin.staging.soccernity.com`. No application code was changed. Production was never opened. All times below are 8 December 2026, GMT.

## Verdict

Steps 1 to 15 were run; step 16 was not possible. The tournament flow works end to end, with two serious faults:

1. **Blocker: a reviewer cannot see the age-proof document, and can still approve it.** Production has the same configuration.
2. **High: on a phone, staff cannot open a tournament from the admin list**, and the Entries table is cut off too.

## Results

Screenshots are kept outside the repository (not committed).

| Step | What | Result | Screenshot | Note |
|---|---|---|---|---|
| 1 | Adult uploads `proof-ok.jpg` | **Pass** | `step01-submitted.jpg` | "We've got your document". |
| 2 | PDF accepted; text and oversize files refused | **Pass** | `step02-pdf-submitted.jpg`, `step02-text-file-refused.jpg`, `step02-too-large-refused.jpg` | Both refusals are plain sentences naming the allowed types and the 5 MB limit. |
| 3 | Non-vetted moderator opens Age proofs | **Pass** | `step03-nonvetted-age-proofs.jpg` | "needs a child-safety-vetted admin", and no list. Checked on an empty queue. |
| 4 | Vetted moderator opens Adult A's proof | **Fail (Blocker)** | `step04-vetted-list.jpg`, `step04-image-proof-blocked.png`, `step04-pdf-proof-blocked.png` | Username, tournament, team, account name and date of birth show. The document does not (finding 1). "Gone after Back" holds, but it never displayed. |
| 5 | Report suspected illegal imagery (Adult C), 01:08 | **Pass** | `step05-set-aside.jpg`, `step05-record.jpg`, `step05-player-rejection.jpg` | Needs a reason; proof marked rejected; the player sees only a normal rejection; the item is in the suspected-illegal list and opens there. |
| 6 | Approve Adult A, 01:09 | **Pass** | `step06-approved-list.jpg` | Adult A became Cleared on the manager's list. The approval was made without being able to see the document. |
| 7 | Guardian emails for Minors A to D | **Pass** | none | All four arrived. The wording says "Decline", as the page's button does. |
| 8 | Open a consent link and approve | **Pass** | `step08-consent-page.jpg`, `step08-approved.jpg` | Names tournament, team and username; opening changes nothing; a confirmation email with a withdraw link followed. |
| 9 | Minor B withdraws, 01:11 | **Pass**; one part not possible | `step09-withdraw-page.jpg`, `step09-withdrawn.jpg` | Minor B left the cleared count and shows "Consent withdrawn". The coordinator's "none held" check cannot be made: a reveal is only offered for a cleared player on a team sheet, so there is no control for Minor B. |
| 10 | Used link and made-up link | **Pass** | `step10-used-consent-link.jpg`, `step10-used-withdraw-link.jpg`, `step10-madeup-consent-link.jpg`, `step10-madeup-withdraw-link.jpg` | All say "This link can't be used. This link has expired or has already been used." |
| 11 | `Cache-Control: no-store` | **Pass** | none | Live consent read and live withdraw read both 200 with `no-store`; a made-up link's 404 too. |
| 12 | Coordinator: result, confirm, contact reveal, action log | **Fail** at 390 wide; every action passed at desktop width | `step12-coordinator-match-desktop.jpg`, `step12-result-in.jpg`, `step12-result-confirmed.jpg`, `step12-action-log.jpg` | At 390 the list has no reachable way into a tournament (finding 2). Result entered and confirmed. The contact showed, and hid itself after 60 seconds. The superadmin's action log carries the reveal and its reason. Done on **Adult A**, not Minor A (see Departures). |
| 13 | Team sheet; uncleared player refused | **Pass** | `step13-sheet-saved.jpg`, `step13-uncleared-refused.jpg` | The page offers only cleared players. With an uncleared player added to the save request, the server refused: "One of those players can't be named for this match." |
| 14 | Finish Alpha with a match open, 01:27 | **Pass** | `step14-finish-dialog.jpg`, `step14-finished.jpg`, `step14-match-closed.jpg`, `step14-contact-none-held.jpg` | Asked for the acknowledgement. Afterwards every match action is disabled, and a contact request answers "No emergency contact is held for this player." Beta was not finished. |
| 15 | Layouts | **Fail** | `step15-coordinator-list-desktop.jpg` | Admin tables are cut off (finding 2). The rest is clean (below). |
| 16 | Slow connection | Not possible | none | The extension cannot throttle the network. |

### Step 15 detail

The browser window could not be narrowed, so each page was loaded in a same-site popup set to the exact width and checked from element positions. The popup cannot be screenshotted: **the narrow views were measured, not looked at**, and no real phone was used.

| Pages | Widths | Result |
|---|---|---|
| Public: list, tournament, fixtures, results, tables, bracket, match page (a running and a finished tournament) | 360, 768, 1280 | Clean. At 360 the league table scrolls sideways inside its own box, so nothing is lost. The five tabs sit on one row. |
| Finish dialog with the open-match acknowledgement | 360, 390 | Fits; scrolls down to its buttons. |
| Admin: match page with a team sheet, contact request form, result form, confirmed match, Matches list, Standings | 360, 390 | Clean. |
| Admin, empty states: create, add match, schedule, age proofs, generate, progression | 360, 390 (last two at 360 only) | Clean. |
| Admin: Tournaments list, Entries, tournament detail areas table | 360, 390 | **Cut off.** See finding 2. |

## Findings, most serious first

### 1. Blocker: the age-proof document cannot be displayed to the reviewer

- An image proof shows only its alt text; a PDF shows a broken frame. The browser console reports `img-src` and `frame-src` blocking a `blob:` address.
- **Approve stays enabled**, so a reviewer can approve an age they have not checked. Approval deletes the file, so it cannot be checked afterwards.
- Cause: the Admin Content-Security-Policy in `render.yaml` (staging line 882, production line 984) has no `blob:` in `img-src` and has `frame-src 'none'`. `AgeProofReviewPage.tsx` loads the file with `URL.createObjectURL` into an `<img>` or `<iframe>`.
- To fix: allow `blob:` in both directives for the two Admin sites. `services/api/src/render-static-sites.spec.ts` (lines 204 to 214) asserts `frame-src 'none'` and needs changing with it. Worth also keeping Approve disabled until the document has loaded.
- The suspected-illegal list is not affected: it opens the file by a signed link in a new tab.
- Production was not opened; this is read from its configuration.

### 2. High: admin tournament tables are unusable on phones

- Tournaments list at 360 and 390: the Name column is **0 px wide**, and **View**, the only link into a tournament, is outside a box that hides its overflow. View is still hidden at 820.
- Entries at 360 and 390: the team name column is 0 px wide, and the **Players** link is outside the box. For a coordinator the status label is clipped.
- Tournament detail at 360 and 390: the areas table hides View entries, the reorder arrows, Rename and delete.
- Likely cause: `.ct-table { overflow: hidden }` (`apps/admin/src/pages/contest/contest.css`, line 233 on) over fixed grid columns. A page-level "no horizontal scroll" check passes this. The Matches table's card layout works.

### 3. Medium: Add players says a running tournament "is over"

For TRN4I Beta (Running), the manager's Add players page reads "This tournament is over, so its players can't be changed." Players can only be added while a tournament is draft or open (`AddTournamentPlayersPage.tsx`, `ADD_STATUSES`), but the message is false and the entry still offers an "Add players" button. (`finding-add-players-says-over.jpg`)

### 4. Medium (not tournament-specific): support cannot confirm an email

The verification page says "Contact support and we will confirm your account for you." Admin's user page offers no such action, and only the emailed token marks an account verified (`registration.service.ts`). When email failed early in this run there was no way through.

### 5. Low

- Create tournament seems to do nothing with today's date: "The start date must be in the future" appears at the top of the form, out of view from the button.
- A result can be entered and confirmed before kick-off (Beta's 15:00 match was confirmed at 01:21 the same day). Not checked whether this is intended.
- Developer wording shown to organisers: "“Off” is how the API stores no limit.", and the match History lists raw lines such as `tournament.match created · stage=<id> … mustHaveWinner=false`.
- The Enter team page says "Choose a area".
- The next staff member to sign in landed on the previous one's page and saw "No access" first. Seen once.

### 6. Very low

- A tournament started before its start date reads "Started 9 December 2026" on 8 December (Gamma).
- In a finished tournament the public Fixtures page still lists the unplayed match as "Scheduled", and the Admin match page still offers "Emergency contact" (it answers that none is held).
- Settings, Roles shows an internal admin id in the vetting record.

### For information (how it is built, not a fault)

An emergency contact can only be reached for a cleared player **on that match's team sheet**. If a manager files no sheet, nobody can open a contact on match day.

## What was created (nothing deleted by hand)

### Tournaments

All use region `TRN4I Region` and a per-area round-robin stage `TRN4I League`. "Show player names" is Off (the default) and was not changed.

| Name | Id | Area | State | Match |
|---|---|---|---|---|
| TRN4I Alpha | `c2c0f915-611b-4d6a-9f86-7b27b7bb7e4d` | TRN4I North | **Finished 01:27** | `a20e7976-0d94-4297-ba55-b7c60a67a430`, published, never played |
| TRN4I Beta | `ea24bd4d-e34b-4c4e-81c7-25ed30132b86` | TRN4I South | Running (control, do not finish) | `a1560c4e-edfb-4dd4-ac3a-e5420c7e07cb`, published, 2–1 confirmed |
| TRN4I Gamma | `fa132815-94a0-4634-b87b-e3770f8169cf` | TRN4I East | Running, no entries (extra) | none |

### Teams and entries (all approved)

| Team | Id | Manager | Alpha entry | Beta entry |
|---|---|---|---|---|
| TRN4I Blues | `fe93ba25-536a-4d5c-8848-3df221cf96ef` | `guardian1+trn4imanagerb@soccernity.com` | `1cf52f79-f72d-40b2-80c1-c4df97d382e7` | `8eafd177-3722-488a-8686-4f4c1aa409a5` |
| TRN4I Reds | `5482794b-2220-4790-8f48-9b035af10f84` | `trn4imanagerc@soccernity.com` | `e9435c22-bc91-4926-a6ad-42209500a0b1` | `4bc0283f-8f33-486d-9526-5bee8480f971` |

Alpha's players are on Blues; Beta's are on Reds.

### Players

| Label | Username | Email | Guardian email | In | Tournament player id | What was done |
|---|---|---|---|---|---|---|
| Adult A | `trn4i_p_aa` | `guardian1+trn4iadulta@` | none | Alpha | `fa2cfa1a-1cec-48c2-b839-936ff6bb7cd0` | Consent and contact; proof approved; on Alpha's team sheet |
| Adult B | `trn4i_p_bb` | `guardian1+trn4iadultb@` | none | Alpha | `b9158875-db8c-4586-9f1d-704f8ae5c2e9` | PDF proof left pending |
| Adult C | `trn4i_p_cc` | `guardian1+trn4iadultc@` | none | Alpha | `410d8c9d-215c-4269-8dc2-54faa4278b83` | Proof set aside |
| Minor A | `trn4i_m_aa` | `guardian1+trn4iminora@` | `guardian1+trn4igminora@` | Beta | not noted | Guardian approved only |
| Minor B | `trn4i_m_bb` | `guardian1+trn4iminorb@` | `guardian1+trn4igminorb@` | Alpha | `07386606-e2c1-4a0e-a39e-059096b527b3` | Approved, proof approved, then withdrawn |
| Minor C | `trn4i_m_cc` | `guardian1+trn4iminorc@` | `guardian1+trn4igminorc@` | Alpha | not noted | Guardian approved |
| Minor D | `trn4i_m_dd` | `guardian1+trn4iminord@` | `guardian1+trn4igminord@` | Beta | `365bf5d6-5c35-491a-bbae-ef68b1de94f3` | Guardian approved; proof uploaded 01:32, pending |

All addresses are `@soccernity.com`.

### Other accounts

| Name | Email | Note |
|---|---|---|
| TRN4I Coordinator | `guardian1+trn4icoord@soccernity.com` | Staff, two-factor on |
| TRN4I Mod Plain | `guardian1+trn4imodplain@soccernity.com` | Staff, not vetted, two-factor on |
| TRN4I Mod Vetted | `guardian1+trn4imodvet@soccernity.com` | Staff, vetted, two-factor on |
| TRN4I Admin | `guardian1+trn4iadmin@soccernity.com` | Staff, two-factor on |
| TRN4I Manager Alder | `guardian1+trn4imanagera@soccernity.com` | Never verified, unused |

## For the backend checks (TRN-4I2 Part 2)

Finishing Alpha also deletes files and contacts, so **for steps 6 and 9 an absent file or contact today does not show which action removed it**. Use row timestamps or storage logs if they exist.

| When | Check |
|---|---|
| 01:08, step 5 | Suspected-illegal record `52e3f1a3-1992-4ab9-b8c7-d38bceaf4e20` (kept until 8 December 2027). Object `soccernity-staging-private/tournament-age-proof/410d8c9d-215c-4269-8dc2-54faa4278b83/bdaa42fd-54f7-4f15-8458-a16250bb3970.jpg` must still be stored, **including after the 01:27 finish**. |
| 01:09, step 6 | Adult A's proof file is gone, removed at approval. |
| 01:11, step 9 | Minor B's emergency contact and guardian phone are gone, removed at withdrawal. The consent record stays. |
| 01:27, step 14 | For Alpha's five players (Adults A, B, C; Minors B, C): contacts and guardian phones gone; consent and withdraw links gone; age-proof files gone, including Adult B's pending PDF (not the set-aside one); consent records stay. The action log says `playersReleased=5`. |
| Controls | Beta is unfinished: Minors A and D must keep their contacts, and Minor D's pending proof must still be stored. |

## Departures from the brief

- Email: staging mail did not arrive at first (unrouted addresses bounced and Postmark suppressed them). The founder cleared the bounces and added a catch-all route. `trn4imanagerc@soccernity.com` is not a plus-address, on the founder's instruction.
- Only mail addressed to the test addresses was opened.
- TRN4I Gamma is a third tournament.
- Step 2 was done as Adult B, with the refused files tried before the PDF.
- Minor B was also given an age proof, so there was a cleared player to see drop out.
- Step 12: Minor A is not cleared, so the app offers no reveal; Adult A was used and Minor A left untouched. The result was entered in Beta, to keep Alpha's match open.
- Step 13: the server's refusal was provoked by editing the page's own save request.
- Both matches were published, so the public pages had something to show.
- Adult B was meant to be the pending-proof control but is in Alpha, which was finished. Minor D's upload in Beta replaces that control.
- The superadmin's two-factor code was entered by the founder.
- Part way through, a non-test account was found signed in on staging in this browser. With the founder's agreement the run continued; nothing was done in that account.
