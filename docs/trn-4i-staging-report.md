# TRN-4I1: tournament staging pass in Chrome

Run 7 and 8 December 2026 by qa-reviewer on `staging.soccernity.com` and `admin.staging.soccernity.com`. No application code was changed. Production was never opened.

## Verdict

**The run is incomplete. Most of the feature was not tested.** Staging's own emails did not reach the test addresses, so no manager, player or guardian account could be used. Nothing about age-proof upload and review, guardian consent and withdrawal, team sheets, result entry, the emergency-contact reveal or finishing a tournament has been verified on staging.

One serious fault was found on the way: **on a phone or tablet, staff cannot open a tournament from the admin Tournaments list** (finding 2).

## Results

Screenshots are kept outside the repository (not committed).

| Step | What | Result | Screenshot | Note |
|---|---|---|---|---|
| 1 | Adult uploads `proof-ok.jpg` | Not possible | none | No account could verify its email (finding 1). |
| 2 | PDF accepted; text and oversize files refused | Not possible | none | Same. |
| 3 | Non-vetted moderator opens Age proofs | **Pass** | `step03-nonvetted-age-proofs.jpg` | "Reviewing age proofs needs a child-safety-vetted admin", and no list. No proof had been uploaded, so this was checked on an empty queue. |
| 4 | Vetted moderator reviews Adult A | Not possible | none | No proof to review. |
| 5 | Report suspected illegal imagery (Adult C) | Not possible | none | No proof. No time recorded. |
| 6 | Approve Adult A | Not possible | none | No proof. No time recorded. |
| 7 | Guardian emails for Minors A to D | Not possible | none | No team or player existed. The email wording was not checked. |
| 8 | Open a consent link and approve | Not possible | none | No link received. |
| 9 | Minor B withdraws | Not possible | none | No time recorded. |
| 10 | Old link and made-up link | Not possible (half checked) | `step10-madeup-consent-link.jpg`, `step10-madeup-withdraw-link.jpg` | A made-up consent link and a made-up withdraw link both say "This link can't be used. This link has expired or has already been used." A used link could not be tested. |
| 11 | `Cache-Control: no-store` on the consent read | **Pass, made-up link only** | none | Both API reads (`/public/tournament-consent` and `/public/tournament-consent/withdraw`) answered 404 with `no-store`. Header read by a request from the page. A live link's response was not checked. |
| 12 | Coordinator at 390 wide: result and contact reveal | **Fail** at the first screen; rest not possible | `step15-coordinator-list-desktop.jpg` (desktop, for comparison) | The coordinator signed in, but at 390 the list has no reachable link into a tournament (finding 2). There were no matches or contacts to test. |
| 13 | Manager team sheet, uncleared player refused | Not possible | none | No manager could verify. |
| 14 | Superadmin finishes Alpha with a match open | Not possible | none | Alpha has no entries or matches. It was not started or finished. No time recorded. |
| 15 | Layouts | **Fail** | `step15-coordinator-list-desktop.jpg` | Admin list and detail tables are cut off (finding 2). Everything else measured clean (below). |
| 16 | Slow connection | Not possible | none | The extension cannot throttle the network. |

### Step 15 detail

How it was measured: the Chrome window was maximised and could not be narrowed, and the site rightly forbids framing. Each page was loaded in a script-opened popup of the same staging site, set to the exact width with the scrollbar hidden, and checked for overflow and clipping from element positions. The extension cannot screenshot that popup, so **the narrow views were measured, not looked at**, and no real phone was used.

| Pages | Widths | Result |
|---|---|---|
| Public: list, tournament, area, fixtures, results, tables, bracket (Alpha) | 360, 768, 1280 | No overflow or clipping. The five tabs sit on one row at 360, so the known wrapping is gone. No match page (no matches). |
| Finish panel (spare tournament, no matches, then cancelled) | 360, 390 | Fits; both buttons visible. The open-match acknowledgement did not appear, because there were no matches. |
| Admin: create, entries, matches, add match, schedule, standings, age proofs, generate, progression | 360, 390 (generate and progression at 360 only) | No overflow or clipping found. All empty states, so filled tables were not tested. |
| Admin: Tournaments list; tournament detail areas table | 360, 390 | **Cut off.** See finding 2. |

## Findings, most serious first

### 1. Blocker (staging environment): app email does not arrive

- Verification emails to `guardian1+trn4imanagera@`, `guardian1+trn4imanagerb@` and `trn4imanagerc@soccernity.com`, resends to the first, and a password reset to `...managerb@` never arrived. The mailbox was checked including spam.
- In the same period a hand-sent message to a plus-address arrived, and an app consent request to plain `guardian1@soccernity.com` arrived. So plus-addresses can receive, and the app can send.
- The founder reports that **Postmark is bouncing these emails**. The bounce reason was not seen by qa-reviewer, so the cause is open.
- Effect: every manager and player action needs a verified email, so steps 1, 2, 4 to 9, 13 and 14 could not run.

### 2. High: admin tournament tables are unusable on phones and tablets

- Tournaments list at 360 and 390: the Name column is **0 px wide**, so tournaments cannot be told apart. Status, Start date, Areas, Entries and **View**, the only link into a tournament, are outside the visible box. The box hides its overflow, so there is no sideways scroll.
- At 820, View is still hidden.
- Tournament detail at 360 and 390: the areas table hides View entries, the reorder arrows, Rename and delete.
- Expected: a layout like the Matches table's cards, or at least a visible name and a way to open it. This is the coordinator's landing page on match day.
- Likely cause: `.ct-table` sets `overflow: hidden` (`apps/admin/src/pages/contest/contest.css`, line 233 on) over fixed grid columns (measured: `0px 130px 150px 150px 130px 70px 70px 64px`). A page-level "no horizontal scroll" check, as in TRN-4G, passes this.

### 3. Medium (not tournament-specific): support cannot confirm an email

The verification page says "Contact support and we will confirm your account for you." Admin's user page offers no such action, and the only code that marks an account verified is the emailed token (`registration.service.ts`). When email fails, as here, there is no way through short of editing the database.

### 4. Low: Create tournament seems to do nothing with today's date

"The start date must be in the future" appears at the top of the form, out of view from the Create button. The field is labelled "Start date (optional)" and does not say it must be in the future.

### 5. Low: developer wording shown to organisers

Match settings reads: "“Off” is how the API stores no limit."

### 6. Low: next staff member lands on the previous one's page

A moderator signed out from Age proofs; the coordinator who signed in next was sent to that page and saw "No access" first. Expected: Tournaments. Seen once.

### 7. Very low (not tournament-specific): raw id in the vetting record

Settings, Roles shows "Recorded ... by admin" followed by an internal id instead of a name.

## What was created (nothing deleted)

### Tournaments

All use region `TRN4I Region`, a per-area round-robin stage `TRN4I League`, and have **no entries or matches**. "Show player names" is Off (the default) and was not changed.

| Name | Id | Area | State | Note |
|---|---|---|---|---|
| TRN4I Alpha | `c2c0f915-611b-4d6a-9f86-7b27b7bb7e4d` | TRN4I North | Open | Not started, so teams can still enter. |
| TRN4I Beta | `ea24bd4d-e34b-4c4e-81c7-25ed30132b86` | TRN4I South | Open | The control. Do not finish. |
| TRN4I Gamma | `fa132815-94a0-4634-b87b-e3770f8169cf` | TRN4I East | Running | Extra, only to view the Finish panel. Not finished. |

### Staff accounts

| Name | Email | Note |
|---|---|---|
| TRN4I Coordinator | `guardian1+trn4icoord@soccernity.com` | Two-factor set up. |
| TRN4I Mod Plain | `guardian1+trn4imodplain@soccernity.com` | Not vetted. Two-factor set up. |
| TRN4I Mod Vetted | `guardian1+trn4imodvet@soccernity.com` | Marked vetted. Never signed in. |
| TRN4I Admin | `guardian1+trn4iadmin@soccernity.com` | Two-factor set up. |

### Web accounts (all unverified, no usernames)

| Name | Email |
|---|---|
| TRN4I Manager Alder | `guardian1+trn4imanagera@soccernity.com` |
| TRN4I Manager Birch | `guardian1+trn4imanagerb@soccernity.com` |
| TRN4I Manager Cedar | `trn4imanagerc@soccernity.com` |

No adult or minor players and no teams were created.

### For the backend checks (TRN-4I2 Part 2)

**There is nothing to check for steps 5, 6, 9 or 14.** No proof was uploaded, set aside or approved, no consent was given or withdrawn, no emergency contact was stored and no tournament was finished.

## Departures from the brief

- `trn4imanagerc@soccernity.com` is not a plus-address, and a sign-up with plain `guardian1@` was tried (refused: that address already has an account). Both on the founder's instruction.
- TRN4I Gamma is a third tournament.
- Alpha and Beta have no running stage, because no team could be entered.
- The superadmin's two-factor code was entered by the founder.
- No message in the mailbox was opened.

## To finish the run

1. Fix the Postmark bounces (and reactivate any address it has suppressed), **or** mark the `TRN4I` web accounts verified in the staging database. In the second case, point minors' guardians at plain `guardian1@`, which receives app mail.
2. Put **Minor A in Beta**, not Alpha: finishing Alpha deletes its contacts, and Minor A is the control that must keep one. Beta therefore also needs two teams and a match for step 12.
3. Run steps 1, 2, 4 to 14, and repeat step 15 on filled tables and the match pages.
