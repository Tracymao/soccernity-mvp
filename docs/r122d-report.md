# R122d report: Figma sync, Competition (web) fixes (follow-up to R122a)

Branch `figma/competition-sync-fixes`. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, section `Competition (web)` (`7550:108053`). Docs only in the repo. The app was not run; comparisons are with committed screenshots, CSS and components.

## 1. Baseline (page 0:1)

| Check | Before | After |
|---|---|---|
| Top-level nodes | 2,347 | 2,347 |
| djb2-xor, first 2,027 ids excluding `7230:71662` (ids joined with no separator) | 1857274486 | 1857274486 |
| Section height | 29,923 | 36,440 |
| Section children | 59 | 79 |

No section was added. Rows were added at the end of the existing section.

## 2. New frames (20)

| State | Desktop 1440 | Mobile 390 |
|---|---|---|
| Detail / Loading | 7574:114390 | 7574:115626 |
| Detail / Error (Retry) | 7574:114544 | 7574:115691 |
| Detail / Not found | 7574:114662 | 7574:115720 |
| Enter / Loading | 7574:114780 | 7574:115749 |
| Enter / Error (Retry) | 7574:114942 | 7574:115822 |
| Enter / Refused | 7574:114950 | 7574:115830 |
| Enter / Closed | 7574:115079 | 7574:115870 |
| Enter / Limit reached | 7574:115210 | 7574:115912 |
| Enter / Not eligible | 7574:115341 | 7574:115954 |
| Vote / Loading | 7574:115472 | 7574:115996 |

Names follow `Competition / <screen> / <state> / Desktop|Mobile`. Strings are from `competitionCopy.ts`. Refused shows "That post is already in a competition."; Not eligible shows "Finish setting up your profile to enter." (the line in the committed screenshots).

## 3. Existing nodes edited

| Node | Change |
|---|---|
| `Competition / Lock icon` `7556:109833` | The two rectangles are replaced by one vector from the SVG path in `CompetitionPredictPage.tsx` (14 px, 16 viewBox). Colour now `color/text/secondary` (was `color/text/primary`), as the muted row and the committed screenshot show. Its instances are in the Predict rows frames `7557:109818` and `7557:110054`. |
| Components frame `7550:108082` | Added `Competition / Mute icon` (Muted=Off and Muted=On) from the `VideoPlayer.tsx` paths, on a navy ground so the white icons are visible. |
| Vote tiles `7560:111089`, `7560:111245`; Move vote offer `7560:111660`, `7560:111820` | In each of the 8 players: the rectangle and polygon speaker is replaced by a `Mute icon` instance (Muted=Off), and a 24 px progress slider with a 3 px track (off-white, layer opacity 35%) is added at the bottom, at 0:00. |
| Sensitive media `7560:111312`, `7560:111446` | The ellipse eye is replaced by the vectors of `sensitive-eye-off.svg` (22 px, 2 px space below). Cover hint 12 px to 11 px, unlinked from its text style. Added the video length chip "0:24" (sample value) bottom left. The cover grew from 86 to 93 px high and was re-centred. |

Muted=On is a component only: no frame shows a muted player, because the player starts unmuted.

Check on edited frames: x, y, width and height of the eight edited frames match the readings taken before the edits, as does the components frame. The earlier versions of their inner layers were not captured before editing, so "nothing else moved" rests on the edit script touching only the layers listed above, not on a before and after comparison of every node.

Where the brief expected icons but the code has none: the Enter picker renders no icon (a sensitive post just has no thumbnail), and the detail fixtures show a "Locked" chip with no padlock. Neither was changed.

## 4. Navbar: no change

Instances counted on top-level and section frames with contest, leaderboard or competition names: `header 4` and `header 4 — mobile` only (contest 11 + 8, leaderboard 28 + 22, Competition results and leaderboard 22 + 21, `Competition /` frames 29 + 29). No initials variant is used. The file's convention is the avatar variant, so nothing was swapped. In code (`HeaderAvatarFace.tsx`) an approved picture shows the photo; otherwise initials; while the profile loads, a plain circle. The committed screenshots show accounts without a photo. The new frames use the same avatar instance.

## 5. Text sizes outside the scale

Both are 11 px because the CSS says so (`SensitiveMedia.css`), and both are left unlinked from any text style, for a future code decision:

- `.sensitive__cover-hint` ("Tap to view"): `7560:111437`, `7560:111482`.
- `.sensitive__duration` (length chip): one text layer in each of `7560:111312` and `7560:111446`.

The brief expected one off-scale layer; the length chip is a second CSS value. The notification frames from R122a also hold 34 px and 11 px text copied from the existing notification rows (`7560:112190`, `7560:112507`, `7560:112583`); not changed.

## 6. Verification

- No overlaps in the section; every frame is 1440 or 390 wide.
- No hidden layers; no unbound solid fills or strokes (instance internals not counted).
- No generic layer names in the new frames. 42 generic names remain in the R122a notification frames (cloned rows); R122a's report said it had none in its own layers. Not renamed, outside this brief.
- New frames: 30 text layers linked to a text style, 42 unlinked (semibold, bold or medium weights, which have no `Web/*` style; same as R122a). All on the scale.
- All 20 new frames were looked at by screenshot. Compared with the committed screenshots for the same ten states (desktop and mobile).

## 7. Differences not reconciled

- **Mobile side margin.** Committed mobile screenshots use 16 px; the Figma competition frames use 32 px (326 wide body). New frames follow the existing frames.
- **Mobile primary button.** In code it stays 200 px in a wrapping row. The new mobile Refused frame matches that. The existing mobile Confirm frame `7558:110887` stretches it to 326 px; not changed.
- **Sensitive cover on mobile.** CSS gives 148 px minimum width and 12 / 14 padding at 820 px and below; the Figma mobile cover is still 162 px with 14 / 18. Not changed.
- **Cover background effects.** The cover's drop shadow and the 28 px blurred media behind it are not drawn (as before).
- **Video controls.** The mute and play circles are solid navy in Figma and 65% navy in CSS (no visible difference on the navy placeholder). The play triangle is still the earlier polygon, not the SVG path.
- **Sample content.** Enter frames keep the R122a sample ("Best take on the derby", "2 entries left", a pale thumbnail); screenshots show "Derby commentary", "3 entries left" and a navy video.
- **Navbar.** Avatar instead of the screenshots' "?" initials (section 4).
- **Vertical spacing and skeleton widths** were built from the CSS and compared by eye, not measured.

## 8. Not drawn

- The compose banner (it belongs to a Community page).
- States that have committed screenshots but were not in the list: posts loading and posts error on Enter (`enter-posts-loading`, `enter-posts-error`), entries loading on Vote (`vote-entries-loading`), vote closed, failed and not eligible, and Predict closed and entry unavailable.
