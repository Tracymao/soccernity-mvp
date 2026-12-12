# A21-B: Figma, finish the A20 leftovers, Create Profile with the picker

Figma and docs only. Decision Log #911, register Section 452. Fetched `main` first: it held A21-A (Decision Log #910, register Section 451, merge d5aa4d6), so #911 / Section 452 were the next free numbers. Others may renumber. Not merged by the agent.

`states in scope 58; opened both 47; measured 9; rule only 0; not reached 0; frames changed 66; frames drawn 13; layers archived 19` (plus 2 states with no screenshot, the Muted "load more" pair, not built in Dev). Counts of changed frames and archived layers are taken from the working notes, not a fresh recount.

**Not reached:** none. **Measured only (Figma side not opened visually):** Bants mobile cards (4), Create Profile desktop no-match, Create Profile mobile chosen, no-match, loading, load failed.

## Ledger

| state | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| Muted list, empty, loading, load failed, unmute failed | muted-accounts-list | `8158:255963`, `256034`, `256108`, `256183` + unmute-failed / `8158:256370`, `256460`, `256553`, `256647` | opened both (10 states) | switch rows on/off/on, error gap 16, mobile row padding 12, full-width Try again |
| Muted load more | none | `8158:256277` / `8158:256760` | no screenshot (not built) | only mobile row padding touched |
| Profile menu Mute / Unmute | profile menu 1280 / 390 | `7016:59292`, `7016:60071` / `8158:257619`, `8158:258491` | opened both (4) | `tobi_9`, bio "Winger from Lagos", posts archived, "No posts yet.", heights 900 / 844 |
| Edit Profile club picker (8 states) | edit-profile-club-picker | `8160:256875`…`257059` / `8160:257082`…`257266` | opened both (16) | modal 640 / 358, row text and gap, error 13 Semi Bold navy, spinner centred |
| Bants card loaded, picture, loading, load failed | bants-profile-card 1280 | `7734:148079`, `8161:258919`, `8161:261306`, `8161:263696` | opened both (4) | skeleton bars repositioned; card never shows "You" |
| Bants card mobile | 390 | `8161:264677` and siblings | measured (4) | page padding 20 vs Dev 32 not matched |
| Community narrow 1200 | community-narrow-1200 | `8094:255026` | opened both | content replaced to Dev, height 900 |
| Pinned final entry | pinned-final-entry | `6707:26727` / `6709:26922` | opened both (2) | locked action buttons resized |
| Carousel hover (desktop), single page (mobile) | final-week-carousel-* | `6836:29561` / `6838:29502` | opened both (2) | names, "Showing 1 to 3 of N finalists", arrow state |
| Club Picker loading, mobile | club-picker-signup-loading 390 | `8174:1496` (new) | opened both | drawn from `5784:8848` |
| Create Profile empty, picker open | create-profile-club-picker | desktop `8175:1237`, `8175:1783` / mobile `8176:1316`, `8176:1512` | opened both (4) | drawn; heights equal Dev |
| Create Profile chosen, loading, load failed (desktop) | same | `8175:1507`, `8175:2376`, `8175:2659` | opened both (3) | field screenshots compared |
| Create Profile no-match desktop; mobile chosen, no-match, loading, load failed | same | `8175:2095` / `8176:1411`, `8176:1649`, `8176:1755`, `8176:1863` | measured (5) | heights and button tops equal Dev |

## Frames restyled (ids kept)
Muted desktop `8158:255963`, `256034`, `256108`, `256183`, mobile `8158:256370`, `256460`, `256553`, `256647`; profile menus `7016:59292`, `7016:60071`, `8158:257619`, `8158:258491`; the 16 Edit Profile picker frames; Bants loading cards `8161:261306`, `8161:264677`; Community narrow `8094:255026`; pinned `6707:26727`, `6709:26922`; carousel `6836:29561`, `6838:29502`.

## Archived (hidden, inside `ARCHIVED …`, nothing deleted)
Post cards in the 4 profile menu frames; Community narrow tabs, lorem posts, fixture rows, third suggestion; free-text Preferred Club group in each of the 12 Create Profile frames; empty text and design note in `8174:1496`.

## New frames (13, end of page)
`8174:1496` (follows `club-picker-signup-loading-after-390.png`). Create Profile desktop `8175:1237`, `8175:1507`, `8175:1783`, `8175:2095`, `8175:2376`, `8175:2659`; mobile `8176:1316`, `8176:1411`, `8176:1512`, `8176:1649`, `8176:1755`, `8176:1863`. All follow `docs/screens/create-profile-club-picker/`.

## Older-name pairs resolved
Profile menu `ade_b` became `tobi_9`; Create Profile free-text Preferred Club replaced by the picker field.

## Figma only (open: is this a feature?)
`6800:29476` / `6800:29492` (Edit Profile Flagged Bio / Preferred Club); Create Profile Flagged frames `6672:29235` / `6672:29251` (bio only after A21-A); stale design note under `8152:1126`; archived Bants "Posts" stat.

## Code only (not drawn)
Carousel hover mobile and desktop single page; Community narrow 820; Community 1200 messages-open; `club-picker-confirmation`, `club-picker-profile-picker` (not built per INDEX); all `focus-`, `hover-`, `forced-`, `progress-` shots.

## Copy fixes
`ade_b` to `tobi_9`; bio "Winger from Lagos"; "No posts yet."; "No fixtures today."; "Updated 19:08"; "Showing 1 to 3 of 5 finalists" and "of 3 finalists"; Create Profile label "Preferred Club (Optional)". No `[COPY PENDING LEGAL REVIEW]` tag touched.

## Standing check
Before: hash 3527024778, top-level count 4488, queue `5794:8710` 1100 x 620. After: hash 3527024778, count 4501 (+13 drawn, at positions 4488 to 4500, after the first 2027), queue 1100 x 620. One combined script run returned 4191187990; it was a script fault, and the standalone re-run and the run without the new ids both returned 3527024778. Text check over 56 touched frames: nothing under 12px, nothing outside its frame; the only overlap is the profile menu dropdown over the bio, as in Dev. No solid navy selected rail rows found in touched frames (zero fixed).

## Dev screenshots opened
`docs/screens/muted-accounts-list/`, `edit-profile-club-picker/`, `bants-profile-card/`, `create-profile-club-picker/`, and from `web-states-sweep-3/`: community-narrow-1200, pinned-final-entry, final-week-carousel-*, club-picker-signup-loading.

## Not matched or not checked
- Community navbar at 1200 (shared instance, photo avatar vs "SO" chip).
- Bants mobile frames: 20px page padding and 350 card vs Dev 32 / 326; Bants page body fixtures differ from Dev.
- Create Profile mobile base frame uses 18px side margins vs Dev 16; interior differences up to about 4px compensated by padding.
- Placeholder colour left as navy @70% (Dev is browser default #757575, no token).
- Envelope glyph renders pale in Figma (emoji font fallback).
- Create Profile Dev shows 3 picker rows, Edit Profile fixture 4.
- Muted "load more" has no Dev shot; Create Profile mobile chosen, no-match, loading, load failed were checked by measurement only.
