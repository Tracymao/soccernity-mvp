# A21-A: Create Profile club picker, the "You" fallback, three screenshot sets

Decision Log #910, build register Section 451. Dev, API and web. Pull request into `main`, not merged.
Branch: the session's own `claude/youthful-galileo-yz90ol` (the prompt named `sprint-6/create-profile-club-picker`; the session is only allowed to push to its own branch).
Numbers: `main` held #909 and Section 450 (A20-H), so #910 and Section 451 were taken. Others may renumber. No migration was added.

## 1. Create Profile uses the club picker

Founder decision 2026-12-11: the Preferred Club is picked from the catalogue.

What changed
- `CreateProfilePage.tsx` renders `PreferredClubField` (reused, not copied). A new `variant="create"` prop only swaps the label, the "(Optional)" mark and the hint onto the sign-up form's own classes (`signup-form__label`, `create-profile__optional`, `signup-form__hint`) and gives the label its own id. No CSS was added or changed for it.
- It sends `preferredClubId` (a catalogue id) or nothing. A person who comes back with a club already saved sees it and it is sent again unchanged. Only removing a club (or the legacy text) that was already saved sends `preferredClubId: null`.
- Old free text a person saved before the picker existed shows as "Current: <text>" with "Choose your club from the list instead." It is shown, never sent.
- API: `preferredClub` is gone from `UpdateUserDto`, so the global ValidationPipe (`whitelist` and `forbidNonWhitelisted`) answers 400 for it, the normal unknown-field refusal. `toUpdateData` no longer reads it, and the sensitive-content screen now covers the bio only. A pick or a removal still clears the legacy column in the same write. The column stays as legacy read-only data.
- Web: `UpdateUserRequest.preferredClub`, `PREFERRED_CLUB_MAX_LENGTH` and the `preferredClub` rephrase flag are removed (`rephrase.tsx` is bio only).
- Docs: the Section 445 bullet that said Create Profile still sends the text, B-209, B-216, the #392 item 8 row and the "Preferred Club is free text" row in Section "decision conflicts" now carry a forward pointer saying superseded by #904 and #910. `services/api/src/modules/users/README.md` updated. The Decision Log itself is a `.docx` that this change does not edit; its entries are recorded in the register, and the pointers are there.

First-run checks
- Brand-new account: test "a brand-new account that skips the club sends no club field at all"; the catalogue is not even fetched.
- Minor going through guardian consent: Create Profile only renders for `nextStep: create_profile`; a restricted-pending account is redirected to `/guardian-consent` before the form shows (existing test, unchanged). The field adds no new route or request for them. I did not run a real minor account end to end.
- Empty or failing catalogue: tests "a catalogue that fails to load shows Try again and never blocks finishing" (fail, Try again, empty list, Cancel, Continue works). Screenshots `load-failed`, `loading`, `no-match` below.

### Every file that still mentions the free-text field, and what was done

| File | What it is | Done |
| --- | --- | --- |
| `services/api/prisma/schema.prisma`, migration `20261020151920_add_profile_fields_avatar_and_block`, `20261214120000_user_preferred_club_id` | the legacy column and its matching migration | left: the column is legacy read-only data |
| `services/api/src/modules/users/users.service.ts` | owner profile returns `preferredClub` text only while no club is chosen; a pick or removal sets it to null | left (read path) |
| `services/api/src/modules/account-deletion/*`, `data-export/*` | anonymiser clears it, the data export includes it | left (they read or clear the column; nothing writes text) |
| `apps/web/src/api/users.ts` | `UserProfile.preferredClub` (read) | left; request field removed |
| `apps/web/src/pages/profile/PreferredClubField.tsx`, `EditProfileModal.tsx`, `ProfilePage.tsx` | show the legacy text read-only | left |
| `users.service.w5.spec.ts`, `update-user.dto.spec.ts`, `test/profile-block.e2e-spec.ts` | tests of the old text path | changed: now assert the text is never written and the DTO and the API refuse it (400) |
| `test/account-hold.e2e-spec.ts`, `profile-block.e2e-spec.ts` seed helpers | write the column directly through Prisma to seed legacy rows | left (not a client) |
| web test fixtures (`*.test.tsx` with `preferredClub: null`) | response fixtures | left |
| `pagesSweepStates.test.ts` | the `create-profile-flagged` runner state typed into `#create-profile-club` and mocked a `preferredClub` flag | changed: bio only |
| admin, mobile, e2e, seed scripts | none send it (grep of `apps/admin`, `apps/mobile`, `e2e`, `scripts`, `services/api/prisma/seed*`) | nothing to do |
| `docs/*` | history | forward pointers added where the notes say free text (above) |

## 2. The "You" fallback on the Bants profile card

`BanterPage.tsx` had `const displayName = profile?.publicName ?? "You"`. Where it reached the screen: only `CreateTopicDialog` (the Create a room dialog), where `initialsFor("You")` drew a "Y" in the avatar circle (`aria-hidden`, so no aria-label and no accessible name carried it). The composer, the profile card and the card's labels never used it: `BantsProfileCard` already takes `state` and `profile` itself, shows its skeleton while loading and "We couldn't load your profile" with "Try again" on error, and says in its header comment that it never says "You".

Now: `displayName` is `profile?.publicName ?? null`. The dialog shows the initials when it has a name, a skeleton circle while the profile loads (`nameLoading`), and a blank circle (icon-inactive fill, no letter) after a failed load. No "You" as a name anywhere in Bants.

Kept as a real label (not a name): none in Bants. Elsewhere the word is a real label for the viewer's own thing and was left alone (`ReportContextStep` "You" pill, `messageActionRules` sender label, leaderboard "You" tag, `competitionCopy.you`).

Test added: `BanterPage.test.tsx`, "while the profile is still loading, the card is a skeleton and the Create a room composer never shows "You" or a made-up initial".

## 3. Screenshots

All taken with the committed runner `apps/web/src/pages/pagesSweepStates.test.ts` (new group `a21-leftovers`), reduced motion on, every API call mocked. Files in `docs/screens/web-states-sweep-3/`, INDEX.md and index.json extended.

| State | Files | Notes |
| --- | --- | --- |
| `final-week-carousel-hover` | `-after-1280.png`, `-after-390.png` | pointer over the first tile. 390 is a desktop browser at phone width; a real phone has no hover |
| `final-week-carousel-focus` | `-after-1280.png`, `-after-390.png` | keyboard focus ring on the first tile |
| `final-week-carousel-single-page` | `-after-1280.png`, `-after-390.png` | three finalists: both arrows disabled, no dots, "Showing 1 to 3 of 3 finalists" |
| `community-narrow-1200` | `-after-1200.png` | 1200 wide, signed in, Messages window collapsed (its default bar, with the unread dot) |
| `community-narrow-1200-messages-open` | `-after-1200.png` | same, Messages window open over the right rail |

Not reachable, not faked: Community at 1200 with no Messages window at all (signed in, it is always at least the collapsed bar), and the Messages window at 390 (desktop only: `CommunityMessages` renders nothing at 820 and under). The 1200 shots are the viewport, not the full page, so the fixed bar sits where it does on screen. They are not the final-week feed (no contest mocks), so there is no carousel in them.

Create Profile with the picker, `docs/screens/create-profile-club-picker/`, `<state>-1280.png` and `-390.png`: `empty`, `picker-open`, `chosen`, `no-match`, `loading`, `load-failed`, plus `before-empty-1280.png` and `before-empty-390.png` taken from `main` first (the free-text box).

Reading: 8 carousel and Community shots and all 14 Create Profile after shots plus both before shots were opened at full size, one by one. None only on a contact sheet. The first Create Profile set showed the fixed "Skip to main content" link in the middle of the page in two shots (a full-page capture artefact: it is `position: fixed` and slid by the scroll offset); the set was retaken scrolled to the top and re-read. Throwaway Chrome harness: not committed (it lived in the session scratch folder), Chrome and the Vite dev server were stopped afterwards.

## Values and contrast (computed)

No new colour, radius, font size or motion. The only CSS change is a blank avatar fill in `CreateTopicDialog.css` (`--sn-icon-inactive`, decorative, no text on it). Measured in Chrome: label 14px, hint 13px, field row 54px (the shared picker's own), buttons 40px tall.

| Pair | Ratio |
| --- | --- |
| navy on white (labels, names) | 12.58 |
| navy 70% on white (hint, "No club chosen yet") | 5.01 |
| navy 70% on green tint 12% (picker status lines) | 4.79 |
| navy on green tint 12% (picker error line, links) | 11.42 |
| navy on icon-inactive (disabled "Load more") | 9.54 |

The error line is navy text, never red.

## Code only (drawn by no Figma frame)

For the Figma builder (A21-B): Create Profile with the picker in every state: `empty`, `picker-open`, `chosen`, `no-match`, `loading`, `load-failed` (all at `docs/screens/create-profile-club-picker/`); the Create a room dialog's avatar while the profile loads (skeleton circle) and after a failed load (blank circle), no screenshot of either (reached only in tests); the Create Profile "Current: <legacy text>" state (no screenshot); `final-week-carousel-focus`, `community-narrow-1200`, `community-narrow-1200-messages-open`.

## Tests and checks run

One process, single worker, only the files touched: `CreateProfilePage.test.tsx`, `CreateProfilePage.usernameReview.test.tsx`, `BanterPage.test.tsx`, `PreferredClubField.test.tsx`, `CreateTopicDialog.test.tsx` (79 passed) and `banterPremium.test.ts`, `PreferredClubField.styles.test.ts` (159 passed; these read the CSS and check tokens, radii, font sizes, reduced motion and focus rules, and cover the one CSS rule added, so no new CSS test file was written). `tsc --noEmit` and eslint on every touched web file: clean.

Added or changed tests: Create Profile (renders the picker not a text box; picks and sends `preferredClubId` and no `preferredClub`; brand-new account skipping the club; catalogue failed, Try again, empty, Cancel, Continue; saved club kept; Remove sends null; legacy text shown not sent), Bants loading, API specs (DTO refuses `preferredClub`; service never writes it; e2e 400).

## Not checked

- API tests were edited but not run (the founder asked for no API tests); CI runs them. `tsc` of `services/api` was not run either.
- Real phone, Firefox, Safari, screen reader, keyboard-only walk through the new field, forced colours: none. Focus return to "Choose a club" after the picker closes is the shared field's existing behaviour, not re-tested here.
- Real API responses and real catalogue sizes (all mocked; three clubs).
- A real minor account through guardian consent end to end.
- Create Profile at the 1080 to 1279 range and the legacy "Current: text" look.
- Where keyboard focus lands after choosing a club (the shared field puts it back on the opener, now "Change"): not walked through with a keyboard.

## Noted but left out

- `CommunityPage.tsx:219` has the same stand-in: `authorName={profile?.publicName ?? "You"}`. It is outside this task (Bants only); worth the same treatment.
- `docs/screens/web-states-sweep-3/community-narrow-820-after-820.png` is still the only 820 shot; unchanged.
- Figma frames that still draw the free-text Preferred Club on Create Profile (`1498:2303`, `1629:2449`, flagged `6672:29251`, `6672:29235`) were not touched: that is A21-B.
