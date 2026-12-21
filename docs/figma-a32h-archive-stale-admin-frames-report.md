# A32-H: archive stale older admin frames, report

Figma only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Branch `claude/happy-curie-46kd2x` (the brief names `figma/a32h-archive-stale-admin-frames`; this session was told to use the first, as in A32-G runs 1 to 6). No code changed. No test, build or e2e run.

## Result in one line

**10 of the 11 frames archived** (renamed `ARCHIVED — <old name> (superseded by <new frame name>)` and hidden). **1 frame not archived** because its replacement shows a different state: `7565:115489` (see "Did not pass"). The four frames the brief left out were not touched. Nothing deleted, grouped, reordered, moved, resized or edited inside a frame. Standing hash and top-level count did not change. Figma version saved: `A32-H archive stale admin frames` (version id `2435413785011932952`).

## Numbers seen

- `main` was at `46cccc3` (A32-G run 6, PR #1382) when I started and had moved to `66dac44` (PR #1383, Log Book v2.14 correction) by the time I wrote this. I fast-forwarded onto it before taking numbers.
- Highest on `main`: **Decision Log #969, register Section 510** (both from PR #1383). Before that: #968 / Section 509 (A32-G run 6).
- Numbers taken: **Decision Log #970, register Section 511, no B-number.**

## Step 1: checks, per frame

How each check was done, once, for all frames:

- **Exists, plain frame:** read live by id. All 15 frames named by A32-G exist and are `FRAME` nodes.
- **Links out:** every node in each frame (frame itself plus all descendants, 132 to 409 per frame) checked for `reactions`. None has any. The page's prototype flow starting points were also read: none is one of the 15 frames.
- **Links in:** all **5,144** top-level children of page `0:1` scanned, every descendant included, with a per-top-level try/catch. Chunks of 500 as the brief says, except that ranges with very heavy content had to be split to run at all (0 to 500 as five chunks of 100; 2000 to 2500 as two of 250; 3000 to 3500 as one of 250 and five of 50). That is 21 contiguous chunks covering children 0 to 5144, **800,898 nodes visited, 0 scan errors**. Each reaction's destination id was matched against the 15 frames' own ids and every id inside them (3,665 ids). **0 matches.**
- **Components inside:** `COMPONENT` and `COMPONENT_SET` count inside each frame: **0 for all 15.** Because there is no main component inside any of them, no instance anywhere can have its main component inside them. I took this as the answer to the instance check and did not walk every instance in the file. The scan found none before and finds none now: unchanged.
- **New frame exists, visible, same state:** read live, text compared (visible text strings, old against new), and for five pairs both frames were opened as screenshots.
- **Repo search** (`apps`, `services`, `packages`; colon and dash id forms; `node_modules` and `dist` skipped): see the table.

| older frame | exists, plain frame | links out | links in | components inside | repo references | new frame exists, visible | same state | archived |
|---|---|---|---|---|---|---|---|---|
| `7565:115489` Create form / Save error | yes | 0 | 0 | 0 | none | `8428:275641` yes | **no** (different error shown) | **no** |
| `7565:115669` Create form / Moderator cannot create | yes | 0 | 0 | 0 | none | `8428:275842` yes | yes (24 of 25 texts equal; the one difference is the user chip, `Superadmin` against `Moderator`, which is the more correct role for this state) | yes |
| `8199:2603` Manage / Not found | yes | 0 | 0 | 0 | none | `8428:276042` yes | yes (23 of 24 equal; `Superadmin` against `Super admin`) | yes |
| `8196:1694` Stage settings, Editable | yes | 0 | 0 | 0 | none | `8385:270731` yes | yes (screenshots: same Group stage and Knockout match settings, editable, Save stage settings; the new frame is the whole tournament page around them) | yes |
| `8196:2249` Stage settings, Field error | yes | 0 | 0 | 0 | none | `8458:280719` yes | yes (all 55 old texts present in the new frame) | yes |
| `8196:2810` Stage settings, Saving | yes | 0 | 0 | 0 | none | `8488:286704` yes | yes (all 53 present) | yes |
| `8196:3365` Stage settings, Saved | yes | 0 | 0 | 0 | none | `8522:292625` yes | yes (all 53 present) | yes |
| `8196:3921` Stage settings, Refused by the API | yes | 0 | 0 | 0 | none | `8459:281306` yes | yes (52 of 53 present; the one other is the layer text `Default 2`) | yes |
| `8196:5043` Stage settings, Tie-break, all six options | yes | 0 | 0 | 0 | none | `8524:292875` yes | yes (screenshots: default order unticked, six ranked options with move and Remove controls; 65 of 67 texts equal, the two others are the `↑` `↓` glyphs, drawn as icons in the new frame) | yes |
| `8196:5645` Stage settings, Tie-break, default off | yes | 0 | 0 | 0 | none | `8524:293407` yes | yes (57 of 59 equal; same two arrow glyphs) | yes |
| `7853:180804` Stage settings, Locked, fixtures exist | yes | 0 | 0 | 0 | none | `8459:280844` yes | yes (screenshots: same "Matches already exist for this stage..." banner under the group-stage settings; the old frame's text list also carries a hidden child `ARCHIVED A26 — Stage settings locked`, which is why only 60 of 114 strings match) | yes |

The names of all ten superseding frames in the file match the brief's table exactly; none needed a different name.

## Renames done (old name to new name)

Id, size, position, children count, parent and place in the parent are unchanged for all ten. Each is now hidden.

| id | old name | new name |
|---|---|---|
| `7565:115669` | Competition / Admin / Create form / Moderator cannot create | ARCHIVED — Competition / Admin / Create form / Moderator cannot create (superseded by Admin — Competitions — Create form — No access (A32-G)) |
| `8199:2603` | Competition / Admin / Manage / Not found | ARCHIVED — Competition / Admin / Manage / Not found (superseded by Admin — Competitions — Manage — Not found (A32-G)) |
| `8196:1694` | Admin Tournaments / Stage settings — Editable | ARCHIVED — Admin Tournaments / Stage settings — Editable (superseded by Admin — Tournaments — Detail — Registration open (A32-E)) |
| `8196:2249` | Admin Tournaments / Stage settings — Field error | ARCHIVED — Admin Tournaments / Stage settings — Field error (superseded by Admin — Tournaments — Stage settings — Field errors (A32-G)) |
| `8196:2810` | Admin Tournaments / Stage settings — Saving | ARCHIVED — Admin Tournaments / Stage settings — Saving (superseded by Admin — Tournaments — Stage settings — Saving (A32-G)) |
| `8196:3365` | Admin Tournaments / Stage settings — Saved | ARCHIVED — Admin Tournaments / Stage settings — Saved (superseded by Admin — Tournaments — Stage settings — Saved (A32-G)) |
| `8196:3921` | Admin Tournaments / Stage settings — Refused by the API | ARCHIVED — Admin Tournaments / Stage settings — Refused by the API (superseded by Admin — Tournaments — Stage settings — Refused by the API (A32-G)) |
| `8196:5043` | Admin Tournaments / Stage settings — Tie-break, all six options | ARCHIVED — Admin Tournaments / Stage settings — Tie-break, all six options (superseded by Admin — Tournaments — Stage settings — Tie-break, all options (A32-G)) |
| `8196:5645` | Admin Tournaments / Stage settings — Tie-break, default off | ARCHIVED — Admin Tournaments / Stage settings — Tie-break, default off (superseded by Admin — Tournaments — Stage settings — Tie-break, default order off (A32-G)) |
| `7853:180804` | Admin Tournaments / Stage settings — Locked, fixtures exist | ARCHIVED — Admin Tournaments / Stage settings — Locked, fixtures exist (superseded by Admin — Tournaments — Stage settings — Locked by matches (A32-G)) |

## Did not pass: `7565:115489` Competition / Admin / Create form / Save error

Not archived. Every check passed except "the new frame shows the same state":

- The older frame shows an **empty** Create Competition form with the generic line **"Couldn't create the competition. Please try again."** above the buttons.
- The newer frame `8428:275641` (named "Server error") shows a **filled** form with a banner at the top reading **"A competition with this name already exists."**
- In the app, `apps/admin/src/pages/competitions/CreateCompetitionPage.tsx` line 32 has two branches: an `AdminApiError` shows the server's own message (what the new frame shows); anything else shows the generic "Couldn't create the competition. Please try again." (what the old frame shows). So the generic fallback is a state only the older frame draws. Archiving it would leave that state with no frame, the same reason the brief gives for leaving `8196:4479` alone.
- The layout difference (the old error line sits low, the new banner sits at the top) does look stale, and A32-G was right that the old layout is out of date. That is a fix to the old frame or a new frame for the generic state, not an archive.

What the founder can do: either accept that the generic fallback copy needs no frame of its own (then archive `7565:115489` with the same rename pattern, superseded by `Admin — Competitions — Create form — Server error (A32-G)`), or ask for a small frame for the generic state first. The frame is untouched and still visible.

## The four left out, and why (as the brief says; not touched)

| frame | why it stays |
|---|---|
| `8196:4479` Stage settings — Seeding options open | its state (the browser's own option list open) was skipped in A32-G, so no newer frame shows it; never archive the only frame of a state |
| `7564:113245` Competition / Admin / Manage / Open | shows the plain Open page; the newer frame is a different state (close entries error) |
| `7564:112958` Competition / Admin / Manage / Draft | shows the plain Draft page; the newer frame is a different state (open error) |
| `7827:174795` Admin Tournaments / Age proofs — Queue, error | `apps/admin/src/pages/tournaments/AgeProofsQueuePage.tsx` quotes this id in a code comment, so it counts as used until that comment changes (a Dev follow-up, not this prompt). The repo search confirmed this is the only one of the 15 ids found in code. |

I re-confirmed these four also have 0 links out, 0 links in and 0 components inside, so the reasons above are the only reasons.

## Standing check, before and after

| check | before | after |
|---|---|---|
| top-level children of page `0:1` | 5144 | 5144 |
| standing hash (drop `7230:71662`, first 2027 ids in page order, joined, djb2-xor from 5381) | **3527024778** | **3527024778** |
| ids hashed | 2027 | 2027 |
| queue `5794:8710` (frame `Content`) | 1100 x 620 | 1100 x 620 |

Per frame (all 15 named by A32-G), compared field by field before and after: name, visibility, width, height, x, y, children count, parent id, index in parent.

- The 10 archived frames: **only name and visibility changed**; every other field is identical.
- The 5 not archived (`7565:115489` and the four left out): **nothing changed.**
- No visible frame was changed. The ten superseding frames were not written to at all.

## Things worth knowing

- **Link count differs from the brief.** The brief says about 499 nodes in the file have prototype links. My scan counts **5,369 nodes with reactions** (5,903 destinations) across 800,898 visited nodes, because it counts every node including layers inside instances and component-variant interactions. The count to trust is the one that matters here: **0 destinations land on any of the 15 frames or anything inside them.** The "about 139,000 nodes" quoted in `CLAUDE.md` for page `0:1` is also out of date by this measure; I did not change that line.
- **Scan size.** Chunks of 500 top-level children do not run in one call where the page is heavy (children 0 to 500 hold about 109,000 nodes, 2000 to 2250 about 88,000, 3350 to 3400 about 68,000). The error was an opaque `[unsupported type]`. Splitting the range fixed it; nothing else was needed.
- **Old archive convention.** `7853:180804` already held a hidden child `ARCHIVED A26 — Stage settings locked` from an earlier pass. It was left as it was.
- **Where the A32-G close-out's list ends up.** `docs/figma-a32g-closeout.md` names 14 stale older frames plus `8196:1694` (Editable) listed separately. After this pass: **9 of the 14 and Editable are archived** (10), **1 of the 14 did not pass** (`7565:115489`), and **4 of the 14 are left out** (`8196:4479`, `7564:113245`, `7564:112958`, `7827:174795`). 9 + 1 + 4 = 14. Item 2 in that close-out's "next steps" (decide what happens to the 14) is therefore answered for 10 of them; the close-out itself was not edited.

## Not done

- The Build Plan Decision Log table (docx) is not edited, as for #860 onward; the register section is the record.
- No Dev follow-up was made for the code comment that quotes `7827:174795`.
