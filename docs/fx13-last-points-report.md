# FX13: the last points before launch

Branch `fix/fx13-last-points`, cut from `origin/main` at `4c88c591f3e586e236602e625a383b689b9bc41a`. Synthetic data only.

## Item 1. Suggested shows only finished profiles (founder decision 2026-12-26)

**Cause, confirmed in code.** `getSuggestedUsers` (`services/api/src/modules/users/users.service.ts`) had no condition on
the username, and `resolvePublicName` (`public-name.util.ts`) shows an account with no username as "Soccernity member".

**Change.** The query now asks for `username: { not: null }`, for every caller. It is part of the query, so `limit`
still counts named people. Every other rule is as it was (visible author, blocks, already followed, no under-18s for
adults). Follower, following and member lists are unchanged. The method comment and the module README record the rule.

**Tests.**
- `users.service.spec.ts`: a new test for an adult, a child and an unreadable caller (the username condition and the
  unchanged `take`). The existing query expectations include the condition, and the sample rows now have a username.
- `e2e/tests/92-l-people-search-suggested.spec.ts`: one new test. Three accounts with no username are the newest, and the
  adult and the under-18 caller still get three named people.
- No other existing spec needed a username given: the others that open Suggested build their accounts with
  `verifiedAccount`, which already sets one.

## Item 2. Activity log, emergency contact shown

**Cause, confirmed in code.** `readableNotes` (`apps/admin/src/api/adminActionLog.ts`) had no case for
`tournament.match_contact_revealed`, so the stored `player=<id> reason=<typed>` was printed.

**Change.** The screen reads it as `Player: <id>. Reason given: <typed>`. What is stored is unchanged. A note in another
shape is shown as stored. The note holds no contact detail and the screen adds none.

**Tests.** `apps/admin/src/pages/activity/auditLog.test.tsx`: the sentence, a reason with `;`, `=` and a line break,
other shapes shown as stored, other kinds of row untouched, and the Notes column on screen.
`e2e/tests/89-f-contact-reveal-withdrawal-finish.spec.ts` expected the old on-screen text in one test (F20) and now
expects the sentence. Its checks of the stored note are unchanged.

## Item 3. Moderation queue, text on the right tab

**Cause, confirmed in code.** `ModerationQueuePage.tsx` drew both the appeals paragraph and the four decision paragraphs
with no condition on the tab.

**Change.** The appeals paragraph shows only on Appeals. "Remove Content hides", "The person who reported is emailed",
"The reported person gets a notice" and "Reports made from Contact enquiries tell nobody." show only on Open Reports.
"Reported content and the reporter are shown by id" stays on both.

**Tests.** `moderation.test.tsx`: what each tab shows and does not show, and the text swapping when the tab changes.

## Item 4. Moderation queue, one sentence

**Confirmed in code first.** In `ModerationService.actionReport`, `warning_issued` and `dismissed` write the report row
(status, action, reviewer, times), the in-app notices and the action log row. After that, the reporter is emailed, and for
a warning the guardian of an under-18 is told. Neither writes to the reported account or content. As with every decision,
the report stops being open.

**Change.** The sentence now reads "Warn User and Dismiss Report record the decision and change nothing on the reported
account or content." Who is notified is unchanged.

**Tests.** `moderation.test.tsx` checks the new sentence and that the old one is gone.

## Item 5. Followers and following lists

**Cause, confirmed in code.** `.profile-follow-list__link` (`apps/web/src/pages/profile/ProfilePage.css`) had
`text-decoration: none` and underlined only on hover.

**Change.** Underlined at rest, in the text colour, with a 2px offset. No new colour. The tap target was already 44px by
44px and stays so. The hover rule is removed because it added nothing.

**For the founder.** The web app shows followers and following lists only on your own profile (`/profile?list=followers`
and `?list=following`). Another person's profile (`/users/:id`) has no such list, so there was nothing else to change. No
new screen was built. A later list that uses the same class gets the underline.

**Tests.** `apps/web/src/pages/profile/followListLinks.styles.test.ts` (underline at rest, 44px, no new colour). The
links themselves and their height at 390px are in `e2e/tests/92-k-user-profile.spec.ts`.

## Item 6. Spec timing

**Method.** A script read every spec with the TypeScript parser, following local and `e2e/support` helpers, and listed
each place where a page action is followed by a read of stored state with no response wait or poll between: 821 places
(10 more in specs 89-e to 90-e were found when reads through a local wrapper were counted too). Each was judged against
the app code. A screen check counts as waiting only if the app shows that state after the request is answered.

No place turned out to be a product problem. No assertion was weakened, and no fixed sleep or retry was added. One of
the new waits showed that a test in spec 45 is out of date (see "Spec 45, the inactive room" below).

### Changed

| Spec | Where | What it waits for now | Why the old wait was not enough |
|---|---|---|---|
| `42-b062-notification-filters-muted` | six switch presses (new `pressAndSave`) | the `PATCH /notification-settings` answer, 200 | the switch changes at once and stays enabled while saving |
| `41-b061-privacy-leaves` | four presses (new `pressAndSave`) | the `PATCH /users/me/settings` answer, 200 | the radio or switch changes before the save is answered |
| `45-b117-bants-open-forum` | two posts (new `pressPost`) | the `POST /banter-rooms/:id/posts` answer, 201 | the typed words are already in the composer (a `textarea`), so `getByText` matches before the answer |
| `59-b309-media-uploads-switch` | the text post with uploads off | the `POST /posts` answer, 201 | the same |
| `62-b042-bants-attachments` | the text post with uploads off | the `POST /posts` answer, 201 | the same |
| `89-a-2-admin-detail-setup` | A30, saving the later start date | the tournament `PATCH` answer, 200 | every screen check is true as soon as Save is pressed |
| `91-e-verify-first-signup` | e1, "no account" and "sign-in refused" | moved below the existing waits for the pending row and the email | sign-up does its work after the 202 |
| `93-d-talents` | saving a slot headline | the slot `PATCH` answer, 200 | the box already holds the typed words |

In `42`, the last press of the failed-save test (putting the switch back for the next test) waits too. The press whose
request the test aborts is left as it was.

### Checked and left

Line numbers are the action lines in the files at `4c88c591`.

**The screen state waited on appears only after the answer** (success or refusal message, navigation, or a list read
again from the response):
01:74; 02:117; 03:267; 04:54,137,203; 05:49,131,140,188; 07:69; 08:299,363,409,436,467,507,521,528,550,554,575,637;
09:204,323; 14:115; 17:195,248,256,261; 18:107,109,111,116,222,275; 20:96,146,249,286; 21:50,149; 22:113,120,165;
24:249,273,342,372,408; 25:106,134,150; 26:144; 29:74,109,170,194; 30:251,286,323,350; 31:107,129,164,196; 32:107,145;
34:152,189,253; 35:99; 36-b064:118; 36-b066:97; 37:75,115,123; 38:146; 39:128,184,214,247,266,308,326,336;
43:119,131,165,186,201; 44:110,142,160; 45:103,111; 46:90,101,131,154,205; 47-web:116,126,143,207; 47-admin:181;
49:130,163,182; 50-b286:132,180,222; 52:68; 53:92,152; 54:74,129; 55:192; 57:48; 58:58,104,134; 59:191; 62:83; 63:127;
64:100; 65:105,161; 66:110,150; 70:78,102,110,120; 71:75; 73:63,102,122; 86:108,126; 88:89; 89-a-1:487,496,527,676,714;
89-a-2:204,243,273,280,286,311,385,486,495,507,515,539,556,571,577,622,714,753,944,952,971,976;
89-b:373,408,416,431,460,494,566,706,732,755,772,782,966,978,1054,1130,1140,1159,1195,1212,1244,1358,1374,1832,1869,1879,1949;
89-c:446,542,720,773,909,922,999,1303,1407,1514; 89-d-1:319,425,437,488,530,572,586,719,732,767;
89-d-2:480,524,571,607,652,711,730,750; 89-d-3:378,509,523,548,555;
89-e-2:208,304,309,337,365,410,436,465,484,558,680,686,767,817; 89-e-3:657,754;
89-e-draw:142,153,228,302,308,326,341,371,485,518,537,572,841,874,917,927,987,1002,1042,1062,1076,1091,1117,1122,1126,1181,1190,1215,1227,1243;
89-f:601,637,647,726,754,780,1999,2136,2176,2209;
89-g:604,619,629,649,665,678,712,730,735,749,754,768,807,833,1992,2036;
90-a:73,105,126,215,249,285,314,359,382,430; 90-c:100,115,137,153,177,190,207,220,256,283,288,327,337,377,713;
90-d:120,274,340,393,471,493; 90-e:260,282,336,355,408,438,458,541,565,621,691,723,804,831,866,947,961,992;
91-a:148,200,275,404,466; 91-b:386,450,608,657; 91-c:290,330,352; 91-d:176; 91-f:87,262,301,408;
91-h:166,210,360,396,439,462,509,538,572,594,599,629,700,723,799,841,894,914,949,981,1038;
91-i:101,142,179,190,230,235,257,288,315,330,365,381,384,393,484,504,577; 91-j:268,279,286,301,321,326,341;
91-l:107,116,136,143,219,232,249,273,276,298,315,324,352,512,622; 91-n:317,339,397,419,529;
92-a:129,162,217,243,248,252,266,299,316,325; 92-d:454,480,523,555,650,727,810,955;
92-e:222,252,283,400,414,427,441,462,514,912,931,955,1013,1224,1306; 92-j:119,123,127,137,155,191,220;
92-k:132,138,173,328,336,355,363,379,389,421,442,516; 92-l:221,322; 92-n:222,274,287,355,361,457,468,488,508;
92-o:139,264,323,352,368,399,420,447,478,516,525; 93-b:65,128,143,146,248,289,297; 93-c:165,214,231,314,325;
93-d:185,231,297,327,355,444; 93-e:196,334,383,401,463,472,556,595; 93-f:91,114,156,172; 93-g:365; 93-h:46,67.

**The message shown is itself the refusal, or the action sends no write** (server refusal, client-side check, Cancel,
Escape, Keep, Close, opening a dialog, a disabled button, a link, typing, choosing a file):
07:36,57; 08:357,386; 15:228; 17:235; 18:253; 20:90,238; 21:119; 22:150,159,257; 24:335; 25:101,173; 29:140,162;
30:244,315; 31:99; 34:243; 35:85,157; 37:65,144,180; 38:158,317,363; 39:163; 43:154; 44:98,190; 46:84,199; 47-web:171;
50-b286:102,211; 53:78,145; 54:59,109; 55:121,243; 57:43; 64:168; 65:98,152; 66:103; 86:78; 89-a-1:394,455,478,690;
89-a-2:340,346,377,521,526,533,607,612,698,707,734,930,937; 89-b:693,697,1348,1351,1930,1938,2159;
89-c:393,1294,1390,1395; 89-d-1:305,395; 89-d-2:382,465,559; 89-d-3:363,493; 89-e-2:320,329,356,456,461,666,753;
89-e-3:653,662,750; 89-e-draw:285,295,837,867,894,1037,1038,1056,1072,1087,1103,1114,1169,1172;
89-f:570,592,705,712,1978,1987,2054,2119,2126,2273; 89-g:640,645,674,707,800,1981; 90-a:135,262,267,396;
90-c:359,367; 90-e:250,417,428,611,615,681,685,819,984,987; 91-a:124; 91-b:417; 91-f:105; 91-h:434,1047; 92-a:111;
92-b:199; 92-d:434; 92-f:226,426; 92-j:107; 92-k:413,476,508; 93-c:187,194; 93-d:293,323,351,429,441;
93-e:330,452,457,528,538,580; 93-g:241,361.

**The request is stubbed or aborted in the browser**, so nothing reaches the server:
41:99,144; 43:178; 48:117; 49:221; 86:99; 89-c:698,711,841,902,1509; 89-d-1:483; 91-l:489; 91-n:413; 92-d:509;
92-e:924; 92-n:305,328; 92-o:319; 93-b:84,284; 93-e:379,496; 93-f:259.

**Only a sign-in, page load or read before the check**, or the state comes from API calls already awaited:
08:696; 09:333; 22:203; 27:324; 48:187; 86:186; 89-a-1:263; 89-a-2:1166; 89-b:296,327,623,862,1228,1753; 89-c:1466;
89-d-1:194,249,497,549,599; 89-d-2:140,402; 89-d-3:271,428,455; 89-e-2:852; 89-e-3:190,538; 90-a:331; 90-b:196,337;
90-d:130; 90-e:312,1035; 91-f:64,387; 91-m:298,665; 92-d:216,304,376,400,596,675,689,740,770;
92-e:186,535,571,693,1098,1126,1272,1331; 92-f:469,491; 92-j:242,267; 92-k:191,203,455; 92-l:126,139; 92-n:269,400.

**Already waits for the response or polls:** 68:95; 89-a-1:720; 89-a-2:744; 90-d:157; 92-d:876; 92-o:187; 93-g:92,132.

**No account exists until the emailed link is opened**, by design: 01:23; 02:40.

**Written in the same transaction as a row already checked:** 22:224 (the notification count after dismissing an enquiry
report).

**Nothing to wait on:** 09:165 (counts after a repeat sign-up, which is answered before its background work runs, and
the local stack sends no other signal). The check is that nothing was added, so timing cannot fail it. It could pass
before that work has run.

## Spec 45, the inactive room (rewritten on the founder's decision)

The test "an inactive room shows the grey dot and the Inactive pill, and can still be posted in" expected a new post.
With the wait added for item 6 it failed: the post was answered **403**, not 201.

The product was following its rule: an inactive room takes no new posts (`services/api/src/modules/banter/README.md`,
"Inactive rooms"; `banter-room-active.util.ts`, `assertBanterRoomActive`), and `92-n` tests the refusal. The spec was
out of date (already noted in `docs/qa-prelaunch-q5-report.md`). It had passed only because `getByText(text)` matched
the composer before the server answered.

The founder agreed to rewrite it. It is now "... and refuses a new post": it expects the 403, the server's sentence
under the composer, no post card and no stored post. It keeps the dot, pill, open composer, membership and 390px checks.
The product is unchanged.

**Related, not changed.** `92-n` (tests around lines 380, 487 and 537) checks a new post only with `getByText`, which the
composer satisfies before the answer. No stored-state read follows, so it is outside item 6, and it cannot fail a run.

## Dispatches

All on the branch through "E2E Playwright (on demand)". The first two ran at `07b40a04`. After them the only spec or
code change is the spec 45 test, run again at `4a0ee78`; the other later commits change this report only.

| Run | Filter | Passed | Failed | Skipped or did not run | Test minutes |
|---|---|---|---|---|---|
| [51948143391](https://github.com/Tracymao/soccernity-mvp/actions/runs/51948143391) | 41, 42, 45, 59, 62, 89-a-2, 89-f, 91-e, 91-j, 92-k, 92-l, 92-m, 92-o, 93-d | 264 | 1 (spec 45, above) | 1 (after it) | 14.2 |
| [51950003493](https://github.com/Tracymao/soccernity-mvp/actions/runs/51950003493) | 08, 18, 20, 22, 26, 27, 28, 34, 47-b284-admin, 50-b286, 50-ch-q2, 51, 52, 53, 54, 55, 56, 58, 60, 64, 65, 66, 76, 81, 89-d-3, 93-a, 93-h, 93-i | 198 | 0 | 0 | 27.3 |
| [51954603912](https://github.com/Tracymao/soccernity-mvp/actions/runs/51954603912) | 45-b117-bants-open-forum | 3 | 0 | 0 | 0.6 |

Per file, run 51948143391: 41: 6 passed. 42: 5. 45: 1 passed, 1 failed, 1 did not run. 59: 7. 62: 3. 89-a-2: 31. 89-f: 57.
91-e: 24. 91-j: 13. 92-k: 26. 92-l: 19. 92-m: 13. 92-o: 41. 93-d: 18.

Per file, run 51950003493: 08: 26. 18: 8. 20: 7. 22: 7. 26: 6. 27: 6. 28: 4. 34: 7. 47-b284-admin: 5. 50-b286: 6.
50-ch-q2: 8. 51: 8. 52: 4. 53: 5. 54: 4. 55: 9. 56: 3. 58: 3. 60: 8. 64: 5. 65: 4. 66: 5. 76: 3. 81: 5. 89-d-3: 9.
93-a: 27. 93-h: 3. 93-i: 3.

Where each item's specs pass:

- Item 1 (Suggested): 92-l, 92-k, 92-m and 92-o in run 51948143391.
- Item 2 (Activity log): 89-f in run 51948143391, and the other Activity log specs in run 51950003493.
- Items 3 and 4 (Moderation queue): the Moderation queue specs in run 51950003493.
- Item 5 (follower lists): the followers and following specs in run 51948143391.
- Item 6 (spec timing): every changed spec passes in run 51948143391, and spec 45 in run 51954603912.

Also matched by the search for Suggested, followers and following, and not dispatched: 89-a-1 ("Suggested" there is
about tournament stages) and 91-a, 91-i, 91-k (they read the lists through the API only and open neither screen).

## CI on the pull request

"build-and-test" passed at `07b40a04`. At `640f0f4`, which changes this report only, one web unit test failed on the
first attempt: `apps/web` `DeletionCancelledBanner.test.tsx`, "Close takes it away" (5251 passed, 1 failed, 28
skipped). This branch does not change that test or the banner. It failed 1 of 3 runs of that test alone in the
container, then passed every later run. The likely cause, from reading the code and not proven, is that the test can
click before the banner has subscribed to its state. The fix is outside the files this task may change, so it is not
made here. The failed job was run again once.

At `640cd44`, also a report-only change, a different web unit test failed: `LeaderboardPage.test.tsx`, "lists Your club
first, then Clubs, and any club filters the board with the keyboard" (5251 passed, 1 failed, 28 skipped). This branch
does not change that test or the leaderboard. The file run alone in the container failed 1 of 5 times, on another test
in it ("closes on Escape without choosing"), after about the default one second wait for the club options. It reads as
a timing failure in that file. No change is made here.

## What was not run

- No full Jest or Vitest suite, no root `npm test`, no build and no Playwright run in the container. CI on the pull
  request runs the unit and API end-to-end suites.
- In the container: the API users tests (125), the admin Activity log and Moderation files, the web profile files, and
  `tsc --noEmit` in `services/api`, `apps/admin`, `apps/web` and `e2e`. eslint ran on the changed files of the first
  three; no eslint setup covers `e2e`.

## For the UI/UX session (Figma)

1. **Suggested (Search and the Community right rail).** No more "Soccernity member" rows. Only people with a username.
2. **Admin Activity log.** "Emergency contact shown" notes read "Player: <id>. Reason given: <typed>".
3. **Admin Moderation Queue, Open Reports.** The appeals paragraph is gone from this tab.
4. **Admin Moderation Queue, Appeals.** The four decision paragraphs are gone from this tab.
5. **Admin Moderation Queue, Open Reports.** "Warn User and Dismiss Report record the decision and change nothing on the
   reported account or content."
6. **Web, your own Followers and Following lists.** Each name (not your own row) is underlined at rest.
