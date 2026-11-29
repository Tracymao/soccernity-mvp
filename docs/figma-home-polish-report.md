# Figma: Home polish (CH-F6, Decision Log #643)

Branch `figma-home-polish`, 2026-11-29. Figma and docs only; no application code. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Copy comes from `apps/web/src/pages/HomePage.tsx`. Sample data is illustrative.

## Frames in scope

The eleven briefed frames. No other marketing Home frame was found; the "Community — Home Feed" frames are a different screen and were not touched. The notes frame `7174:164` gained three lines.

## What changed

| Frame | Change |
|---|---|
| Desktop `5204:6728` | New Why headline, lede and three pillars; fixture footers show the venue; Talents restyled; "Trending" is now "LATEST / From the Blog" with a featured story and three rows; premium values; Annotation Zone archived |
| Mobile `5543:7407` | The same content and values, plus the mobile repairs below |
| HC-2 to HC-5 (`7173:145`, `217`, `290`, `386`) | Premium values only (buttons, card, pills, text size, skeleton radii) |
| HC-6 to HC-8 (`7173:458`, `530`, `626`) | The same, plus full-width centred buttons and headline line height |
| FS-3 `7174:82` | Footers "venue · Full time", premium values, page background set to `brand/off-white` |
| FS-4 `7174:163` | The same, plus hug-height cards and unwrapped "FT" pills |

Detail:

- **Talents:** each card shows the clip, duration, player name and a one-line description. Ages and club tags are hidden. Player names are invented samples.
- **Blog:** rank badges and the "TOP STORIES TODAY" header are hidden. Dates are DD/MM/YYYY, as the code formats them. No reading time.
- **Premium values:** cards radius 12, padding 20, no stroke or shadow, gap 12; buttons 40 high, radius 8; pills 24 high, Inter Medium 12, full radius; no text under 12px. The featured story card is now filled `brand/off-white` so it stays visible on white without a stroke. No new colour.
- **Hidden layers:** 14 replaced layers on the two main frames are hidden and prefixed `ARCHIVED ` in place.
- **Annotation Zone:** desktop `5214:6805` is hidden, renamed `ARCHIVED …` and moved to the page at y + height + 400. The mobile frame has no Annotation Zone.

Mobile repairs (broken before this pass): 5px section title blocks that collided with the link; talent cards with 1px content; a squashed second hero button; oversized headline line height; wrapped author line; uneven fixture card heights; off-centre pillar numbers.

## New state frames

| State | Desktop | Mobile |
|---|---|---|
| Fixtures loading | FS-5 `7495:101595` | FS-7 `7495:101769` |
| Fixtures error | FS-6 `7495:101680` | FS-8 `7495:101854` |
| Stories loading | ST-1 `7495:101702` | ST-3 `7495:101876` |
| Stories error | ST-2 `7495:101756` | ST-4 `7495:101930` |

The shipped code hides a section that fails to load, so each error frame shows the section that follows, with nothing in its place. "Latest results" is the existing FS-3 and FS-4. Talents loading, empty and error are written as notes only. While building the loading frames, the copied cards and rows inside those new copies were removed and replaced with skeletons.

## Where Figma now differs from shipped code

The brief's premium values are ahead of `HomePage.css`. Code still has:

- cards with a 1px border, radius 16 to 20 and larger padding;
- buttons with radius 10;
- 10px pills with radius 6;
- 11px eyebrows;
- grid gaps of 24.

Also: Talents is not in the code yet, and team monograms in Figma have two letters where the code shows one (left as drawn).

## Not done or not matched

- Hero card league tabs stay 30 high (tabs, not pills). The hero card keeps its spacer layout and the story list keeps its hairline layout, so their item spacing is not 12.
- The "Kickoff HH:MM" footer for a match with no venue is described in the notes, not drawn.
- The shared header and navbar instances were not edited.
- Uppercase labels also include "TALENTS" (section not shipped yet) and "LATEST RESULTS" (shipped eyebrow), beyond the five briefed.
- No new pre-change copies of the eleven frames were made; use Figma version history.
- During the pass, the pill rule also matched "Pillar Card Row". It was restored from the archived copy `7489:100068` and checked by screenshot.

## Checks

| Check | Result |
|---|---|
| Top-level count | 2,204 to 2,213 (8 state frames, 1 archived zone) |
| djb2-xor, first 2027 top-level ids excluding `7230:71662`, joined with no separator | 1857274486 before and after |
| Text under 12px (visible, all 19 frames) | 0 |
| Overlapping auto-layout siblings | 0 (absolute-positioned layers not compared) |
| Top-level overlaps for the new, edited and moved frames | 0 |

| Frame | Width x height | Uppercase labels |
|---|---|---|
| `5204:6728` | 1440 x 3926 | the five eyebrows, TALENTS |
| `5543:7407` | 390 x 6586 | the five eyebrows, TALENTS |
| `7173:145` / `217` / `290` / `386` | 1440 x 571 / 548 / 541 / 541 | hero eyebrow |
| `7173:458` / `530` / `626` | 390 x 865 / 809 / 455 | hero eyebrow |
| `7174:82` | 1440 x 436 | LATEST RESULTS |
| `7174:163` | 390 x 1026 | LATEST RESULTS |
| FS-5, FS-6, ST-1, ST-2 | 1440 x 448, 607, 724, 475 | the section's eyebrow |
| FS-7, FS-8, ST-3, ST-4 | 390 x 1074, 1156, 1022, 479 | the section's eyebrow |

Screenshots were viewed for both main frames, several state frames and FS-4; not every frame was inspected by eye. No test, build or API suite was run.
