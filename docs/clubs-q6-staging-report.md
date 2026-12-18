# CH-Q6: staging check of disabled clubs and the clubs QA leftovers

Run 18 December 2026 by a Claude Code agent acting as QA lead, in Chrome, on `staging.soccernity.com`, `admin.staging.soccernity.com` and `api.staging.soccernity.com`. No application code, test, schema or staging configuration was changed. Production was never opened. Every page and address visited was confirmed to be a staging host.

## Verdict: not run. Blocked at sign-in

**Nothing that needs a signed-in person could be checked.** The Chrome profile has no session on the staging web site or the staging admin (the web `/clubs` page says "Log in to browse clubs." and the admin opens on its sign-in form). This session was not offered the sign-in card tool (`chrome_form_request`), and a password or two-factor code is never typed by the agent. Per the brief, those parts were stopped and listed under "Needs the founder".

What could be shown without signing in:

- **CH-H57 and the web side of CH-H58 are deployed** (the deployed check below).
- **The API has the CH-H57 routes.** The API side of CH-H58 (guardian resend, the sign-up note) could not be confirmed.
- Nothing about behaviour (checks 1 to 8) was proved or disproved. **No failure was found, and no pass is claimed.**

## What is deployed

Read from the public files each site serves, and from the API's answers to requests with no token. Nothing was changed by any of them.

| Thing | How checked | Result |
|---|---|---|
| Admin Clubs screen (CH-H57) | The admin's single script file (`index-CGTqCGv0.js`) contains "Disable this club?", "Club disabled.", "Club enabled.", "No clubs match those filters." and the Activity filter value `club.disabled` | Present |
| Fan club page (CH-H57) | The web script contains "This club isn't available right now." | Present |
| Sign-up note (CH-H58) | The web script contains "The club you picked isn't available any more, so your account was made without one." | Present |
| Guardian resend page (CH-H58) | The web script contains "Resend approval request" and "We've emailed a fresh approval request to" | Present |
| Settings line (CH-H58) | The web script contains "You've joined one club page." | Present |
| Admin API routes (CH-H57) | `PATCH /admin/clubs/<nil id>/disable` and `/enable` with no token answer 401 "Missing bearer token". A made-up route in the same place answers 404 | Both routes exist and are guarded |
| API health | `GET /health` answers `{"status":"ok","database":"connected"}` | Up |
| Guardian resend route (CH-H58) | Not probed: the route sends email when it succeeds, and the brief caps emails | Not confirmed |
| "Too many emails have been sent to your guardian..." | That sentence lives in the API (`guardian-consent.service.ts`), not the web script | Not confirmed |

The API reports no version, so "the API runs the CH-H58 code" is **unconfirmed**; only the web files and the CH-H57 routes are.

## Results

No screenshots were saved: every signed-in screen was out of reach, and the two screens that were reachable (the admin sign-in form and the signed-out `/clubs` page) show nothing about the checks.

| # | Check | Result | Why |
|---|---|---|---|
| 0 | Deployed | **Pass** for web and admin; API partly | See above |
| 1 | Admin: add club, Disable confirm, Cancel, Disable, Status select, Enable, Activity log; moderator or coordinator sees no buttons | **Not run** | No admin session; the admin needs a password and a two-factor code |
| 2 | Fan, not a member: `/clubs`, search, Leaderboard filter and profile picker only while enabled; unavailable line and no Join while disabled | **Not run** | No fan session. The club also does not exist: step 1 creates it |
| 3 | Same fan as a member after disabling: profile, Leave, Settings, member count, Bants room list, leave while disabled | **Not run** | As above |
| 4 | Settings line with one club, then none | **Not run** | As above |
| 5 | Sign-up club picker never lists the disabled club | **Not run** | Cannot be looked at without an account: the sign-up "Join a club" step is loaded with an access token (`useClubCatalogue.ts`, `GET /clubs?q=`, which answers 401 with no token), and `ClubPickerRoute.tsx` sends a visitor with no session to the sign-in page. The step comes after Create Profile, for a signed-in new account |
| 6 | Sign-up note (one email) | **Not run** | Needs the admin (to disable the club mid-flow) and a readable test mailbox; neither was available |
| 7 | Guardian resend, old link dead, budget message | **Not run** | Needs a TRN4I minor's sign-in and the guardian mailbox; no signed-in mail page was available either |
| 8 | Layout at desktop and phone width | **Not run** | Needs the club page and the admin list to exist and be reachable |

## Needs the founder

1. **Admin sign-in** (a staff account that may manage clubs, with its two-factor code), as an agent has no way to receive a password here. Either sign in to the admin in the Chrome profile before the run, or run the session with the sign-in card tool enabled.
2. **A fan sign-in** for one of the TRN4I adult accounts (for example `trn4i_p_aa`), who is not a member of any club. The same route gives the TRN4I minor for check 7 (a minor whose request is still pending: from the TRN4I report, Minors A, C and D were already approved by their guardians, so a pending one may have to be made, which is itself an email).
3. **A mail page already signed in** in the same Chrome profile for the `guardian1@soccernity.com` mailbox, for checks 6 and 7.
4. **Email budget:** the plan is at most four emails (one sign-up link; one to three for the resend check, stopping at the first sign of the limit). None were sent in this run.
5. A phone-width window: the browser extension resizes the window for the layout check, but the TRN4I report notes the narrow views there could not always be screenshotted; if a window resize still fails, the check can be read from element widths as it was in TRN-4I.

Once 1 to 3 are in place the whole brief can be run in one pass without changes.

## What was made or sent

- Accounts made: none. Clubs made: none ("Q6 Test Athletic" does not exist). Emails sent: **0**.
- Staging was changed in no way. The only requests sent were reads of public files and three unauthenticated requests to the API that the API refused with 401 or 404 (the two `PATCH` probes and the made-up route above), plus `GET /clubs?q=Q6` (401).
- **End state:** nothing to clean up. The end state the brief asks for ("Q6 Test Athletic" disabled, no members) was therefore **not reached**; it will be when the run is repeated.

## Found, not changed

- None from behaviour. One note from reading code: check 5 as written ("look only, no sign-up, no email") cannot be done, because the club step comes after Create Profile, with a session (`ClubPickerRoute.tsx`). The brief may want to read it as "the club step of the account made in check 6, or of a signed-in new account".
