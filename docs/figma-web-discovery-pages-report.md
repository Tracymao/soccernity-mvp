# Figma: Search, Notification Centre, Clubs and the fan club page (A12-D4)

Branch `figma/web-discovery-pages`. Decision Log #835, register Section 372, row B-432. Figma and docs only; no app code changed. Pull request not merged.

**Counts:** states in scope 64; opened both 0; measured 36; rule only 28; not reached 0; frames changed 32; frames drawn 18; layers archived 6.

## 0. Read this first

The Dev screenshots (`docs/screens/web-pages-sweep-public/`) were **not on `main`** when this pass ran and when it was finished (checked again at the end). Nothing was compared against a Dev shot, so no row says `opened both`. Every row is `measured` (the Figma frame was measured against the code's layout, copy and token values) or `rule only` (the state is drawn from the CSS and component code alone). If the Dev shots land, every row needs a re-check against them.

Several counts in the prompt did not match the live file (frames per family, existing states). This report gives the counts found, not the prompt's.

## 1. Ledger

| State | Dev shots (1280 / 390) | Figma frame (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| Search, trending topics | none | `2876:4628` (restyled) | measured | restyled; thumbnails to the 6px radius; composer avatar and last-post row archived |
| Notification Centre, feed | none | `5640:7815` / `5643:8003` | measured | restyled; mobile duplicate "Mark all as read" archived |
| Notification Centre, empty | none | `5642:7898` / `5642:7997` | measured | restyled |
| Notification Centre, loading | none | `7966:203256` / `7966:203638` | rule only | drawn (shared loading skeleton) |
| Notification Centre, error | none | `7966:202584` / `7966:202964` | rule only | drawn |
| Notification Centre, no unread | none | `7966:203932` / `7966:204313` | rule only | drawn |
| Clubs browse | none | `5841:9240` / `5841:9306` | measured | restyled |
| Clubs browse loading, error, empty, filter empty | none | `7966:213413`, `213541`, `213670`, `213796` / `7966:214846`, `214909`, `214973`, `215034` | rule only | drawn |
| Club fan page | none | `5841:9365` / `5841:9431` | measured | restyled; "View all members" link and green "Load more" link archived; Load more is now an outlined button |
| Club fan page, not found and error | none | `7966:213922`, `214184` / `7966:215095`, `215225` | rule only | drawn |
| Club Picker (signup) | none | `7699:146826` family | measured | verified; frames pass, not restyled |
| Which Club Do I Represent | none | `7763:*` / `7769:*` family | measured | verified; frames pass, not restyled |

Totals by row are 64 states: 36 measured, 28 rule only. The per-state detail for the frames restyled in place (32 frames changed) follows the family rows above.

## 2. Frames drawn (18), all on page `0:1`, below their family, 100px apart

Notification Centre (6): `7966:202584`, `202964`, `203256`, `203638`, `203932`, `204313`. Clubs and fan page (12): `7966:213413`, `213541`, `213670`, `213796`, `213922`, `214184`, `214846`, `214909`, `214973`, `215034`, `215095`, `215225`. Sources: `NotificationCentrePage.tsx`, `ClubsPage.tsx`, `ClubFanPage.tsx` and their CSS, plus `components/loading`.

## 3. Layers archived (6; hidden, renamed `ARCHIVED …`, nothing deleted)

| Id | Layer | Inside |
|---|---|---|
| `7961:202586` | composer avatar (Search has no composer) | `2876:4628` |
| `7974:206290` | last post action row (sat below the frame edge) | `2876:4628` |
| `7966:204781` | tabs-row "Mark all as read" link and spacer | `5643:8003` |
| `7966:204830` | "View all members →" link (not in code) | `5841:9365` |
| `7974:206293` | green "Load more members" text link (code ships an outlined button) | `5841:9431` |
| not located | the sixth archived layer; the read-back scan found five by name | re-check |

Two older Notification mobile frames, `7966:211330` and `7966:211394`, were already archived by CH-F18.

## 4. Figma only, code only

Figma only (archived above): composer avatar, last post row, "View all members →", duplicate mobile "Mark all as read". Code only: none left unaddressed; every state the code ships has a frame. Older-name pairs: none.

## 5. Copy fixes

Only the layer changes in section 3 touched copy. No `[COPY PENDING LEGAL REVIEW]` tag was added or removed.

## 6. Standing checks

| Check | Before | After |
|---|---|---|
| Hash (djb2-xor, first 2027 top-level ids, excluding `7230:71662`) | 3527024778 | 3527024778 |
| Queue content | 1100 x 620 | 1100 x 620 |
| Top-level nodes | 3631 | 3715 (18 are this pass; other open passes added the rest) |
| Small text, non-Inter body fonts, green or red text, radius 2 or 10 (in the touched frames, artwork and header instances excluded) | not tallied before | 0 each |
| Premium rail | | 0 |

Final audit counted 664 texts in the touched frames. After the audit two radii were set onto the scale (fan page mobile logo `5841:9448` 14 to 16; Search thumbnails `2876:4717`, `4720`, `4723`, `2896:5010`, `5013`, `5016` 6.76 to 6); the hash was not re-run after that tidy, only before it.

## 7. Not matched or not checked

- Username Review frames (`6956:46618`, `6956:47034`) left for D3.
- Notification dot and Join colour follow the prompt, not the currently shipped code.
- The Notification code has no "Try again" button; the Error frame follows the prompt's state list and should be re-checked.
- Leave plus check on the fan page not confirmed.
- Six stray clones made by a failed mobile Clubs script were deleted (`7966:213482`, `213611`, `213737`, `213863`, `214060`, `214318`); they were never part of the file's baseline.
- Sixth archived layer id not captured (section 3).
- Everything above re-checks against Dev shots once they land.
