# CH-F15: older Grassroots mobile frames, signed-out frames, tournament back links (2026-12-07)

Branch `figma-f15-older-grassroots-frames` from `origin/main` `600653eb` (CH-H49 merged). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, Light mode. Decision Log #823, register B-422, Section 360. Figma and docs only: no application code, test, route or colour changed. Source of truth is the merged code (founder direction, Option C): `GrassrootsRegisterTeamPage`, `GrassrootsFixturePage`, `GrassrootsTeamPage`, `GrassrootsPage`, `grassroots/MyTeamsSection`, `GrassrootsPage.css` (phone rules, `max-width: 560px`), `Roster.css`, `tournaments.css`, `consentStatusLink.css`, and the `tn-back` pages under `pages/grassroots/tournaments`. No browser was used; every size was worked out from the CSS.

## 1. Standing hashes (before and after)

| Check | Brief says | Taken before editing | After |
|---|---|---|---|
| Admin, djb2-xor of the first 2028 ids without `7230:71662` | 1857274486 | 3527024778 | 3527024778 |
| Sports Hub, FNV-1a of the first 2057 ids joined by commas | a33a8789 | 06d6918e | 06d6918e |
| Originals, FNV-1a of the first 3119 ids joined by commas | 4935abe4 | aa78acaa | aa78acaa |
| Top-level count | | 3450 | 3516 (+66: 50 backups, 16 new frames) |

The brief's three values are the CH-F14 figures. The file already differed from them at the start (A10-B recorded 3527024778 on 2026-12-07), so my own readings before the first edit are the baseline. All three are unchanged. New top-level frames and backups were appended at the page end (`appendChild` of a clone), so no earlier id moved.

## 2. Older mobile frames redrawn (task 1)

Each frame was backed up first, then its body rebuilt from the phone CSS: 326px column inside a 32px-padded page, 53px buttons, shipped title size, `.grassroots-card` padding, the shipped wording, and no `[SCHEMA]` or `[TRANSITION]` note. The old body (and the notes in it) is hidden, not deleted: it sits in the frame's `Content` layer, set to not visible.

| Frame | Id | Backup | Hidden layer |
|---|---|---|---|
| 1 Register Team | `6375:17591` | `7934:191300` | `6375:17613` |
| 2 Team Registered | `6375:17646` | `7934:191336` | `6375:17668` |
| 6 Fixture Manage (Scheduled) | `6377:17724` | `7934:191361` | `6377:17746` |
| 7 Log Result (Live) | `6378:17711` | `7934:191388` | `6378:17733` |
| 8 Result Confirmed (Full Time) | `6378:17776` | `7934:191434` | `6378:17798` |
| 9 Public Team Page (Verified) | `6379:17751` | `7934:191468` | `6379:17773` |
| 10 Public Team Page (No Fixtures, Unverified) | `6379:17868` | `7934:191597` | `6379:17870` |
| 11 Browse Teams | `6404:18180` | `7934:191626` | `6404:18182` |
| My teams and invitations, Joined the team | `7597:134389` | `7934:191736` | `7597:134391` |
| My teams and invitations, Invitation declined | `7597:134976` | `7934:191847` | `7597:134978` |

Checked and not changed: Fixture Scheduled `6377:17671` already shows the shipped Success view (Page, then a 326px Success block; its `Content` was hidden by an earlier pass); Loading `7607:142517` (spinner, 50vh block) and Could not load team `7607:142569` (one 15px status line) match `LoadingState` and `.grassroots-status`.

State the shipped pages have and the frame set lacks (not drawn, not asked for): the My entries section (`MyEntriesSection.tsx`) is drawn as its own page in the `Teams / My entries` frames (`7780:164592` and five more), while its header comment says the code mounts it inside the Grassroots page under "My teams and invitations"; those frames were left as they are. A state-by-state comparison of the Register Team, Browse and Team pages against every desktop frame was not done beyond the frames named above.

Found, not changed (a code question for the founder): at 390px the fixture card in the shipped CSS leaves the team-name column about 31 to 54px wide, so the drawn names wrap mid-word. Not browser-verified: the stepper button width (about 30px) and "Sep" against "Sept" in the fixture date.

## 3. Signed-out frames (task 2)

Drawn as `.grassroots-status` (15px secondary text, 48px padding, the "Log in" link as the page prints it) in the CH-F10 template. Each of the four pages has a signed-out message in code; none lacks one. Mobile frames in a row at y 640000, desktop at y 641000, 80px gaps.

| Page | Mobile | Desktop | Wording (as shipped) |
|---|---|---|---|
| Browse | `7934:190792` | `7934:190816` | Log in to browse grassroots teams. |
| Team | `7934:190919` | `7934:190943` | Log in to view this team. |
| Register team | `7934:191046` | `7934:191070` | Log in to register a team. |
| Fixture | `7934:191173` | `7934:191197` | Log in to manage this fixture. |

Mobile frames carry a 44 x 47 "Log in" tap area (`7934:190797`, `7934:191178`, and the Team and Register team twins). Desktop frames carry none: the code overlay (`grassroots-status a::after`) exists only below 561px.

## 4. Back links (task 3)

Drawn as `.tn-back` looks on the neighbouring tournament frames (Inter 14, weight 600, primary text colour) with an absolute 44px-high tap-area layer named `Tap area 44px`. Each clone came from `Link — Tournaments` (`7776:162369` mobile, `7776:162314` desktop) and sits first in the Column.

- `← Grassroots` on the tournaments list, 12 frames (section `7775:161943`): populated `7775:161944` / `7775:162089`, empty `7775:162142` / `7775:162261`, show more `7808:168667`, `7808:168843`, loading `7808:168923`, `7808:169099`, error `7808:169179`, `7808:169356`, end of list `7808:169437`, `7808:169612`.
- `← Tournaments` on My tournaments populated `7822:171139` / `7822:171327` and empty `7822:171427` / `7822:171546` (Awaiting guardian already had `← My tournaments`).
- New My tournaments frames (clones of the empty frame, y 650000 desktop, y 652000 mobile): signed out `7942:198206` / `7942:198702`, loading `7942:198333` / `7942:198740`, error `7942:198459` / `7942:198777`.
- New Enter team not-found frames, `← Tournaments`, desktop `7942:198585`, mobile `7942:198814`. The "Tournament not found" block is drawn 18px Bold as `.grassroots-empty__title` ships it; the neighbouring My tournaments empty frame draws its title at 16px, left as it was.
- Found by checking every other tournament frame against its page: the public Fixtures, Results, Tables and Bracket pages (`TournamentMatchesPage`, `TournamentStagePage`) print `← Tournaments` in every loaded state and 23 frames lacked it. Added to `7858:182455`, `7858:182687`, `7858:182877`, `7858:183063`, `7858:183206`, `7858:183362`, `7858:183550`, `7858:183675`, `7858:183767`, `7858:183855`, `7858:183909`, `7858:183976`, `7859:183745`, `7859:184667`, `7859:184927`, `7859:185508`, `7859:185643`, `7859:185817`, `7859:186036`, `7859:186338`, `7859:186553`, `7859:186674`, `7859:186863`.
- Already correct, unchanged: Tournament and Area pages, Enter your team, Add players, Age proof, Adult consent, Awaiting guardian, public Match pages. Guardian consent and withdraw frames get none (email-link pages). Manager Fixtures, Team sheet and the Players panels are panels inside My entries, which has no `tn-back`.
- Not drawn (pages show them, frames do not): not-found and error states of `TournamentMatchesPage` and `TournamentStagePage`, and "not available for this tournament yet" on Tables and Bracket.
- Backups for the 39 changed existing frames: row y 660000 (desktop, x from 6000) and y 664000 (mobile), named `ARCHIVED — <name> (before CH-F15)`, ids from `7942:191464` to `7942:197353`. 50 backups in all with the 11 below.

Text under 12px: the Tables and Bracket frames already carried 11px texts (table "#" cells, bracket "Match N" headers; the code's smallest size is 12px). All 294 were raised to 12px; the frames grew by 0 to 30px, nothing wraps that did not. Mobile team-name cells that wrap in the 56px column did so before.

## 5. "Check your consent status" (task 4)

Two frames show it (search over every Grassroots frame): `Schedule fixture — Awaiting guardian consent` mobile `7607:142272` and desktop `7607:140427`. Mobile: the link inside paragraph `7607:142347` now sits on one line (its spaces are non-breaking, so it moves down as a unit), tap area `7626:154314` is 165 x 46, the old 37 x 46 area `7626:154315` is hidden, not deleted. Backup `7940:191688`. Desktop: the 720px paragraph already shows it on one line; no tap-area layer was added because the code's padding and `nowrap` are phone-only (`consentStatusLink.css`, below 561px), so a desktop layer would draw something the page does not ship.

## 6. Backups, placement, checks

- Backups at y 630486: x 6000 to 10700 (11 frames, eleventh is the consent frame). Below CH-F14's rows (y 628000 and 628924); no overlap and at least 80px between any two top-level nodes (checked for all 50 backups and all new frames).
- 16 new frames: 8 signed-out (section 3) and 8 in section 4. The only gaps under 80px are three Tables and Bracket frames that already lay over the page's two large backdrop rectangles (`1871:2758`, `1871:2759`), as before.
- Every touched or new frame: no text under 12px (after the fix in section 4), no unbound solid fill or stroke outside instances, no new colour, invented names only. Variables and styles are the existing ones.
- Screenshots looked at (inline, `node.screenshot()`; the hosted image URL is refused by the egress proxy): a redrawn older frame (`7597:134389`), a signed-out frame (`7934:190792`), a back-link frame (list populated, mobile, `7775:162089`), and the new My tournaments signed-out frame (`7942:198702`). Not done: a real phone, dark mode, tablet frames, admin frames, sign-in badges (`#55acee`), all untouched.
- No `[COPY PENDING ...]` string appears in a touched frame; none was drawn or added.

## 7. Open

- Fixture card name column at 390px (section 2) and the two unverified sizes.
- Not-found, error and unavailable states of the public tournament pages have no frame.
- The `Teams / My entries` frames still show a standalone page.
- Dark mode and tablet widths were not touched.
- The Build Plan docx has no #823 row (not edited here).
