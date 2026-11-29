# Figma: remaining footers, mobile alert sheet and article share icon (CH-F2)

Date: 2026-11-29. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Branch `figma-footers-alert-article`. Figma and docs only: no application code changed, no tests run. Light mode only.

The reference was the built web app (`apps/web`, `vite preview`, API mocked) captured with Playwright and installed Chrome at 1440px and 390px.

## Part 1: footers

### What the live footer shows

Logo mark and "Soccernity" wordmark; facebook, X, Tik Tok, YouTube; Terms of Service, Privacy Policy, Contact Us; a divider line; "Report a concern"; the copyright text. Live height: 360px desktop, 443px mobile.

The task brief said the live footer has no logo mark. It does (`Footer.tsx` renders it, and the screenshot shows it, though only the green parts are visible on navy). The logo mark was kept.

### Counts

- Footers found (frames holding a `Footer Rule` layer, `ARCHIVED` frames excluded): **52**, 26 desktop and 26 mobile.
- Changed: **50** (48 not yet corrected, plus the two mobile Sports Hub reference footers, for spacing).
- Already correct, unchanged: **2** (`7451:89818`, `7451:89409`, desktop Sports Hub).
- Tablet footers: **none found**. Dark-mode footers: **none found**.
- No footer is an instance or a main component: all 52 are plain frames, so each was edited on its own.

### What changed

- **Instagram and LinkedIn:** the two item frames were hidden (`visible = false`), the same method CH-F used. Nothing was deleted.
- **Report a concern:** a copy of the CH-F text node (`7451:94466` desktop, `7451:94468` mobile), placed between the divider and the copyright.
- **Legal links and copyright:** already matched the live text on all 52. No change.
- **Mobile labels:** four social labels per footer set to hug, so they no longer wrap letter by letter.
- **Mobile spacing, as live:** social gap 36 to 24; legal links gap 16 / 8 to 28 / 12. This also applies to the CH-F reference footers `6143:2457` (bar `6143:2466`, links `6143:2498`) and `6143:2533` (bar `6143:2542`, links `6143:2574`), which differed from the live page.
- **Screen frames:** where a footer ended a frame without auto layout, the frame grew by the same amount (`resizeWithoutConstraints`, so no other layer moved).

Result: all desktop footers are 358px high and all mobile footers 442px.

To revert a footer: show the two hidden layers, delete the new link node, and restore the frame height.

### Desktop (24 changed)

| Footer | Screen frame | Hidden | New link | Frame height |
|---|---|---|---|---|
| `5213:6816` | `5204:6728` | `5213:6833`, `5213:6853` | `7466:82558` | - |
| `6158:111` | `5953:10771` | `6158:128`, `6158:148` | `7466:82560` | 11741 to 11785 |
| `6158:246` | `5953:11364` | `6158:263`, `6158:283` | `7466:82561` | 11741 to 11785 |
| `6158:392` | `5997:10905` | `6158:409`, `6158:429` | `7466:82564` | 4502 to 4546 |
| `6158:527` | `5997:11224` | `6158:544`, `6158:564` | `7466:82565` | 4502 to 4546 |
| `6158:673` | `6113:14053` | `6158:690`, `6158:710` | `7466:82568` | 2155 to 2199 |
| `6158:808` | `6113:14199` | `6158:825`, `6158:845` | `7466:82569` | 2155 to 2199 |
| `6158:954` | `6114:14222` | `6158:971`, `6158:991` | `7466:82570` | 2114 to 2158 |
| `6158:1089` | `6114:14352` | `6158:1106`, `6158:1126` | `7466:82571` | 2114 to 2158 |
| `6158:1235` | `6114:14471` | `6158:1252`, `6158:1272` | `7466:82572` | 2114 to 2158 |
| `6158:1370` | `6114:14601` | `6158:1387`, `6158:1407` | `7466:82573` | 2114 to 2158 |
| `6477:20173` | `6477:20050` | `6477:20190`, `6477:20210` | `7466:82580` | 1005 to 1049 |
| `6477:20416` | `6477:20402` | `6477:20433`, `6477:20453` | `7466:82581` | 1005 to 1049 |
| `6884:32032` | `6884:31883` | `6884:32049`, `6884:32069` | `7466:82584` | - |
| `6885:32023` | `6885:31869` | `6885:32040`, `6885:32060` | `7466:82585` | - |
| `6885:32210` | `6885:32076` | `6885:32227`, `6885:32247` | `7466:82586` | - |
| `6885:32400` | `6885:32263` | `6885:32417`, `6885:32437` | `7466:82587` | - |
| `6885:32590` | `6885:32453` | `6885:32607`, `6885:32627` | `7466:82588` | - |
| `6885:32760` | `6885:32643` | `6885:32777`, `6885:32797` | `7466:82589` | - |
| `7050:63483` | `7050:63460` | `7050:63500`, `7050:63520` | `7466:82596` | 2155 to 2199 |
| `7050:63579` | `7050:63556` | `7050:63596`, `7050:63616` | `7466:82597` | 2186 to 2230 |
| `7050:63762` | `7050:63739` | `7050:63779`, `7050:63799` | `7466:82598` | 2186 to 2230 |
| `7141:70328` | `7141:70207` | `7141:70345`, `7141:70365` | `7466:82602` | - |
| `7141:70493` | `7141:70383` | `7141:70510`, `7141:70530` | `7466:82603` | - |

### Mobile (24 changed, plus the 2 reference footers above)

| Footer | Screen frame | Hidden | New link | Spacing and labels | Frame height |
|---|---|---|---|---|---|
| `5543:7662` | `5543:7407` | `5543:7679`, `5543:7699` | `7466:82559` | labels `5543:7678` `5543:7688` `5543:7692` `5543:7698`; bar `5543:7671`; links `5543:7703` | - |
| `6158:1748` | `5956:10960` | `6158:1765`, `6158:1785` | `7466:82562` | labels `6158:1764` `6158:1774` `6158:1778` `6158:1784`; bar `6158:1757`; links `6158:1789` | 5920 to 5944 |
| `6158:1815` | `5956:11331` | `6158:1832`, `6158:1852` | `7466:82563` | labels `6158:1831` `6158:1841` `6158:1845` `6158:1851`; bar `6158:1824`; links `6158:1856` | 5920 to 5944 |
| `6158:1891` | `6000:11346` | `6158:1908`, `6158:1928` | `7466:82566` | labels `6158:1907` `6158:1917` `6158:1921` `6158:1927`; bar `6158:1900`; links `6158:1932` | - |
| `6158:1958` | `6000:11377` | `6158:1975`, `6158:1995` | `7466:82567` | labels `6158:1974` `6158:1984` `6158:1988` `6158:1994`; bar `6158:1967`; links `6158:1999` | - |
| `6158:2034` | `6115:14611` | `6158:2051`, `6158:2071` | `7466:82574` | labels `6158:2050` `6158:2060` `6158:2064` `6158:2070`; bar `6158:2043`; links `6158:2075` | 1487 to 1511 |
| `6158:2101` | `6115:14684` | `6158:2118`, `6158:2138` | `7466:82575` | labels `6158:2117` `6158:2127` `6158:2131` `6158:2137`; bar `6158:2110`; links `6158:2142` | 1487 to 1511 |
| `6158:2177` | `6116:14627` | `6158:2194`, `6158:2214` | `7466:82576` | labels `6158:2193` `6158:2203` `6158:2207` `6158:2213`; bar `6158:2186`; links `6158:2218` | 3730 to 3754 |
| `6158:2244` | `6116:14685` | `6158:2261`, `6158:2281` | `7466:82577` | labels `6158:2260` `6158:2270` `6158:2274` `6158:2280`; bar `6158:2253`; links `6158:2285` | 3730 to 3754 |
| `6158:2320` | `6116:14734` | `6158:2337`, `6158:2357` | `7466:82578` | labels `6158:2336` `6158:2346` `6158:2350` `6158:2356`; bar `6158:2329`; links `6158:2361` | 3730 to 3754 |
| `6158:2387` | `6116:14792` | `6158:2404`, `6158:2424` | `7466:82579` | labels `6158:2403` `6158:2413` `6158:2417` `6158:2423`; bar `6158:2396`; links `6158:2428` | 3730 to 3754 |
| `6477:20711` | `6477:20677` | `6477:20728`, `6477:20748` | `7466:82582` | labels `6477:20727` `6477:20737` `6477:20741` `6477:20747`; bar `6477:20720`; links `6477:20752` | 980 to 1004 |
| `6477:20778` | `6477:20764` | `6477:20795`, `6477:20815` | `7466:82583` | labels `6477:20794` `6477:20804` `6477:20808` `6477:20814`; bar `6477:20787`; links `6477:20819` | 980 to 1004 |
| `6886:32432` | `6886:32370` | `6886:32449`, `6886:32469` | `7466:82590` | labels `6886:32448` `6886:32458` `6886:32462` `6886:32468`; bar `6886:32441`; links `6886:32473` | - |
| `6886:32550` | `6886:32485` | `6886:32567`, `6886:32587` | `7466:82591` | labels `6886:32566` `6886:32576` `6886:32580` `6886:32586`; bar `6886:32559`; links `6886:32591` | - |
| `6886:32650` | `6886:32603` | `6886:32667`, `6886:32687` | `7466:82592` | labels `6886:32666` `6886:32676` `6886:32680` `6886:32686`; bar `6886:32659`; links `6886:32691` | - |
| `6886:32753` | `6886:32703` | `6886:32770`, `6886:32790` | `7466:82593` | labels `6886:32769` `6886:32779` `6886:32783` `6886:32789`; bar `6886:32762`; links `6886:32794` | - |
| `6886:32856` | `6886:32806` | `6886:32873`, `6886:32893` | `7466:82594` | labels `6886:32872` `6886:32882` `6886:32886` `6886:32892`; bar `6886:32865`; links `6886:32897` | - |
| `6886:32939` | `6886:32909` | `6886:32956`, `6886:32976` | `7466:82595` | labels `6886:32955` `6886:32965` `6886:32969` `6886:32975`; bar `6886:32948`; links `6886:32980` | - |
| `7050:63955` | `7050:63933` | `7050:63972`, `7050:63992` | `7466:82599` | labels `7050:63971` `7050:63981` `7050:63985` `7050:63991`; bar `7050:63964`; links `7050:63996` | 1487 to 1511 |
| `7050:64050` | `7050:64028` | `7050:64067`, `7050:64087` | `7466:82600` | labels `7050:64066` `7050:64076` `7050:64080` `7050:64086`; bar `7050:64059`; links `7050:64091` | 1558 to 1582 |
| `7050:64145` | `7050:64123` | `7050:64162`, `7050:64182` | `7466:82601` | labels `7050:64161` `7050:64171` `7050:64175` `7050:64181`; bar `7050:64154`; links `7050:64186` | 1558 to 1582 |
| `7141:70580` | `7141:70548` | `7141:70597`, `7141:70617` | `7466:82604` | labels `7141:70596` `7141:70606` `7141:70610` `7141:70616`; bar `7141:70589`; links `7141:70621` | - |
| `7141:70658` | `7141:70635` | `7141:70675`, `7141:70695` | `7466:82605` | labels `7141:70674` `7141:70684` `7141:70688` `7141:70694`; bar `7141:70667`; links `7141:70699` | - |

`6000:11346` and `6000:11377` already had 139px of empty space under the footer, so they were not resized (now 115px).

### Second sweep

Visible "Instagram" or "LinkedIn" text outside `ARCHIVED` frames, whole page: only in `2286:1277` (`Frame 393`), `2286:1315` (`Frame 394`) and `2286:1366` (`Frame 397`). All 52 footers show four socials, the three legal links and "Report a concern".

### Skipped (not page footers)

- `Frame 393`, `394`, `397` (`2286:1277`, `2286:1315`, `2286:1366`): the social strip on three 1200 x 1200 "General Public Notice" social-post graphics. They are not desktop or mobile screens and have no web counterpart. **They still show Instagram.** Founder to say whether these graphics should change.
- Sidebar legal blocks named `Legal footer` (236 wide): `6828:29971`, `6781:30018`, `6782:30604`, `6768:29538`, `7015:59409`, `7015:60184`, `7016:59951`.
- Old sidebar legal links named `Group 358` (with "Privacy Settings" and "2022"): `1447:4361`, `2876:6845`, `2896:7108`, `1620:22385`, `1466:17955`, `2448:4779`, `2459:7222`, `2459:9659`, `2459:12071`, `2459:14435`, `2256:13232`, `2448:4309`, `6655:29346`.
- No `Group 47` or `Group 55` footer wrapper was found.

## Part 2: mobile match card alert sheet `6992:59734`

Backup: `ARCHIVED — Sports Hub — Match card — Kickoff alert states (Mobile, W8, B-070) (before CH-F2)`, node `7466:81220`, at x 0, y 387000.

### Differences found and fixed

| Item | Sheet before | Live at 390px | Sheet after |
|---|---|---|---|
| Card width | 350 | 326 | 326 (sheet side padding 20 to 32) |
| Card corner and shadow | 10, none | 12, shadow | 12, shadow (as the CH-F list row) |
| Row order | time, stacked teams, bell, scores | time, crest, home, scores, away, crest, bell | live order |
| Bell | before the scores | 36px, 16px from the right edge | 36px at x 274 |
| Not-started time | 20:00, tinted pill | 15:00, outlined pill | 15:00, outlined |
| Started match | Man City 1-1 Brighton, "LIVE" | status text, score | Liverpool 2-1 Chelsea, "67'" |
| Pill width | 46 | 48 | 48 |

- New rows: `7466:81330` (off), `7466:81576` (on), `7466:81822` (loading), `7466:82068` (error), `7466:82314` (started), cloned from the CH-F list row `7451:89901`.
- Replaced old row layers: `6992:59738`, `6992:59759`, `6992:59780`, `6992:59800`, `6992:59824` (kept in the backup).
- The alert instances `6992:59752`, `59773`, `59794`, `59814`, `59838` were kept and moved to x 274. The five state frames, their previews and captions were narrowed to 326.
- States shown: Off, On, Loading, Error, Started. The code has the same five. A signed-out row has no control at all; no state was added for it.

### Not matched

- **Team names:** the live row on `main` breaks them letter by letter ("Liv / erp / ool"). The sheet draws readable stacked names, as CH-F did. PR #981 (CH-H24), open when this was written, fixes the page.
- Card height is 72 to 74 (live 82, because of the broken names). Crests are drawn; the mock had no logo, so the live capture shows initials.
- The error line stays in Inter; the live line is Montserrat.
- The live capture of the error state showed a navy bell border because the pointer was still over it; the CSS gives red at rest, and the sheet keeps red.

## Part 3: X logo in the Blog Article Detail frames

Frames: `5997:10905`, `5997:11224` (desktop), `6000:11346`, `6000:11377` (mobile). **12** bird glyphs replaced with a copy of the footer X vector (`7451:89843`), each keeping the old colour and centre and fitted inside the old size. All replacements are named `X`. No `twitter` layer name remains in the four frames.

| Old layer | New vector | Where |
|---|---|---|
| `5997:10940` in `5997:10939` | `7466:82606` | share row, desktop logged in |
| `5997:10933` in `5997:10932` | `7466:82607` | share row, desktop logged in |
| `5997:11259` in `5997:11258` | `7466:82608` | share row, desktop logged out |
| `5997:11252` in `5997:11251` | `7466:82609` | share row, desktop logged out |
| `6000:11151` | `7466:82610` | share row, mobile logged in |
| `6000:11157` | `7466:82611` | share row, mobile logged in |
| `6000:11452` | `7466:82612` | share row, mobile logged out |
| `6000:11458` | `7466:82613` | share row, mobile logged out |
| `5997:11121` in `5997:11118` | `7466:82614` | round sign-in badge |
| `5997:11440` in `5997:11437` | `7466:82615` | round sign-in badge |
| `6000:11343` in `6000:11340` | `7466:82616` | round sign-in badge |
| `6000:11634` in `6000:11631` | `7466:82617` | round sign-in badge |

- The four mobile share-row birds were bare layers named `Vector`, which a name search does not find.
- Renamed to `X`: icon frames `5997:10939`, `10932`, `11258`, `11251`; badge groups `5997:11116`, `11435`, `6000:11338`, `11629` and their `twitter logo` frames.
- The round badges keep their old circle colour, `#55acee` (the old Twitter blue). It is outside the brand palette and was there before; founder or design to decide.
- Some mobile share-row icons sit out of line with "Share via:". This was there before and they were not moved.
- **Live share row:** on `main` it is a decorative placeholder (an X character and a phone emoji, `aria-hidden`, no links). The Figma rows were not redrawn to look like it. PR #982 (CH-H25), open when this was written, replaces the placeholder with real links.

## Page check

- Top level of `0:1`: the 2049 existing ids are unchanged and in order (hash `77d5de6c`). One node added: the backup `7466:81220`.
- Node count (not descending into instances), the 2049 existing nodes: 182063 before, 183232 after. The difference of 1169 is 48 new links, 4 fewer layers in the badges, and 1125 in the rebuilt sheet (94 to 1219, mostly crest vectors).
- The whole-canvas `get_metadata` pull the brief asked for was not used (CLAUDE.md: it cannot return). Footers were found by traversal: the `Footer Rule` layer, footer text, and layer names.
- One temporary slice was created to look at a social graphic and removed at once.

## Other differences seen, not changed

- The footer divider is visible on the live page (white at 15%) and invisible in Figma (navy at 15% on navy; the code comment and Decision Log #213 record this).
- Mobile footer side padding is 20 in Figma and about 27px live.

## After merging main (2026-11-29)

#981 (CH-H24) and #982 (CH-H25) merged after the comparison above, so the statements above that they are open describe the time of writing. Figma was not rechecked or redrawn against either:

- On narrow screens the live match row now puts status, home team and away team on separate lines. The mobile sheets still draw the single-row layout.
- The live Blog article page now has real share links. The Figma share rows still show the earlier design with the X logo swapped in.
