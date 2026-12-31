# FA-3 run 30 (2026-12-31), the last run

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 1540 to 1595: the rest of two-factor, notification settings, muted accounts, display, accessibility, language and data usage, and two tournament rows. Then the closing check the brief asks for: `docs/figma-fa-closeout.md`.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 56 |
| exists | 0 | 32 |
| drawn | 0 | 18 |
| fixed | 0 | 6 |
| **Rows left "to check"** | **0** of 1,074 | **0** of 1,597 |

- New frames: **41**. 36 for ledger rows (18 desktop, 18 phone) and 5 admin desktop frames found by the closing check, each with a label 48px above.

## Rows drawn

| Ledger rows | States |
|---|---|
| 1540 | new backup codes, wrong password |
| 1542, 1543, 1550, 1563 | notification preferences, filters, push and email: signed out |
| 1558, 1561 | push: turning off; turn off failed |
| 1564, 1566, 1579 | muted accounts: all off; all on; unmuting |
| 1573, 1582, 1587, 1589, 1591, 1593 | muted accounts, display, accessibility, display density, language, data usage: signed out |
| 1594, 1595 | tournament add players and tables: end of "show more" |

## What changed in existing frames

- Muted accounts, loading, could not load, saving and could not save (8 frames): the "people you've muted" part was missing.
- Accessibility, increase contrast on and device locked (4 frames): the higher contrast is now on headings, borders and the side menu too.
- Admin, correct date of birth, guardian details (3 frames: 8625:317862, 6752:29980, 6752:30141): the note now says a second approver has to approve first, as the code does.
- Colour binding only, no visible change: icon layers in 30 community and Sports Hub frames from earlier runs, and the "(Optional)" text in 6 phone create-profile frames, were not tied to a variable.

## Closing check

Every visible text on the page was matched against the strings in the web and admin code. It found screens the ledgers did not list:

- The admin confirm box for Remove Content, Warn User, Dismiss Report and Deactivate Room had no frame. Drawn.
- "Your role cannot generate fixtures." had no frame. Drawn.
- The date of birth note above was out of date. Corrected.

The full list of unmatched strings, with reasons, and the frames with unbound colours are in `docs/figma-fa-closeout.md`. Most reasons there were assigned by rule, not one by one; the file says which.

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 56 | 0 |
| no shot (from the code) | 0 | 0 |
| checked the code (no screen) | 0 | 0 |
| rule only | 0 | 0 |

The 5 closing-check frames have no shot: each was opened and checked against the code.

## Colour binding

No colour or variable was added. The 41 new frames have every visible solid fill and stroke bound, outside component instances. The rest of the page does not: see the closeout.

## Standing check

- Top-level nodes: 8,634 before, 8,717 after. The 83 extra are the 41 new frames, their 41 labels, and one hidden node described below.
- Hash of the original 8,634 top-level ids, in order: `1626389635` before and after.
- Node count, not looking inside component instances: 753,536 before, 755,762 after. 148 are in the muted accounts parts added to 8 frames, and 2,078 are in the 83 new top-level nodes.
- The count does not show edits that only change text, colour or binding. Those are listed above.
- No new frame overlaps another. No new frame has text under 12px.
- The phone "tables, end of show more" frame has 57 layers past its edge, inside a table that scrolls sideways. The frame it was copied from has the same.

## One thing to delete by hand

Node `8716:428963`, "ARCHIVED — closeout check data (holds no design)", hidden. It was made to carry the code strings into Figma for matching and holds no design. It was not deleted, because the brief says never delete. You can delete it.

## For the founder

- **Footer.** Instagram and LinkedIn have no address in the code, so the footer does not show them.
- **Older frames with unbound colours.** The closeout lists them. They have not been sorted by cause, and dark mode cannot be relied on for them.

## Not done

- Dark mode was not looked at.
- No tablet frames.
- The enquiry wording of the Dismiss Report box is not drawn; the box itself is.
- Some muted-accounts frames show switches on where the shot shows them off (rows 1575 to 1578); the ledger notes say which.

## Next run

None. No ledger rows are left and the closing check is written.
