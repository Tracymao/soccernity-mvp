# Figma: bordered fixture cards on Home (Decision Log #650)

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only. No code change.

## Why
The premium polish removed the border from the Today's fixtures and Latest results cards (radius 12, no stroke, gap 12). The cards looked exposed, so the founder asked for the bordered style back.

## Card style
- 1px inside border bound to `color/icon/inactive` at the token's own strength (navy 15%). The brief allows about 70% strength; the full token was used so the paint stays bound.
- Radius 16, padding 20.
- Gap between cards: 16 desktop, 12 mobile.
- Inner layout, fonts, colours and fills unchanged. No shadow.

## Frames changed

| Frame | Card row | Cards |
|---|---|---|
| Home desktop `5204:6728` (section `5208:6804`) | `5208:6811`, gap 12 to 16 | `5208:6812`, `6830`, `6848`, `6866` |
| Home mobile `5543:7407` (section `5543:7457`) | `5543:7464`, gap 12 | `5543:7465`, `7483`, `7501`, `7519` |
| FS-3 `7174:82` | `7174:9`, gap 12 to 16 | `7174:10`, `28`, `46`, `64` |
| FS-4 `7174:163` | `7174:90`, gap 12 | `7174:91`, `109`, `127`, `145` |
| FS-5 `7495:101595` (loading) | `7495:101603`, gap 12 to 16 | skeletons `7495:101676` to `101679` |
| FS-7 `7495:101769` (loading) | `7495:101777`, gap 12 | skeletons `7495:101850` to `101853` |

FS-1 and FS-2 are the fixture sections inside the two main Home frames. FS-5 and FS-7 were not named in the brief; their skeleton cards got the border, radius and gap so loading matches loaded. Skeleton height (200) and fill are unchanged.

The other non-archived Home frames found by name (HC-2 to HC-8, FS-6, FS-8, ST-1 to ST-4, Talents) have no fixture cards. ARCHIVED frames were not touched.

## Not drawn
Hover (border turns navy, card lifts 1px, 150 ms ease-out, none with reduced motion) and the keyboard focus outline (existing 2px navy) are behaviour for the code pass. No state frames were added. They apply to Today's fixtures and Latest results cards only.

## Checks (light)
- All six frame sizes are the same before and after.
- Desktop card width 301 to 298 because of the wider gap; heights unchanged.
- No card overlaps; no card text outside its card; smallest card text 12px.
- Top-level hash (first 2028 ids excluding `7230:71662`) 1857274486, matches. 2,237 top-level nodes. Nothing added, deleted or archived.
- Screenshots viewed: FS-1 desktop section and the FS-4 section. Other frames were not inspected by eye.
- Seen, not changed: in FS-4 the team initials look left-aligned in their badges.
