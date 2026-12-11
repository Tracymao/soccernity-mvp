# Edit Profile: Preferred Club uses the club picker (A20-G)

Decision Log #904, register Section 445. Founder decision 2026-12-11. Pull request into `main`, not merged.

Branch note: the prompt names `sprint-6/edit-profile-club-picker`. This session was required to develop on `claude/intelligent-allen-52ywva`, so the work is there.

## What changed

- **Data.** `User.preferredClubId` (nullable, relation to `ClubPage`, `onDelete: SetNull`, indexed). Migration `20261214120000_user_preferred_club_id`. The latest migration on `main` is `20261214110000_article_inline_images`; mine is later, and no other open PR migration was visible to me. If one lands first, rename mine to a later timestamp.
- **Migration match.** Each existing `preferredClub` text is matched to a catalogue club by exact name, ignoring case and surrounding spaces. A name shared by two or more catalogue clubs is left unmatched (not guessed). Unmatched values stay as legacy text. The legacy text is never changed or dropped by the migration.
- **API.** `PATCH /users/:id` takes `preferredClubId` (catalogue id or `null`). Unknown id: 400, code `preferred_club_unknown`, nothing saved. A pick or removal clears the legacy text in the same write. Owner profile returns `preferredClubPage { id, name, logoUrl }`, and the legacy `preferredClub` text only while no club is chosen. Other users' responses carry neither (unchanged, tested). Account anonymisation also clears `preferredClubId`.
- **Web.** `PreferredClubField` replaces the text box. States: empty ("Choose a club"), chosen (badge, name, Change, Remove), legacy ("Current: <text>", prompt, Choose a club, Remove), picker (search, results, no match, load more, loading, load failed with "Try again", Cancel). Saving rides on the modal's Update Profile. The list logic moved from `ClubPickerStep` into `useClubCatalogue`; sign-up now uses it and behaves as before. The profile page's "Preferred Club" row shows the club name, else the legacy text.

## Defaults taken, and where I changed one

1. Private, owner-only, not represented club, not membership: as written. The e2e test checks no membership, no `representedClubId`, no `clubAffiliationId` is created by a pick.
2. Data: as written, with one reading. `ClubPage` has no active or hidden flag, so "unknown or inactive" is checked as "not in the catalogue".
3. Legacy text: as written, plus the ambiguous-name rule above.
4. Web: as written. One addition: Cancel in the picker, and focus returns to the opener when it closes.
5. Text-moderation flag: **changed in scope.** Edit Profile no longer sends or shows it for the club. But **Create Profile still has a free-text Preferred Club** and sends `preferredClub`. Rejecting that field in the API would have broken Create Profile (the API refuses unknown fields), so the API still accepts and still screens `preferredClub` text for that caller. Follow-up needed: give Create Profile the same picker, then retire the text field.

## Values set (CSS, `PreferredClubField.css`)

Tokens only, radii `--sn-radius-md` (8px) and `--sn-radius-lg` (12px) only, no transition or animation (so no reduced-motion block is needed; I removed a hover transition after the repo's data-motion test flagged it). Smallest text is `--sn-text-body-sm-size` 13px; the shared 12px caption token is used by the hint line from the existing modal rule. Focus: 2px navy outline, 2px offset on every button, link and the search box.

Measured in headless Chrome (computed): field button height 40px at both widths (min-height 40px); search box 48px high, 15px text; chosen row 54px high at 1280 and 106px at 390 (buttons wrap under the name); no horizontal scroll at 390 or 1280.

## Contrast (computed from the Light token values, not measured in a browser)

| Pair | Ratio |
|---|---|
| Navy text on white (field text, club names) | 12.58:1 |
| Secondary text (navy 70%) on white (empty text, hint, league line) | 5.01:1 |
| Secondary text on the green tint picker panel (status text) | 4.79:1 |
| Navy links on the green tint panel (Try again, Cancel) | 11.42:1 |
| Navy initial on the tint badge | 11.42:1 |

Dark values were not computed (the app ships Light only today).

## States restyled or added

All new: empty, chosen, legacy text, picker open, picker with Load more, no match, loading, load failed. Before shots of the old text box (empty and with text) are `before-*`.

## Screenshots (`docs/screens/edit-profile-club-picker/`)

AFTER, each at `-1280.png` and `-390.png`: `empty`, `chosen`, `legacy-text`, `picker-open`, `picker-load-more`, `no-match`, `loading`, `load-failed`.
BEFORE (from `main`): `before-edit-profile` and `before-edit-profile-legacy-text`, at 1280 and 390.

All 20 were opened and read at full size; none only on a contact sheet. Taken at device scale 1, reduced motion on, every API call mocked with `page.route`; harness not committed, Chrome and both dev servers stopped afterwards. Club badges in the shots are the letter placeholder (the mock clubs have no logo URL); real badge images were not shown.

## Code only (not in any Figma frame)

Every state above is code only: the Figma Edit Profile frames draw the text box. For the Figma builder: `empty-*`, `chosen-*`, `legacy-text-*` (the "Current: <text>" prompt is new copy), `picker-open-*`, `picker-load-more-*`, `no-match-*`, `loading-*`, `load-failed-*`, plus the Cancel link and the privacy hint under the field.

## Checks run

- `apps/web`: `tsc --noEmit` clean; `eslint` over `src` clean.
- Web tests, one process, one worker: `PreferredClubField.test.tsx` (field states, picker states, what Save sends), `PreferredClubField.styles.test.ts` (the CSS test: tokens only, radii, no font under 12px, reduced motion where there is motion, `:focus-visible`), `EditProfileModal.test.tsx`, `ProfilePage.test.tsx` (one assertion updated), `ClubPickerStep.test.tsx` and `SignupFlow.test.tsx` (sign-up, unchanged), `pagesSweepStates.test.ts`, `accessibilityPrefs.test.ts`. 80 passed, 10 skipped (skips are in an existing file).
- `services/api`: `tsc --noEmit` clean after `prisma generate`.

## Not checked

- **API tests were not run**, per the brief. I wrote and updated them but they have not executed: `users.service.w5.spec.ts` (set, clear, unknown refused, owner response, legacy handling), `update-user.dto.spec.ts`, new `preferred-club-migration.spec.ts`, and the e2e case in `test/profile-block.e2e-spec.ts` (set, clear, unknown refused, owner only, SetNull on club delete). CI runs them.
- The migration SQL was **not run against a real Postgres** (none available here). `preferred-club-migration.spec.ts` checks the SQL text and a plain-code copy of the matching rule, not the SQL itself.
- Real phone, Firefox, Safari, screen reader, keyboard-only walk-through, forced colours, real API responses, real data volumes (the catalogue size and real badge images), dark mode.
- Touch target: buttons in the field are 40px high, the same as the modal's existing Manage Account buttons, under the usual 44px. Not changed.

## Noted but left out

- Create Profile still has the free-text Preferred Club (see item 5).
- Data export still lists only the legacy `preferredClub` text, not the chosen club. A person's chosen club should probably be in their export; not touched because the brief limited scope.
- The load-failed message reads "Couldn't load clubs (500)." with the status in brackets; that is the existing clubs client wording, shared with sign-up.
- `ClubPage` has no active or hidden flag; if one is added, the PATCH check should use it.
- `docs/figma-notes.md` and the Build Plan Decision Log (docx) were not edited; the #904 entry lives in register Section 445 and the status log, as #901 did.
