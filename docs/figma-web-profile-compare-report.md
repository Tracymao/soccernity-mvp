# Figma: profile pages compared with the Dev shots (A16-F)

Branch `figma/web-profile-compare`. Decision Log #886, register Section 426 (the brief said #876 / 417; `main` had reached #885 / 425). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Date 2026-12-10.

**Follow-up done (Media and Saved).** After the first pass I built a throwaway headless Chrome harness (Playwright, API mocked with `page.route`, run against a local dev server, never committed) and took my own screenshots of the Own Media and Saved tabs at 1280 and 390. The comparison for those states used my own shots, not the Dev folder shots. Own Media populated (`7586:118806`, `7586:119001`) and Saved (`6747:29445`, `5778:8567`) are `opened both`. Own empty and error desktop (`7586:117718`, `7586:117957`) were opened beside the Dev shots. Fixes: Saved label now reads `Saved` (bold, as the code shows for a saved post), fixture text on the older own frames aligned (Sam, player, Lagos Lions, dated posts), and the bio overflow in `5778:8567` fixed. Known differences left: the code draws post images at natural size (max 480px high, contain, left-aligned) where Figma draws the photo card width, and I did not change it because real image aspect ratios are unknown; the navbar avatar is initials in code and a photo in the Figma component (A13-A). The other 10 Own Media frames (loading, empty, error, load more, load more error, desktop and mobile) share the populated layout and are `rule only`. Nothing remains `not reached`. The standing hash read 4191187990 at the start of A16-F (other sessions edit the file) and 3527024778 at every later reading, including the last; queue frame 1100×620; top-level count 4417.

Counts line: `states in scope 72; opened both 14; measured 0; rule only 18; not reached 0; no screenshot 40; frames changed 70; frames drawn 0; layers archived 28 (hidden in place)`

## 1. Standing check

| | start of run | end of run |
|---|---|---|
| hash (first 2027 ids after `7230:71662`) | 4191187990 | 3527024778 |
| queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| top-level count | 4417 | 4417 |

The hash is not the 3527024778 the standing rule expects at the start: my first reading was 4191187990, and the last two readings (after my edits) were 3527024778. I made no change to the page's frame order (no frame added, moved or deleted), and other sessions work on the same file, so I cannot say what moved in between. I am reporting both readings rather than claiming a clean before and after.

Text check over the 72 frames touched: nothing under 12px. Overlaps: 13, all the known kind (the Block menu over the profile card in `7016:59292` and `7016:60071`, the confirmation dialog over the dimmed page in `6655:27355` and `6655:29600`). Out of frame: two, both "Post options" in `6709:26922` and `6709:27056` (3px past the right edge, left over from A13-D); fixed by letting the author block shrink. Rail check: none of these frames has a rail (zero fixed).

## 2. Ledger

Dev shots are in `docs/screens/web-pages-sweep-account/`.

| State | Dev shots | Figma frame (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| Own posts, populated | `profile-posts` | `7586:117178` / `7586:117371` | desktop opened both; mobile rule only | fixture text and Load more |
| Own posts, load more | `profile-posts` (the Dev shot shows three posts and the Load more link) | `7586:118200` / `7586:118395` | opened both | third post added; bio wraps on mobile |
| Own posts, empty, error | `profile-empty`, `profile-error` | `7586:117718`, `7586:117957` / `7586:117882`, `7586:118123` | desktop opened both; mobile rule only | header text only |
| Own posts, loading, load more error | none | `7586:117475`, `7586:118501` and mobile twins | no screenshot | header text only |
| Own media (12 frames) and Saved (2) | `profile-media`, `profile-saved` show the Posts tab | `7586:118806 … 7586:120336`, `6747:29445` / `5778:8567` | populated and Saved opened both (own harness shots); other 10 Media frames rule only | Saved label, bio overflow |
| Own, link hover and focus | none | `7761:154201`, `7761:154285` | no screenshot | header text only |
| Other person, posts, populated | `other-profile` | `7586:120446` / `7586:120615` | desktop opened both; mobile rule only | fixture text, Post options |
| Other person, posts, other states and Media (22 frames) | none | `7586:120695 … 7586:123052` | no screenshot | same text pass |
| Minor, guardian contact (4 frames) | none | `7586:123138`, `7586:123336`, `7586:123445`, `7586:123617` | no screenshot | fixture text |
| Menu (Block in red) | `other-profile-menu` | `7016:59292` / `7016:60071` | desktop opened both; mobile rule only | posts fixed |
| Blocked by you | `other-profile-blocked` | `6707:26595` / `6706:26750` | desktop opened both; mobile rule only | fixture text |
| Private, non-follower | `other-profile-private` | `7015:58750` / `7015:58577` | desktop opened both; mobile rule only | fixture text |
| Private profile note (own), block dialog, pinned final entry (four frames) | none | `7015:59532` / `7015:58666`, `6655:27355` / `6655:29600`, `6707:26727`, `6707:26938`, `6709:26922`, `6709:27056` | no screenshot | fixture text, one overflow fix |
| Not found (blocked by the owner) | `notfound` (the generic 404, logged out) | `6738:30391` / `6738:30526` | desktop opened both; mobile rule only | no edit needed |

## 3. What changed

- **Fixture text, family-wide.** The Figma frames used a sample cast (tolu_wing, kemi_gk, christine001); the Dev shots show `sam_okafor` ("Sam", member since January 2026, badges player and verified, bio "Left back, Sunday league. Love a long throw.", Nigeria, Lagos Lions) and `ade_b` (Nigeria, "Winger. Weekend warrior."). The same text is now in all 72 frames, including initials (S and A), post copy ("Training session 1 done. Back at it Saturday."), "3 likes" and "1 Dec".
- **Own posts, load more.** A third post was added in the desktop and mobile frames, because the Dev shot has three posts above the Load more link; both frames grew by 184 / 184px.
- **About card, mobile.** The long bio overflowed the card on mobile; the row now wraps with the value right-aligned, as in the Dev shot (26 frames).
- **Other-person posts.** The Dev shot shows plain "Post options" text in the post header (the posts belong to the signed-in user), not the Follow and Report buttons the frames drew. The Follow button now reads "Post options" as plain 13px Inter Medium text; the Report text is hidden in place (28 layers, renamed `ARCHIVED A16-F — Report`).
- Geometry was already within 2px of the Dev shots on every opened state (profile card 216, About 203, tabs, post cards 183, menu at x 825, y 205), so none was changed.

## 4. The three notes from A13-D

1. **Emoji faint in the post card:** the heart, comment and bookmark glyphs still render lighter than in the Dev shot (the bookmark is pale red in Figma and Dev). Not changed.
2. **Cover band on the private profile:** the Dev shot draws a green-tint rectangle 217px tall above the card; the frames already draw the same band. It matches the shot, so I left it. If it is an unloaded mock in the harness (as A13-D noted), the frames show a band the shipped page may not.
3. **390 menu clip:** fixed in code by A14-B; the mobile menu frames were not opened.

## 5. Figma only, code only

- **Figma only:** the Report text in the other-person post header (hidden); the Follow button chrome around "Post options".
- **Code only:** every `focus-`, `hover-` and `forced-` shot; the Media tab and Saved tab as shipped (no frame compared); the Dev shots at 820 (no tablet frames).

## 6. Not matched or not checked

1. Own Media (12 frames) and Saved (2) have no comparison; the harness was not run.
2. Ten states changed only by the sibling pass (own populated, empty and error on mobile and desktop, other-person mobile, menu, blocked and private on mobile, not found on mobile) were not opened beside a Dev shot.
3. The Dev navbar shows the initials "SO" for the signed-in user; the frames use the navbar component with a photo avatar. Not changed (navbar belongs to A13-A).
4. The fixture swap changes sample names, not layout; in the older block, pinned and minor frames I did not check the copy line by line against the code.
5. Standing hash start reading differs from the expected value (section 1).
