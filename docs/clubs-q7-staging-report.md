# CH-Q7: staging recheck of the joined-clubs fix (CH-H59)

Run 18 December 2026 by a Claude Code agent acting as QA lead, in Chrome, on `staging.soccernity.com`, `admin.staging.soccernity.com` and `api.staging.soccernity.com`. No application code, test, schema or staging configuration was changed. Production was never opened; every page was on a staging host.

Sign-in: the Chrome profile already held sessions, so nothing was typed and no password or code was seen. Web: **`bobosky`**, the same test fan as CH-Q6 (profile page opened once to confirm it). Admin: **the founder's Super admin account**, used only to enable and disable the one Q6 club, as in CH-Q6.

## Verdict: the fix works on staging; all seven checks pass, one cosmetic note

Settings, Club representation now lists "Q6 Test Athletic" (the 479th club by name of 666), which CH-Q6 showed it could not. The one-club line reads correctly, the disabled club stays listed there, and the page makes one `/clubs/joined` request and no `/clubs?cursor=` run. The Bants room list leaves out the disabled club.

## What is deployed

`GET /clubs/joined` is live. The Settings page's own request to it answered **200** (read from the page's resource timing; the extension's network log shows that request only as "pending", so the status came from timing, and the body was not printed). Called with no token it answers **401 "Missing bearer token"**, so the route exists and is guarded; an old build would have read `joined` as a club id and answered a club-not-found error. The page showed its normal states, not an error.

## Results

Screenshots are outside the repo, in `D:\Projects\soccernity-ch-q7-screenshots` (the number is the last digit group of the file name, `...-N.jpg`; the list is under "Left behind").

| # | Check | Result | Actual |
|---|---|---|---|
| 1 | Admin: Enable "Q6 Test Athletic" (Status filter Disabled) | **Pass** | "Club enabled."; row loses the tag and offers Disable. Members 0. |
| 2 | Fan: Join; roster shows the name with no reload; count 1 | **Pass** | Count "1 member", button became Leave, roster lists bobosky, page not reloaded. |
| 3 | Settings lists the club; lead for exactly one club | **Pass** | "You've joined one club page. Pick it to make it the club you represent. Its leaderboard is the one you appear on and earn points for. You can change this any time from Settings." Radio row "Q6 Test Athletic, QA League • England, 1 member". Save was not pressed. |
| 4 | Bants, Create a room, Scope "Club" offers the club | **Pass** | Club select showed "Q6 Test Athletic". Closed without posting. |
| 5a | Admin Disable again; Settings (reload) still lists it | **Pass** | Confirm dialog, then "Club disabled."; Settings still lists the club with the same lead. |
| 5b | Club page shows Leave, no unavailable line | **Pass** | Leave offered, "1 member", no "isn't available" line, member listed. |
| 5c | Bants Create a room does not offer the disabled club | **Pass** | Scope Club shows "Club rooms are only for clubs you're a member of. Join a club to create one." No club select. Nothing posted. |
| 6a | Leave: roster drops the name, count 0, no reload | **Pass, with a note** | Count went to 0 at once. A screenshot taken straight after Leave still showed bobosky in the roster; 3 seconds later it read "No members to show yet." Not reloaded. |
| 6b | Settings now says "You haven't joined any club pages yet." | **Pass** | Text and a "Browse clubs" button. |
| 7 | One `/clubs/joined` request, no `/clubs?cursor=` run | **Pass** | On each cold load of Settings (three loads) the only `api.staging.soccernity.com/clubs...` request was `/clubs/joined` (200). |

## Notes

- 6a: the roster clears a moment after the count, not in the same frame. It did clear without a reload, which is what CH-H59 set out to do (CH-Q6 needed a reload). The gap was under 3 seconds; its exact length was not measured.
- The admin Clubs list showed Members 0 on a stale list after the fan joined and 1 after Disable reloaded it. The list does not refresh by itself, and nothing was wrong with the data.
- After Leave, the club page of a disabled club shows "This club isn't available right now." to the former member, as it does for any non-member (CH-Q6 check 2c).

## Needs the founder

Nothing blocks this report. Still open from CH-Q6 and not part of this brief: checks 1h (moderator view), 5 (sign-up club step), 6 and 7 (email).

## Left behind

- **"Q6 Test Athletic" (`2d835d7a-1800-4901-a433-e9ab5af7293b`): disabled, 0 members** (confirmed in the admin after the run). The club was enabled once and disabled once in this run. No other club was touched.
- bobosky has no club from this run. Settings was never saved; the Bants form was opened twice and closed without posting.
- Accounts made: none. **Emails sent: 0.**
- 13 screenshots (numbered 0 to 12 in order of the run: admin Enable 0, club page before Join 1, after Join 2, Settings one-club 3, Bants Club scope 4, admin Disable 5, Settings disabled 6, club page disabled 7, Bants disabled 8, after Leave 9 and 10, Settings empty 11, admin end state 12) are in `D:\Projects\soccernity-ch-q7-screenshots`.
