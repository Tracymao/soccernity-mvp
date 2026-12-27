# A33-A screenshots

Taken 2026-12-19 from the Vite dev servers (web on 5173, admin on 5174), Chromium, reduced motion on, device scale 2. Every API call is mocked in the browser. Each file was opened at full size before it was listed. 1280 is a 1280 px wide window. 390 is a 390 px wide window, full page height.

| Screen | 1280 | 390 |
| --- | --- | --- |
| "Requested" state with the "needs to approve your request first" line | `requested-line-1280.png` | `requested-line-390.png` |
| Decline confirm on the team page | `decline-confirm-1280.png` | `decline-confirm-390.png` |
| Cancel confirm on the fixture page | `cancel-confirm-1280.png` | `cancel-confirm-390.png` |
| "Withdraw this fixture" button (waiting fixture, team A's organiser) | `withdraw-button-1280.png` | `withdraw-button-390.png` |
| Withdraw confirm | `withdraw-confirm-1280.png` | `withdraw-confirm-390.png` |
| Deletion-cancelled banner after sign-in | `deletion-cancelled-banner-1280.png` | `deletion-cancelled-banner-390.png` |
| Deletion confirmation with the date | `deletion-confirmation-1280.png` | `deletion-confirmation-390.png` |
| Admin user page, account waiting for deletion | `admin-user-waiting-for-deletion-1280.png` | `admin-user-waiting-for-deletion-390.png` |

Notes on what the pictures show:

- The banner shots land on the home page. Its feed, trends and suggestions are not mocked, so "Couldn't load your feed" shows under the banner. That is the mock, not the page.
- The fixture page shots also show "Start match" and "Log the result" under a waiting fixture. That is how the page already behaved and was not changed.
- The deletion confirmation shows "Login" in the header because the sign-out has already happened. The redirect to the login page is held back by its 2.5 second delay.
- The withdraw confirm reads "Ikorodu Rangers's organiser" for a team name ending in s, as the brief's wording gives it.
- Taking the decline shots found that the longer question and button labels broke the row on the team page (text cut off and over the venue). The row now wraps while the question is open (`grassroots-fixture--confirming`). Both shots here are after that fix.
