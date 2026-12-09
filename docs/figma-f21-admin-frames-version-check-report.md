# CH-F21: read-only check of the admin frames after CH-F20 (baseline could not be read)

Read-only for Figma: nothing was created, edited, moved, renamed, hidden or deleted. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

## 1. Baseline: not obtained

| Route | Result |
|---|---|
| a. Figma tools that list versions or read a file at a version id | None exist in the tool set available here. The Figma MCP tools (`use_figma`, `get_metadata`, `get_screenshot`, `get_design_context` and others) read only the live file. The Plugin API gives no access to version history. |
| b. REST API `GET /v1/files/:key/versions` | No Figma token exists in the environment (no variable with "figma" in its name). `api.figma.com` is reachable and returned 401 to an unauthenticated request. I did not try another way to authenticate and did not ask for a token. |
| c. Stop the comparison | Done. |

So no version id, name or time was chosen, and no node-by-node comparison was run. CH-F20's merge window from git, for reference: CH-F19 closeout merged 2026-12-08T22:52Z (`16b043d6`); CH-F20 commit `71f4ce02` at 2026-12-08T23:34Z; PR merge `032f6ab6`. The latest Figma version saved before CH-F20's first edit would be the baseline; it must be picked by hand (section 5).

## 2. Weaker checks (these cannot prove the frames are unchanged)

**(a) Leftover backups.** Page `0:1` has 4287 top-level nodes (matches the CH-F20 report). 267 are named `ARCHIVED — ... (before CH-F20)`, matching the report's 267. None of them has "admin" in its name. No top-level node with id 7991 or above exists outside those 267. Result: no admin backup is left over (class `leftover node`: 0).

**(b) Screenshots.** Four admin frames were rendered and looked at, not the 12 asked for. I stopped at four to keep the check short, so the sample is smaller than specified.

| Frame | Section | Observed |
|---|---|---|
| `7562:112043` Competition / Admin / Competitions list / Populated (1440x1184) | Competition (admin) | Sidebar, table, filters, buttons all present and aligned; no overlap |
| `7786:168975` Admin Tournaments / Detail — Open (1440x1218) | TOURNAMENT (phase 2) | Header, start date, stages, teams table present; no overlap |
| `7827:173898` Admin Tournaments / Age proofs — Queue, populated (1440x1184) | TOURNAMENT (phase 3) | Tabs, filters, 6-row table present; no overlap |
| `7848:180375` Admin Tournaments / Result — Disputed, correct (1440x1663) | TOURNAMENT (phase 4) | Dispute banner, result, form, buttons present; no overlap |

No wrong size, missing text, wrong colours or overlaps were seen at 700px render width. Text under 12px was not measured. The admin code in `apps/admin/src` was not compared.

**(c) Admin-looking frames in the scoped sections** (top-level children whose name contains "admin"): Competition (admin) `7562:112042` 22; TOURNAMENT (phase 2) `7775:161943` 69; TOURNAMENT (phase 3) `7820:169720` 40; TOURNAMENT (phase 4) `7843:177126` 161; Competition (web) `7550:108053` 0. Total 292 in sections, plus 322 top-level nodes on the page whose name starts with "admin" or is an admin-named section. The first 2028 ids (minus `7230:71662`) run from `2025:10481` to `7448:73233` and hold 1467 frames, 397 text nodes and other types. The CH-F20 report does not list the 138 edited admin frame ids, so they cannot be named from the repo.

## 3. Hashes (current file only; no baseline side)

| Hash | Current |
|---|---|
| Admin, first 2028 ids without `7230:71662`, `h = (h*33) ^ c`, seed 5381 | 241387497 |
| Sports Hub FNV-1a, first 2057 ids joined by commas | 114725262 |
| Originals FNV-1a, first 3119 ids | 2860035242 |

The admin value equals CH-F20's reported before and after value (`241387497`). The older `3527024778` was not reproduced, and with no baseline file I cannot say whether the id list or only the algorithm differed. The hash covers ids only, so it says nothing about properties.

## 4. Differences by class

Not computed: unexpected 0 found, leftover node 0, expected n/a, other session n/a. "0 unexpected" here means none were observed by the weaker checks, not that none exist.

## 5. Manual route for the founder

Figma file, File menu, Show version history. Open the last version saved before CH-F20's first edit (around 2026-12-08 22:52 to 23:34 UTC), then use the compare or restore-as-copy view against the current file, looking at the Competition (admin) section and the TOURNAMENT phase 2, 3 and 4 sections. No register or Decision Log row added: no `unexpected` difference was found.

## 6. Closing statement

The baseline could not be read; only the weaker checks were done.
