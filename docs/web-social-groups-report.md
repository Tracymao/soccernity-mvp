# Community Groups premium pass, and the email leftovers

Decision Log #709, register Section 286, branch `sprint-6/web-social-groups` (the session's own branch was `claude/inspiring-keller-q77kk0`). Part A is `apps/web`; Part B is `services/api` only. They share no files. Look and feel only: no route, API call, validation, wording or field order changed. No new colour.

Files: `apps/web/src/pages/community-groups/CommunityGroupsPage.css` (rewritten), `pages/CommunityGroupsPage.tsx`, `CommunityGroupPage.tsx`, `CreateCommunityGroupPage.tsx` (import line and classes, plus the first-load state below), `apps/web/src/styles/socialControls.css` (created with the agreed content; `main` did not have it), `community-groups/groupsPremium.test.ts` (new). `GroupJoinButton.tsx`, `GroupMemberRow.tsx` and `styles/consentStatusLink.css` are not changed.

## 1. Values set (measured in headless Chrome, 1280 / 390, real computed sizes)

| Element | Before | After |
|---|---|---|
| Create button | 8 radius, padding-sized | 48 tall, radius 8, Inter 600 16/24 |
| Filter panel | radius 14 | radius 16 |
| Search | 52 tall, no border, `outline:none` | 48 tall, radius 8, navy-60% border, hover 80%, 2px navy ring plus green halo on focus |
| Filter fields | radius 10, grey border | 48 tall, radius 8, navy-60% border, same hover and ring |
| Filter chips | radius 20, 12px | 32 tall, radius full, 13/20 |
| Reset filters | grey 13px text button | shared link style (navy 600, 2px green underline, 3px and a tint on hover), 44px hit area from `::after` (measured 44) |
| Card | radius 12 | radius 12, hover border to the 80% mix plus elevation 1 (150ms), focus ring on the whole link, press 1px down |
| Card monogram | 52, radius 10 | 52, radius 8 |
| Card badges | radius 20, 12px | radius full, 24 tall, 12/16 (text cue kept) |
| Member count | 13px | 13/20, secondary |
| Load more (Browse, members) | 50 tall, radius 6, full width | 48 tall, radius 8, navy-60% border; 240px minimum and centred above 560px, full width at 560px and under |
| Empty states | radius 12, actions padded | radius 16, icon 56, actions 48 tall radius 8 |
| Group monogram | 88, radius 16 | 88, radius 16 (token) |
| Badges, Joined pill | radius 20 | radius full (badge 32 tall, pill 28 tall) |
| Back link | text link | shared link style, 44px hit area (measured 44), focus ring |
| Join / Leave | 48, radius 8, grey border on Leave | 48, radius 8, navy-60% border on Leave |
| Roster row / avatar | about 60 / 40 | 56 / 40 |
| Follow | radius 6, about 30 tall | 40 tall, radius 8, 88 wide minimum, 44px hit area (measured 44) |
| Create form card | radius 12 | radius 16 |
| Create fields | transparent border, 15px | 48 tall, radius 8, navy-60% border, hover, ring |
| Segmented control | radius 8, 13px padding | 48 tall (measured 48 at 1280 and 390), radius 8, navy-60% border, 2px green inset line on the chosen option, focus ring per option, still `role="radio"` buttons |
| Callout | radius 10 | radius 12, wording unchanged |
| Create actions | padded | 48 tall; stacked 52 tall under 560px |
| Form and join errors | 13px | 14/22 with a 3px navy bar |

Type: titles Montserrat 600 (`--sn-font-display`): page title, group name, form title, "Members", empty-state title. Everything else Inter via `--sn-font-ui`. Every size is a `--sn-text-*` variable except the form title's 26px under 560px. The scale has no mobile sizes, so that override stays as it was; the group name's 24px under 560px is now the scale's `title` size. Page titles went from 34 to 32 (`headline`), the group name from 28 to 32. Eleven-pixel filter labels are now 12 (measured minimum font on every page is 12; it was 11 on Browse).

Motion: 150ms transitions on colour, background, border-colour, opacity, transform and the lift's box-shadow. The first 8 cards (and the first 8 roster rows) fade and rise 8px over 240ms, 40ms apart, on the first load only. `prefers-reduced-motion: reduce` turns the transitions, the hover and press transforms and the entrance animation off, on top of the shared sheet's zero durations. The load order is `import "../styles/socialControls.css"` then the page sheet, in all three page components; nothing `@import`s the shared sheet.

## 2. States restyled (screenshots in `docs/screens/web-social-groups/`)

Named `<state>-before-<w>.png` and `<state>-after-<w>.png` at 1280, 820 and 390 (72 before, 72 after).

- Browse: `browse-loading`, `browse-list`, `browse-filtered` (one dimension), `browse-no-match` (two dimensions), `browse-none-for-filter`, `browse-empty` (plain "No groups yet."), `browse-name-no-match`, `browse-loadmore-idle`, `browse-loadmore-loading`, `browse-loadmore-error`, `browse-load-error`.
- Group page: `group-not-joined`, `group-joined`, `group-joining`, `group-members-loading`, `group-members-loadmore`, `group-members-loadmore-loading`, `group-members-error`, `group-load-error`.
- Create: `create-empty`, `create-filled`, `create-saving`, `create-error`, `create-callout`.
- Also: `interaction-*-after-1280.png` (card hover and focus, search focus, create hover, follow focus, segmented focus) and `layout-{list,group,create}-after-{1024,768,320}.png`.

Layout sweep (computed, 9 widths x 3 pages: 1280, 1024, 820, 768, 600, 561, 560, 390, 320): no horizontal overflow, no text under 12px, no page errors; the only element under 40px is the back link (20px tall, 44px hit area). Two things found at 320 and fixed: a roster row wrapped its Follow button under the name, and the segmented labels touched their borders. Under 560px the filter row stacks; above it the three fields wrap to two plus one when the column is narrower than about 630px (no new breakpoint).

## 3. Contrast (computed from the real light token values, same method as `authContrast.test.ts`; also asserted in `groupsPremium.test.ts`)

| Pair | Ratio | Needs |
|---|---|---|
| Secondary text (member count, hints, placeholders) on white | 5.01 | 4.5 |
| Secondary text on the green tint (search, create fields) | 4.79 | 4.5 |
| Navy text on white / on the tint | 12.58 / 11.42 | 4.5 |
| Navy text on the green button | 5.28 | 4.5 |
| White on the chosen segmented option (navy) | 12.58 | 4.5 |
| Control border (navy 60%) on white / on the tint | 3.76 / 3.41 | 3 |
| Hover border (navy 80%) on white | 6.80 | 3 |
| Green 2px indicator on navy | 5.28 | 3 |
| Card and row border (`--sn-icon-inactive`) on white | 1.32 | decoration, none |
| Disabled green button, label on fill at 60% opacity | 2.27 | inactive controls are exempt |

## 4. Colour is never the only signal

"Joined" keeps its check and word (`✓ Joined`) next to a changed button ("Leave group"). The chosen group type is navy fill, a 2px line and `aria-checked`. Badges and chips carry their text (`City · Lagos`). Errors have a navy bar as well as text. Loading buttons keep their words ("Joining…", "Loading…", "Creating…").

## 5. Judgement calls (veto-able)

1. **Join states.** The brief's "Join, Joining, Joined" maps to the shipped wording: "Join group", "Joining…", and after joining the pill "✓ Joined" with the button now "Leave group". No wording changed.
2. **Load more is 48 tall** (the brief's item 4 and 5), not the 40 of the generic inline-button rule, and no longer full width above 560px.
3. **No retry buttons added.** The brief says error states keep a 48 retry. Browse load error, Group load error and members load error have no retry in the shipped code, so there is nothing to size; adding one needs new wording. "Load more" stays visible after a load-more error and is the retry there.
4. **Entrance animation needed a little more than class names.** Browse and the Group page each hold a three-state value (`idle`, `play`, `done`) plus a module-level flag. The class that animates is added only for the first load in a session; Load more, a filter change, Reset, typing in the name search and a return visit set `done` or start as `done`. This is the only logic added; it changes no data, route or request.
5. **The two plain empty messages** ("No groups yet.", "No groups match that name.") are now panels with the 56px icon. The icon is drawn by CSS (`::before`, hidden from screen readers) so the text node and its `role="status"` are untouched.
6. **Link style changes.** The reset link, the back link and the links inside status messages use the shared link style, so the back link is now underlined at rest and the reset link is navy where it was grey.
7. **`box-shadow` is in the transition list** (the brief names transform, opacity, colour and border-colour). It is what makes the elevation lift fade; `authForm.css` does the same.
8. **Search markup unchanged, CSS restructured:** the input is now the bordered field and the icon is positioned inside it, so the ring sits on the input. Nothing is `outline: none` any more (the test forbids it).
9. **Static chips and badges** have no 44px hit area, since they are not controls.
10. **The shared `groups-join__error` class** also styles the follow error in a roster row, so that one has the bar and 14px too.
11. **Card hover border** uses the 80% navy mix (`--social-border-hover`), which is the "hover mix" of the shared sheet; it is noticeably darker than the 15% rest border.
12. **Group type segmented control** has no check glyph on the chosen option (it would not fit "Career track" on two lines in 48px at 390).

## 6. "Code only" list (shipped, not in the Figma frames `Community Groups -- 1..6`, for the Figma builder)

`browse-loading`, `browse-empty`, `browse-name-no-match`, `browse-loadmore-loading`, `browse-loadmore-error`, `browse-load-error`, `group-joining`, `group-members-loading`, `group-members-loadmore`, `group-members-loadmore-loading`, `group-members-error`, `group-load-error`, `create-saving`, `create-error`, the "Reset filters" link and the filter chips row (`browse-filtered`, `browse-no-match`), the first-load entrance of cards and roster rows, the guardian-consent and refusal notices under Join and Create (not screenshotted: they need the API to refuse a write), and every `interaction-*` capture.

## 7. Tests and checks (light only)

- `apps/web`: `tsc --noEmit` clean; `eslint` on the touched files clean; vitest on `community-groups/` (new `groupsPremium.test.ts`, 37 tests) and the three existing page tests: 4 files, 62 tests, all pass. No full suite, build, e2e or API test.
- Harness: throwaway Playwright script against a local Vite server, every API call mocked with `page.route`, reduced motion on for screenshots. Chrome closed and the server stopped afterwards. Not committed.

## 8. Screenshots read

I opened four after screenshots at full size (`browse-list-after-1280`, `browse-no-match-after-1280`, `group-joined-after-1280`, `create-error-after-1280`) and three before screenshots at full size. The other states I read on contact sheets, not at full size: all 24 states at 390 (three sheets), all 24 at 820 (eight sheets, three states each), the 24 at 1280 as thumbnails (about 400px wide each, so only layout and obvious breakage were checked), the 1024, 768 and 320 layout shots, and the six interaction captures. Small details (a 1px border, the 2px indicator) were verified from computed values, not by eye.

## 9. Not checked

Real phone, Firefox, Safari, screen reader, keyboard-only walk (focus rings were captured for a card, the search field, Follow and the segmented option only), forced colours, real API responses (all mocked), real data volumes (24 mocked groups, 18 members), the guardian-consent and write-refusal notices, and any change in the app's `AppShell` header or footer, which are not part of this round.

## 10. Noted but left out

- The Group page's "Group not found", "No members to show yet." and log-in statuses remain plain text (not in the empty-state list).
- The first load error has no retry (see call 3).
- Search placeholder is cut off at 320px ("Search groups by n"); shortening it would change copy.
- The `consent-status-link` inside an error has its own sheet; only its focus ring is added here, under `.groups-join__error` and `.groups-form__error`.
- Decision Log #709 and register Section 286 were free on `main` when this was written (last was #702 / 279); other pairs may renumber after merging. The Build Plan docx has no #709 row.

# Email leftovers

Source: `docs/emails-premium-report.md`, "Noted but left out". `services/api` only. No visible wording, subject, link, recipient or plain-text change.

## What changed

1. **Link box on four emails.** `guardian-consent-declined`, `-withdrawn` and `-expired` now render the reinstate link through `renderEmailFallback('They can ask for a link here:', url)`; `guardian-reinstatement-confirmed` renders `renderEmailFallback('You can withdraw your consent at any time here:', url)`. Each sentence is the template's own, unchanged. The first sentence of the first three ("Your guardian can reinstate the account within N days of it being closed.") is its own paragraph, followed by the box, then "They will need the email address of your account." The "not reinstatable" and "no withdrawal link" branches still render no box and no lead-in; a spec asserts it for all four (link present: lead-in, tint box and break points; link empty: none of them).
2. **Logo `alt=""`.** `width="28" height="29"` and the style (which already carries `border:0`) are untouched; the template has no separate `border="0"` attribute, so none was added. `email-layout.spec.ts` now asserts `alt=""`.
3. **Link wrapping.** `renderEmailFallback` no longer uses `word-break:break-all`. The displayed URL is split after each `/`, `?`, `&`, `=`, `-` and `_`, each piece escaped with `escapeHtml`, joined with `<wbr>`, in a span with `overflow-wrap:anywhere; word-break:break-word`. The URL in this box is displayed text, not an `href`, so there was no `href` to keep unbroken; no template passes it anywhere else.
4. **Tests.** `email-html-escaping.spec.ts`: a URL with `&`, `<`, `"` and `'` renders no raw character in any piece (only `<wbr>` is markup); breaks happen only after the six characters; the visible text with tags stripped equals the plain URL, for a short link, a hyphenated one and a link over 330 characters; the span rule is present and `break-all` is gone; the four link-box cases above. The existing `<` count check ignores `<wbr>`, the visible-text helper treats `<wbr>` as nothing, and the call-site check now expects 17 calls and three allowed argument names (`data.link`, `data.reinstateLink`, `data.withdrawalPageLink`). `email-layout.spec.ts` asserts the new span output exactly.

## Visible text, 43 files

`node docs/screens/emails-premium/compare-visible-text.mjs <before> <after>` (before = the committed previews of the emails round, after = `npm run email:preview` output): **43 files, 0 different, all identical**. Plain-text snapshots: 43 passed, snapshot file unchanged.

## Checks

`tsc --noEmit` clean (Prisma client generated locally for the typecheck; not committed). `eslint` on the email, password-reset and preview-script paths clean. `jest` on `src/modules/auth/registration/email`, `src/modules/auth/password-reset` and `src/modules/account`, the same set the emails round ran: 22 suites, 906 tests, 43 snapshots, all pass.

## Screenshots (`docs/screens/emails-premium/`, Chromium, logo served from a local copy because the sandbox cannot reach `app.soccernity.com`)

Re-rendered with `npm run email:preview`; all 43 `.html` files changed (the logo `alt`). Re-taken at 680 and 390: the four changed emails. At 390: `password-reset-completed`, `login-lockout-notice`, `verify-email`. Stress cases at 390 in `stress/`: a 366-character verify-email link (`stress-link-330-verify-email`), a long hyphenated path (`stress-link-hyphenated-login-lockout-notice`) and a 330-character token with no break characters (`stress-link-no-delimiters-verify-email`).

I opened these on two contact sheets (the four changed emails; the three long-link cases plus the three named emails) and looked at the line ends: links break after `/`, `?`, `=` and `-` ("guardian-" / "consent/reinstate", "token=" on its own line); the long token breaks anywhere and its last line is 5 characters (`2c3D4`) and 18 characters in the other case; no line ends with a single character on its own in these renders. That is one browser (Chromium); where a link ends depends on the width and font each client uses.

## Not checked (same list as the emails round; no real client was tested)

Gmail (web, iOS, Android), Outlook (desktop, web, iOS), Apple Mail and Yahoo were not tested, and some clients ignore `<wbr>` and `overflow-wrap:anywhere`, in which case a very long link wraps by the client's own rule or overflows. Dark-mode inversion not tested. Outlook desktop shows square corners. System font stack not seen in Segoe UI, Roboto or San Francisco. No screen reader check (the empty `alt` is expected to make the name read once; not confirmed). No Postmark send, no spam-score or link-tracking check. Full suites, e2e and the web and admin apps were not run for this part.
