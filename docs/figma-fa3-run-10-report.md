# FA-3 run 10 (2026-12-29)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 129 to 225 (rows 131, 133 to 136 and 142 were already done; row 223 is left): the guardian's confirm, reinstate and withdraw pages, email change confirm, the club picker, create profile, username review and the first Community states.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 90 |
| exists | 0 | 11 |
| drawn | 0 | 30 |
| fixed | 0 | 48 |
| no screen (the route does not exist) | 0 | 1 |
| **Rows left "to check"** | **0** of 1,068 | **1,362** of 1,594 |

- New frames: **60** (the cap for one run), 30 desktop and 30 at 390px, each with a label 48px above, named `Web — ... (FA)`.

## Families covered

| Family | Rows recorded | New frames |
|---|---|---|
| Guardian consent confirm (rest) | 8 | 16 |
| Guardian reinstatement | 11 | 2 |
| Guardian withdrawal | 10 | 4 |
| Email change confirm | 4 | 4 |
| Club picker | 14 | 2 |
| Create profile | 23 | 16 |
| Username review | 10 | 2 |
| Community (part) | 10 | 14 |

## What changed in existing frames

- **Username review and create profile.** The frames had no "Sign out" link and still showed a free-text "Preferred Club" field. They now show the link and the club picker the code renders.
- **Guardian reinstatement and withdrawal.** Removed the copy-pending tags. `docs/pending-copy-manifest.md` records these strings as cleared by founder review. This is not legal sign-off. The window check frames got the loading bar and the check error now reads as the code writes it.
- **Guardian withdrawal success** (`6654:91`): the "Reinstate an account" link sits inline after its sentence.
- **Email change confirm**: the expired frames show the code's triangle icon, and the phone frames for verified and expired have the real header.
- **Profile picture controls**: the phone Cancel and rejected buttons are full width; "Remove picture" is no longer clipped.
- **Club picker**: design notes hidden on the join failed, empty, no match and signup loading frames; signup error text centred.
- **Community**: the Messages bar added to the desktop load error and welcome back frames; the welcome back frames now show a post under the banner, as the shot does.

No layer was deleted.

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 87 |
| no shot, worked from code (`club-picker-confirmation`, `username-review-reinstated`) | 2 |
| no screen to check (`club-picker-profile-picker`) | 1 |
| measured | 0 |
| rule only | 0 |

- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, clubs, dates and fixtures. That was not treated as a difference.
- The illustration-pane and 1200px Community rows have a desktop shot only.
- The 60 new frames were script-checked: no text under 12px, no two texts overlapping, no frame overlapping another, labels present, nothing past a frame edge except clipped illustration pieces. The new rows were then re-spaced so tall phone frames clear each other.

## Colour binding

- No new variable or colour.
- Raw navy, white and grey paints copied into the new frames from their sources were bound to existing variables. A script then found no unbound solid paint in the 60 new frames, leaving out component instances, vectors and the illustration artwork.
- Existing frames fixed in this run were not swept for older raw paints.

## Standing check

- Top-level nodes: 6,232 before, 6,352 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 6,232 top-level ids, in order: `2569730825` before and after.
- Node count, not looking inside component instances: 575,422 before, 582,279 after.

| Where | Extra nodes |
|---|---|
| The 60 new frames and their labels | 6,509 |
| Existing frames edited this run (loading bars, Sign out rows, club pickers, Messages bars, a post, phone headers, one split sentence) | 348 |

The blocks of top-level nodes whose counts changed are all blocks that hold a frame edited in this run. The count does not show edits that only change text or visibility.

## For the founder

1. The club picker can show a confirmation message (the "Account created" frames), but nothing in the code passes one in.
2. The ledger row `club-picker-profile-picker` names a route that does not exist, so nothing was drawn.
3. The older "Create Profile" frames (`1498:2303`, `1629:2449`) still show a free-text Preferred Club. They were not archived.
4. The card entry box on the guardian's confirm page is drawn as a placeholder, as in the shot: the real fields come from the payment provider.
5. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.
- `community-competition-compose-banner` (file row 223) and `community-narrow-1200-messages-open` (row 226) are still "to check".

## Next run

Start at file row 223 of `docs/figma-full-ledger-web.tsv`, then row 226 onwards (the Community post states).
