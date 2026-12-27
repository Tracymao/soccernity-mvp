# A32-B: Figma matched to the A32-A shots (Sports Hub list frames, admin frames, two copy differences)

Date 2026-12-20. Decision Log #953, register Section 494. Branch `figma/a32-match-sports-hub-list-and-admin-to-shots` (pushed to the session branch `claude/youthful-faraday-9gtxbg`). Pull request into `main`, not merged. The Figma pass changed no code. On the founder's instruction (2026-12-20) the same pull request also adds a "Try again" button to the Sports Hub list load error (`SportsHubPage.tsx`, `SportsHubPage.css`, `SportsHubPage.test.tsx`); the other repo files are this report, the register section and the status-log bullet. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

**What was reached.** Job 1 (two copy differences) and Job 2 (Sports Hub list frames) are done. Job 3 reached **group 1 only, and only part of it**: the shell once for every admin frame, then four measured pairs (Dashboard, Moderation queue, Clubs list, Contest overview). The other group 1 pairs were **not reached**. **Groups 2 and 3 were not reached.** Group 4: there are **no narrow admin frames at 640 or 820**; the only narrow admin frames are 11 at 390 wide (sign-in set password x5, Roles send reset link x6) plus one notes frame at 760. Groups reached 1 of 4 (group 1 partly; group 4 answered from the frame list only). The scale (396 admin frames against 909 admin shots) did not fit one pass, so I stopped rather than guess.

**Two things the brief got wrong, both found by looking at the file.**
1. The desktop Sports Hub Loading frame (`7490:103788`) and Error frame (`7490:104323`) already existed (y 457000, 1440 wide). I drew **no new frame** and fixed those two in place. The top-level count therefore stays **4622**, not 4623. I drew no desktop error frame, no populated state and no date picker.
2. `docs/figma-admin-lists-align-report.md` records that admin frames use `brand/off-white` (#f4f5fb) as page fill because "`color/background/page` is white". The code page is white (`packages/shared/src/tokens/index.ts`, `backgroundPage: "#FFFFFF"`) and every shot shows white, so under "code wins" I changed the fill. **This reverses that earlier choice. Founder confirmed on 2026-12-20: keep white.**

## Dev numbers seen

First fetch of `main` after A33-B merged (`77a5d6a`): last Decision Log **#951** (A33-B), #950 (A33-C), #949, #948; last register Section **492** (A33-B), 491, 490, 489. Used **#953 / Section 494** (first taken as #952 / Section 493; renumbered when #1363 took them, `main` then at `ad65925`). No B-ID.

## Standing checks

| Check | Before | After |
|---|---|---|
| Top-level count, page `0:1` | 4622 | 4622 |
| Standing hash (ids without `7230:71662`, first 2027, joined with no separator, djb2-xor from 5381) | 3527024778 | **3527024778** |
| Queue `5794:8710` | 1100 x 620 | 1100 x 620 |

Small-text scan (own and ancestor visibility, every text segment): 11 frames, 0 texts under 12 px. Frames: `5702:8317`, `7490:104835`, `7490:106210`, `7490:105347`, `7490:105790`, `7490:103788`, `7490:104323`, `5647:8023`, `5647:8169`, `6990:56075`, `7955:218821`. The 340 admin frames that only had a fill and a role label changed were not scanned (no size change).
String check (strings of 12 or more characters in the same frames, curly/straight apostrophes folded): all match code, or are sample data (club, league, player and story names). The empty message and the copyright line live in code as a template and a JSX entity (`SportsHubPage.tsx:289`, `Footer.tsx:103`). 0 mismatches.
Overlap check: no new top-level frame, nothing to overlap.

## Job 1: two copy differences

Both on mobile Edit Profile `5702:8317` ("Community - Edit Profile - Mobile"; the frame hugs, 882 to 865 tall).

| Node | Old | New (= code, `EditProfileModal.tsx`) |
|---|---|---|
| `6806:29317` username hint | "Shown as @nelson_iheagwam. 3–30 letters, numbers or underscores. You can change it once every 30 days (one free correction)." | "Shown as @nelson_iheagwam. 3 to 30 letters, numbers or underscores. You can change it once every 30 days (one free correction). It can’t be removed." |
| `6697:27471` country hint | "... used for safeguarding. [COPY PENDING LEGAL REVIEW]" | "Shown on your profile only if you fill it in. It does not change the country used for safeguarding." |

The code has no `[COPY PENDING LEGAL REVIEW]` tag on that line and `docs/pending-copy-manifest.md` lists none, so the tag was removed to match the code (no tag in code means none in Figma). I searched all 4622 top-level frames: desktop Edit Profile `1466:15934` and frames `6807:29312`, `6807:29329`, `7126:70207`, `7126:70221` already match. The old wording remains only inside the hidden "ARCHIVED - legacy Edit Profile" group (`6806:29321`, `6697:27468`), untouched. The Create Profile frames carry a different hint that matches `CreateProfilePage.tsx:280`; left alone. Version `A32 job 1`.

## Job 2: Sports Hub list frames

Opened both and measured against `sports-hub-*` shots (tolerance 2 px). Frames: empty desktop `7490:104835`, empty mobile `7490:106210`, loading mobile `7490:105347`, error mobile `7490:105790`, loading desktop `7490:103788`, error desktop `7490:104323`, plus the mobile populated frames `5647:8023` and `5647:8169`.

Changes (all inside the frames, no new hue, existing styles and variables):
- Title Inter Semi Bold 30 (was Montserrat Bold). Visible non-uppercase Montserrat in the content changed to Inter. The uppercase labels "Sort by league" and "Most Recent Stories" left alone.
- Tabs: gap 20, padding 4, 2 px underline as a fill; header offsets 7 (desktop) and 3 (mobile, 44 high).
- Filter row rebuilt as a wrap row (gap 10) with a "Date controls" group (gap 4): back step, date pill, forward step, calendar, new "Today" button. Date pill is the active green one ("20/12/2026"), Live is inactive. Pills Inter Semi Bold 13, padding 14. Step buttons 36 (desktop) and 44 (mobile), Inter Semi Bold 16.
- Section title "All matches" Inter Semi Bold 18 with padding top 8.
- Empty message "No matches scheduled for this date." (two frames renamed to match).
- Sidebar: gap 12, heading padding top 4, league rows 37 high in a gap-2 list, group headings padding 14/4. Stories column padding 20, gap 12.
- Mobile "Leagues" toggle card: padding 18/20, 74 high, glyph replaced by a 20 x 20 vector chevron (stroke #282E65).
- Loading skeletons rebuilt: mobile 6 cards 326 x 121 (gap 10, status 40 x 23, crest 24, name bar 157 x 10, score 12 x 10); desktop 6 cards 612 x 58 (status 56 x 23, name bar 127 x 10).
- Error frames: same header, tab and filter fixes. Text is identical to the code ("Couldn't load this right now. Please try again."), Inter 15 navy centred, panel padding 24. The button was **left as it is**.

Measured results (Figma against shot, px): desktop empty: Live pill 56 x 36 at x 344, date pill 450 w105 (shot 107), forward step 559 (561), calendar 599 (601), Today 639 w65 (641, 64), All matches y 241, empty text y 291; mobile underline 239 (240), Live 257 (258), date row 311 (312), All matches 379 (380), empty text 429 (430), skeleton list top 417 (417). Everything within 2 px except where listed below. Mobile populated frames: shared header, toggle, tabs, filter row, section title and stories padding fixed; match-card geometry already matched (scheduled card 123 high, status pill 53 x 25 against 52 x 25). Version `A32 job 2`.

**Populated result:** no desktop populated list frame exists (`1870:2738` is a text node). The two mobile populated frames were checked and fixed as above. Not drawn, as briefed.

**Differences found and not changed (listed, not fixed):**
- Public site navbar and footer instances (shared components, used on every public page): shot navbar padding 32 against 20 in Figma, search 240 against 342 wide, nav icon pitch about 48 against 61 to 70, Login 95 x 40 against 76 x 40; the mobile navbar has no menu icon in Figma and Login sits 48 px further right. Not changed because the components are shared. **Founder decision 2026-12-20: skipped, left as they are.**
- League sample data (Serie A, Bundesliga, Ghana, Nigeria) differs from the shot fixture; kept.
- The shots for empty and loading show no stories column because the fixture had no articles; the with-stories variant is a valid code state and was kept.

## Job 3: admin frames against the shots

### Step 0: the map

Figma has **396** visible, non-archived top-level frames whose name starts with "Admin": 384 at 1440 wide, 11 at 390 wide, 1 at 760 wide. Spec and notes frames (not screens): `7204:71662` shell component states, `7205:71662` shell behaviour spec, `7230:71662` patterns, `6650:25260` W0 Pass C notes, `7123:70217` notes. The shots are `docs/screens/web-states-sweep-3/` (909 admin shots, 1280 wide). The sweep index (`INDEX.md`) says "not mapped" in its Figma column for every admin row, so the map is by page and state name.

| Page family | Figma frames (examples) | Shot files |
|---|---|---|
| Dashboard | `6990:56075` | `admin-dashboard-*` (8) |
| Moderation Open Reports and queues | `5794:8635`, `6947:40930` | `admin-moderation-open-*`, `-appeals-*` |
| Media review queue | `6851:29675`, `6851:30038`, `6851:30333`, `6972:46142` | `admin-media-review-*` |
| Contest | `6644:22559` and 20+ more | `admin-contest-*` |
| Clubs | `7955:218821` and 15 more | `admin-clubs-*` |
| Roles / Settings | `7403:*`, `8031:*` | `admin-settings-roles-*` |
| Search | `6927:35930`, `6927:36077`, `6927:36225` and more | `admin-search-*` |
| Users | one Users frame and "Users - Invite members button" | `admin-users-*` (18) |
| Articles list, Competitions list, Tournaments list | **no frame** (only Tournament stage settings and match frames) | `admin-articles-*` (11), `admin-competitions-*` (8), `admin-tournaments-*` (10): **no frame** |

I did not write the full frame-by-frame table (396 rows against 909 shots): only the pairs below were opened. The families above are the map; the rest of the per-state map is **not reached**.

### Group 1 (shell and lists): reached in part

**Shell, fixed once for every admin frame that has the Admin Shell instance (340 frames, the 15 variants of the component set, 328 role labels):**
- Page fill. Shot content area is `#ffffff`; Figma frames were `#f4f5fb` (`brand/off-white`), which also made the sidebar wash read `#dbdde8` instead of the shot's `#e5e6ec`. Bound the fill to `color/background/page` (`VariableID:5096:6`, white) on the 340 frames. After: content `#ffffff`, sidebar `#e5e6ec` = shot.
- Role label "Superadmin" changed to "Super admin" in 328 shell instances (code label `ADMIN_ROLE_DETAILS`, `adminStaff.ts:55`).
- Log Out button 103 wide in all 15 shell variants; shot 98 (`.admin-shell__logout` padding 0 18, 1 px border). Now 98, right edge kept, text at x 19.
- Measured and within 2 px, not changed: nav icons x 30 against 28, nav labels 60 against 58, wordmark y 88 against 90, active row 12 to 247 against 12 to 248, title y 134 against 136.

**Dashboard** (`6990:56075`, shot `admin-dashboard-populated-after-1280.png`): opened both, measured. Stat tiles 96 against 94, Visitor statistics card 238 against 236, Latest posts card 382 against 380 (shot 384): the code counts the 1 px border inside the box, the frames did not. Set strokes included in layout on the four tiles and two cards; now 96 / 238 / 382. Same pattern is likely in other admin frames (plain frames, not a component); **not swept**.

**Moderation Open Reports** (`5794:8635`, `admin-moderation-open-populated-after-1280.png`): opened both, measured. Tab row, notice, table header 40, row pitch, column starts (61, 177, 283, 429) match to 2 px. Differences are fluid width only (the notice wraps at 1280; the last columns sit further right at 1440) and sample data. No change.

**Clubs list** (`7955:218821`, `admin-clubs-populated-after-1280.png`): opened both, measured. Fixed: intro line Inter 16 navy (was 14 grey), 15 px above and below it (shot 317 and 370); a third filter "Status" with "All" added (clone of the League field); "Add club" top-aligned with the filter row; a "Disable" button added beside "Edit" in the 12 rows (superadmin view). Not changed: the table card corners and column widths (Name, League, Country, Members at 58, 370, 662, 844 against 57, 322, 571, 726 in the shot, which is a different column split), the uppercase column headings (left alone by rule), and the sample data. The other Clubs frames (loading, error, dialogs, moderator view) were **not reached**.

**Contest overview, running** (`6644:22559`, `admin-contest-running-after-1280.png`): opened both, measured. Search bar, heading, button row, cycle card, settings row and table header all within 2 px up to the table; the shot wraps the date cell because it is narrower. No change.

**Group 1 pairs not reached:** Moderation Appeals, Media review queue (4 frames), Users, Settings Roles, Search (11 states), Activity, Talents weeks, Contest history and the loading/empty/error states of the pages above. Version `A32 group 1`.

### Groups 2 and 3: not reached

Detail and review pages (report detail 50 shots, tournament detail 43, media review item 34, user detail 33) and forms and tools were not opened.

### Group 4

No narrow admin frames at 640 or 820. Shots at 640 exist for some pages (for example Clubs, Settings Roles); there is no frame to compare.

## Lists

**Figma only (open: is this a feature?):** nothing found in the pairs opened. Not checked elsewhere.

**No frame:** Articles list, Competitions list, Tournaments list (shot families, 29 shots counted by prefix; not drawn, as briefed).

**No shot:** the plain Reject dialog for media review: `admin-media-review-item-reject-dialog-after-1280.png` is byte-identical to `admin-media-review-item-reject-reason-missing-after-1280.png` and shows the validation message, so the plain dialog has no shot. There are 13 byte-identical shot pairs in the set in all (noted in A32-A); only this one was looked at.

**Shots judged wrong:** none of the shots I opened was blank or showed the wrong screen. The contest overview shot uses a fixture ("December Skills Contest") that differs from the frame's sample ("October Challenge"); fixture data only.

## Ledger

Pairs compared P 12 (8 Sports Hub, 4 admin); frames fixed F 349 top-level (9 Sports Hub and Edit Profile, 340 admin) plus the 15 shell variants; text edits T 346 (2 Job 1, 2 Sports Hub empty messages, 328 role labels, 14 on the Clubs list; font, size and colour changes not counted); frames drawn 0; frames with no shot N not counted; shots with no frame M 4 families (Articles, Competitions, Tournaments list shots, and the Users list shots if the single Users frame does not match); groups reached G 1 of 4 (partly).

| Ledger | Count |
|---|---|
| opened both | 12 |
| measured | 12 |
| rule only | 340 admin frames (page fill and role label by rule, checked on 4 rendered frames) |
| no shot | not counted |
| no frame | 4 shot families |
| not reached | about 392 admin frames (all their content) and groups 2 and 3 |
| no screenshot | 0 |

## Not matched or not checked

- Sports Hub list error state: the code shows the sentence and **no "Try again" button**. Both Figma error frames (`7490:104323`, `7490:105790`) showed only the sentence; each holds a hidden "Load more" button that was already hidden and is untouched. **Founder decision 2026-12-20: the code should get a "Try again" button.** The Figma pass changed no code; the button was then added in code in the same pull request (`SportsHubPage.tsx`, `.sh-page-error` in `SportsHubPage.css`, one test), and the "Try again" button is now drawn in the two error frames (`7490:104323` desktop, `7490:105790` mobile): the Load more button look under the sentence, gap 16, 38 high on desktop and 44 high on mobile, as the CSS has it; the desktop frame now hugs its height (1187 to 1211, nothing else on the page overlaps it). Version `A32 Try again button`. Hash 3527024778, count 4622, no text under 12 px, re-checked after.
- Public navbar and footer instances (see Job 2): **founder decision 2026-12-20: skip, not matched to the shots.** They stay as they are.
- Admin: everything in groups 2 and 3, most of group 1, the loading/empty/error states of the pages above, all dialogs.
- Five admin frames that draw the shell inline, not as an instance (`8037:246289`, `8038:246619`, `8040:246940`, `8040:247245`, `8040:247550`; remove-account and many-people invite frames): after the founder's go-ahead on 2026-12-20 their fill is bound to `color/background/page` (white) and their role label reads "Super admin" (version `A32 five frames white`). Not compared with a shot. Hash 3527024778 and count 4622 re-checked after.
- The card border-in-layout difference on other admin frames (see Dashboard).
- Page fill reversal (see the top): confirmed by the founder on 2026-12-20, keep white.
- Frames I looked at with no browser render: none; all 12 pairs were opened beside a shot.
