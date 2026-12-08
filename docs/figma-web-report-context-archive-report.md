# Figma: archive the context-step states the code never ships (CH-F18)

Branch `figma/web-report-context-archive`. Decision Log #832, register Section 369, row B-431. The brief named #825 and Section 362; `main` already used them (TRN-4J1), so the next free numbers were taken. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Counts: `states in scope 4 (2 states x desktop and mobile); opened both 0; measured 4; rule only 0; not reached 0; frames changed 0; frames drawn 0; layers archived 8`.

Scope was an archive, not a restyle, so no Dev screenshot was compared: the decision (founder, 2026-12-08) is that the code has no such state. `measured` here means the frames' names, sizes and texts were read by script; nothing was looked at in a picture. No code screenshot was opened.

## 1. The four frames were what the brief says

| id | Name (old) | Drew |
|---|---|---|
| `7025:60908` | Report a message — Context step — Desktop — 04 Loading the messages (W8-3) | "Loading…" in the list area |
| `7025:59944` | … Mobile — 04 Loading the messages (W8-3) | same |
| `7025:61013` | … Desktop — 05 Could not load the messages (W8-3) | "Couldn’t load the messages. Try again." and a Try again button |
| `7025:60050` | … Mobile — 05 Could not load the messages (W8-3) | same |

## 2. Ledger (renamed `ARCHIVED — <old name> (the code builds this list from the loaded chat and has no such state)`, hidden, position unchanged, nothing deleted)

| id | Kind | Position (x, y) |
|---|---|---|
| `7025:60908` | frame, desktop loading | 2040, 302300 |
| `7025:59944` | frame, mobile loading | 1530, 301100 |
| `7025:61013` | frame, desktop could not load | 2720, 302300 |
| `7025:60050` | frame, mobile could not load | 2040, 301100 |
| `7025:61012` | label strip, desktop 04 | 2040, 302252 |
| `7025:60049` | label strip, mobile 04 | 1530, 301052 |
| `7025:61090` | label strip, desktop 05 | 2720, 302252 |
| `7025:60128` | label strip, mobile 05 | 2040, 301052 |

The brief says to leave the position, so these were not moved to y + height + 400. The band title `7027:59661` ("Report a message — optional context step and admin view (Decision Log #477, B-286)") names the whole step, so it is unchanged.

## 3. Copy lines

I read every text in the 12 remaining context-step frames, the label strips, the band title and the `SCOPE OPEN` frame `7046:63455` for loading, error and state-list wording. No line says the step has a loading or error state. **Lines changed: none.** The only error text left is "Couldn’t submit that report. Please try again." on the 08 Could not send frames (`7945:195383`, `7945:195913`); that is the submit failure, a different state, and it stays.

One mismatch with the brief: the family has 16 frames (8 mobile, 8 desktop: 01, 02, 03, 04, 05, 06 Sent, 07 Submitting, 08 Could not send), not 12. After archiving 4, 12 stay, not 8. I archived only the four named frames. Frames 06 to 08 were not touched. Numbers 04 and 05 are now a gap; I did not renumber.

## 4. Inbound links

- Component instances: none can point at these frames, because they are `FRAME` nodes, not components.
- Prototype connections: a scan of the 360 top-level nodes in y 265000 to 312000 (the whole report and context region, 247 nodes with reactions) found none pointing at the four frames. **The rest of the page could not be scanned.** Four script runs over it failed with an unknown plugin error (page `0:1` has about 3,600 top-level nodes, some very large). So "no connection points at them" is proven for the region and not for the whole file. The four frames themselves had zero reactions.

## 5. Standing check

| | Before | After |
|---|---|---|
| djb2-xor hash (without `7230:71662`, first 2027) | 3527024778 | 3527024778 |
| Queue content `5794:8710` | 1100 × 620 | 1100 × 620 |
| Top-level count | 3631 | 3631 |
| Visible top-level count | 3452 | 3444 |

Visible top-level fell by 8: the 4 frames and their 4 label strips. Nothing else changed. Text-size, overflow and overlap checks were not run, because no frame was edited apart from name and visibility.

## 6. Not done or not checked

- Premium rail check: not applicable, no rail row in these frames and no frame restyled.
- The 12 remaining context-step frames are not restyled, by instruction.
- Dev screenshots: none opened; not needed for an archive.
- Whole-file prototype scan: see section 4.
- The Build Plan docx has no #832 row (not edited here).
