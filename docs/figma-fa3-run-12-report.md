# FA-3 run 12 (2026-12-29)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 272 and 276 to 354, plus 356 and 359: composer and upload states, media report and own-media removal, Final week entry and carousel, the Messages window, the post page, and the Messages and conversation pages.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 82 |
| exists | 0 | 28 |
| drawn | 0 | 35 |
| fixed | 0 | 19 |
| **Rows left "to check"** | **0** of 1,068 | **1,230** of 1,594 |

- New frames: **59**, each with a label 48px above, named `Web — Community — ... (FA)`: 24 rows with desktop and phone frames, and 11 Messages window rows with a desktop frame only (the window is not shown at 820px or less).
- The run stopped at 59 of the 60-frame cap: the next row that needs drawing needs two frames.

## Rows drawn or completed

| Area | Rows |
|---|---|
| Composer and uploads | contest cannot enter, file under review, file remove error, already under review, one video notice |
| Media report and own media | report sending, urgent menu, own media removing, own media remove error |
| Final week | entry closed, finalist upload, not finalist, submitted, video ready, video rejected, uploads off, submitting, submit error, carousel, hover, keyboard focus, single page |
| Messages window | list, loading, error, under 16, no conversations, no match, load more error, chat loading, not found, empty, send error, edit bar |
| Post page | signed out, loading, error, retrying, not found, Banter Room post, removed post, removed comment, five video states |
| Messages page | signed out, loading, error, under 16, empty, list, load more, load more loading, load more error |
| Conversation page | signed out, loading, error, thread |

## What changed in existing frames

- **Upload errors** (`6847`/`6848` frames): the too-large, wrong-type and too-long bodies now use the server sentences.
- **Uploads unavailable** (`6847:30294`, `6848:30224`): the box moved below the composer foot and the attach buttons are disabled.
- **Video frames** (`6849:29912`, `6849:30071`): the duration chip is archived; the play disc, mute button and progress line are drawn.
- **Report trigger**: added "Report this picture" or "Report this video" under the media on ten `6983` frames. The media error box on `6983:50019` and `6983:50328` uses the green tint, without the alert icon.
- **Own rejected media** (`6849:29719`, `6849:29813`): added the reason line.
- **Final week**: underlined links, italic notes, a filled caption with Submit entry enabled, and the window banner and tab badge archived on the submitted frames.
- **Messages window** (`1456:8885` area, `7761:163009`): added the conversation options control and the collapse button.
- **Post page load error, phone** (`7761:160467`) and **comments load error** (`7761:162896`): added the navbar.
- **Messages list** (`5708:8184`, `5709:8354`): added the "No messages yet", removed, deleted and "Deleted user" preview rows.
- **Long usernames on phones** (carried from run 11): 45 post card headers on 42 phone frames now have Follow under the name, as the code lays it out at 560px and below, so names are no longer cut.
- **Logged-out phone navbar** (component `5386:6575`): it had no menu button. One was added, so every logged-out phone frame using it changes.

No layer was deleted.

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 82 |
| no shot | 0 |
| measured | 0 |
| rule only | 0 |

- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, posts and dates. That was not treated as a difference.
- The five post page video rows are matched to the video player state frames (`7761:155533` onwards), which show the player alone with a design note under it, not the whole post page.
- The conversation thread frames do not show every message kind at once. The edited, removed, deleted and seen states have their own frames.
- The new frames were script-checked: no text under 12px, nothing past a frame edge, no frame or label overlapping another, labels present. Rows were then re-spaced.
- The phone header change was checked on a sample of ten frames, not all 42.

## Colour binding

- No new variable or colour.
- A script found no unbound solid paint in the new frames after one fix, leaving out component instances and vectors.
- Existing frames fixed in this run were not swept for older raw paints.

## Standing check

- Top-level nodes: 6,472 before, 6,590 after. The 118 extra are the 59 new frames and their 59 labels.
- Hash of the original 6,472 top-level ids, in order: `1532324232` before and after.
- Node count, not looking inside component instances: 586,118 before, 589,525 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (6,472 on) | 3,272 | the 59 frames |
| 0 | 4 | conversation options control |
| 200 | 46 | list preview rows, navbar menu button |
| 800 | 13 | upload, video and Final week frames, one phone header |
| 1000 | 5 | five phone headers |
| 1400 | 20 | report triggers |
| 3000 | 10 | ten phone headers |
| 3200 | 9 | window controls, two navbars |
| 4400, 6232, 6352 | 1, 3, 24 | phone headers |

Every other block has the same count and hash as at the end of run 11. The count does not show edits that only change text, size or paint.

## For the founder

1. Two upload errors say their heading twice, because the server sentence already contains it: "That file is too large" followed by "That file is too large. Videos can be up to 100 MB.", and the same for the file already under review (`post-media.service.ts`, `post-media.errors.ts`). The frames show it as the code writes it.
2. When loading more of the Messages list fails, the line shown ends with the status number: "Couldn't load your messages (500)." (`api/messaging.ts`).
3. Some upload and report shots use made-up server sentences (for example the daily report limit). The frames follow the server's own wording.
4. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.
- Conversation not found, conversation under 16, conversation opened by URL, and conversation empty (file rows 355, 357, 358, 360) are still "to check": each needs two new frames.

## Next run

Start at file row 355 of `docs/figma-full-ledger-web.tsv` (355, 357, 358), then row 360 onwards.
