# A12-C2: residual sweep of the profile, Contest, video, sign-up, guardian-consent, Home and Leaderboard sheets

Branch `sprint-6/web-pages-sweep-account` (pushed as `claude/festive-galileo-b8qi1z`, the branch this session may push to). Decision Log **#837**, register **Section 375**, row **B-434**. The brief said #827 and Section 364; both were taken on `main`, and #832, Section 369 and B-431 were taken while this was open (latest on `main`: #836, Section 374, B-433), so this uses #837, Section 375 and B-434. The pull request is not merged. CSS only: no copy, route, API call, validation, order of anything, or safeguarding behaviour changed.

Area test: `apps/web/src/pages/pagesSweepAccount.test.ts` (272 checks). Screenshots: `docs/screens/web-pages-sweep-account/`.

## 1. What I checked against the audit table first

The line counts of all 18 sheets matched `main`. The counts in the table did not all hold. Verified on `main` before any edit:

| Table said | What `main` had |
| --- | --- |
| Hex: Home 10, Leaderboard 4, Signup 3, Username card 2 | Home 10 and Leaderboard 4 were real `#fff` literals. The Signup 3 and Username 2 were comment references such as "#172" and "#467", not colours. Nothing to change there. |
| `:hover` outside media: Contest, Create profile, Other profile, Video, Home (six rules) | Also `ProfilePage.css` (`.profile-stat:hover`, grouped with its focus rule) and `LeaderboardPage.css` (`.lb-player__name--link:hover`), both marked "ok". Home six rules; Video, Contest, Create profile and Other profile one each. |
| Green text in 5 places | Those 5 held, plus two the table missed: `.create-profile__required` (alert-red text, the required asterisk) and `.consent-icon-circle--approved` (green tick glyph). Both are now navy. |
| Under 12px: CoverCrop 1 | Held (11px, `CoverCropDialog.css` line 220), now caption 12px. |
| Disabled | `.other-profile__icon-button:disabled` used opacity and was in no table row; the area test caught it. |
| `.profile-load-more` | Already navy with the 2px green underline (Decision Log #776); left as is. |

## 2. What changed, per file, and what I left on purpose

Common to all: quoted `"Inter"` and `"Montserrat"` removed from every font declaration. Titles and big numbers use `var(--sn-font-display)` at weight 600; everything else `var(--sn-font-ui)`. Sizes snap to the type scale. Raw px radii become tokens; 99px and 999px become `--sn-radius-full`. Where a font had its own line-height ratio I kept the ratio, written ` / 1.6`, so line boxes did not move.

**Type snaps that were not an exact match (listed, as asked):** 15px became `--sn-text-nav-size` (an existing 15/20 token, an exact value; the brief's scale list does not name it, so this is a decision). 17px became body-lg 16 (Signup right-panel copy line 139; Rules modal mobile title line 107). 22px dialog titles became title-sm 20 (Edit profile modal line 36, Other profile dialog line 122, Rules modal close glyph line 51); 22 is exactly between 20 and 24 and 20 cannot overflow. The 34px Contest hero title became headline 32 (line 33). 11px became caption 12. **Radius 10px became 12 (`--sn-radius-lg`, 2px larger, as the brief says to use the step above):** ContestPage lines 99 and 162, ContestRulesModal 72, CoverCropDialog 53 and 241.

| File | Changed | Left on purpose |
| --- | --- | --- |
| `ProfilePage.css` | Fonts, radii, `color: white` to on-navy. `.profile-stat:hover` moved into the hover query (the `:focus-visible` underline stays outside it). Ring added for `.profile-edit-button` and `.profile-tab`. | 40px avatar initial stays raw (display number above 32). `var(--social-fast, 150ms)` kept. |
| `OtherProfilePage.css` | Fonts, radii; the hover into the media query; menu shadow to `--sn-elevation-2` (the old one had an extra 2px ambient layer, so the menu shadow is slightly lighter) and the dialog shadow to `--sn-elevation-3` (identical layers); disabled icon button grey; rings for icon button and menu items. | |
| `EditProfileModal.css` | Fonts, radii. Success line: navy text on the green 12% tint with a 3px green bar and 8px radius. Manage account link: navy with the 2px green underline, offset 3px. Scrim `rgba(13,15,33,.5)` to `--sn-overlay-scrim` and shadow to `--sn-elevation-3` (the other profile dialogs already use both; the scrim is lighter than before). Disabled inputs and save button grey. Rings for close, save, Manage buttons, link and the three field types. 44px hit area from `::before` on close and Manage buttons. | |
| `CoverCropDialog.css` | The whole sheet used Montserrat for body text; now Inter, title Montserrat 600. Shadow to `--sn-elevation-3`. Disabled buttons and zoom steps grey (the zoom step had opacity .4). Rings, 44px hit area on `.cover-crop__button`. Primary text on navy now `--sn-text-on-navy`. | |
| `ProfileImageControl.css` | Fonts, radii, disabled grey, ring, 44px hit area from `::after` (not `::before`: `CreateProfilePage.css` already draws its icon in `::before` on the same button). Reduced-motion rule added: the bar stops and shows at full width. | The 6px progress bar keeps its 3px radius (a line end). The `profile-image-progress` 1.2s animation keeps its duration (an indeterminate loader, no token for 1.2s). |
| `UsernameReviewCard.css` | Fonts, radii, ring now `--sn-brand-navy` (was `--signup-brand-navy`, same value), disabled grey. | The `--signup-*` colour variables stay: they are this flow's own tokens. |
| `CreateProfilePage.css` | Hover into the media query. Required mark red to navy. Remove-link radius 4px to `--sn-radius-sm`. Raw 16px and 32/40 fonts to tokens. | The ring for the picture buttons is the shared rule in `styles/authForm.css`. |
| `rephrase.css` | Font only. | |
| `ContestPage.css` | Footnote links navy with the 2px green underline. Winner-name hover into media. White `#fff` to on-navy. Rings for CTA, both footnote links and winner link. 44px hit area from `::after` on the CTA (42px tall) and the footnote links. | |
| `ContestVotingPage.css` | Fonts. Ring and 44px hit area on the back link. | |
| `ContestRulesModal.css` | Shadow (navy 14%, 0 4 16) to `--sn-elevation-2`, same value in light mode. 44px area and ring on the 32px close button. | |
| `ForfeitPopups.css` | Shadow to `--sn-elevation-3`; ring on OK; on-navy text. | |
| `VoteToggle.css` | Disabled grey (was opacity .6), ring, 44px area from `::after`, on-navy text. | |
| `VideoPlayer.css` | The track no longer transitions height: it is 5px high, drawn at `scaleY(.6)` (3px) with the origin at the bottom, and `scaleY(1)` on hover or focus. Both durations from `--sn-duration-fast`. Hover into media, focus rule kept outside it. `#fff` to on-navy. | **Timing:** `--sn-duration-fast` is 120ms, so the play-glyph fade moved from 150ms to 120ms (the brief named the token); the track stayed 120ms. The tap flash keeps its 0.6s (no token). The three `rgba(40, 46, 101, .65)` washes and the `rgba(255,255,255,.35)` track have no token and stay raw. The 3px green focus ring stays (a navy ring would vanish on video). |
| `SignupSplitScreen.css` | Fonts; disabled grey; ring for `.signup-split__back`. | `.signup-split__right-copy h2` stays 30px (measured line by line in Decision Log #699). The `color-mix` fallbacks inside `var(--signup-green-tint, ...)` stay. `.signup-button` takes its ring from `styles/authForm.css` (shared rule, asserted in the test). |
| `GuardianConsent.css` | Fonts, radii, approved tick navy, rings for `.consent-button` and the checkbox label. | 36 and 44px glyph sizes stay raw (above 32). `var(--auth-radius)` stays (an alias of `--sn-radius-md`). |
| `HomePage.css` | Fonts (Montserrat 700/800 weights kept, the face now `--sn-font-display`), `#fff` to on-navy, six hover rules into media; the 1px fixture lift only when hovering and reduced motion is off; 150ms to `var(--social-fast, 150ms)`; rings for section links, empty-state link, featured title link and story; the `.home-btn` ring is white (both variants sit on navy). 44px area on `.home-btn`. | Sizes 17px (×3), 26px and the `clamp()` headline sizes stay: moving them would move the page. Weights 700 and 800 stay. The skeleton pulse and the 150ms loader delay stay. |
| `LeaderboardPage.css` | Fonts, `#fff` to on-navy, contest footer link navy with the underline, hover into media, 200ms sheet animation to `--sn-duration-base` (same value), 150ms transitions to `var(--social-fast, 150ms)`, rings on 11 interactive classes (the sheet had none). | The 34px and 22px sizes, the Inter titles (`.lb-title`, `.lb-empty-card__title`) stay Inter so nothing changes face. |

## 3. Home and Leaderboard: did they move?

Page heights are identical at 1280, 820 and 390 (Home 2401, 2575, 3428; Leaderboard 1242, 1241, 1751). Measured with a 2% colour fuzz: Home differs in 748, 854 and 157 pixels; Leaderboard in 692, 372 and 372. Every differing pixel is a glyph that Inter does not carry and the browser takes from the fallback font:

- Home: the `→` in "View all fixtures →" (a 125×13px region at 1280).
- Leaderboard: the `▲` and `▼` rank-change arrows (a 21px-wide column down the rows) render larger.

The cause is that `--sn-font-ui` lists `-apple-system, "Segoe UI", Roboto` before the generic family, where the old declarations went straight to `sans-serif`. This is a real, small visual change on this machine; on other platforms the fallback font differs again. Not fixed, because every fix puts a quoted or generic family back. **Decision for you:** accept, or size those two glyph spans explicitly.

## 4. Values and states

Tokens used: `--sn-font-display`, `--sn-font-ui`, `--sn-text-{caption,body-sm,body,nav,body-lg,lead,title-sm,title,headline}-size`, `--sn-radius-{sm,md,lg,xl,full}`, `--sn-elevation-{2,3}`, `--sn-overlay-scrim`, `--sn-text-on-navy`, `--sn-icon-inactive`, `--sn-green-tint-12`, `--sn-duration-{fast,base}`, `var(--social-fast, 150ms)`.

Disabled: navy text on `--sn-icon-inactive`, no opacity, in ProfileImageControl, CoverCrop, EditProfile, UsernameReview, VoteToggle, Signup and the Other profile icon button.

Keyboard ring: the `interactive` lists in the test name 46 classes across the 18 sheets (the video's three and a few in Home and the profile sheets already had one; the rest are new). Sheets that rely on a shared rule: `.signup-button` and the Create profile picture buttons (`styles/authForm.css`).

**Screenshots taken** (each at 1280, 820, 390, before and after): own profile (Posts with Load more, empty, load error, Media tab, Saved tab), Edit profile, other person (public, private, blocked, report menu opened), Contest (live, empty, rules modal, voting), Create profile, sign-up (first step), guardian-consent (waiting state), Home, Leaderboard; plus the video track at rest (1280 and 390) and hover (1280). The measured track height is 3px at rest and 5px on hover both before and after (the `main` CSS was put back for one run), bottom edge fixed; the before and after crops differ in 0 pixels.

**Not captured, only reasoned from the CSS:** cover-crop dialog (default, dragging, saving, error), profile picture control states (uploading, error), the forfeit popups, the vote toggle on and off, the sign-up error state, the Edit profile saving and success states, own-profile redirect, any `:hover`, any keyboard focus, any disabled control, the video player's playing, paused, muted and ended states, the mobile video player. Their styles are covered by the area test, not by a screenshot.

Per-state pixel differences (fuzz 2%, same height unless noted) are in the table at the end.

## 5. Contrast of the links that went from green to navy

Computed from the tokens (WCAG relative luminance):

| Link | Before | After |
| --- | --- | --- |
| Contest footnote links, Leaderboard contest link, Manage account link, on the white page or surface | green `#7BB929` on white 2.38:1 | navy `#282E65` on white 12.58:1 |
| Edit profile success line on the green 12% tint (`#EFF7E5`) | green on tint, below 3:1 | navy on tint 11.45:1 |
| Guardian-consent approved tick on the green 28% tint circle (`#DAEBC3`) | green 1.89:1 | navy 9.98:1 |

The 2px green underline is 2.38:1 against white. It is not relied on for contrast: the cue that the text is a link is that it is underlined, and the text is navy.

## 6. "Code only" list for Figma

Things the code ships that the Figma frames for these pages may never have drawn:

1. Success line in Edit profile: navy text on the tint with a 3px green bar (no state screenshot; the code is in `EditProfileModal.css` `.edit-profile-success`).
2. Contest footnote links with the green underline (`contest-live-after-*`, `contest-empty-after-*`).
3. Required mark in Create profile is navy, not red (`create-profile-after-*`).
4. Approved tick in the guardian-consent approved state is navy on the green circle (not captured; only the waiting state was).
5. Disabled controls as grey fills (not captured).
6. Keyboard rings on all interactive classes: 2px navy, 2px offset; white on the Home navy buttons; 3px green inside the video (not captured).
7. Video track 3px to 5px on hover (`video-rest-after-1280`, `video-hover-after-1280`).
8. Profile picture progress bar under reduced motion: full width, no movement (not captured).
9. Edit profile scrim is now the lighter `--sn-overlay-scrim` (`profile-edit-after-*`).

## 7. Not checked

A real phone, Safari, Firefox, a screen reader, forced colours (not even emulated), a real upload, real API responses and real data volumes (every call was mocked), keyboard-only use by a person, touch hover behaviour. On touch devices the video bar no longer thickens when tapped, because hover now applies only on devices that hover (focus still thickens it); that is a behaviour difference I inferred and did not test. No `GuardianConsentPage` or sign-up page unit tests were run (the changes there are CSS only).

## 8. Noted but left out

- Home and Leaderboard keep raw sizes (17, 22, 26, 34px, `clamp()`), weights 700/800 and, for the Leaderboard, Inter titles, so they do not move. They are "listed exceptions" in the test.
- The 3px radius on the progress bar, the video washes, the `color-mix` fallbacks and the 30px Signup title are listed in the test as documented exceptions.
- `--social-fast` is defined only inside the social sheets; elsewhere the `150ms` fallback applies, so the value is the same everywhere.
- Edit profile inputs carried no `outline: none`; I added the navy ring anyway for consistency.
- The Build Plan docx has no #837 row (the register is the record).
- The area test's "no raw size under 32px" rule has the Signup 30px and Home/Leaderboard exceptions, so a new raw size there fails until it is added on purpose.

## 9. Checks run

`pagesSweepAccount.test.ts` 272 of 272. Existing tests, each file on its own with one worker: `authForm`, `settingsFollowupsPremium`, `w9CompareStyles`, `CoverCropDialog`, `EditProfileModal`, `ProfileImageControl`, `UsernameReviewCard`, `PrivateProfileNote`, `ProfilePostsTab`, `SavedPostsTab`, `ContestFlow`, `ForfeitPopups`, `VideoPlayer`, `ContestPage`, `ContestVotingPage`, `CreateProfilePage`, `CreateProfilePage.usernameReview`, `HomePage`, `LeaderboardPage`, `OtherProfilePage`, `ProfilePage`: all passed. `tsc --noEmit` on `apps/web` clean; `eslint` on `apps/web/src` exit 0. No full suite, no build, no e2e. Chrome and the dev server were killed afterwards.

## 10. Screenshots: how many I opened

I opened and read at 1:1 (crops) 9 before/after pairs: Contest live (1280), Edit profile (1280), Contest rules, Create profile, guardian-consent and sign-up (390), video hover (1280), the Home arrow and the Leaderboard arrows (3× crops). I also saw about 20 more BEFORE images only on contact sheets (the 19 states at 390 and 4 re-shot states). Of the 120 PNGs in the folder, about 80 I did not open at all, including every 820 image and every AFTER image other than those above; for them I have only the pixel and height differences below.

## 11. Pixel differences, before to after (2% fuzz)

| State | 1280 | 820 | 390 |
| --- | --- | --- | --- |
| contest-empty | 32020 | 32020 | 31921 |
| contest-live | 37343 | 37343 | 37252 |
| contest-rules | 25418 | 29335 | 14240 |
| contest-voting | 41349 | 41565 | 29911 |
| create-profile | 65 | 65 | 65 |
| guardian-consent | 52 | 52 | 52 |
| home | 748 | 854 | 157 |
| leaderboard | 692 | 372 | 372 |
| other-profile | 876 | 2406 | 2406 |
| other-profile-blocked | 8417 | 8132 | 7268 |
| other-profile-menu | 2046 | 5946 | 5946 |
| other-profile-private | 4853 | 5814 | 5382 |
| profile-edit | height 1254 to 1253 | 1340 to 1339 | 1465 to 1464 |
| profile-empty | 13521 | 12369 | height 974 to 973 |
| profile-error | 14123 | height 937 to 936 | height 1018 to 1017 |
| profile-media | height 1254 to 1253 | 1340 to 1339 | 1465 to 1464 |
| profile-posts | height 1306 to 1305 | 1392 to 1391 | 1521 to 1520 |
| profile-saved | height 1254 to 1253 | 1340 to 1339 | 1465 to 1464 |
| signup | 14064 | 0 | 0 |

The Contest and profile differences are the titles moving to Montserrat 600 and the link and title size changes (the Contest hero title and the one-pixel shorter profile pages are the 34 to 32px and the face change). The signup 1280 difference is the right-panel copy at 16px instead of 17px.
