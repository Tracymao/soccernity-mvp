# DM-1 run 2: dark mode designs (2026-12-31)

Figma and docs only. No code changed. Register Section 578, Decision Log #1050.

## Rows done: 120 (240 of 338 so far)

- 41 web routes, each at desktop and phone, except `/settings/menu`, which has a phone screen only.
- 67 admin routes, desktop.
- 12 web menus and dialogs.

## Frames made

- 160 dark frames added to the section **DARK MODE** (`8727:430028`), below the run 1 frames. Each is set to Dark.
- No new variables, components or light frames.
- Figma versions saved before and after the run.

## How it was checked

- Every new frame was looked at in a screenshot. The very tall terms and privacy pages were looked at in parts.
- Faults found and fixed:
  - The selected item in the admin side menu, and two selected "Per area / Overall" switches, turned green like main buttons. They are navy again.
  - The disabled "Sign in" button on the admin two-factor code screen stayed navy. It is now a faded green main button.
  - Faint paint on some admin menu icons turned solid. Restored.
  - The selected club card on "Which club do you represent?" lost its outline. It now uses `color/text/primary`.
- After the fixes, faint paints compared with the light originals: 5,843 checked. The only ones lost were the admin menu icons above, now restored.
- All 160 frames are set to Dark. None of their light originals is. No two frames in the section overlap, and the section covers nothing else.
- Canvas, counting hidden layers: the 8,721 top-level items are the same, in the same order. The layer count inside every item outside the DARK MODE section is the same as before the run. So the light screens are unchanged.

## Low contrast (nothing was recoloured to fix these)

| Colours | Ratio | Where |
|---|---|---|
| `#282e65` on `#161937` | 1.4 | admin dashboard chart bars (navy stays navy on the card) |
| `#282e65` on `#2a2c3c` | 1.1 | selected item in the admin side menu, against the menu (the white bar and white text still mark it) |
| `#393c55` on `#161937`, `#313342` on `#0d0f21` | 1.5 to 1.6 | field and card borders (`color/icon/inactive`) |
| `#161937` on `#393c55` | 1.6 | knob of a switch that is off, on the admin tournament settings |
| `#3d4443` on `#1a2322` | 1.6 | "Choose Files" button border on admin media upload |
| `#434c54` on `#222c35` | 1.6 | magnifier in the header search field (also in run 1) |
| `#222c35` on `#161937`, `#2d3d34` on `#222c35` | 1.2 | tinted square behind header icons (decoration, also in run 1) |

Disabled controls, listed for completeness:

| Colours | Ratio | Where |
|---|---|---|
| `#282e65` on `#62912c` | 3.4 | "Sign in" on the admin two-factor code screen |
| `#737587` on `#161937` | 3.8 | "Add" and "Move up" on an admin talent week |
| `#394c4d` on `#4e712f` | 1.6 | "Save new dates", "Generate fixtures" |
| `#354846` on `#3e5931` | 1.2 | "Record escalation" on an admin appeal |

The figures are worked out from the fill colours. Text over photos and illustrations was not measured.

## Problems and things to know

- Two things in the light frames show in the dark copies too and were left alone: the search box on admin media upload overlaps the line below it, and the privacy page shows literal `**` marks.
- For a founder decision: whether the dashboard chart bars should use another existing colour in dark, such as `brand/green`.

## Rows left: 93

32 web and 61 admin menus and dialogs are "to do". The next run starts at the first "to do" row of `docs/figma-dark-ledger.tsv`. Section `8722:429616` is renamed on the last run.
