# CH-F6: profile, guardian and grassroots frames follow the shipped pages (2026-12-02)

Branch `figma-profile-guardian-grassroots` from `c33682d`. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, Light mode. Decision Log #674, register B-373, Section 248. Figma and docs only, no application code. (An earlier Home polish pass, #643, also used the label CH-F6.)

Source: the merged web pages (code wins), checked against screenshots of a local build with a mocked API.

## Found while taking screenshots: production CSS bug on main (not fixed here)

`apps/web/src/pages/signup/SignupSplitScreen.css` is missing the closing brace of its `@media (max-width: 960px)` block (it belongs just before `.signup-split__back {`, near line 58). It came with `ba3919b` (Auth round A, #667, PR #1042). Stylesheets bundled after it end up inside the media query, so above 960px at least `.consent-page`, `.consent-card` and `.notif-page` render unstyled. The brace was added temporarily for the reference screenshots, then reverted. **Needs a code fix.**

## Added (128 frames, named `<Area> / <State> / Desktop|Mobile`)

All ids below are desktop/mobile.

**Profile (52)**, `7586:`, x=8400 and x=17900, from y=77200.
- Own Posts: Populated 117178/117371, Loading 117475/117641, Empty 117718/117882, Error 117957/118123, Load more 118200/118395, Load more error 118501/118698
- Own Media, same order: 118806/119001, 119107/119273, 119350/119514, 119589/119755, 119832/120029, 120137/120336
- Other Posts: 120446/120615, 120695/120837, 120890/121030, 121081/121223, 121276/121447, 121529/121702
- Other Media: 121786/121957, 122039/122181, 122234/122374, 122425/122567, 122620/122793, 122877/123052
- Minor, guardian contact line: own 123138/123336, other person 123445/123617

**Team roster (36)**, `7587:`, x from 6000, from y=37800.
Join (adult) 121048/121209, Join (under 18) 121281/121443, Request waiting 121516/121679, Waiting for guardian 121753/121917, Invited 121992/122156, Member 122231/122397, No players 122474/122609, Loading 122655/122796, Could not load 122848/122982, More players 123027/123190, Organiser 123264/123490, Remove confirm 123627/123851, No username found 123986/124209; errors: team full 124343/124568, 10 teams 124704/124869, 20 invitations 124945/125172, too many invitations 125310/125537, cannot invite 125675/125902.

**Guardian (38)**, `7588:`, x=17600 onwards, from y=8400.
- Team approval: Ask 123545/123570, Loading 123595/123610, Approved 123625/123641, Declined 123657/123673, Link expired or used 123689/123705, Could not load 123721/123736
- Reinstatement: Request form 123751/123774, Email missing 123797/123821, Too many attempts 123845/123869, Sent 123893/123910, Checking the link 123927/123947, Could not check 123967/123984, Link expired 124001/124020, Window closed 124039/124056, Reinstated 124073/124090, Consent not given 124107/124124, Consent screen with notice 124141/124261
- Consent confirm refused: reinstatement pointer 124381/124499, contact support 124617/124735

**Notification Centre (2):** one frame each with all five roster rows, `7589:123370` and `7589:123544`, at y=200500.

## Changed (21 frames)

Each was first copied to `ARCHIVED — <name> (before CH-F6)` at y=562000.

| Frame → backup | Change |
|---|---|
| 756:6433→7583:115694, 7490:100271→116300, 7490:100999→116911, 5821:9068→117941, 7490:101732→118266, 7490:102332→118594 | Standings column headings 10px→12px |
| 6508:21321→7583:117525, 6514:21296→118927 | Commentary badges 11px and 10px→12px (badge column 128 on desktop). Uppercase kept |
| 6747:29709→7586:123700 | Mobile Media grid replaced by post cards |
| 7015:58750→7586:123747, 7015:58577→124419 | Private-profile view redrawn: header card, Follow, tinted note |
| 6402:18078→7586:124850, 6404:18180→124917 | Register your team (header and both empty states), My teams and invitations (hidden when empty or when its read fails), empty copy |
| 6373:17444→7586:124983, 6379:17751→125086, 6374:17501→125183, 6379:17868→125202 | Players section and Join this team added |
| 5488:7206→7588:123370, 5501:8289→123412 | Declined screen reduced to the shipped card with the reinstatement link |
| 6654:91→7588:123454, 6654:26816→123481 | Reinstatement hint and link added; tag chip hidden |

**Hidden, not deleted:** 6747:29746; 7015:58751, 58841, 58578, 58582, 58585; 6404:18169, 18179, 18284, 18293; 6373:17636; 6379:17867, 17964; 6374:17603; 5488:7218; 5501:8301, 8331; 6654:104, 26829.

## Comparisons and what could not be matched

- The brief expected other-profile frames to show "Guardian contact" already. None did; it is drawn for both own and other.
- Older desktop profile frames (for example 6747:29094, 29291, 29445, 7016:59292) draw three columns with rails; the shipped page is one column. Left unchanged. Older mobile Posts and Saved frames also keep an app bar and equal-width tabs; the new set follows the shipped left-aligned tabs. The Saved tab is unchanged.
- Match Centre frames held 10px and 11px text, not only 11px.
- Not drawn: "You have 20 requests waiting…", "Couldn't load more players.", roster search errors, and success messages other than "Your request has been sent.".
- Under 12px: none in the new frames. The roster Verified badge is drawn at 12px where code has 10px. The changed grassroots frames keep older 8.5–11.5px badge, pill and venue text; `GrassrootsPage.css` still ships some at 10–11px.
- Mobile targets under 44px: inline text links only (guardian email 17px, "Report incorrect details" 21px on the cloned consent screen). Badges and avatars are not targets.

## Standing checks

- Admin baseline (djb2-xor, first 2027 ids without 7230:71662): **1857274486, unchanged**.
- Sports Hub baseline (FNV-1a, first 2057 ids): **a33a8789, unchanged**.
- Top-level count 2348 → 2497 (128 new, 21 backups). New frames: no overlaps, at least 80px from neighbours, no unbound solid fills or strokes outside component instances. No new colours or variables. Nothing deleted.
- Not touched: sign-in badges, tablet, dark mode, admin frames. All names and handles are invented.

## Copy drawn that the code tags [COPY PENDING LEGAL REVIEW]

The tag text itself is not in any new frame.
- My teams: "Waiting for your parent or guardian".
- Roster: the under-18 join line, the waiting-for-guardian line, "Anyone signed in to Soccernity can see this list.", "You approved this. Waiting for final confirmation.", the invite-adults line.
- Guardian team approval: all page copy (heading, paragraphs, approved, declined and expired states).
- Reinstatement: the hints after decline and withdrawal, the consent-screen notice, reinstated, consent not given, request form body, sent, link can't be used, window closed.
- Consent confirm: the server's reinstatement-pointer message.

## Records

The Decision Log table in the Build Plan has no rows for #665–#673 (those PRs recorded their decisions in the register only). Only #674 is added here.
The register size line and wave totals were already behind (B-359 to B-372 were never counted); they are raised by one for B-373 only.
