# FA-3 run 29 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 1447 to 1539, all in Settings: delete account, download my data, privacy, direct messages, your posts, blocked users, security, and two-factor authentication up to "new backup codes, checking".

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 93 |
| exists | 0 | 62 |
| drawn | 0 | 30 |
| fixed | 0 | 1 |
| **Rows left "to check"** | **0** of 1,074 | **56** of 1,597 |

- New frames: **60**, the cap for one run, each with a label 48px above, named `Web — Settings — <state> — Desktop|Mobile (FA)`. 30 are desktop (1440 wide) and 30 are phone (390 wide).
- Row 1540 (new backup codes, wrong password) needs 2 more frames, so it starts the next run.

## Rows drawn

| Ledger rows | States |
|---|---|
| 1449, 1450, 1455 | delete account: guardian approval pending; profile not read; done with guardian approval pending |
| 1456, 1457, 1461, 1462, 1464, 1468, 1471, 1472 | download my data: signed out; checking; two-factor code needed; code typed; could not start; checking again; downloading; download failed |
| 1474, 1485 | privacy: signed out; guardian status could not load |
| 1486, 1496 | direct messages and your posts: signed out |
| 1503, 1510 | blocked users: signed out; load more failed |
| 1515, 1516 | security and two-factor: signed out |
| 1521 to 1523 | turn on two-factor: password; starting; wrong password |
| 1526, 1528, 1530, 1532 | setup key copied; checking the code; setup expired; backup codes copied |
| 1535 to 1537, 1539 | turn off: checking; wrong password; turned off. New backup codes: checking |

Row 1509 (blocked users, loading more) looks the same as the list, so it points to the list frames.

## What changed in existing frames

One frame: "Delete account, signed out" (desktop, row 1447). Its header now shows the Login button, not the signed-in icons. Nothing else that existed before the run was changed.

The new frames are copies of the nearest existing frame. Hidden archived layers that came across with a copy were removed from some of the copies only.

The ledger notes give the frame ids.

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 93 | 0 |
| no shot (from the code) | 0 | 0 |
| checked the code (no screen) | 0 | 0 |
| rule only | 0 | 0 |

- All 60 new frames were opened and also audited by script.
- Opening them found that two phone frames (rows 1449 and 1450) still showed the old delete account wording: the text had been changed on a hidden copied layer. Both were corrected and opened again.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, emails, codes, keys and dates.

## Colour binding

No colour or variable was added. A script looked at the 60 new frames, outside component instances: every visible solid fill and stroke is bound.

## Standing check

- Top-level nodes: 8,514 before, 8,634 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 8,514 top-level ids, in order: `1444168288` before and after.
- Node count, not looking inside component instances: 751,611 before, 753,536 after.
- Every block of the original top-level nodes has the same count as before the run. The 1,925 extra nodes are all in the new frames and labels.
- The count does not show edits that only change text, size, visibility, name, colour or position. The one such edit to an older frame is the header above.
- No new frame overlaps another or has a layer outside it.
- No new frame has text under 12px.
- No frame that existed before the run was moved.

## For the founder

The frames show what the app does. These may be worth a change:

- **Blocked users, load failed (rows 1505 and 1510).** The message shows the server's status number, for example "(500)".
- **Blocked users, loading more (row 1509).** The "Load more" button disappears and nothing says the next page is loading.
- **Two-factor, wrong password or code (rows 1523, 1529, 1536).** The message is plain text, not marked as an error the way other screens do it.

## Not done

- Rows 1540 on were left for the next run.
- The thin green loading line at the top of the page is not drawn on loading and sending frames.
- The scan-the-code frames show a labelled box in place of the QR image.
- Dark mode was not looked at.
- No tablet frames.

## Next run

Starts at web ledger file row 1540. The 56 rows left (rest of two-factor, notification settings, muted accounts, display, language and data usage, and two tournament rows) should fit in one or two runs. The closing check in the brief comes after that.
