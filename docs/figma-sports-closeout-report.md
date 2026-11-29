# Figma: Sports Hub close-out follows the shipped pages (CH-F5)

Date: 2026-11-29. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Branch `figma-sports-closeout`, from `origin/main` `1438184` (CH-H27 and CH-H28 merged). Figma and docs only: no application code changed, no tests run. Light mode only; tablet, dark, admin frames and sign-in badges untouched.

## Reference

`apps/web` built with `vite build`, served with `vite preview` (port 4477), API mocked by Playwright request routing, captured with installed Chrome on Windows (the brief's `/usr/bin/google-chrome` path does not exist on this machine) at 1440px and 390px.

## Backups

85 frames cloned before any change, named `ARCHIVED — <name> (before CH-F5)`, from y 428000 to about 455000, below the CH-F4 backups: 38 Sports Hub, state, note, list, home and hero frames, and 47 more frames whose only change is the footer divider. Nothing was deleted; replaced layers are hidden.

## Changes

**Error copy** (`Couldn't load this right now. Please try again.`): G-3 `7452:81590`, G-5 `82145`, G-8 `82981`, G-11 `83796`, H-2 `84611`, H-5 `85426`, H-8 `86222`, H-11 `87003` and `87007`, H-14 `87789`, J-2 `89634`. The three state notes frames (`7145:70802`, `7149:71906`, `7163:71429`) were reworded. `Match not found.` is unchanged. The brief names H-9: it is the H2H empty state and shows no status code, so it is unchanged. Admin, post media and message report errors were left alone.

**CH-H27 items**
- (a) Yellow cards solid gold, 11 x 16: `7450:71375`, `71416`, `7451:94410`, `94451`. Red cards and commentary glyphs already matched.
- (b) Green on and red off arrows, "On (Off)": Summary (`632:943`, `5820:8976`), lineups Substitutions list (`667:1952`, `5825:9207`), Commentary (`6508:21321`, `6514:21296`). New groups `7490:100155` to `100254`; the old glyphs and texts are hidden.
- (c) Rating club names bold navy: `640:3737`, `5822:9075`, `7162:72437`.
- (d) "See more" on each Last matches card: `7490:100263`, `100265` (desktop), `100267`, `100269` (mobile). The meetings button was already there.
- (e) New frames `Opened from another match (Back)`: `7490:102937` (desktop), `7490:103406` (mobile).
- Lineup pitch and rows: no goal, card or substitution markers were drawn; nothing to remove.

**Standings.** The existing frames already drew the shipped colours and legend. Added Bundesliga (1 to 4 green, 5 navy, 17 and 18 red) `7490:100271` desktop, `7490:101732` mobile, and a league without rules (no bands, no legend) `7490:100999`, `7490:102332`. Top scorers is hidden in these four. Ligue 1 uses the same places as the Bundesliga; Eredivisie (1-2, 3) and Primeira Liga (1-3, 4) are not drawn separately.

**Seven mobile Match Centre frames** (`5820:8976`, `5822:9075`, `5825:9207`, `6514:21081`, `6514:21296`, `5821:9068`, `5821:9009`): back link 44, tabs 44 (row 45), sub tabs 44.

**Desktop Match Centre** (`632:943`, `640:3737`, `667:1952`, `756:11`, `756:6433`, `760:11533`, `6508:21059`, `6508:21321`)
- Montserrat changed to Inter, keeping Montserrat where the CSS sets it (H2H tally and figures, momentum summary cards, commentary period bands).
- Sizes raised to the shipped ones (table numbers, crest letters, pills, badges, player table, ratings).
- Back link 24, tabs 41, header 228 to 241 (shipped 240).
- Momentum bars have rounded outer ends.

**Desktop hero card** `5206:6805`, and the cards in HC-2 to HC-4 (`7173:92`, `164`, `237`): shipped padding, fonts, bordered inactive tabs, one-letter crests, row lines, footer. No Decision Log row records it as design ahead of code.

**Sports Hub list.** Match rows already had the 12 radius; crest letters raised to 12 on `205:2`, `1009:673`, `5647:8023`, `5647:8169`. New state frames:

| State | Desktop | Mobile |
|---|---|---|
| Loading | `7490:103788` | `7490:105347` |
| Error | `7490:104323` | `7490:105790` |
| Empty | `7490:104835` | `7490:106210` |

**Frames 393, 394, 397** (`2286:1277`, `1315`, `1366`): no instance uses them. Hidden, prefixed `ARCHIVED — `, moved to y 15781. The briefed offset (y + height + 400) put them on the dark mode Brand Guide `5100:2`, so they sit below it.

**Footer divider:** 52 `Footer Rule` layers rebound from `color/icon/inactive` (navy 15%) to `color/text/on-navy` at 15% (white).

## Not matched

- Mobile Match Centre frames (canonical and state) still use Montserrat where the app uses Inter; only desktop typography was in scope.
- Desktop: sub tabs 32 (shipped 33); H2H rows and some row spacing are tighter than shipped; match frames keep crest art where the mock showed letters.
- Video clips were not compared (the mock had none). Momentum bar widths and marker data differ from the mock.
- Relegation uses `semantic/alert`; the app mixes it 85% with navy and no variable holds that mix.
- Loading skeleton bar widths are proportional estimates; the top progress bar is not drawn.
- The mobile Bundesliga header shows plain crest circles with no letter (component instance).
- The hero card frames keep three matches and league tabs, so they are taller than the captured card.

## For the founder

- **Code:** the momentum chart draws a red card glyph for every card, yellow included (`MomentumChart.tsx`, `mc-card-glyph--red`). This differs from Decision Log #639. Figma still draws it as the code does.
- Shipped Match Centre styles include 10 to 11px text and uppercase labels. The frames follow the code, so the "12px, no uppercase" check cannot pass on them.

## Checks

| Check | Result |
|---|---|
| Admin hash, first 2027 filtered ids (djb2-xor) | 1857274486 before and after, matches |
| Sports Hub hash, first 2,057 ids (FNV-1a, comma joined) | `a33a8789` before and after, matches |
| Top-level count | 2,107 to 2,204 (85 backups, 12 new frames) |
| Queue / Report Detail / Appeal Review content | 1100x620, 1098x1282, 1098x1455, unchanged |
| Overlaps | none for the new or moved top-level frames |

Across 26 changed frames compared with their backups (not descending into instances): text under 12px fell from 1,094 to 1,017; uppercase layers 223 before and after; unbound solid fills rose by 4, the four gold cards (no gold variable exists).
