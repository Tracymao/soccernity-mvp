# A33-C screenshots

Taken 2026-12-19 from the web Vite dev server (port 5173), Chromium, reduced motion on, device scale 2. Every API call is mocked in the browser. Each file was opened at full size before it was listed. 1280 is a 1280 px wide window. 390 is a 390 px wide window. Both are full page height.

| Screen | 1280 | 390 |
| --- | --- | --- |
| Fixture page, fixture waiting for the other team, shown to team A's organiser: new lede, "Withdraw this fixture" only, no "Start match", no "Log the result" | `waiting-fixture-1280.png` | `waiting-fixture-390.png` |
| Withdraw confirm: "the organiser of Ikorodu Rangers is told" | `withdraw-confirm-1280.png` | `withdraw-confirm-390.png` |
| Decline confirm on the team page: "the organiser of Ikorodu Rangers is told" | `decline-confirm-1280.png` | `decline-confirm-390.png` |

Notes on what the pictures show:

- The team page shots show "Couldn't load this team's players" because the roster call is not mocked. That is the mock, not the page.
- The A33-A shots in `docs/screens/a33/` are kept as they were. Its fixture page shots still show "Start match" and "Log the result" under a waiting fixture, and its withdraw and decline confirms still read "Ikorodu Rangers's organiser". Those are the old wording; use the shots here.
