# Figma: the page behind the Edit profile, Cover photo and Profile picture dialogs (A13-B)

Decision Log #843, register Section 382. Branch: the session's assigned branch `claude/dreamy-goldberg-4l9e18` (the prompt named `figma/web-edit-profile-backdrops`; the session may push only to its assigned branch). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

**Counts:** `states in scope 1; opened both 1; measured 0; rule only 0; not reached 0; frames changed 1; frames drawn 0; layers archived 81 (one hidden group)`.

**Read this first.**

1. **Only one frame in the three families draws a page behind a dialog: `1466:15934` (Edit Profile, 1440 wide).** The script over all 51 frames named `Edit Profile …`, `Cover Photo …` and `Profile Picture …` found 52 texts under 12px and 150 Montserrat texts of 16px or less, all in `1466:15934`. The other 50 frames (440, 560, 640 and 390 wide, and the notes frame `7128:70207`) are dialog-only crops: no navbar, no page, no scrim. They have 0 backdrop texts, so they were left alone (list in section 4). There is no tablet or mobile backdrop frame in these families. `5702:8317` (`Community — Edit Profile — Mobile`) is a full-page screen of the old Community layout, not a dialog on a scrim, and sits in the Community family the prompt forbids; not touched.
2. **`1466:15934` had no scrim.** The prompt says to keep the scrim and its opacity; the frame had none (checked: no node named scrim, overlay or dim, no rectangle over 700 wide except the old cards, no fill on the dialog frame). The Dev screenshot `profile-edit-after-1280.png` shows the page dimmed, so I drew one: `Scrim` `7980:211906`, 1440 x 900 at 0,0 (the Dev viewport is 900 tall), fill bound to `color/overlay/scrim` (Light navy at 27.75%), above the navbar and below the dialog. **This is an addition, not a keep. The founder should confirm it.**
3. The dialog `1466:18196` was not changed. It stays at x 400, y 246. Its z-order moved to the top of the page frame (needed so the new scrim sits under it); nothing else about it changed.
4. The Dev screenshots had landed on `main` (`docs/screens/web-pages-sweep-account/`). I opened `profile-edit-after-1280.png` and `profile-posts-after-1280.png` and the Figma frame side by side. Mobile (390) has no backdrop frame to compare.

## 1. What was done

* The 81 old top-level layers of `1466:15934` (three-column page: Trending news, Suggested, Trends, Fixtures, old header with the 8px dates, Montserrat body text) went into one hidden group `7980:211823`, `ARCHIVED — legacy backdrop (old three-column page, superseded by own-profile layout, A13-B)`, moved to y 3020 (group top + height + 400). Nothing deleted. The existing hidden `ARCHIVED — legacy Edit Profile` frame `7966:204606` and the navbar instance `2841:5719` stayed.
* New layer `Backdrop — own profile page (A13-B)` `7980:211824`: a copy of the `Page` frame `7586:117289` of `Profile / Own Posts — Populated / Desktop` (`7586:117178`, A12-D2), at x 0, y 90, under the navbar. It carries the shipped own-profile layout: 900 column at x 270, profile header 216 tall with the 120 avatar, `Edit Profile` 40 tall, About card, tabs with Posts selected, post cards radius 16, and `Load more`. Inter throughout, nothing under 12px.
* A third post card was added (clone of card 1) and `Load more` cloned from `7586:118393`, because the Dev page shows three posts and the link.
* Text changed so the page agrees with the dialog drawn over it (the dialog data is `Adeniyi`, `nelson_iheagwam`, `Fine Girl, Hard Arsenal Stan!`, `Chelsea`; the code's header shows the username big and the first name under it): `T` to `N` (3 avatars), `tolu_wing` to `nelson_iheagwam` (3), `Tolu` to `Adeniyi`, `Weekend winger.` to `Fine Girl, Hard Arsenal Stan!`, `Not set` to `Chelsea`, post bodies of card 3 to `Training session done. Back at it Saturday.` (the Dev string). Labels (`Edit Profile`, `Followers`, `Following`, `About`, `Bio`, `Country`, `Preferred Club`, `Posts`, `Media`, `Saved`, `Post options`, `Save`, `Load more`) already equal the code.

## 2. Ledger

| state | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| Edit Profile dialog over the own profile | `profile-edit-after-1280` / `profile-edit-after-390` | `1466:15934` / none | opened both (desktop) | backdrop rebuilt; scrim added |

Frame ledger: `1466:15934`, family Edit Profile, 1440 wide, backdrop texts before 199 (52 under 12px, 150 Montserrat) and after 46 (0 under 12px, 0 Montserrat), built from `7586:117289`.

## 3. Checks (script, outside the dialog, hidden and archived layers ignored)

| check | before | after |
|---|---|---|
| texts under 12px | 52 | 0 |
| Montserrat texts of 16px or less | 150 | 0 |
| green or red text | not counted | 0 |
| texts outside the frame | 0 | 0 |
| overlapping texts in the backdrop | not counted | 0 |
| radius 2 or 10 surfaces | not counted | 3, all inside the navbar instance (`I2841:5719;2838:3552`, `…3555`, `…2841:4245`) |
| selected rail row with a navy fill | 0 | 0 |

The three radius 2 or 10 surfaces belong to the shared navbar component, which another prompt in this round owns; not touched.

Standing check: hash 3527024778 before and after; queue content `5794:8710` 1100 x 620; top-level count 3756 at the start, 3764 at the end (other sessions; I added no top-level frame).

## 4. Left alone (backdrop already clean: there is none)

`6799:29324` to `6799:29492` (12 Profile Picture frames), `7966:214776`, `7966:214794`, `6800:29312` to `6800:29464` (12 Cover Photo frames), `7966:214812`, `7966:214829`, `6812:29354`, `6812:29396`, `6826:29317`, `6826:29358` (crop), `6800:29476`, `6800:29492`, `6807:29312`, `6807:29329`, `7126:70207`, `7126:70221`, `7127:70207`, `7127:70241`, `7127:70284`, `7127:70330`, `7127:70375`, `7127:70414`, `7127:70453`, `7132:70207`, `7763:158882`, `7763:158974`, `7763:159054`, `7128:70207` (notes).

## 5. Older-name pairs, Figma only, copy fixes

* Older-name pairs: none in this family.
* Figma only: the old three-column page (Trending news, Suggested, Trends, Fixtures, Pictures, legal links) is archived in `7980:211823`; the code's own profile ships none of it.
* Copy fixes: section 1.
* Code only: `focus-`, `hover-`, `forced-` and `progress-` shots (not drawn); a 390 and an 820 backdrop for the dialogs (no frame exists; the dialog frames are crops).

## 6. Not matched or not checked

* No colour or pixel measurement of the Figma frame against the Dev PNG beyond the side-by-side look and the column geometry (column 900 at x 270 on 1440, equal to 190 to 1090 on 1280; header 216 tall).
* Below the dialog the page frame (2709 tall) is white after the posts end; I did not shorten the frame.
* The Dev dialog scrolls inside the viewport; the Figma dialog is drawn full length, as A12-D3 left it.
* The scrim height (900) is taken from the Dev viewport, not from a Figma token.
