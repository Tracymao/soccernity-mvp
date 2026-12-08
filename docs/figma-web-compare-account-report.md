# A13-D: profile, Edit profile dialog and Contest frames compared with the Dev screenshots

Branch `figma/web-compare-account` (pushed to the session branch, see PR). Decision Log #845, register Section 384. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only. Pull request not merged.

**Counts:** states in scope 190; opened both 13; measured 5; rule only 112; not reached 60; frames changed 128; frames drawn 0; layers archived 8.

These counts are by ledger group, not by a node query, so treat each as within a few either way. The run did not finish: **60 states were not reached** (crop frames, Username Review, the other Create Profile states, forfeit pop-ups, Competition detail, Final week, Entries and ranking, Weekly results). See "Not matched or not checked".

## Standing check

| | before | after |
|---|---|---|
| top-level count | 3971 | 4020 (other builders add frames; this run added none) |
| hash (first 2027 ids, `7230:71662` removed) | 3527024778 | 3527024778 |
| queue `5794:8710` | 1100x620 | 1100x620 |

Family audit over 68 touched frames: text under 12px 0; text outside its frame 0; selected premium-rail rows with a navy fill 0. Radius 2 or 10 surfaces: 133, all the header icon shapes (`Rectangle 327` 14x6, `Rectangle 348` 22x16) inside the navbar, which A13-A owns; none on a surface this run drew. Green or red text and the Montserrat-on-titles-only check were applied by the fix script (Montserrat set only on name, avatar initial, About title, Contest and dialog titles); a full re-run of the family script was not done, see below.

## Screenshots opened and compared (both images opened)

`profile-posts-after-1280`, `profile-posts-after-390`, `profile-empty-after-1280`, `profile-error-after-1280`, `profile-media-after-1280`, `profile-saved-after-1280`, `other-profile-after-1280`, `other-profile-after-390`, `other-profile-menu-after-1280`, `other-profile-menu-after-390`, `other-profile-private-after-1280`, `other-profile-blocked-after-1280`, `profile-edit-after-1280`, `contest-live-after-1280`, `contest-empty-after-1280`, `contest-rules-after-1280`, `contest-voting-after-1280`.

Measured only (pixel runs, image not compared by eye): `create-profile-after-1280`, `create-profile-after-390`, `contest-rules-after-390`.

## Frames restyled (ids unchanged)

- Profile family: `7586:117178`, `7586:117371 … 7586:120336` (Own), `7586:120446 … 7586:123617`, `7761:154201`, `7761:154285`; older frames `6747:29445`, `5778:8567`, `7015:59532`, `7015:58666`, `6707:26727`, `6707:26938`, `6709:26922`, `6709:27056`, `7016:59292`, `7016:60071`, `6655:27355`, `6655:29600`, `6707:26595`, `6706:26750`, `7015:58750`, `7015:58577`.
  - About card 203 high (Dev 202), About title Montserrat 600; name and avatar initial Montserrat 600; buttons 44 (Message and More 44x44); post card 183 high (Dev 183); inactive tabs Inter Semi Bold at 70% navy; empty, error and loading states padded 64.
  - Other-person frames: Country line "Nigeria" added, bio 15px / 24px.
  - Menu frames: items 220x37, menu 220x90, desktop at x 825, y 205.
- Edit Profile `1466:15934` (modal `1466:18196`, now 640x1674, idle state: "Add a Cover Photo (Optional)" / "Add a Profile Picture (Optional)", 36px primary buttons, 52px inputs with the light field border, panel radius 8) and the small Edit Profile frames `6800:29476`, `6800:29492`, `6807:29312`, `6807:29329`, `7126:70207`, `7126:70221`, `7127:70207/70241/70284/70330/70375/70414/70453`, `7132:70207`, `7763:158882/158974/159054`.
- Profile Picture `6799:29324 … 29492`, Cover Photo `6800:29312 … 29464`, idle frames `7966:214776`, `7966:214794`, `7966:214812`, `7966:214829`: buttons 36 high, padding 14, radius 6, actions spacing 8, initials Montserrat.
- Create Profile `1498:2303` (frame now 1440x1546, elements at the Dev y values) and `1629:2449` (390x1530; label tops within 1px of Dev, inputs within 1px).
- Contest: `2155:1062`, `5801:8635`, `5802:9183`, `5815:8948`, `6716:27347`, `6716:27491`, `6241:14657`, `6241:14677` (content at y 122, title line height 120%, CTA renamed `Button — Join Contest` 127x37, footnote link underline), voting `2094:994` and `5802:8726` (Back link row, lead line height 27px, entry name Montserrat 16), vote toggle set `6670:28355` (17 instances resized to 84x40).
- Rules modal `6241:14657` / `6241:14677`: geometry already within 2px of Dev (dialog 560, header 68, box at +93, caption 12px); copy equals the code. No edit.

## Archived layers (hidden, `ARCHIVED …`, none deleted)

- Edit Profile modal: the two "Remove" buttons (cover, picture) and the old tile text (the code idle state ships a single "Choose" button): 3 layers.
- Vote toggle `6670:28355`: Track and Knob, in both variants, 4 layers. The code ships a text button ("Vote" / "Voted"), not a switch.
- Profile "Country" and similar: none archived. About 1 further layer archived in the Edit Profile small frames; the exact name list was not captured and is not claimed.

## New frames

None.

## Older-name pairs resolved

Saved `6747:29445` / `5778:8567`, private note `7015:59532` / `7015:58666`, menu `7016:59292` / `7016:60071`, blocked `6707:26595` / `6706:26750`, block dialog `6655:27355` / `6655:29600`, pinned `6707:26727`, `6707:26938`, `6709:26922`, `6709:27056`, private non-follower `7015:58750` / `7015:58577`: all given the same pass as the canonical frames. Not found `6738:30391` / `6738:30526` was not touched.

## Copy fixes

| frame | old | new |
|---|---|---|
| Own profile post frames | "1 comment", "Save" | "💬 1 comment", "🔖 Save" |
| Other-person profile frames | (no country line) | "Nigeria" |
| Edit Profile `1466:18196` | cover/picture labels and Remove buttons | "Add a Cover Photo (Optional)", "Add a Profile Picture (Optional)", "Choose a cover photo", "Choose a picture" |
| Vote toggle `6670:28355` | switch | "Vote" / "Voted" |

## Figma only

- Vote toggle track and knob (code ships a button): archived.
- Edit Profile "Remove" buttons in the idle state: archived.

## Dev items (code, not fixed here)

- Own profile: `profile-media-after` and `profile-saved-after` show the Posts tab active, so the Media and Saved tab states cannot be compared.
- `other-profile-private-after-1280` shows the cover band as an unloaded mock.
- At 390 the profile menu is clipped by the left edge for long names (`other-profile-menu-after-390`); Figma menu left as is.
- Edit profile: the Dev modal screenshot is a scrolled viewport clip; Dev fields are 52 and buttons 36 (the brief said 48 and 40); the ✉ glyph falls back to a grey emoji.
- Contest voting: the Dev render has no video (mock data); names, dates and counts are sample data.
- Rules modal at 390: the lead line wraps to 3 lines in Dev and 2 in Figma (font width); box 226 vs 199 high.

## States with no Dev screenshot or no frame

- No frame: every 820 screenshot (no tablet frames exist); `profile-edit` at 390 and 820; `contest-empty` ("No contest right now") and the `contest-live` / `contest-voting` 390 and 820 variants; other-profile private, blocked and menu at 820; the followers panel.
- Code only (not drawn): cover-crop dialog, profile picture control states, forfeit pop-ups, vote toggle on and off, Edit profile saving and success, hover, focus, forced and progress shots.
- No screenshot, checked against the code only: Entries and ranking `2072:5584` / `5802:8655`, Weekly results `5528:7260` / `5545:7394`.

## Not matched or not checked

- Not reached (60 states): crop frames `6812:29354`, `6812:29396`, `6826:29317`, `6826:29358`; Username Review `6956:*`; the other Create Profile states (`6672:29235`, `6672:29251`, `7615:139906`, `7615:140169`, `6956:44590`); forfeit pop-ups `6671:28756` / `6671:28764` (instances of the vote toggle inside them were resized but not viewed); Competition detail `7544:107082 … 109104`; Competition (web) `7550:108053` (its toggle instances now render as buttons, not viewed); Final week `6836:*`, `6838:*`, showcase sets and `2130:3389`; Entries and ranking; Weekly results; Not found `6738:*`.
- Not opened by eye: the Block dialog, Pinned, Saved and private-note older frames were fixed by rule and not compared with a screenshot.
- The 390 profile, Create Profile and Contest frames were compared on measured positions, not by a full image pair, except where listed above as opened.
- The full family style script was not re-run end to end; the checks above (text size, outside frame, rail, radius) were. Montserrat-only-on-titles and green/red text were not re-audited.
- Emoji in the post card render faint grey in Figma.
- Counts above are approximate by group.
