# CH-F11: Figma frames for CH-H41 to CH-H44 (Decision Log #721, B-389, Section 294)

Figma and docs only. No application code changed. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Code is the source of truth (Option C): every frame was read against the merged web code on `origin/main` `7566412f`. Light mode, desktop 1440 and mobile 390, existing variables and styles only (no new colour). Invented names only.

New frames sit in free canvas at x 112000 and right (y -110 to 20100), with a one-line label above each row. Backups of changed frames sit at y 602200, below the last CH-F10 backup row (its bottom edge was 601756).

## Standing checks

| Check | Result |
|---|---|
| Admin djb2-xor over the first 2027 ids, excluding `7230:71662` | `1857274486` (unchanged) |
| Sports Hub FNV-1a over the first 2057 ids | `a33a8789` (unchanged) |
| Original 3119 top-level ids, same order | FNV-1a `4935abe4` before and after |
| Top-level count | 3119 to 3216: 91 added by this pass (27 backups, 51 new frames and components, 13 labels); 6 `Message — … Load error` frames at y 604864 (`7761:156377` to `7761:157140`) were added by a parallel session during the run, not by me, and are untouched |
| Overlaps among new and backup frames | none |
| Text under 12px, unbound fills, in what I built | none |

Method notes: the admin hash is the documented one (ids joined with no separator). The Sports Hub method is not written down anywhere I could find; `a33a8789` is reproduced by joining the first 2057 page ids with commas. Clones were appended to the page end, because a clone lands next to its source and would have shifted the hashed range.

## Task 1: guardian "Other" box (CH-H41)

Box drawn directly under the select, as the form's own label, field and hint (`guardianRelationshipOther.ts`: label "Their relationship to you", helper "For example: aunt, older sister, family friend."). Focus on the box when "Other" is chosen, as the code does. The filled state is also drawn focused (the person is typing). Error line sits where each page puts it: after the box and before the info panel on signup (3px alert bar, primary text), between the notice and the buttons on change-guardian-email (plain text). The code gives the box no invalid-state styling, so none is drawn.

| State | Change email desktop | Change email mobile | Signup desktop | Signup mobile |
|---|---|---|---|---|
| Box focused, empty | `7761:148620` | `7761:149584` | `7761:150014` | `7761:150355` |
| Box filled ("Aunt") | `7761:148780` | `7761:149635` | `7761:150081` | `7761:150400` |
| Error: required | `7761:148940` | `7761:149686` | `7761:150148` | `7761:150445` |
| Error: length ("A") | `7761:149101` | `7761:149738` | `7761:150217` | `7761:150492` |
| Error: characters ("Aunt!") | `7761:149262` | `7761:149790` | `7761:150286` | `7761:150539` |
| Error: not allowed | `7761:149423` | `7761:149842` | not drawn | not drawn |

- Too short and too long share one message ("Their relationship must be 2 to 40 characters."), so one frame covers both.
- Not-allowed is a server refusal. Change-guardian-email shows it inline (drawn). On signup it appears on the Register step, one screen after the field (Section 289), so it is not drawn on the details step. The typed text in the not-allowed frames is a stand-in; no trigger word is drawn.
- The select and the box both read "Their relationship to you" (known open item, B-384 text), drawn as shipped.
- Frames with no box are unchanged (they are the other options' states).
- Existing signup mobile frame `5539:7354` carried the text "[COPY PENDING LEGAL REVIEW]" in its small print (`5539:7398`); the shipped page has no tag. Corrected on the original (backup `7761:152484`) and not drawn in the five new mobile frames. Desktop `5108:6627` had none.

## Task 2: profile links (CH-H42)

26 own-profile frames had "(view)" (52 text layers). All 26 changed in place: each "(view)" layer hidden and renamed `ARCHIVED (view) — removed by CH-H42` (nothing deleted), stats now plain "Followers" and "Following" (Inter 500, 14px, primary text, no underline at rest), stat frames 44px high with a 6px radius (desktop was 24; mobile already 44). Desktop frames that hug their content grew by 20px.

Changed (backup in brackets, in the same order): Own Posts Populated D `7586:117178`, M `7586:117371`; Loading D `7586:117475`, M `7586:117641`; Empty D `7586:117718`, M `7586:117882`; Error D `7586:117957`, M `7586:118123`; Load more D `7586:118200`, M `7586:118395`; Load more error D `7586:118501`, M `7586:118698`; Own Media Populated D `7586:118806`, M `7586:119001`; Loading D `7586:119107`, M `7586:119273`; Empty D `7586:119350`, M `7586:119514`; Error D `7586:119589`, M `7586:119755`; Load more D `7586:119832`, M `7586:120029`; Load more error D `7586:120137`, M `7586:120336`; Own Minor guardian contact D `7586:123138`, M `7586:123336`. Backups: `7761:150586` to `7761:152395` (26 frames, named `ARCHIVED — <name> (before CH-F11)`).

New states (desktop): hover `7761:154201` (underline, 2px offset); focus `7761:154285` (underline plus a 2px navy ring, 2px offset, ring `7761:154587`).

The own-profile Followers and Following list panel has no frame in the file (the "follower" frames that exist are other-user private profiles), so there was nothing to keep or correct.

## Task 3: back to top (CH-H43)

- Component set "Back to top" `7761:154598`: Default `7761:154588`, Hover `7761:154591`, Focus `7761:154594`. 44px circle, `brand/navy`, chevron `color/text/on-navy`, effect style `elevation/menu` (same as `--sn-elevation-2`: 0 4 16). Hover: `brand/green` fill, `color/text/on-green` chevron. Focus: 2px `brand/green` ring, 2px offset.
- `Blog Article / Back to top / Desktop` `7761:154599` (copy of `5997:10905`; 24px; viewport 1440x900 scrolled 1500, past 1350) and `/ Mobile` `7761:154941` (copy of `6000:11346`; 16px; viewport 390x844 scrolled 1400, past 1266). A dashed outline marks the viewport at that scroll. Originals untouched.
- Annotation `7761:155340`: where it does not appear, one line per group from `backToTopRoutes.ts`.

## Task 4: video player (CH-H44)

Eight states, each desktop (640x360 player) and mobile (358x201): Idle, Playing, Paused, Tap feedback — Play, Tap feedback — Pause (caption "shows 600ms, fades over the last 150ms"), Muted, Sound on, Ended.
- Desktop: `7761:155533`, `155544`, `155553`, `155562`, `155574`, `155586`, `155595`, `155604`.
- Mobile: `7761:155617`, `155630`, `155641`, `155652`, `155666`, `155680`, `155691`, `155702` (44px drag area dashed and labelled).
- Feed card, autoplaying beside person-started: desktop `7761:155895` and `7761:155922`; mobile `7761:155951` and `7761:155979`.
- Annotation `7761:156009`: autoplay places and the rules, from Section 292.
- Mute button 44px bottom right (6px from the right, 4px above the bar area), always visible; bar 3px, always visible. Glyphs and icons are the CSS's own paths (`createNodeFromSvg`), not any other app's icons. The video frame is the Blog hero photo as a stand-in.

## Task 5: overlap check

Frame `7761:156035` (Community feed, 390x844, a video card with its bottom edge 4px above the screen bottom). **Yes, the arrow and the mute button overlap at 390 wide**, but only while a video's bottom edge passes the bottom of the screen. Arrow x 330 to 374 (16px from the right), mute button x 308 to 352 (video 324 wide in a 358 card, 16px padding, 6px from the video edge): they share 22px horizontally. Vertically the arrow occupies 16 to 60px above the screen bottom and the mute button 48 to 92px above the video's bottom edge, so they meet when the video's bottom edge is between 12px above and 76px below the screen bottom (an 88px scroll window). Drawn offset: 22 x 8px. Largest: 22 x 44px. A video that autoplays at 60% in view and is 182px tall starts at the top of that window (3px). The arrow (z-index 30) sits over the mute button there. A video narrower than the card has no horizontal overlap. Nothing moved in code. Assumption: card margin 16 and card padding 16 (the code's phone rule), border 1px.

## Not done, could not match, follow-ups

- Admin "Correct date of birth" guardian block (`6752:29980`, `6752:30141`): also gained the box, left out so the admin baseline stays unchanged.
- Signup not-allowed state (Register step has no frame in scope).
- Blog Article copies inherit text under 12px (7 nodes desktop, 85 mobile) and 4 unbound fills each from their sources (same counts on the sources). Not changed: the copies must match the originals. The article frames need their own restyle.
- Older Community mobile frames draw 20px card padding; the code's phone rule is 16px. My mobile feed cards use 16px plus the border. The 107 older frames were not corrected.
- Not drawn (not asked): the 3px inset green keyboard focus ring on the player's surface, mute button and bar; the bar thickening to 5px on hover; reduced-motion variants; hover and focus on mobile.
- Screenshot-checked: one frame of each kind (change email focused and not allowed, signup length and characters, profile and focus, component set, article desktop, video pause and ended, feed pair desktop and mobile, overlap). The rest come from the same scripts.
- Build Plan docx not edited (no #712 to #715 or #721 row). The Figma follow-up lines of B-384 to B-387 now read "done in CH-F11 (admin guardian block excluded)"; the admin exclusion applies to B-384 only.
