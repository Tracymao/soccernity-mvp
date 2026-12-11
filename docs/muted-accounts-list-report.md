# Muted accounts list — report

Branch `sprint-6/muted-accounts-list`. Decision Log **#905**, build-register **Section 446** (after merging `main`, which had taken #902–#904 and sections 443–445). Pull request opened, not merged. Supersedes Decision Log #472's "no per-account mute list" line (forward-pointer added to the B-062 row).

## The finding that matters first

The prompt says the Figma frames "show a list of people each with an Unmute button, and an empty state". **They do not.** I opened `6990:55499` as an image and read the structure of `2926:9482` and `6990:56036`: each has the lead and the three switch rows only. `2926:9482` is hidden and named "ARCHIVED — … superseded by the W8 Settings frames". I did not open `5696:8307`, `6990:55319`, `6990:55997` or `6990:56036` as images (`6990:56036` by structure only). Nothing in any frame I read says otherwise to your defaults, so I took the defaults, followed `BlockedUsersPage`, and everything below the switches is **code only**.

## What was built

- **Data**: `Mute` model (`id`, `sequence`, `muterId`, `mutedId`, `createdAt`; unique pair; `@@index([mutedId])`; both FKs RESTRICT). Migration `20261214130000_mute_accounts` (renamed from `20261214120000` after merging `main`, which gained `20261214120000_user_preferred_club_id`). `anonymizeUser` deletes rows in both directions; both relations registered in `anonymized-row-purge.references.ts`.
- **API** (`services/api/src/modules/mute/`): `POST /users/:id/mute`, `DELETE /users/:id/mute`, `GET /users/:id/mutes`; `viewerHasMuted` on `GET /users/:id/public-profile`. Own list only (403 otherwise), cursor by `sequence`, response `{ id, publicName }`, no dates. Cannot mute yourself (400); muting twice is 200; unmuting someone not muted is 200; a non-active or restricted-pending account is 404 (same as block). Authentication only, like block (pinned in `write-route-guards.spec.ts`).
- **Notification policy**: one lookup first in `shouldCreateNotification`, for like, comment, follow (and the roster notices, which are in the same suppressible set). It applies with no preference row and with every switch off. Non-suppressible types are untouched.
- **Web**: `MutedAccountsList.tsx` under the three switches; Mute / Unmute in the full profile menu between Copy Profile Link and Block.

## Defaults taken, and where I differed from the prompt

1. **No `@username` line.** The endpoint returns only the public name (the username, or "Soccernity member" until the profile is complete; real names are never shown, #369). A second `@name` line would repeat the first, and `BlockedUsersPage` has the same rule (Decision Log #415 item 3). One name line, one-letter avatar.
2. **No avatar image.** The list returns no avatar URL; the row shows initials like the Blocked users list. Showing a photo would need a new field and the approved-and-published check; not added.
3. **Private-profile card menu has no Mute.** Its menu is pinned to "Report user" and "Block" by `OtherProfilePage.private.test.tsx` (a documented override of the frame). I left it alone. Mute appears in the full profile menu only. Someone who can only see a private card can still be muted once you follow them; flagged below.
4. **Wording**: empty "You haven’t muted anyone."; load failed "Couldn’t load the people you’ve muted." + Try again; unmute failed "Couldn’t unmute {name}. Try again."; heading "People you’ve muted". Plain wording of my own; no frame wording exists. No `[COPY PENDING LEGAL REVIEW]` string touched.
5. Unmute buttons are disabled while one unmute runs (prevents two at once).

## Values set (nothing new)

New sheet `MutedAccountsList.css`: heading 600 16/24 `--sn-font-display`; empty line 400 14/22 secondary; failure line 400 14/22 primary with a 3px `--sn-semantic-alert` left bar and `CanvasText` in forced colours. Rows, avatar, name, Unmute (40px tall), Load more, Try again, load-error bar and fade-in are `BlockedUsersPage.css`'s own classes, reused unchanged. No new colour, no new radius, no font under 12px (smallest is the Unmute button, 13px, as on Blocked users).

Measured in headless Chrome (reduced motion on): row 594×58 at 1280 and 326×58 at 390 (same width as the switch rows above); Unmute 83×40 (44px hit area from the shared `::before`); name 16px; empty line 14px.

## States, with screenshots (`docs/screens/muted-accounts-list/`, `-1280` and `-390` each)

`list`, `empty`, `loading`, `load-failed`, `unmute-failed`, `profile-menu-mute`, `profile-menu-unmute`, plus BEFORE from `main`: `before-muted-accounts`, `before-profile-menu`. 18 files.

I opened 8 final-state files at full size (`loading-1280`, `empty-1280`, `load-failed-1280`, `profile-menu-unmute-1280`, `unmute-failed-390`, `profile-menu-mute-390`, `load-failed-390`, and `list-1280` before one later CSS fix that only touched the loading and failed-line rules), and two intermediate shots at full size. The other 8 final files (`list-390`, `empty-390`, `loading-390`, `profile-menu-unmute-390`, `unmute-failed-1280`, `profile-menu-mute-1280`, the four `before-*`) I read only on a contact sheet. I found and fixed two defects from the screenshots: the list was 520px wide against 594px switch rows, and the loading spinner picked up the red failure bar.

## Contrast (computed, WCAG)

Primary navy `#282E65` on white 12.58:1. Secondary (navy 70%) on white 5.00:1 (empty line, heading is primary). Unmute button border (`--social-border`, navy 60% on white) 3.74:1. Failure bar `#FA0606` on white 4.12:1 (a mark beside the text; the text is primary). Row card border (navy 40%) 2.26:1, decorative edge as on Blocked users.

## Code only (not drawn in Figma; for the Figma builder)

| Item | Screenshot |
|---|---|
| "People you’ve muted" heading and list rows with Unmute | `list-1280`, `list-390` |
| Empty line | `empty-1280`, `empty-390` |
| Loading | `loading-1280`, `loading-390` |
| Load failed + Try again | `load-failed-1280`, `load-failed-390` |
| Unmute failed line | `unmute-failed-1280`, `unmute-failed-390` |
| Mute / Unmute item in the profile menu (not in the Figma menu either: its menu has Copy Profile Link and Block) | `profile-menu-mute-*`, `profile-menu-unmute-*` |
| Load more (not captured; needs a second page) | none |

## Tests run (light, one process at a time, single worker)

- API, only touched specs: `mute.service.spec.ts` (new: own list only, cannot mute self, idempotent, 404s, cursor, controller), `notification-policy.util.spec.ts` (new mute cases), `write-route-guards.spec.ts`, profile-visibility, notification-settings, users, users.w5, feed, roster, account-deletion: all pass (175 + 544 tests). `tsc --noEmit` on `services/api` clean. Existing specs gained a `mute` stub where their mocks needed one; no assertion about other behaviour changed.
- Web: `MutedAccountsList.test.tsx` (new, six states), `MutedAccountsList.css.test.ts` (new: tokens only, no font under 12px, token radii, reduced-motion and `:focus-visible` on the reused sheet), `OtherProfilePage*.test.tsx` (three mute tests added; one menu-list assertion updated to include Mute), `NotificationSettingsLeaves.test.tsx`, `BlockedUsersPage.test.tsx`: pass. `tsc` and `eslint` clean on the touched web files.
- Not run: full suites, API e2e, build, Playwright specs. CI does those.

## Not checked

Real phone; Firefox; Safari; a screen reader; keyboard-only walk (the focus rules are asserted in text, not exercised); forced colours (written, not viewed); real API responses and a real Postgres (the migration SQL was written by hand from the Block migration and **never applied**; `prisma generate` ran, `migrate` did not); real data volumes or a second page of the list in a browser (Load more is unit-tested only); two-person end-to-end (that a muted person's like produces no notification) beyond the unit rule.

## Noted but left out

- Mute is not offered on the private-profile card (pinned by a test).
- Mute is not offered from a post, comment or notification row.
- A person can mute an account that has blocked them? The profile is a 404 for that case, so no mute is created from the profile; the API call itself would still succeed for an active account. Harmless (it only reduces what you receive).
- The mute list returns no avatar photo (see default 2).
- The Decision Log itself is a `.docx` I did not edit; #905 is recorded in the register, the status log and this report. It needs entering in the Build Plan Section 9 table.
- `CLAUDE.md` unchanged; its status pointer goes to `docs/project-status-log.md`, which has the bullet.
