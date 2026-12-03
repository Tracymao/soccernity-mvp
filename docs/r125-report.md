# R125: Figma sync, admin Talents frames match the shipped code

Follow-up to R123 and R124. Branch `figma/talents-code-parity`, from `origin/main` `2d4fa46`. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. The repo change is docs only; no code or tests changed and no tests were run.

## Result

11 existing Talents frames changed and 8 new frames added. Admin desktop only, 1440 wide. No prototype links.

### Existing frames

Every row also has: sidebar on the new `Active=Talents` variant, search bar shown, and its "Create" button hidden.

| Frame | State | What changed | Height before → after |
| --- | --- | --- | --- |
| `7501:101595` | List | Intro and table moved below the search bar; "Scheduled" pill from navy fill to the strong (green tint) pill | 1184 → 1184 |
| `7501:101776` | Community draft | Back link, meta row and cards moved; actions in the meta row; Source select disabled; first Move up and last Move down disabled; slot buttons at the small size; pill fixes; shortlist cards rebuilt | 2187 → 2251 |
| `7501:102170` | Contest week | As above, plus "Ask entrants for permission" | 2187 → 2251 |
| `7501:102568` | Fewer than 10 | As Community draft; one filled headline with an enabled Add | 1738 → 1806 |
| `7501:103143` | Empty shortlist | Actions in the meta row; "Discard draft" hidden; "Publish week" disabled; "Only 0 of 10 slots…" callout added | 1220 → 1184 |
| `7501:103275` | Loading | 10 skeleton blocks removed; "Loading…" text | 1220 → 1184 |
| `7501:103400` | Load error | "Try again" below the message, small size | 1220 → 1184 |
| `7501:103519` | Publish dialog | Line "These 10 clips go live…" hidden; "Publish week" disabled; buttons left-aligned, 8px gap; scrim 50% | 1184 |
| `7501:103656` | Pull dialog | Code copy; navy primary; buttons left-aligned; scrim 50% | 1184 |
| `7501:103780` | Discard dialog | Navy primary; buttons left-aligned; scrim 50% | 1184 |
| `7501:103904` | Clip stopped qualifying | Week-level callout and Replace removed; callout inside slot 2; "Pull clip" on every slot; "End week" in the meta row; contest shortlist rebuilt. **Moved** from x 0 to x 6160 (same y), because its new height ran into the dialog row | 2261 → 2329 |

### New frames

All names start "Admin — Talents — ".

| Frame | Name | x, y | What it shows |
| --- | --- | --- | --- |
| `7607:142639` | Week editor — Live | 6160, 463000 | "Live" pill, disabled Source, "End week", "Pull clip" on each slot, shortlist |
| `7607:143068` | Week editor — Ended | 7700, 463000 | "Ended" pill, no actions or shortlist, inputs and Move disabled, "Pull clip" enabled |
| `7607:143493` | Week editor — Moderator view | 9240, 463000 | Live week, read only; shell role reads "Moderator" |
| `7607:143918` | Week editor — Slot changed | 10780, 463000 | Slot 1 headline edited, primary "Save" before Move up |
| `7607:144347` | Week editor — Action error | 7700, 465300 | Contest, 8 of 10: error callout, "Asked 3 entrants for permission.", slots callout, "Suggested" cards |
| `7607:144781` | List — Loading | 9240, 465300 | Intro and "Loading…" |
| `7607:144973` | List — Load error | 10780, 465300 | Callout and 32px "Try again" |
| `7607:145168` | Dialog — End week | 4620, 467600 | "End this week?", Cancel and "End week" |

Error and notice share one frame: the permission request does not clear an earlier error, so both can show.

Not drawn, as briefed: a list empty state (the code has none) and the browser's confirm box. The Sponsored option is disabled for slots 1 to 3; the select is closed in every frame, so nothing changes visually.

## Shell

The Talents frames used the current shared `Admin Shell` set (`6014:12948`), not a stale or detached copy. The shared component lacked the item, so it was added there.

- A "Nav — Talents" row was added to all 12 variants, between Contest and Competitions, with the Media icon (the code uses `navMedia`).
- A 13th variant, `Active=Talents` (`7606:141130`), was added so Talents screens highlight their own item as the code does. The set widened from 18,380 to 19,920; nothing overlaps the added area.

**360 instances changed at the component step; 349 of them are outside the Talents frames.**

| Variant | Instances outside Talents |
| --- | --- |
| Moderation | 124 |
| Contest | 43 |
| Users | 42 |
| None | 39 |
| Settings | 33 |
| Competitions | 24 |
| Username reviews | 15 |
| Articles | 10 |
| Activity | 8 |
| Dashboard | 5 |
| Media | 4 |
| Categories | 2 |
| **Total** | **349** |

On those instances Competitions, Media and Activity moved down 54px inside the sidebar. Instance size, Settings position and search row visibility are identical before and after (hash over all 360). All 360 nav lists are 584 high, the smallest gap above Settings is 252px, and none overflows. No frame had a layer placed over the affected part of the sidebar.

## Beyond the brief (the code differed)

- Shortlist chips say **saves**, not "shares" (`talents-admin.service.ts`). Counts have no thousands separator. Contest chips read "Placed 1", not "Placed 1st", and contest cards have no score.
- Pills are drawn as the browser renders them: `.ac-pill` has `text-transform: capitalize`, so "Guardian Approved", "Sudden Spike: Check First", "1240 Views".
- The Source select is disabled once a week has any slot.
- "Sponsored" is the soft pill; "Live" and "Scheduled" are the strong pill.
- The dialog scrim used `color/overlay/scrim` (about 28%). It is now `brand/navy` at 50%, still bound.
- Dialog buttons are left-aligned (`.tl-controls`), and "Try again" sits under the error text (`.tl-callout` is not a flex box).
- Small buttons are 29px with `Admin/Pill` (Medium 12), except the list page rows and list "Try again" (32px).

## Checks

- Screenshots of all 19 frames were reviewed against the code strings (not committed). Nothing was checked in a running browser.
- Overlaps between visible direct children (shell, scrim and dialog excluded), including against the search bar: 0. Content outside its frame: 0.
- The 19 frames overlapping other top-level nodes: 0.
- Unbound solid fills outside the shell in the 19 frames: 0. No new styles or variables.
- Reactions (prototype links) in the 19 frames: 0.
- Shortlist and slot thumbnails: all 106 are 96×54.
- Fingerprint (size, text, visibility, fills, strokes, nested positions) of the 11 existing frames, before and after: the differences are the layers listed above plus layers that only moved. Page titles, the "10 of 10 slots filled" headings, the shortlist titles and intro lines, and the dialog frames' titles are identical.

## Baseline

| Reading | Before | After |
| --- | --- | --- |
| Top-level nodes | 2,620 | 2,694 |
| djb2-xor, first 2,027 ids excluding `7230:71662` | 1857274486 | 1857274486 |
| djb2-xor, first 2,620 ids | 772336350 | 772336350 |

Of the 74 new top-level nodes, **8 are from this pass**: `7607:142639`, `7607:143068`, `7607:143493`, `7607:143918`, `7607:144347`, `7607:144781`, `7607:144973`, `7607:145168`. The other 66 are Grassroots and Guardian team approval frames from another session.

## Code observations (found, not changed)

1. On a published (Live) week the per-slot callout says "Remove it and add a replacement", but the slot shows "Pull clip", not Remove. The wording and the button disagree.
2. The code's dialogs use navy primary for Pull clip, Discard draft and End week; the earlier frames used red for the first two. **Question for the founder: should destructive confirmations be red?** No destructive style was invented.
3. Adding a clip to a published week uses the browser's native confirm, not a designed dialog.
4. `.ac-pill { text-transform: capitalize }` capitalises every word of the Talents pills, which are written in sentence case. Probably unintended. If it is fixed, the frames need the sentence-case text back.
5. The admin search bar renders a helper line under the field ("Email lookups need the full address…") on every screen. The `Admin Shell` search row does not draw it, on Talents or any other admin frame.
6. "Ask entrants for permission" clears neither an earlier error nor an earlier notice, so both can show at once.
7. Talents and Media use the same sidebar icon.
8. The admin CSS does not reset paragraph margins, so spacing around `<p>` elements is probably larger in the browser than the 20px gap drawn. Read from the CSS, not measured.

## Differences not reconciled (Figma, left as they are)

- 40px buttons use Regular 14; the code is 600 (primary) and 500 (outline). The small "Save" is Medium; the code is 600. List row "Open" is Regular 14; the code is 13.
- Card titles are 20px; `.ac-card__title` is 18px. The slots card has no 12px gap between its title and slot 1.
- Dialog frames draw only the page title behind the scrim, and the dialog sits at y 200, not centred.
- Video elements are drawn as still thumbnails.
- Sample data: "Week 4 · 22–30 Nov 2026" is a nine-day range; real weeks are seven days.
- The `Show Action Button` property on the `Admin Shell` does not hide the "Create" button; each instance needs the layer hidden by hand.
