# Admin Create Article: premium design in code, and Contest status labels (Decision Log #627)

Branch `sprint-6/admin-create-article-premium-code`, cut from `origin/main` `bac45f6`. Register section 199 and #627 were taken because section 198 and #626 were already used (PR #976).

Source: the Figma restyle (#974). Frames read through the Plugin API, file `weZWWqggy9j13eX8bhFgs6`: all 8 (`7122:69271` to `7122:70459`) for field, error and picker sizes; full layout of `69602` and `70459`; fills of `69602`, `69954`, `70459`.

## Part A: Create Article

- Every new rule is under `.ac-create`, a class added to the Create page's root next to `.ac-page`. No shared rule in `content.css` was edited.
- `coverImagePicker.css` is used only by this page: tile size text 11px to 12px/16, chosen-cover name line height 20.
- The one move: "← Articles" now sits at the top of the content, under the title and search bar, as on Contest. Text, target and behaviour are unchanged. No test asserted its position.
- One added class, `ac-attach`, on the Upload Images block, to give it the 8 gap.
- Both textareas are 90 high in all 8 frames. `rows={10}` and `rows={2}` stay in the markup; CSS sets the height.
- The submit row was already `space-between`.
- **Invalid fields:** the page has no per-field invalid state (the only error is the submit error). No `aria-invalid` was added and no logic changed. A scoped `[aria-invalid="true"]` alert-border rule is in place, but **nothing sets it today**.
- The Excerpt label and textarea now stack at full width (the textarea was 201px wide, beside its label).

Frame details followed beyond the brief: the error's alert bar is inset (inside the 14 padding, 10 before the text), not a left border; Change and Remove are centred beside the thumbnail.

## Part B: Contest status labels

Cycle statuses found in the code (`schema.prisma`, the contest lifecycle service, `apps/admin/src/api/contest.ts`):

| Value | Shows as |
| --- | --- |
| `active` | Active |
| `final` | Final |
| `completed` | Completed |
| anything else | the raw string |

`StatusPill` maps for display only; styling still uses the raw value. The round pills ("Entries open", "Scheduled" and so on) pass through unchanged. No test asserted the lower-case labels, so no test changed. In History, a completed contest now reads "Completed" in both the Status and "Where it is" columns.

## Measurements

Throwaway headless Chrome harness (not committed): real CSS from `origin/main` and from this branch, hand-copied markup, 1138px body, colour variables set by hand. Not a built app. Vertical positions below the error match frame `70459` relative to the content top (Title 104, body 190, excerpt 322).

| Item | Before | After | Figma |
| --- | --- | --- | --- |
| Content width, gap | 1098, 20 (cap 1100) | 1098, 20 (cap 1098) | 1098, 20 |
| Back link | above the header, 17 high | top of content, 20 | top of content, 20 |
| Error (height, radius, padding, text) | 39, 4, 10/12, 14 600, navy border | 44, 6, 12/14, 13/20 400, alert bar | 44, 6, 12/14, 13/20 |
| Input | 39, 1px border | 44, 8, 2px clear | 44, 8 |
| Select | 41 | 44, 8, 2px clear | 44, 8 |
| Body textarea | 192 | 90 | 90 |
| Excerpt textarea | 201 x 56 | 1098 x 90 | 1098 x 90 |
| Excerpt label | 16 400 | 12/16 500 | 12/16 500 |
| Hints | 500 | 400 | Regular |
| Picker button | 59 x 29, 12px | 61 x 32, 13px | 62 x 32 |
| Load more | 87 x 29 | 92 x 32 | 92 x 32 |
| Change, Remove | 71/72 x 29, top | 74/76 x 32, centred (16 down) | 75/76 x 32, 16 down |
| Picker panel (padding, gap) | 167 high, 14, 12 | 172, 14, 12 | 172, 14, 12 |
| Tile | 98 x 98, size 11px | 98 x 100, 12px | 98 x 100, 12px |
| Upload block | 99 | 92, gap 8 | 92, gap 8 |
| Buttons | 40 | 40, 8 | 40, 8 |
| Draft, Publish width | 131, 92 | 131, 92 | 132, 90 |

Probes of other admin pages, before and after: Articles list, Categories, Add category, Users, Activity, Search, Contest, Moderation, Media, Settings, Two-factor: all 11 identical.

## Checks

- Admin tests: 65 files, 1034 tests pass. One focus assertion in `addRole.test.tsx` failed on the first run; the file passed alone and the whole admin suite passed on the next run.
- Web tests: 175 files, 2292 tests pass.
- **API tests: not completed locally.** The machine was starved (specs taking over 900s) and `auth-limits.http.spec.ts` hit a 30s test timeout, so the run was stopped. No API file changed; CI is the check.
- `npm run lint`, `tsc --noEmit` (admin) and `npm run build` pass. They ran before the final one-rule CSS fix (centred Change/Remove).

## Skipped

- API test suite to completion (above).
- No built app or real browser session; no check at other widths.
- Setting `aria-invalid` (it would need new logic).
- Chrome's native select arrow stays; the frames draw a "⌄".
- The Articles list family (`123:56`, `124:313`) is not restyled.

## Open items (noted, not fixed)

- The "all required" message in `handleSubmit` is dead code in practice: both buttons are disabled when a field is empty.
- The `routes.tsx` comment says no Media backend exists. The cover picker uses it; only inline Upload Images is still a stub.
