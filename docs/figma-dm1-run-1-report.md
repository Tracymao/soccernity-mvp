# DM-1 run 1: dark mode designs (2026-12-31)

Figma and docs only. No code changed. Register Section 577, Decision Log #1049.

## Rows done: 120 of 338

- All 51 email rows: the 50 templates and the password reset link email.
- 69 web routes, each at desktop and phone.

## Frames made

- 189 dark frames in the new section **DARK MODE** (`8727:430028`): 51 emails and 138 web. Each is set to Dark.
- One new light email, `guardian-tournament-withdraw-link` (`8725:441752`), with its label.
- Two new variables: `color/button/primary-bg` (light navy, dark green) and `color/button/primary-text` (light white, dark navy). The collection now has 20 colour variables.
- The shared primary Button component (`6671:27383`, three Primary default variants) is bound to them. It looks the same in Light: before and after pictures were identical.
- Four early trial copies of Home and Sign in are kept, renamed "ARCHIVED", hidden and moved below the grid.
- Figma versions saved before and after the run.

## How it was checked

- Every dark frame was looked at, in screenshots of the whole section cut into rows. Faults found and fixed: faint tints turned solid, fields turned green, boxes showing behind headings, some main buttons still navy, badge letters and some header icon parts left navy, one email line left navy, one selected tab green on phone only.
- After the fixes, faint tints compared with the light originals: none lost.
- All 189 frames are set to Dark. None of their light originals is, and none is bound to the new variables except through the Button component.
- Canvas: the 8,718 top-level items from before the run are all there, in the same order. The only additions are the new email, its label and the DARK MODE section. No existing layer was removed.
- Layer counts inside each item: **inconclusive**. With hidden instance layers skipped, Figma's count for the same untouched items changes as layers load (45,698 before the run; 44,609 and later 48,770 after). Later runs should count with hidden layers included.

## Low contrast (nothing was recoloured to fix these)

| Colours | Ratio | Where |
|---|---|---|
| `#313342` on `#0d0f21` | 1.5 | search field borders, clock icon on articles (`color/icon/inactive`) |
| `#393c55` on `#161937` | 1.6 | Sports Hub league search border, Contact category arrow (same token) |
| `#445044` on `#233123`, `#4a5753` on `#2a3934` | 1.6 | magnifier in the header search field |
| `#233123` on `#0d0f21`, `#2a3934` on `#161937` | 1.4 | tinted square behind header icons (decoration) |
| `#034694` on `#161937` | 1.9 | Chelsea crest (crests are left as they are) |
| `#fa0606` on `#161937` | 4.1 | required-field asterisks on Create your profile |
| `#bac9ac` on `#53792f` | 2.9 | "I consent" button while disabled |
| `#384c4b` on `#496930`, `#384a4c` on `#4f7526` | 1.5 to 1.7 | "Reply" and "Schedule fixture" while disabled |

Card borders use `color/icon/inactive`, as the brief says, so they are also faint (about 1.5). The figures are worked out from the fill colours. Text over photos and illustrations was not measured.

## Problems and things to know

- The three light tournament consent emails (`7825:173768`, `173814`, `173860`) still show "[COPY PENDING LEGAL REVIEW]" tags that the code no longer has, and their body text is left-aligned unlike the other emails. The light frames were not changed, so the dark copies show the same.
- `/academy` and `/scouting` are one coming-soon screen. The `/academy` row owns the frames.
- Selected tabs and filter chips stay navy in dark. They are not main buttons.
- PR #1497 (dark mode in the web app) was open during this run. It has Section 576 and #1048, so this run uses 577 and #1049. It was written before these variables and the DARK MODE section existed, so code and design are worth comparing once both are merged.

## Rows left: 213

85 web and 128 admin rows are "to do". Four web rows need no frame. One admin menu has no light frame. The next run starts at the first "to do" row of `docs/figma-dark-ledger.tsv`. Section `8722:429616` is renamed on the last run.
