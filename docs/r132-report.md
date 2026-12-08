# R132: Figma, admin Clubs screens and a Clubs item in the Admin Shell

New design work. Branch `figma/admin-clubs`, from `origin/main` `ed200f1d`. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. The repo change is docs only; no code or tests changed and no tests were run. No prototype links.

## Result

13 new frames, all admin desktop, 1440 wide, in one clean row at y 469000 (the free band between the Talents frames, which end at y 468784, and the Talents creator frames, which start at y 470500). Frames sit 1540 apart from x 0. The shell set got a new nav item in all 14 existing variants plus a 15th variant. The coordinator shell got the same item, and a companion component draws it active.

### New frames

All names start "Admin — Clubs — ". Heights are content-driven with a 1184 floor.

| Frame | Name | x | Height | What it shows |
| --- | --- | --- | --- | --- |
| `7955:218821` | List | 0 | 1293 | Title, intro, toolbar (Country and League selects, primary "Add club"), table of 12 clubs with "Edit", "Load more" |
| `7955:219313` | List — Saved | 1540 | 1335 | Same, plus the one-line status "Club added." under the toolbar |
| `7955:219616` | List — Loading | 3080 | 1184 | Intro and "Loading…" |
| `7955:219918` | List — Load error | 4620 | 1184 | Intro and callout "Couldn't load this right now. Please try again." with a 32px "Try again" |
| `7955:220223` | List — Empty | 6160 | 1184 | Toolbar and "No clubs yet. Add the first club." |
| `7955:220525` | List — Filter empty | 7700 | 1184 | Country England, League Nigeria National League, "No clubs match those filters." |
| `7955:220843` | List — Moderator view | 9240 | 1293 | Shell role "Moderator"; no "Add club", no "Edit" |
| `7955:221158` | List — Coordinator view | 10780 | 1191 | Coordinator shell with Clubs active; no "Add club", no "Edit" |
| `7955:221504` | Add club (dialog) | 12320 | 1184 | Empty; "Add club" disabled (40% opacity) |
| `7955:221782` | Add club (dialog) — Name taken | 13860 | 1184 | Filled; callout "A club with that name already exists in Nigeria Premier Football League, Nigeria." (two lines, fits) |
| `7955:222064` | Add club (dialog) — Something went wrong | 15400 | 1184 | Filled; callout "Something went wrong. Please try again." |
| `7955:222346` | Edit club (dialog) | 16940 | 1184 | Prefilled, "Members: 1,284", "Members can't be changed here.", "Save changes" disabled |
| `7955:222626` | Edit club (dialog) — Changed | 18480 | 1184 | Name edited; "Save changes" enabled |

### How they were built

- The list was cloned from `Admin Tournaments / Entries — Filtered` (`7787:169866`): same select fields (label, 40px control, green tint 12%, radius 6, "⌄"), same table card (radius 12, header row on the green tint, 1px dividers), same Neutral Small button (the outline "Edit", 32 high, "Load more", 32 high) and the Primary Large button for "Add club". The intro line is the Talents subtitle (Web/Body 14). Loading text and the load-error callout are clones of the Talents ones.
- The dialogs are clones of the Talents "Pull clip" dialog (560 wide, radius 16, padding 24, scrim `brand/navy` 50%, buttons left-aligned with 8px gap). Inputs are 44 high, radius 8, green tint 12%, as in the roles report. A disabled primary is the same frame at 40% opacity, as in the Talents Publish dialog.
- The list frames draw the shell's search bar and helper line once, and content starts at y 298 (40px lower than before R129). The two dialog frames draw only the page title behind the scrim, like the Talents dialogs, with the dialog at y 200.
- Every fill and stroke outside the shell instance is bound to a variable. No new styles, variables or colours. Pill-style text is not used.
- Sample data: 12 rows. Arsenal, Chelsea, Liverpool, Manchester City (Premier League, England); Leeds United, Sunderland (Championship, England); Enyimba, Remo Stars, Rivers United, Shooting Stars (Nigeria Premier Football League, Nigeria); Warri Wolves (Nigeria National League, Nigeria); Surulere Rovers (Lagos Sunday League, Nigeria; invented grassroots club). Member counts are invented. No logos.

## Shell decisions

### Staff shell (`Admin Shell`, set `6014:12948`)

- A `Nav — Clubs` row was added to **all 14 existing variants**, directly after `Nav — Tournaments` and before Media. The brief said "after Competitions and before Media", but Tournaments (added by TRN-2B) already sits between those two, so Clubs follows Tournaments. If Clubs should sit directly after Competitions, it is a one-row move per variant.
- A 15th variant, **`Active=Clubs`** (`7955:51426`), was added at x 21560. The set widened from 21,460 to 23,000; its height is unchanged (1224). Variants are all 1440 x 1184.
- The row is a clone of the Tournaments row (same layout, radius variable, text style, active and inactive fills and the Active indicator).
- **Instances: 467 changed** (every shell instance on the page, since the component changed): Moderation 125, Tournaments 85, Settings 44, Users 44, Contest 43, None 39, Competitions 24, Talents 19, Username reviews 15, Articles 10, Activity 8, Dashboard 5, Media 4, Categories 2. No instance changed size (the nav list is inside a fixed-size sidebar frame).
- The nav list grew from 12 rows (638 high) to 13 rows (692 high), a 54px step. The Settings row stays pinned to the bottom of the 880px sidebar column. **Smallest gap between the list and Settings is 144px** (was 198), in all 467 instances; overlap with Settings: 0. Every instance has 13 rows with Clubs directly after Tournaments and visible.
- The search helper still shows once in every live admin frame: the helper layer was not touched, and the 13 new frames show it once (screenshots).
- The Carbon glyph is `badge` (see below), not `badge-filled` (there is none).

### Coordinator shell (`Admin Shell — Tournament coordinator`, `7843:177372`)

- This is **one detached component, not a variant of the staff set** (R-TRN-4C cloned the Tournaments variant and detached it). It has no Settings row and no search bar.
- A `Nav — Clubs` row (inactive style) was added after Tournaments. The component keeps its 1440 x 1184 size; the nav list is now 98 high (two rows) and the sidebar column does not overflow.
- It has no variants, so a new **companion component** `Admin Shell — Tournament coordinator — Clubs active` (`7955:51565`) was added inside the section `TOURNAMENT (phase 4)` (`7843:177126`) at x 4300, y 7400, with a label above it (`7955:51604`). It differs only in that Tournaments is inactive and Clubs is active. It sits in a free band of the section, not a new top-level node. The Coordinator view frame uses an instance of it.
- **61 instances changed** (all of the original coordinator component's instances found in the section's frames). All 61 show two rows, none overflows, no size changed. The Narrow shell (`7895:187736`) was not changed (see "Found, not changed").
- The coordinator shell draws no search bar, so the Coordinator view frame follows the other coordinator frames: title at y 129, content at y 196 (not 298). The brief says every admin screen has the search bar and helper line; the code may differ for the coordinator.

### Icon

Carbon `badge` (32px, star on a medal with a ribbon), imported from `@carbon/icons` 11.93 (`svg/32/badge.svg`), two paths flattened into one vector, scaled to 21px high (17.2 x 21) and centred in the 24 x 24 icon frame, which is named `carbon:badge`. The vector is `carbon:badge-glyph`. Fills bind to `VariableID:5096:8` (inactive) and `VariableID:5182:6654` (active). It reads clearly at 24px and differs from Talents (star), Media (image) and Competitions (bars). **Note: Carbon's badge is an outline medal, not a solid shape like the sibling icons.** Carbon has no `badge-filled` and no plain `shield-filled` in this package, so the fallback in the brief was not available either.

Exported icon node ids for the code agent (inactive then active): row `7955:456` (`Nav — Clubs`, in `Active=None`), icon frame `7955:457`, glyph `7955:464`. The active glyph is the vector inside `Nav — Clubs` in `Active=Clubs` (`7955:51426`). The SVG for the code agent is Carbon's own: viewBox `0 0 32 32`, paths below, to be normalised to `currentColor` and sized 24 like the other `nav-*.svg` files:

`M23 2 24.593 5 28 5.414 25.5 7.667 26 11 23 9.125 20 11 20.5 7.667 18 5.414 21.5 5 23 2z` and `M22.7168,13.249l-1.9375-.498A6.9942,6.9942,0,1,1,15.7505,4.22l.499-1.9365A8.99,8.99,0,0,0,8,17.689V30l6-4,6,4V17.7078A8.9627,8.9627,0,0,0,22.7168,13.249ZM18,26.2627l-4-2.6665-4,2.6665V19.05a8.9238,8.9238,0,0,0,8,.0062Z`.

## Baseline

| Reading | Before | After |
| --- | --- | --- |
| Top-level nodes, page `0:1` | 3,583 | 3,596 |
| djb2-xor over the first 2,027 ids excluding `7230:71662` (ids joined with no separator) | 3527024778 | 3527024778 |

- **The brief's expected value 1857274486 is out of date.** The standing value is 3527024778 (CH-F16 records "admin 3527024778"); my first reading before any edit was already that number, and the ids and order changed in the file before this task. I took my own before and after readings; they are equal.
- The 13 new top-level nodes are the Clubs frames, all at the end of the id list: `7955:218821`, `7955:219313`, `7955:219616`, `7955:219918`, `7955:220223`, `7955:220525`, `7955:220843`, `7955:221158`, `7955:221504`, `7955:221782`, `7955:222064`, `7955:222346`, `7955:222626`. No other top-level node was added, removed or moved.
- The coordinator companion component and its label are children of the existing section, so they are not top-level.
- The Admin Shell set grew from 14 to 15 variants; no variant changed size.
- Nothing was resized: the frames' own height was set when built; no existing frame or instance changed size. Nothing was deleted, no ARCHIVED backup was made (the shell change is additive).

## Checks

- Screenshots read: List, List — Saved, Load error, Filter empty, Moderator view, Coordinator view, Add club — Name taken, Edit club; the staff sidebar in a plain variant (`Active=None`) and in `Active=Clubs`. The coordinator shell's Clubs item is seen in the Coordinator view frame. Loading, Empty, Add club (empty), Something went wrong and Edit — Changed were built from the same functions and checked by structure, not by eye. Nothing was checked in a running browser.
- Overlaps: between direct children (shell, scrim and dialog excluded) in the 13 frames: 0. Content outside its frame: 0. The 13 frames overlapping any other top-level node: 0.
- Unbound solid fills and strokes outside instances in the 13 frames: 0. Text under 12px: 0. Prototype reactions: 0.
- The error callout fits inside the dialog (two lines, 472px wide).
- Sidebar: no frame content overlaps either sidebar (content starts at x 301); the 144px minimum gap above Settings is on the staff shell; the coordinator sidebar has two rows and no Settings.

## Code expectations (for the admin web agent)

- **Route and nav:** a Clubs page at `/clubs`; a "Clubs" nav item after Tournaments and before Media, icon the Carbon `badge` above (a new `nav-clubs.svg`, not byte-identical to any other nav icon). Staff nav order: Dashboard, Articles, Users, Moderation, Username reviews, Categories, Contest, Talents, Competitions, Tournaments, Clubs, Media, Activity, then Settings.
- **Roles:** superadmin, admin and editor see "Add club" and "Edit". Moderator and tournament coordinator see the list only: no "Add club" button and no "Edit" buttons (the Actions column is just empty). The tournament coordinator **reaches `/clubs` read-only** and its coordinator sidebar shows two rows: Tournaments and Clubs (Clubs active on `/clubs`); no Settings row. In the coordinator shell the page draws no search bar, so the content starts higher (title y 129, content y 196).
- **Page:** title "Clubs"; intro "The clubs fans can pick. Add a club that is missing, or fix a name or league." Toolbar: Country select (default "All countries"), League select (default "All leagues"), "Add club" primary on the right. Filters are 220 wide with a label above, 16px apart. Changing a filter re-queries; both apply together. With a country selected, the League options may narrow to that country's leagues (not drawn).
- **Table (1098 wide, radius 12):** columns Name (300, semibold 13), League (280), Country (170), Members (100, plain number with a thousands separator, left aligned), then an Actions column (166) with a small outline "Edit" right-aligned; 12px between columns, 16px side padding, row height 60. Header: Medium 12 on the green tint. "Load more" is a 32px outline button centred 20px under the table; it is hidden when there is no more.
- **States:** Loading shows "Loading…" (intro stays, toolbar and table are not drawn); load error is the callout "Couldn't load this right now. Please try again." with a 32px "Try again"; empty is "No clubs yet. Add the first club."; filter empty is "No clubs match those filters." (toolbar stays in both). After a save the page shows one status line under the toolbar, "Club added." or "Club saved.", no toast.
- **Add dialog:** title "Add a club"; fields Name, League, Country, all required, 44 high, radius 8; helper under Name "Use the club's official name, not a nickname." (written with a typographic apostrophe in Figma). Buttons Cancel (outline) and "Add club" (navy primary), left-aligned in the controls row, 8px gap. **"Add club" is disabled until all three fields are non-empty** (trimmed). Errors show as an inline callout above the buttons: for a duplicate, "A club with that name already exists in <league>, <country>." (409 from the API); for anything else, "Something went wrong. Please try again." The callout may wrap to two lines.
- **Edit dialog:** title "Edit club"; the same three fields prefilled; a read-only line "Members: 1,284" (the count formatted with a thousands separator) and the note "Members can't be changed here."; buttons Cancel and "Save changes". **"Save changes" is disabled until at least one field differs from its saved value.** The same two error callouts apply. There is no Delete anywhere.
- **Copy and tone:** official names only; no logos (typographic marks only); the new copy strings are exactly: "Add club", "Add a club", "Edit club", "A club with that name already exists in <league>, <country>.", "No clubs yet. Add the first club."
- The API gate for the read routes must include the coordinator (like `GET admin/tournaments`); the write routes name editor, admin and superadmin. The display rule lives in `adminRoles.ts` (`roleMeetsGate`), as for Tournaments.

## Found, not changed

1. The Narrow Admin Shell (`7895:187736`, TRN-4F2 proposal) lists only Tournaments for the coordinator and the full list for staff; Clubs was not added to it (not in the brief; no code uses it yet).
2. The Carbon `badge` icon is an outline, unlike the solid sibling icons. It is legible at 24px, but if a solid look is wanted another glyph is needed.
3. The brief's order (Clubs after Competitions) conflicts with Tournaments already being there; see Shell decisions.
4. The coordinator shell is a detached component without variants. A cleaner structure would be a component set with an "Active" variant; that would change an existing component's structure, so a companion component was added instead.
5. The Edit dialog shows prefilled values in the same style as typed text. The code may style a pristine field differently; not drawn.
6. Whether the League select narrows by country, and how the Country select gets its values (distinct countries in the catalogue), is not drawn.
7. The Decision Log and the build register were not updated here: a Decision Log number and a register row need the founder's numbering. Needed follow-up: a register row for this pass (Figma, admin Clubs frames, shell item and companion coordinator component) and a Decision Log entry for the item position after Tournaments and the coordinator's read-only access.
