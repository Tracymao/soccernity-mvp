# Figma: Talents weekly slate (Decision Log #647)

Branch `figma-talents-slate`, 2026-11-29. Figma and docs only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Sample names, scores and sponsor are invented.

## Home (`5204:6728` desktop, `5543:7407` mobile)

- Talents (`5210:6804`, `5543:7558`) now sits between Today's Fixtures and Why Soccernity.
- New tile row (`7500:101595`, `7500:101907`): 10 tiles, one of them Sponsored in position 4. Desktop is 5 x 2 (tile 238 wide); mobile is a sideways swipe row (tile 280 wide).
- Tile: first video frame, duration bottom left, mute bottom right, headline, @username. The shipped player's play button and progress bar are also drawn.
- "See all talents" link hidden and renamed `ARCHIVED …`. Old three-card rows hidden and renamed `ARCHIVED …`.
- Deleted, as the brief named them: the hidden club-tag layers (3 per frame) and the hidden "TOP STORIES TODAY" layer (`5214:6804`, `5543:7623`).
- Contest week: `7500:101727` (desktop), `7500:102039` (mobile). Title "Clips from past contests", source line "From the <contest name>".

## Admin (new family, 1440 wide)

| Frame | Id |
|---|---|
| Weeks list | `7501:101595` |
| Week editor, community draft | `7501:101776` |
| Week editor, contest week | `7501:102170` |
| Fewer than 10 warning | `7501:102568` |
| Clip stopped qualifying | `7501:103904` |
| Empty shortlist | `7501:103143` |
| Loading | `7501:103275` |
| Load error | `7501:103400` |
| Dialog: Publish week | `7501:103519` |
| Dialog: Pull clip | `7501:103656` |
| Dialog: Discard draft | `7501:103780` |

## Creator and guardian

| Frame | Id |
|---|---|
| Post menu: off, on, waiting for guardian, guardian approved | `7502:102761`, `7502:102769`, `7502:102777`, `7502:102787` |
| Contest entry checkbox | `7502:102797` |
| Shortlist notification | `7502:102804` |
| Guardian approval, desktop and mobile | `7502:102811`, `7502:102833` |
| Guardian allowed, not allowed | `7502:102844`, `7502:102862` |
| Guardian email block | `7502:102880` |

## Decisions made while drawing

- Source line sits on each tile, not the section, because a contest week can mix contests.
- The creator checkbox is optional and unticked.
- The week editor's source control is the per-week override.

## Not done or not matched

- The shared Admin Shell has no "Talents" item and was not edited. The new frames use the "no active item" variant, with its search and Create row hidden.
- No mobile admin frames (none were asked for).
- Guardian copy has no "[COPY PENDING LEGAL REVIEW]" marker: founder decision 2026-11-29 that legal review is not required. The privacy notice does not yet describe homepage featuring.
- No pre-change copies of the two Home frames; use Figma version history.

## Checks

| Check | Result |
|---|---|
| Top-level count | 2,213 to 2,237 (24 new) |
| djb2-xor, first 2027 top-level ids excluding `7230:71662` | 1857274486 |
| Overlaps with new or resized frames | 0 |
| Visible text under 12px in new or edited frames | 0 |
| Screenshots | Contest week, one editor state, one dialog, mobile section |
