# Figma: Muted accounts list, profile menu, Edit Profile club picker, Bants profile card (A20-H)

Decision Log #909, register Section 450. Branch note: the prompt names `figma/muted-editprofile-bants-card`; this session must push to `claude/optimistic-heisenberg-rf84ha`, so the work is there. Pull request into `main`, not merged.

## First paragraph: what was and was not reached

`states in scope 40; opened both 8; measured 0; rule only 30; not reached 0; no screenshot 2; frames changed 29; frames drawn 34; layers archived 22`.
Every state in scope has a frame. Only 8 states were opened beside their Dev screenshot; the other 30 were drawn from the shipped CSS and the Dev report values, checked by script (text size, outside frame, overlap) and, for some, looked at in Figma only. They are `rule only`, not compared. The two `no screenshot` rows are Load more on the muted list: the code renders it (it reuses the Blocked users class) but the Dev folder has no shot of it. Dev shots were on `main` when I started (fetched `main` at `8b6bad1`, Dev numbers seen: #902 Bants card, #903 A20-A, #904 Edit Profile picker and A20-C, #905 Muted list, #906 to #908 the other A20 Figma rounds). The next free numbers on `main` were #909 and Section 450.

**INDEX.md is stale for this family** (a failure to report, not mine to fix here): `docs/screens/web-states-sweep-3/INDEX.md` still says `muted-accounts-empty` is "NOT CAPTURED: not built". A20-F built the list and its empty state afterwards; the shots are in `docs/screens/muted-accounts-list/`. I drew the state from those. The INDEX needs regenerating by the Dev half.

## Standing check

| | Before | After |
|---|---|---|
| Hash (first 2027 ids, `7230:71662` removed) | 3527024778 | 3527024778 |
| Queue `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 4454 | 4488 (+34 = the frames I drew; no other session moved anything) |

Text check (script, hidden and ARCHIVED layers ignored): 33 frames touched in place or cloned (profile menus, Edit Profile page, 22 Bants frames, 6 Bants clones) have no text under 12px, none outside its frame, no overlap inside the card or menu. The muted frames (14) and the 16 Preferred Club frames: same, all clean. Premium rail check: no selected rail row with a solid navy fill in any of my frames (0 fixed).

## Ledger (`state | Dev shots | Figma desktop / mobile | how checked | result`)

Muted accounts list (A20-F, `docs/screens/muted-accounts-list/`):

| State | Dev | Figma D / M | How checked | Result |
|---|---|---|---|---|
| list | `list-1280/390` | `6990:55319`, `6990:55499` / `6990:55997`, `6990:56036` | D: opened both. M: rule only | section added to all four canonical frames |
| empty | `empty-*` | `8158:255963` / `8158:256370` | rule only | drawn |
| loading | `loading-*` | `8158:256034` / `8158:256460` | rule only | drawn |
| load failed | `load-failed-*` | `8158:256108` / `8158:256553` | D: opened both. M: rule only | drawn |
| unmute failed | `unmute-failed-*` | `8158:256183` / `8158:256647` | D: rule only. M: opened both | drawn |
| load more | none | `8158:256277` / `8158:256760` | no screenshot | drawn from the shared Blocked users pattern; Dev has no shot |

Profile menu (Mute / Unmute next to Block): `profile-menu-mute-*`, `profile-menu-unmute-*`. Frames `7016:59292` (desktop) and `7016:60071` (mobile) gained "Mute ade_b" between Copy Profile Link and Block (menu now 220 x 127, as in the Dev shot). New: `8158:257619` desktop and `8158:258491` mobile show "Unmute ade_b". How checked: all four rule only (I opened the Dev Mute 1280 shot and the Figma Unmute desktop frame, but they are not a matching pair; the page behind the menu also differs, see below).

Edit Profile club picker (A20-G, `docs/screens/edit-profile-club-picker/`), 560 wide excerpt frames (like the neighbouring G5 frames) and 390 wide:

| State | Figma D / M | How checked |
|---|---|---|
| empty | `8160:256875` / `8160:257082` | rule only |
| chosen | `8160:256884` / `8160:257091` | rule only (mobile opened beside `chosen-390` before a height fix, not reopened after) |
| legacy "Current: <text>" | `8160:256899` / `8160:257106` | rule only |
| picker open | `8160:256913` / `8160:257120` | D: rule only. M: opened both |
| picker with Load more | `8160:256964` / `8160:257171` | D: opened both. M: rule only |
| no match | `8160:257017` / `8160:257224` | rule only |
| loading | `8160:257037` / `8160:257244` | D: opened both. M: rule only |
| load failed | `8160:257059` / `8160:257266` | rule only |

Bants profile card (A20-E, `docs/screens/bants-profile-card/`): all 22 `Card — Profile` instances in the Bants home frames restyled in place (see below), plus six new full-page clones.

| State | Figma D / M | How checked |
|---|---|---|
| loaded, no picture | `2256:6802` (card `7734:148079`) and 21 more / `5650:8074` and the mobile set | D: opened both. M: rule only |
| loaded, picture | `8161:256919` / `8161:264086` | rule only (the gradient stands in for the photo, as the Dev test image is a generated gradient) |
| loading skeleton | `8161:259306` / `8161:264517` | D: opened both. M: rule only |
| load failed | `8161:261696` / `8161:264951` | rule only |

## Frames restyled (id) and the changes (frame, old, new)

- Muted canonical `6990:55319`, `6990:55499`, `6990:55997`, `6990:56036`: added the "People you've muted" section (Montserrat 600 16/24 heading, three rows 594 x 58 / 326 x 58, avatar 40, Unmute 83 x 40). `6990:55499` shrank from 2517 to 875 tall, `6990:56036` grew to 728; panel cards grew to 590. Rows are clones of the Blocked users row.
- Edit Profile page `1466:15934`, field `7966:204682`: "Lagos Lions" in a text input became "No club chosen yet." (secondary, 15px) with a "Choose a club" button (40 tall) and the hint "Only you can see this. It doesn’t make you a member of the club or change the club you represent." (12px). Field grew 77 to 103. The modal's total height was not re-read after this.
- Bants cards (22, ids in the script list: `7734:148079`, `7734:148502`, `7734:148823`, `7734:149049`, `7734:149225`, `7734:149656`, `7734:149451`, `7734:148644`, `7735:146646`, `7735:146775`, `7735:146911`, `7735:147191`, `7735:147527`, `7735:147733`, `7735:147299`, `7735:147049`, `7761:165326`, `7761:165777`, `8124:255205`, `8124:257599`, `8124:258153`, `8124:258591`): name "Adeniyi Christiana" to "temi_t"; "Bants profile" to "@temi_t"; initials "AC" to "TT" at 15px; counts "—" to "1,284" and "96" at 15px; Stats spread edge to edge; "View profile" got the green underline mark; card height 272 to 239 (the Dev card is 239).

## Archived layers

22: in each Bants card, `ARCHIVED — Bants card placeholder layers (A20-H)` (hidden, at card height + 400) holds the "Posts" stat and the note "Follower/post counts aren’t pa…". The code has neither (Dev report decision 2).

## New frames (34), all at the end of the page

Muted `8158:255963`, `8158:256034`, `8158:256108`, `8158:256183`, `8158:256277` and mobile `8158:256370`, `8158:256460`, `8158:256553`, `8158:256647`, `8158:256760`. Menus `8158:257619`, `8158:258491`. Preferred Club: the 16 ids in the ledger. Bants: `8161:256919`, `8161:259306`, `8161:261696`, `8161:264086`, `8161:264517`, `8161:264951`. The picker body was built from the sign-up search icon and the Blocked users button and row styles, values from `PreferredClubField.css` (badge 40 radius 8, rows radius 8, panel radius 12 on the 12% green tint, search 48 with a navy 2px focus ring as in the Dev shot, Cancel with a green underline mark). I did not clone the sign-up picker cards themselves: their rows are 106 tall with a Join button, not the 62 tall Choose rows the code ships.

## Older-name pairs resolved

None needed in this family. The old Bants frames ("Bants homepage - …") and the newer "Bants — … Mobile" ones are different pages, not duplicates; all got the same card.

## Figma only (open: is this a feature?)

- `6800:29476` / `6800:29492` "Edit Profile — Flagged Bio / Preferred Club": draw a free-text Preferred Club flagged "Please rephrase". After A20-G the Edit Profile code no longer sends or shows club text (Create Profile still does, so `6672:29235` / `6672:29251` stay correct). Left untouched.
- The archived Bants "Posts" stat and "counts aren’t…" note (now in `ARCHIVED` layers).

## Not matched or not checked

- `5702:8317` "Community — Edit Profile — Mobile" is the old full-page screen (Montserrat 11 and 12px, 44 tall r10 inputs, "Chelsea" with a ▾). The Dev 390 shot is a modal. Untouched: a rebuild to the modal is open.
- Edit Profile modal `1466:18196`: only the Preferred Club field was changed; not compared with the Dev modal as a whole.
- The profile page behind the menu in `7016:59292` shows a posts list; the Dev menu shot shows an empty "No posts yet." profile. Only the menu was compared.
- Switch positions: the Dev list shots show two switches on; the canonical muted frames keep the states their names give.
- Hover on "Choose" (navy border on Dock Street FC) and focus rings other than the search box: code only, not drawn.
- `Soccernity Theme` bindings: copied from existing nodes (navy text, secondary text, white, 15% border, 12% tint, green). No new colour. The picture placeholder gradient uses the two brand colours.
- 30 of 40 states are `rule only`. I ran short of budget to open the Figma side of each beside its Dev shot after building 34 frames.
