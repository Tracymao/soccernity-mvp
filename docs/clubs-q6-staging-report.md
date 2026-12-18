# CH-Q6: staging check of disabled clubs and the clubs QA leftovers

Run 18 December 2026 by a Claude Code agent acting as QA lead, in Chrome, on `staging.soccernity.com`, `admin.staging.soccernity.com` and `api.staging.soccernity.com`. No application code, test, schema or staging configuration was changed. Production was never opened. Every page visited was on a staging host.

Sign-in: the browser had no session, so the founder signed in by hand (the agent saw no password or code). Admin: **the founder's own Super admin account**, used only for the Q6 club. Web: **`bobosky`, not a TRN4I account**; the founder agreed it could be the test fan, used only to join and leave the Q6 club and to look. Its profile page was opened once to identify it.

## Verdict: disabling works; one real fault found; checks 6 and 7 not run

Disabling and enabling clubs behave as CH-H57 describes in the admin, in every fan list, on the club page and for a member. **One fault, not caused by disabling**: Settings, Club representation cannot see a joined club that sorts after the 400th club by name (finding 1). Checks 6 and 7 (email) and the role check were not run (below).

## What is deployed

The admin shows the Status select and Disable buttons; a disabled club's page shows "This club isn't available right now." The web script files carry the CH-H58 strings (sign-up note, "Resend approval request", the one-club Settings line). The API has the CH-H57 routes (401 with no token on the disable and enable `PATCH`). The API side of CH-H58 (resend, sign-up note) has no version marker and was not exercised, because checks 6 and 7 were not run. CH-H57 is deployed; CH-H58 is present on the web, unproved on the API.

## Results

Screenshots are outside the repo, in `D:\Projects\soccernity-ch-q6-screenshots` (names are the number after `screenshot-`; the number in brackets below is the last digit group of the file name, `...-N.jpg`).

| # | Check | Result | Screenshot and note |
|---|---|---|---|
| 1a | Add "Q6 Test Athletic" (QA League, England); row has no tag | **Pass** | [0], [1]. "Club added."; the row has Edit and Disable. "QA League" then appeared in the league filter |
| 1b | Disable opens the confirm: title "Disable this club?", body names the club, buttons Cancel and "Disable club" | **Pass** | [7]. Body: "Fans will no longer see Q6 Test Athletic in the club lists, search or pickers, and nobody can join it. People who already belong keep it. You can enable it again at any time." |
| 1c | Cancel changes nothing | **Pass** | Row stayed untagged with Disable offered |
| 1d | Disable: "Disabled" tag and "Club disabled." | **Pass** | [8]. Members column went from 0 to 1 once the fan was in |
| 1e | Status select All, Active, Disabled; empty result reads "No clubs match those filters." | **Pass** | [9] (Active, empty) and Disabled (shows the club) |
| 1f | Enable shows "Club enabled." with no confirm | **Pass** | [15]. The row stayed on screen under the Disabled filter, untagged |
| 1g | Activity log: `club.disabled` and `club.enabled` with the club name | **Pass** | [22]. Rows read "Club disabled / Club enabled", target "Club #2d835d7a", notes `name "Q6 Test Athletic"`; at the time of reading: disable, enable, disable (the club was disabled three times and enabled twice in all) |
| 1h | Moderator or coordinator sees no Edit, Disable, Enable | **Not run** | Staff accounts "QA Moderator" and "QA Coordinator" exist but were not signed in |
| 2a | Enabled: listed on `/clubs`, search, Leaderboard filter, profile picker; Join offered | **Pass** | [2], [3], [4], [5], [6] |
| 2b | Disabled: absent from `/clubs`, search, Leaderboard filter, profile picker | **Pass** | [11] "No clubs match that filter.", [12] "No results", [13] "No clubs match that search.", [14] "No clubs match that search." |
| 2c | Disabled, non-member, direct link: "This club isn't available right now.", no Join | **Pass** | [10]. Only the "← Clubs" link in the page |
| 3a | Member after disabling: club page shows Leave, no unavailable line, count unchanged | **Pass** | [18]. "1 member", Leave, the member listed |
| 3b | Profile still shows the club | **Not shown** | bobosky had no preferred or represented club, so there is nothing to show; setting one was out of scope and, for "represent", blocked by finding 1 |
| 3c | Settings, Club representation still lists it | **Fail, see finding 1** | Showed "You haven't joined any club pages yet." for a member (enabled or disabled) |
| 3d | Bants "Create a room" does not offer the disabled club | **Pass** | [20]. Scope "Club" says "Club rooms are only for clubs you're a member of. Join a club to create one." Nothing posted |
| 3e | Leave while disabled works | **Pass** | [21]. "0 members"; after a reload the roster was empty (the roster still showed the name until reload: stale page state, cosmetic) |
| 4 | Settings line with exactly one club, then none | **Not shown** | The one-club text never appeared: finding 1 hides this club. The no-club text did appear. The line itself is in the deployed script |
| 5 | Sign-up club picker never lists the disabled club | **Not run** | Needs a new account (the step follows Create Profile, with a session). The profile picker, which shares the same list hook (`useClubCatalogue`), passed (2b) |
| 6 | Sign-up note (one email) | **Not run** | No readable test mailbox offered |
| 7 | Guardian resend, old link dead, budget message | **Not run** | No TRN4I minor session and no mailbox |
| 8 | Layout, desktop and phone | **Pass** | See below |

### Check 8 detail

Chrome will not go narrower than 571 px, so 390 px was measured in a same-site popup (driven and measured through its page; the popup cannot be screenshotted, as in TRN-4I).

- Fan club page, disabled, non-member: no sideways scroll, no clipped element, at 1260, 555 ([23]) and 390.
- Admin Clubs list with a disabled row: at 1260 ([24], [25]) and 390, page width 390, nothing clipped, Edit and Enable 44 px high.
- Disable confirm at 390: dialog 16 to 374 px in a 390 window, nothing clipped, both buttons 44 px high.

## Findings

### 1. High: Settings, Club representation misses a joined club past the 400th by name

- The page walks at most 20 pages of 20 clubs (`MAX_CLUB_PAGES = 20` in `ClubRepresentationPage.tsx`, default page size 20 in `clubs.service.ts`), so it sees only the first 400 clubs by name.
- Staging has **666** clubs (counted by pressing "Load more" on `/clubs` until it ended); "Q6 Test Athletic" is the 479th. A member of it was told "You haven't joined any club pages yet." and could not pick it as the club they represent, on an enabled club and on a disabled one.
- Hits any player who joined a club that sorts after about the 400th name (roughly the back 40% of staging's list). The Bants list uses a walker with no limit (`listJoinedClubs`) and is not affected.
- Also means CH-Q5's fix for "a member who represents a disabled club" could not be shown on staging for this club.
- Not changed (QA only). Fix is to drop the cap or ask for the joined clubs directly.

### Smaller

- The club page roster kept showing the member's name after Leave until reload, with the count already at 0.
- The admin tab's reported viewport was stuck at 1260 after a window resize (a browser-tool quirk, not the site).

## Needs the founder

1. **Checks 6 and 7:** a mail page already signed in for `guardian1@soccernity.com`, and a TRN4I minor whose request is still pending (Minors A, C and D were already approved in TRN-4I) or the founder's say-so to make one. None run.
2. **Check 1h:** a sign-in as QA Moderator or QA Coordinator.
3. **Check 5:** whether to look at the sign-up club step with a new account (it would be the check 6 account).
4. A decision on finding 1.

## What was made or sent

- Club made: **Q6 Test Athletic** (QA League, England), id `2d835d7a-1800-4901-a433-e9ab5af7293b`. **End state reached: disabled, 0 members.** Disabled three times and enabled twice in all.
- Accounts made: none. **Emails sent: 0.** No other club was touched; bobosky joined and left the Q6 club and is otherwise unchanged (the profile and club pickers were opened and closed without saving; the room form was closed without posting).
- Earlier in the day a first, blocked run of this brief (no session) was posted as the same PR; this report replaces it.
