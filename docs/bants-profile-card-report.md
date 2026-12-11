# Bants profile card shows real data (Decision Log #902, register Section 443)

Branch: `claude/charming-noether-kwdvuy` (the prompt named `sprint-6/bants-profile-card`; this session must push to the `claude/` branch). Not merged.

## What changed
- `apps/web/src/pages/banter/BantsProfileCard.tsx` (new): the card, with three states (loading, loaded, error), plus `bantsProfileStats`, the stat rule.
- `apps/web/src/pages/BanterPage.tsx`: renders the card. The profile fetch now tracks a state and can be retried; before, a failure was swallowed and the card said "You".
- `services/api/src/modules/users/users.service.ts`: `getOwnProfile` (GET `/users/:id`) adds `followerCount` and `followingCount`. Additive only.
- `apps/web/src/api/users.ts`: two optional fields on `UserProfile`.
- `apps/web/src/pages/banter/BanterPage.css`: placeholder-note rule removed (no other user; searched), skeleton, error and avatar rules added.

## Decisions you should know about
1. **Counts source.** `ProfilePage.tsx` shows no follower or following numbers: it has "Followers" and "Following" links to the lists and nothing else. So there was no existing page count to share. Following the brief's fallback, the counts were added to the response both pages already load. Two COUNT queries, run in parallel with the picture-URL lookup, with the same filters as the list endpoints (active accounts, blocked-either-way excluded), so the number agrees with the list. No list is paged. The Profile page does not display them (out of scope); when it does, it reads the same two fields.
2. **Posts removed.** The profile response has no post count (`GET /users/:id/posts` is a paged list). Two stats, no dash.
3. **Picture.** The header's own `HeaderAvatarFace` is reused, so the card, header and avatar fallback match: approved picture only, broken URL falls back to initials, initials come from `displayName` (the header's rule). Profile page differs (it shows a pending picture to the owner and initials from the public name); I followed the header as the brief said "header and Profile page" and they disagree.
4. **Name and handle.** Name is `publicName`; `@username` underneath only when a username exists. When a username is set, `publicName` *is* the username, so the card reads `temi_t` then `@temi_t`. That is what the brief asked for; flagging it looks repetitive. Say if you want the name line to be `displayName` instead.
5. If an older API sends no counts the stats row is hidden (not a dash).

## Values set
- Avatar 60 x 60 (as before), initials `--sn-text-title-sm-size` (15px, was 12px in the header's own rule), name 16px, `@username` 12px, stat number 15px, label 12px, error line 14px navy `#282E65`, "Try again" = the page's existing `banter-retry banter-retry--panel` (40px tall, 44px hit area, radius 8). Skeleton bars use the shared `Skeleton` and `--sn-icon-inactive`; card min-height of the skeleton block 123px so the card does not jump (loading 239px = loaded 239px, measured at 1280 and 390). No new tokens, fonts or colours.

## States restyled / built
loading, loaded with picture, loaded without picture, load failed. Error is navy text on white, no red.

## Contrast (computed)
Navy on white 12.58:1 (name, error line, numbers). Secondary text (navy at 70%) on white 5.01:1 (`@username`, labels). Initials navy on green tint 12% 11.42:1.

## Screenshots (`docs/screens/bants-profile-card/`)
`loading`, `loaded-picture`, `loaded-nopicture`, `load-failed`, each `-1280.png` and `-390.png`, plus BEFORE from the unchanged code: `before-loaded-nopicture-1280.png`, `before-loaded-nopicture-390.png`. All 10 **opened** at full size (0 on a contact sheet). The test avatar image is a generated gradient; API calls were mocked with `page.route`; reduced motion on. The harness and Chrome were run once from a scratch folder, not committed, and stopped.

## Every control on the card, clicked as a signed-in person (headless Chrome, mocked API)
- "View profile": keyboard Enter on the focused link goes to `/profile`. Focus ring: solid 3px navy. Hover: the underline did not thicken in the headless run (hover media may not be reported there), so **hover on this link is not confirmed**.
- "Try again": focus ring solid 2px navy, offset 2px; click re-runs `GET /users/:id` and (unit test) swaps in the loaded card. Hover border darkens.
- Nothing else on the card is interactive. Nothing in the card was found broken apart from what was fixed.
- Outside the card: the desktop header avatar stays an empty circle while the profile is loading or failed (existing, by design in `HeaderAvatarFace`); on a 390px screen the card sits below the room list (existing DOM order, by design). Not changed.

## Tests and checks (light only, one process, single worker)
- `tsc --noEmit` and eslint on the touched web files: clean.
- vitest: `BantsProfileCard.test.tsx` (new: stat rule x2, loaded, picture/initials, loading, failed), `BanterPage.test.tsx` (the old "falls back to You" test now asserts the failure line and Try again), `banterPremium.test.ts` (existing CSS test; extended with `.banter-retry` in the focus-ring list; it already checks tokens, radius values, 12px minimum, reduced-motion blocks). 3 files, 187 tests pass. I extended the existing CSS test rather than adding a new file (the brief gave no file name).
- API: a spec was added in `users.service.spec.ts` (counts on `getOwnProfile`; prisma mock gained `follow.count`). **Not run**: the brief says no API tests.

## Code only (drawn in no Figma frame)
- Loading skeleton: `loading-1280`, `loading-390`.
- Failed state: line and "Try again": `load-failed-1280`, `load-failed-390`.
- Two-stat row without Posts and no note: `loaded-picture-*`, `loaded-nopicture-*`.
- Photo avatar in the card: `loaded-picture-*`.

## Not checked
Real phone, Firefox, Safari, screen reader (the loading status text and the error `role="alert"` are set but not heard), keyboard-only across the whole page, forced colours, real API responses (the count query was never run against Postgres), real data volumes (the COUNTs use the existing follow indexes as far as I read; no query plan seen), a very long name or username, right-to-left names.

## Noted but left out
- Profile page still shows no follower or following numbers.
- Header avatar and Profile page differ on pending pictures and on which name gives the initials.
- `CreateTopicDialog` still receives `"You"` as `displayName` while the profile loads or fails (`BanterPage.tsx`); not part of the card.
- The Decision Log itself is a Build Plan docx; I recorded #902 in the register and status log as recent entries do.
