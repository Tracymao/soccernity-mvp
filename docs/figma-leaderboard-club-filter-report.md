# Figma: Leaderboard club filter on Contest and Competition; "New" removed (Decision Log #659, register section 228)

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only. No code changed.

## 7-day change
Rule: up ▲ n, down ▼ n, same rank or no figure —, never colour-coded. Supersedes the "New" marker of Decision Log #657.

- Cells changed from "New" to "—": `7510:102890`, `7510:103078`, `7510:103270`, `7510:103458`, `7510:105906`, `7510:106313`.
- Notes changed: `7514:103421`, `5543:7388`, `7523:112585`.
- The tables still show an example of each remaining kind (▲, ▼, —).

## CLUB dropdown
Enabled in 22 Contest and Competition frames (18 Contest, 4 Competition). With SCOPE Global it now reads "All clubs".
Left disabled: `7510:106654`, `7510:106845`, `7510:106947`, `7510:107138` (no club joined, or clubs failed to load: nothing to pick).

## New frames (canvas row y 108000, label `7527:104874`)
| State | Desktop | Mobile |
|---|---|---|
| Contest, club selected (3 of 9 weekly winners) | 7527:103412 | 7527:103662 |
| Contest, "No contest entries from this club yet." | 7527:103800 | 7527:104057 |
| Competition, club selected (3 rows) | 7527:104202 | 7527:104424 |
| Competition, "No entries from this club yet." | 7527:104534 | 7527:104760 |

Contest rows have no club column or tag. "Lekki Stars FC" is an example club with no entries. The second and third filtered
Competition rows are example data.

## Documentation
- Filter Matrix `5543:7383`: the CLUB filter applies on all three tabs, with what each tab filters (`5543:7385`, `7388`, `7394`, `7397`, `7400`).
- Design notes `5534:7264`: new "Club filter" section `7527:103409`.
- Old versions of both frames and of `7514:103421` copied into the archive `7510:102761` (`7527:103361`, `7527:103385`, `7527:103408`). Nothing deleted.

## Choices made here (veto-able)
- "All clubs" is new copy, so that an enabled dropdown does not name a club while the list is unfiltered.
- Picking a club switches SCOPE to By club.
- Filtered Competition rows are ranked within the filtered list.
- On Overall the dropdown shows the represented club and cannot be changed (Decision Log #128, as the code does now).

## Open
- **Web and API do not filter yet.** Today the dropdown on Contest and Competition is enabled only under By club and changes no rows (Decision Log #658).
- **Safeguarding, to decide before the code:** a minor's club is withheld on the Overall board (#472). A club-filtered contest list would reveal a
  minor's club through their presence in it. Decide whether minors are left out of club-filtered results. No Decision Log entry covers this for Contest.

## Checks
- Standing hash (first 2027 top-level ids excluding `7230:71662`): 1857274486, unchanged. Top-level count 2246 to 2255 (8 frames, 1 label).
- Visible `Leaderboard…` frames (46): no "New" marker left; no text under 12px outside component instances.
- New frames, Filter Matrix, design notes: no overlapping auto-layout siblings, no child outside its parent.
- New frames, label, edited documentation frames: no canvas overlap.
- New mobile frames: tabs, dropdowns, segmented controls and footer link are at least 44 high.
- Screenshots viewed: `7527:103412`, `7527:104057`, `7527:104424`, `7527:104534`, `5543:7383`. Dark mode not checked.
