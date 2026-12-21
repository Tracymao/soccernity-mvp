# Decision Log docx catch-up (#861 onwards)

Docs only. Decision Log **#962**, register **Section 503**. Branch `docs/decision-log-docx-catch-up-861-onwards`, from `origin/main` `94c411a6d18e7fb95d6c6a60bdec3299fc533a5f` (merge of PR #1374, 2026-12-21). No application code, schema, CSS, Figma or Log Book change; no version bump. The pull request is not merged. Method: TRN-4L2 (#860), `docs/trn-4l2-docs-catch-up-report.md`.

## 1. Handshake

1. `git fetch origin`; worked from `origin/main` `94c411a6d18e7fb95d6c6a60bdec3299fc533a5f`.
2. Open pull requests: **none** (`gh api repos/Tracymao/soccernity-mvp/pulls?state=open` returned an empty list). So none touches `docs/Soccernity_MVP_Build_Plan_v1.7.docx` or register Section 7, and there was nothing to wait for.
3. Highest Decision Log number used anywhere on main: **#961** (A32-G run 1, register Section 502). I searched every `Decision Log #N` in `docs/`, `services/`, `apps/`, `packages/`, `.github/` and `CLAUDE.md`; the matches for #962 to #969 are pull request numbers (for example "PR #967" in the status log), not Decision Log numbers. Highest register Update section: **502**. Next free: Decision Log **#962**, Section **503**; those are the numbers this pass took. No B-number is added (register size unchanged).
4. Read: `docs/trn-4l2-docs-catch-up-report.md` and register Section 393. **Section 393 is not TRN-4L2's section.** It is A15 (status-log leftovers), and its first bullet says "Decision Log #860". TRN-4L2 is Section 398, also #860. See section 4 below.

## 2. Numbers added: 137

Starting list: every number from #819 to #961 with no row in the docx table. The table (815 data rows) had no duplicates, and its only gaps from #1 to #860 were #293, #294, #638, #670, #736 (the known earlier gaps) and #819 and #821 to #859. From #861 up it had nothing. That makes 141 numbers from #819 to #961 without a Word row (#819, #821 to #859 and #861 to #961; #820 and #860 have one). Less #855, #872, #878 and #906 (section 3) leaves **137**. Of these, 41 already had a register Section 7 row (the Word row copies its wording; the register row is unchanged) and 96 had none (a Section 7 row and a Word row were both added: the Section 7 rows in numeric order at the end of that table, the Word rows in numeric position). Each added row says "added retrospectively by Decision Log #962" (Word: Status cell; register: Build work cell).

How each number's meaning was found: (a) the register Update section whose heading or first bullet says "Decision Log #N" (an owner map was built by script; every number has exactly one owner except #860 and #878); (b) the status-log line that names the number inside its first 420 characters (checked against the owner by Section number and by branch name; the Section-number disagreements were #841, where A15's line mentions the removed duplicate, and #867, where the status line still says Section 405 for what is Section 407; the branch names differ for #865, #910 to #913 and #960 only because a brief named one branch and the session used another, with the same entry); (c) the report header where one exists; (d) where the owning section's first bullet names no branch, the branch is from the status line (#846, #871 and the like), and for #921 from its report header; #918, #920, #922 and #923 name no branch anywhere, and their Word rows say so. The Word "decision" cell for a built row is the section's headline, then the status-log line's own detail (cut at about 1,400 characters at a sentence end with a note), then "See Section N"; for #902 and #918, which have no status line, it is the register section's own bullets; #877 is built from Section 417 line 5 and Section 409. The kind word in a new Section 7 row ("Yes", "Figma only", "No code change", "No product code change (screenshots)") follows the section heading and the status line's own tag.

| # | Section | Kind | Headline | Meaning taken from |
|---|---|---|---|---|
| #819 | 356 | copied from Section 7 | stated in the task brief of A11-C: restyle the 10 public Report page frames and the 18 Post med... | register Section 7 row (line 1169, copied) and Section 356 |
| #821 | 358 | copied from Section 7 | CH-H49, one entry with numbered lines (BR = stated in the task brief): (1) BR: three Grassroots... | register Section 7 row (line 1171, copied) and Section 358 |
| #822 | 359 | copied from Section 7 | stated in the task brief of A11-A (the brief assigned #817 and Section 354, taken on `main` by ... | register Section 7 row (line 1172, copied) and Section 359 |
| #823 | 360 | copied from Section 7 | CH-F15, one entry with numbered lines (BR = stated in the task brief): (1) BR: the older `Grass... | register Section 7 row (line 1173, copied) and Section 360 |
| #824 | 361 | copied from Section 7 | CH-H50, one entry with numbered lines (BR = stated in the task brief): (1) BR: below 561px the ... | register Section 7 row (line 1174, copied) and Section 361 |
| #825 | 362 | copied from Section 7 | stated in the task brief of TRN-4J1, one entry with numbered lines (BR = stated in the brief): ... | register Section 7 row (line 1175, copied) and Section 362 |
| #826 | 363 | copied from Section 7 | CH-F16, one entry with numbered lines (BR = stated in the task brief): (1) BR: the three phone ... | register Section 7 row (line 1176, copied) and Section 363 |
| #827 | 364 | Yes | TRN-4J2: fixes from the TRN-4I1 staging pass, everything except the blocker; admin tables as ca... | register Section 364 and status log line 10839 |
| #828 | 365 | copied from Section 7 | R131, founder-decided, one entry with numbered lines (BR = stated in the task brief): (1) BR: t... | register Section 7 row (line 1177, copied) and Section 365 |
| #829 | 366 | copied from Section 7 | R133, founder-decided: club search uses ONE rule everywhere: the typed text must start a word o... | register Section 7 row (line 1178, copied) and Section 366 |
| #830 | 367 | copied from Section 7 | R134, founder-decided, one entry with numbered lines (BR = stated in the task brief): (1) BR: t... | register Section 7 row (line 1179, copied) and Section 367 |
| #831 | 368 | copied from Section 7 | CH-F17, one entry with numbered lines (BR = stated in the task brief; code is the source of tru... | register Section 7 row (line 1180, copied) and Section 368 |
| #832 | 369 | Yes | A12-A: the Report dialog's focus trap follows the real Tab order; web only | register Section 369 and status log line 10847 |
| #833 | 370 | copied from Section 7 | CH-F18, one entry (BR = stated in the task brief): (1) BR, founder 2026-12-08: the context step... | register Section 7 row (line 1181, copied) and Section 370 |
| #834 | 371 | Yes | A12-M1: route transitions, a short cross-fade of the page content on top-level links; Dev only | register Section 371 and status log line 10849 |
| #835 | 373 | copied from Section 7 | CH-F18 (tournament frame leftovers), one entry with numbered lines (BR = stated in the task bri... | register Section 7 row (line 1182, copied) and Section 373 |
| #836 | 374 | Yes | A12-C1: residual sweep of the public, content and discovery pages; CSS only | register Section 374 and status log line 10854 |
| #837 | 375 | copied from Section 7 | A12-C2, one entry with numbered lines (BR = stated in the task brief; the brief assigned #827 a... | register Section 7 row (line 1183, copied) and Section 375 |
| #838 | 376 | copied from Section 7 | A12-D2, one entry (BR = stated in the task brief): (1) BR: the Profile frames follow the shippe... | register Section 7 row (line 1184, copied) and Section 376 |
| #839 | 377 | copied from Section 7 | A12-D1, one entry: (1) the public-page frames follow the shipped pages' copy and the premium lo... | register Section 7 row (line 1185, copied) and Section 377 |
| #840 | 378 | copied from Section 7 | A12-D4, one entry: (1) Restyle the Search, Notification Centre, Clubs and fan page frames in pl... | register Section 7 row (line 1186, copied) and Section 378 |
| #841 | 379 | Figma only | A12-D5: Contest, Competition detail and Final week frames follow the shipped code; Figma and do... | register Section 379 and status log line 10881 |
| #842 | 381 | copied from Section 7 | A13-A, one entry (code and Dev screenshots are the source of truth): (1) Every web page footer ... | register Section 7 row (line 1188, copied) and Section 381 |
| #843 | 382 | Figma only | A13-B: the page behind the Edit profile dialog follows the shipped own profile; Figma and docs ... | register Section 382 and status log line 10868 |
| #844 | 383 | Figma only | A13-C: Contact, 404 and Coming soon frames compared with the Dev screenshots and rebuilt; Blog,... | register Section 383 and status log line 10869 |
| #845 | 384 | copied from Section 7 | CH-F19 (Grassroots and Tournament frames closed out), one entry (BR = stated in the task brief;... | register Section 7 row (line 1189, copied) and Section 384 |
| #846 | 385 | Figma only | A13-D: profile, Edit profile dialog and Contest frames compared with the Dev screenshots; Figma... | register Section 385 and status log line 10873 |
| #847 | 386 | Yes | A14-A: the media report panel's Cancel gets the Report dialog's full navy border; CSS and one c... | register Section 386 and status log line 10874 |
| #848 | 387 | Yes | A14-B: the profile "More options" menu stays on screen at phone widths; CSS only | register Section 387 and status log line 10875 |
| #849 | 388 | copied from Section 7 | CH-F20 (the last Grassroots and Tournament frame mismatches from CH-F19), one entry (BR = state... | register Section 7 row (line 1190, copied) and Section 388 |
| #850 | 372 | Figma only | A12-M2: Figma motion spec frame and Motion variables; Figma and docs only | register Section 372 and status log line 10850 |
| #851 | 380 | copied from Section 7 | A12-D3, one entry (BR = stated in the task brief; code is the source of truth): (1) BR: Profile... | register Section 7 row (line 1187, copied) and Section 380 |
| #852 | 389 | No code change | A14-C: duplicate Decision Log numbers #834 and #841 renumbered; docs only | register Section 389 and status log line 10878 |
| #853 | 390 | Figma only | A14-D: report panel Cancel stroke set to navy on the Post media panel frames; profile menu fram... | register Section 390 and status log line 10865 |
| #854 | 392 | copied from Section 7 | Founder-adopted defaults approved 2026-12-09 (CH-H51), veto-able, one entry with three decision... | register Section 7 row (line 1191, copied) and Section 392 |
| #856 | 394 | Yes | Small fixes: staff email article, Add staff note, Leaderboard AbortError, Leaderboard skeleton | register Section 394 and status log line 10882 |
| #857 | 395 | copied from Section 7 | Figma and docs only, no founder decision needed (CH-F22, Option C: the code is the truth). Fram... | register Section 7 row (line 1192, copied) and Section 395 |
| #858 | 396 | copied from Section 7 | TRN-4L3, one entry: the design-side leftovers of TRN-4H (#817) and TRN-4J2 (B-426) are drawn fr... | register Section 7 row (line 1193, copied) and Section 396 |
| #859 | 397 | copied from Section 7 | TRN-4L1, one entry: (1) The public tournament match page and the player's own Fixtures tab say ... | register Section 7 row (line 1194, copied) and Section 397 |
| #861 | 399 | copied from Section 7 | CH-H52, one entry: (1) the Contest tab after the day-24 deadline reads "CONTEST ENTRIES CLOSED"... | register Section 7 row (line 1196, copied) and Section 399 |
| #862 | 400 | copied from Section 7 | CH-H53, one entry: (1) past months: `GET /contest/cycles` lists the ended contests (month, titl... | register Section 7 row (line 1197, copied) and Section 400 |
| #863 | 401 | copied from Section 7 | Figma and docs only, no founder decision needed (CH-F23, Option C: the code is the truth). Fram... | register Section 7 row (line 1198, copied) and Section 401 |
| #864 | 402 | Yes | A17-A: remove a staff account, was "Delete role" `DELETE /admin/staff/:id` removes a staff acco... | register Section 402 and status log line 10888 |
| #865 | 403 | Yes | A17-B: Users > Invite members by email | register Section 403 and status log line 10889 |
| #866 | 404 | Yes | A17-C: images placed inside the article text | register Section 404 and status log line 10890 |
| #867 | 407 | Figma only | A17-D, parts 1 to 5: all Figma frames for Remove staff account, Users / invitations, the Create... | register Section 407 and status log line 10894 |
| #868 | 408 | Yes | CH-Q3: Contest spec 17 repaired, missing month checks, Entries payload; Sections 406 and 407 ca... | register Section 408 and status log line 10897 |
| #869 | 411 | Yes | Leaderboard columns and page height no longer shift when data arrives | register Section 411 and status log line 10919 |
| #870 | 412 | copied from Section 7 | founder agreed the TRN-4M agent's suggestion; stated in the task brief of TRN-4N. (1) The age-p... | register Section 7 row (line 1201, copied) and Section 412 |
| #871 | 413 | copied from Section 7 | founder approved the fix in the task brief of TRN-4O1. (1) A superadmin (an admin only for edit... | register Section 7 row (line 1202, copied) and Section 413 |
| #873 | 414 | copied from Section 7 | TRN-4O2, one entry with numbered lines (BR = stated in the task brief, API = taken from the TRN... | register Section 7 row (line 1200, copied) and Section 414 |
| #874 | 415 | Yes | CH-H54: Contest late start from day 1 to day 15, plus three clean-ups | register Section 415 and status log line 10909 |
| #875 | 416 | copied from Section 7 | TRN-4O3, one entry with numbered lines (BR = stated in the task brief, FR = taken from the TRN-... | register Section 7 row (line 1199, copied) and Section 416 |
| #876 | 417 | Yes | A18-A: follow-ups to remove staff, invitations and article images | register Section 417 and status log line 10913 |
| #877 | 417 | Yes | Founder decision 2026-12-09, recorded as a Decision Log entry in Section 417 (A18-A): an invita... | register Sections 417 (line 5) and 409; no status line |
| #879 | 419 | Yes | All sample content removed; Bants and Community side rails use the real panels; article Comment... | register Section 419 and status log line 10917 |
| #880 | 420 | No code change | Status log cleanup, round two | register Section 420 and status log line 10921 |
| #881 | 421 | Figma only | Figma: Terms, Privacy, Blog, Article and removed-content frames rebuilt to the shipped pages | register Section 421 and status log line 10923 |
| #882 | 422 | Yes | TRN-4P: superadmin password recovery, command and runbook | register Section 422 and status log line 10925 |
| #883 | 423 | Yes | Small fixes: Leaderboard scrollbar and note alignment, Search rail refresh icons, Sports Hub ki... | register Section 423 and status log line 10927 |
| #884 | 424 | copied from Section 7 | Figma and docs only, no founder decision needed (CH-F24, Option C: the code is the truth). Fram... | register Section 7 row (line 1203, copied) and Section 424 |
| #885 | 425 | Figma only | Figma: Search, Notification Centre, Clubs and the fan club page compared with the Dev shots | register Section 425 and status log line 10930 |
| #886 | 426 | Yes | Community layout: Trends left, Fixtures and Suggested right, Messages floating | register Section 426 and status log line 10931 |
| #887 | 427 | Figma only | Figma: profile pages compared with the Dev shots | register Section 427 and status log line 10933 |
| #888 | 428 | Figma only | Figma: profile dialogs, crop frames, Username Review, Create Profile and Muted accounts compared | register Section 428 and status log line 10935 |
| #889 | 429 | copied from Section 7 | founder decision, Figma and docs half of the Community layout round. Frames redrawn to the layo... | register Section 7 row (line 1204, copied) and Section 429 |
| #890 | 430 | Figma only | Figma: Contest page compared with the Dev shots | register Section 430 and status log line 10937 |
| #891 | 431 | Yes | Small fix: kickoff-alert bell says "Match finished" for a finished match | register Section 431 and status log line 10938 |
| #892 | 432 | copied from Section 7 | founder decision, a correction to #886. The header messages icon ALWAYS navigates to /messages,... | register Section 7 row (line 1205, copied) and Section 432 |
| #893 | 433 | Figma only | Figma: Accessibility settings states, Roles Deactivate account rename, opt-out fixes | register Section 433 and status log line 10940 |
| #894 | 434 | copied from Section 7 | founder decision, narrows the floating Messages window and the Messages bar from 360 wide, righ... | register Section 7 row (line 1206, copied) and Section 434 |
| #895 | 435 | QA run, plus one fix | CH-Q4: the Contest late start driven end to end | register Section 435 and status log line 10943 |
| #896 | 436 | No product code change (screenshots) | Web states screenshots, sweep 3: a committed screenshot runner | register Section 436 and status log line 10944 |
| #897 | 438 | Figma only | Figma: Contest family leftovers compared with the sweep-3 shots | register Section 438 and status log line 10948 |
| #898 | 439 | Figma only | Figma: profile family leftovers | register Section 439 and status log line 10951 |
| #899 | 440 | Figma only | Figma A19-D: Notifications, Clubs, pickers; legal / Blog / accessibility rows only partly reached | register Section 440 and status log line 10953 |
| #900 | 441 | Yes | Dependency audit before launch: `npm audit fix` taken, rest accepted | register Section 441 and status log line 10955 |
| #901 | 442 | Yes | Release flow: production follows a new `production` branch | register Section 442 and status log line 10957 |
| #902 | 443 | Yes | Bants profile card shows real data | register Section 443; no status line |
| #903 | 444 | No product code change (screenshots) | A20-A: screenshots for the Competition, Which Club, Club Picker and profile states A19 left | register Section 444 and status log line 10960 |
| #904 | 445 | Yes | Edit Profile: Preferred Club uses the club catalogue picker | register Section 445 and status log line 10962 |
| #905 | 446 | Yes | Muted accounts: a per-person mute list | register Section 446 and status log line 10964 |
| #907 | 448 | Figma only | A20-C: Figma legal, Blog, Article, removed content, Which Club, Club Picker and profile rows | register Section 448 and status log line 10967 |
| #908 | 449 | Figma only | A20-D: Competition results, predict, enter, vote and the measured rows, Figma | register Section 449 and status log line 10969 |
| #909 | 450 | Figma only | A20-H: Muted accounts list, profile menu, Edit Profile club picker, Bants profile card, Figma | register Section 450 and status log line 10971 |
| #910 | 451 | Yes | A21-A: Create Profile uses the club picker, the Bants "You" fallback, three screenshot sets | register Section 451 and status log line 10973 |
| #911 | 452 | Figma only | A21-B: finish the A20 leftovers, Create Profile with the picker, Figma | register Section 452 and status log line 10975 |
| #912 | 453 | No product code change (screenshots) | A22-A: Muted accounts "Load more" tested and photographed | register Section 453 and status log line 10977 |
| #913 | 454 | Figma only | A22-B: Muted accounts "Load more", Figma | register Section 454 and status log line 10979 |
| #914 | 455 | Yes | Media upload fixes and the feed replay cap | register Section 455 and status log line 10981 |
| #915 | 456 | No code change | Grassroots data: future use, intent only, nothing decided | register Section 456 and status log line 10983 |
| #916 | 457 | Yes | Remove keeps the hash for held and rejected post media | register Section 457 and status log line 10985 |
| #917 | 458 | Yes | Premium clean-up A23-A: hover guards, sizes, radii, font tokens | register Section 458 and status log line 10987 |
| #918 | 459 | Figma only | A24-A: Figma Admin Tournaments and Competitions catch-up, PARTIAL | register Section 459; no status line |
| #919 | 460 | Yes | Profile picture and cover upload could spin forever: 60 s limit, clear 401 message | register Section 460 and status log line 10988 |
| #920 | 461 | Figma only | A23-B: Figma Sports Hub / Match Centre text under 12px and two footers, PARTIAL | register Section 461 and status log line 10989 |
| #921 | 462 | Screenshots, plus four CSS font lines | A25-A: screenshots of the admin Tournaments, Competition manage and Sports Hub / Match Centre s... | register Section 462 and status log line 10990 |
| #922 | 463 | Figma only | A26-A: Figma Admin Tournaments and Competitions catch-up 2, PARTIAL | register Section 463 and status log line 10992 |
| #923 | 464 | Figma only | A27-B: Figma Sports Hub / Match Centre text under 12px, 38 frames | register Section 464 and status log line 10993 |
| #924 | 465 | Yes | Profile picture and cover photo update by themselves when the automatic check finishes | register Section 465 and status log line 10994 |
| #925 | 466 | Yes | Staging media-upload check: owner previews blocked by the web CSP, and a rejected file type sho... | register Section 466 and status log line 10995 |
| #926 | 467 | Figma only | A28: Figma Enter and correct a result, 28 frames, plus three leftovers | register Section 467 and status log line 10996 |
| #927 | 468 | Yes | Staging re-check: the profile page did not follow a picture or cover change, and "Choose anothe... | register Section 468 and status log line 10997 |
| #928 | 469 | Yes | The app-shell header avatar follows the signed-in person's own picture change; closes the heade... | register Section 469 and status log line 10998 |
| #929 | 470 | Yes | The Reopen dialog says what reopening does to the next match; A29-A | register Section 470 and status log line 10999 |
| #930 | 471 | Figma only | Figma: the Reopen frames follow the shipped dialog, the old Draft hint line, the FT label at 12... | register Section 471 and status log line 11000 |
| #931 | 472 | Figma only | Figma: the last 25 frames with text under 12px; A30-A | register Section 472 and status log line 11002 |
| #932 | 473 | Yes | One default person-silhouette avatar replaces the initials in every avatar circle in the web app | register Section 473 and status log line 11004 |
| #933 | 474 | Figma only | Figma: the old Flagged Images frames archived, the two small Community text styles raised to 12... | register Section 474 and status log line 11006 |
| #934 | 475 | Yes | Each author's approved profile picture on posts, comments, the post box, club and group member ... | register Section 475 and status log line 11007 |
| #935 | 476 | Yes | A private profile shows its approved picture again, on the private card and on every list that ... | register Section 476 and status log line 11009 |
| #936 | 477 | Yes | People search results and Suggested people rows now link to the person's profile | register Section 477 and status log line 11011 |
| #937 | 478 | Yes | Staff can disable and enable a club from the admin Clubs screen, never delete it; CH-H57; regis... | register Section 478 and status log line 11017 |
| #938 | 479 | copied from Section 7 | Figma and docs only, no founder decision needed (CH-F25, Option C: the code is the truth). Fram... | register Section 7 row (line 1207, copied) and Section 479 |
| #939 | 480 | copied from Section 7 | QA run, no founder decision needed for the three fixes (each restores what CH-H57 describes). O... | register Section 7 row (line 1208, copied) and Section 480 |
| #940 | 481 | copied from Section 7 | Founder decision 2026-12-17 on the five clubs-QA leftovers of #939, built as decided (CH-H58). ... | register Section 7 row (line 1209, copied) and Section 481 |
| #941 | 482 | copied from Section 7 | Figma and docs only, no founder decision needed (CH-F26, Option C: the code is the truth). Fram... | register Section 7 row (line 1210, copied) and Section 482 |
| #942 | 483 | Yes | CH-H59: joined clubs come from a dedicated route, no client limit; roster refresh on Join and L... | register Section 483 and status log line 11033 |
| #943 | 484 | Yes | W3-H follow-up: opt out of an accepted fixture, new `cancelled` status | register Section 484 and status log line 11039 |
| #944 | 485 | Yes | The account deletion wait: cancel by signing in, admin Active refused, suspended-while-waiting ... | register Section 485 and status log line 11041 |
| #945 | 486 | Yes | Purging the edge copy of a deleted published file, and its start-up check | register Section 486 and status log line 11042 |
| #946 | 487 | Yes | A33-A: wording for the follow, fixture, deletion-wait and sign-up screens; deletion-cancelled b... | register Section 487 and status log line 11043 |
| #947 | 488 | No product code change (screenshots) | A32-A: screenshots of the Sports Hub list states and the admin screens, no product code | register Section 488 and status log line 11045 |
| #948 | 489 | Yes | Who may correct a child's date of birth; two confirm steps in the admin app | register Section 489 and status log line 11046 |
| #949 | 490 | Yes | The Follow button label in lists, and who appears in Suggested | register Section 490 and status log line 11047 |
| #950 | 491 | Yes | A33-C: no start or score buttons on a waiting fixture; "the organiser of {team}"; deletion-requ... | register Section 491 and status log line 11048 |
| #951 | 492 | Figma only | A33-B: Figma frames for the follow, fixture, deletion-cancelled, admin deletion-wait and email ... | register Section 492 and status log line 11049 |
| #952 | 493 | Yes | The unsigned-cursor grace period is over and its code is deleted; stale link-token comments cor... | register Section 493 and status log line 11050 |
| #953 | 494 | Figma only | A32-B: Figma matched to the A32-A shots: Sports Hub list frames, admin frames, two copy differe... | register Section 494 and status log line 11052 |
| #954 | 495 | Yes | Club and group member lists are shown to members; one daily limit on how many different under-1... | register Section 495 and status log line 11053 |
| #955 | 496 | Figma, plus a code follow-up on two admin pages | A32-C: Figma admin comparison, rest: three admin lists drawn, five small fixes, string sweep; f... | register Section 496 and status log line 11055 |
| #956 | 497 | Yes | A32-D: admin load errors say Try again; causes of three admin screen differences | register Section 497 and status log line 11057 |
| #957 | 498 | Yes | CH-H60: a manual Refresh button on the admin Clubs list | register Section 498 and status log line 11059 |
| #958 | 499 | copied from Section 7 | Figma and docs only, no founder decision needed (CH-F27, Option C: the code is the truth). Six ... | register Section 7 row (line 1211, copied) and Section 499 |
| #959 | 500 | Figma only | A32-E: Figma, 37 admin frames drawn that had none (32, then 5 more tournament detail frames); a... | register Section 500 and status log line 11063 |
| #960 | 501 | Yes | A32-F: web Competition error buttons say Try again | register Section 501 and status log line 11064 |
| #961 | 502 | Figma only | A32-G run 1: Figma, 39 admin dialog and confirm frames drawn in seven families; 12 web Competit... | register Section 502 and status log line 11065 |

## 3. Numbers left out, treated as unused, or not touched

| # | Decision | Why and how checked |
|---|---|---|
| #855 | **left out** | The only place naming it as a Decision Log entry is `docs/status-log-leftovers-report.md` ("Decision Log #855, register Section 393"), the number A15 had when first opened. The register (Section 393) and the status log give the same pass **#860**. So #855 names an entry that elsewhere on main has another number; I did not guess which is right and did not add a row. Searched: `grep -rnE '#855'` over `docs`, `services`, `apps`, `packages`, `.github` and `CLAUDE.md`; the other hits are TRN-4L2's own account of its first numbering (Section 398, its report) and pull request numbers in `docs/copy-pass-records-report.md`. |
| #860 | **not touched** (already has a Word row and a Section 7 row) | Two meanings on main: TRN-4L2 (Section 398, the Word row, the TRN-4L2 report) and A15 (Section 393 first bullet, status log line 10881, which says "register Section 398"). Out of scope to renumber; recorded in #962 and in a dated pointer on the #860 Word row. The founder needs to decide which entry keeps #860. |
| #871 | **added** (the brief expected it unused) | Not unused: the register Section 7 row for #871 (TRN-4O1, B-462), status log line 10907, `docs/trn-4o1-report.md` ("Decision Log #871") and code comments in `apps/admin/src/api/adminStaff.ts`, `adminAuth.ts` and `services/api/src/modules/admin-staff-roles/README.md` all give it to TRN-4O1 with one meaning. (Register Section 413's heading and first bullet say #878 for the same entry; see #878.) Section 7 row copied into the Word table. |
| #872 | **treated as unused** | No place names it as a Decision Log entry. `docs/trn-4o2-report.md` line 5 lists "#870 to #872" only as numbers held by open pull requests 1238 to 1242 (they merged as #870 and #871); Section 417 says A18-A "took #870, #871" when first opened. Searched: `grep -rnE '#872'` over `docs`, `services`, `apps`, `packages`, `.github` and `CLAUDE.md`; the only hit besides the heading I wrote is that report line; no Update section, status line or report owns it. |
| #878 | **left out** | Two meanings: Section 413 (TRN-4O1, staff password recovery, API) says "Decision Log #878" in its heading and first bullet; Section 418 (Settings Accessibility, Reduce motion and Increase contrast), `docs/web-accessibility-preferences-report.md` and status log line 10915 give #878 to Accessibility. Section 422 also mentions #878 as a reference. TRN-4O1's other records say #871. |
| #906 | **left out** | Two meanings: Section 447, its report and status log line 10965 give #906 to Figma A20-B; status log line 10959 gives "Decision Log #906, register Section 447" to the Bants profile card, but Section 443 and `docs/bants-profile-card-report.md` give that card **#902** (which was added from them). |

Of the numbers added, #876 and #877 share Section 417 (A18-A, "Decision Log #876 and #877"): #876 is the A18-A follow-ups; #877 is the founder decision on accepted invitations (built in Section 409, recorded in Section 417 line 5); each has one meaning. #834, #841, #851 and #852 were the A14-C duplicate renumbering; the register and status log agree on the result (#834 A12-M1, #841 A12-D5, #850 A12-M2, #851 A12-D3, #852 A14-C), so each has one meaning.

## 4. Decision Log and Section numbers taken

- Decision Log **#962**, register **Section 503**, no B-ID. It records this pass with numbered lines: (1) range added, (2) count, (3) numbers left out and why, (4) the note "Decision Log docx rows stop at #679" was out of date (the docx stopped at #860), (5) numbers still absent, (6) append only. The same entry is the last row of the Word table, a Section 7 row and Section 503; one dated pointer was appended to the #860 Word row (the Word file now has a #827 row; its register section is 398). No other existing Word row was changed.
- The note "stop at #679" lives in register Section 304 and `docs/trn-2a-report.md`. Neither was edited (the brief allows only new Section 7 rows, the new Section and the header and status-log lines); the correction is in line 4 of #962 and Section 503.
- The Section 7 heading now reads "Decision Log #367-#962 coverage (every number in that range except #638, #661, #662, #664, #670, #679, #736, #776, #800-#802, #855, #872, #878 and #906, ...)", which is the true gap list after this pass.
- `docs/project-status-log.md`: one bullet appended. `CLAUDE.md` not changed (its status section only points to the log).

## 5. Proofs

### 5.1 Docx against `git show origin/main:` of the same file

Command: a script that loads both zips, compares every part, then compares all ten tables cell by cell and every body paragraph. Output:

```
testzip new: None | orig: None
same part list & order: True
parts that differ: ['word/document.xml']
entry metadata equal: True
table counts 10 10
table 0 text-equal: True
table 1 text-equal: True
table 2 text-equal: True
table 3 text-equal: True
table 4 text-equal: True
table 5 text-equal: True
table 7 text-equal: True
table 8 text-equal: True
table 9 text-equal: True
body paragraphs text-equal: True 246
rows 816 -> 954
existing rows changed: ['#860']
  col 3 old is prefix of new: True | appended:  2026-12-21 pointer (append only, added by #962): the Word file now has a #827 row, so the sentence in this row's decision text that it has none is out of date; and this entry's register section is 398 (Section 393 is A15, which Section 393 and one status log 
new rows: 138
dups: [] | sorted: True
absent 1..962: [293, 294, 638, 670, 736, 855, 872, 878, 906]
all rows 4 cells: True
order of existing rows kept: True
```

The ten tables are the Decision Log (table 6, index from 0) and nine others; the other nine and all 246 body paragraphs are text-equal. Everything before and after the Decision Log table in `word/document.xml` is also byte-identical. The only changed existing row is #860, and only by text appended to its Status cell (the old text is a prefix of the new). All 138 added rows copy the four-cell, same-width layout of the #860 row (cell widths 500, 4700, 1850, 2300; no run or paragraph formatting).

### 5.2 Decision Log table after the pass

954 rows (header and 953 data rows). No duplicate number; numeric order. Numbers absent from #1 to #962: **#293, #294, #638, #670, #736** (known earlier gaps) and **#855, #872, #878, #906** (this pass's own list). Nothing else is absent.

### 5.3 Register against `origin/main`, positionally

`difflib.SequenceMatcher` over the two line lists gives exactly three non-equal blocks: (1) the Section 7 heading line (replaced); (2) 97 Section 7 rows inserted after the old last row (#958): the 96 new rows in numeric order, then #962; (3) the new Section 503 (11 lines) inserted at the end. No other line changed. Section 7 has 582 rows; the only duplicate number is #817, which was already duplicated on `main` (not touched). The 96 new rows each have the three columns of the table.

### 5.4 Version consistency

`docs/check_version_consistency.py` does **not** exist in the repo (`ls` says no such file; `find` over the repo finds nothing named `check_version_consistency*`). Not run. The docx version in its name (v1.7) was not changed.

### 5.5 Not run

No jest or vitest suite, e2e, integration test, root `npm test` or build (docs only). The docx was not opened in Word; it parses as XML and `zipfile.testzip()` is clean. Nothing here strained the machine.

## 6. Found, not changed

- **#860 has two owners** (section 3). The Word row #860 also names "Section 393" in its Status cell; TRN-4L2's own section is 398. The appended pointer says so.
- Word rows #806 and #813 still say the docx has no #806 / #810 row; both rows exist (stale before this pass). #860's text "The Word file has no #827 row" is now stale; the pointer says so.
- Many register Update sections say "the Build Plan docx has no #N row" or "the docx is not edited here, matching #860 onward" (for example Sections 459 to 502). Those sentences are now out of date for the numbers in this pass; #962's forward-pointer line says so once instead of editing each section.
- Section 7 rows #825, #870, #871 and #875 contain a stray ` | ` inside their text, which makes a markdown reader see four columns. The Word rows copy the text as written. Section 7 also has two rows for #817.
- Status log line 10959 (Bants profile card) says #906 where Section 443 and its report say #902; line 10894 (#867) says Section 405 where the register has Section 407.
- The register's Section 1 Waves table is still not updated (as in earlier passes).
