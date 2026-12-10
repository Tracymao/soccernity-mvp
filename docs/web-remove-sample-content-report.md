# Remove all sample content; side rails use real data (A16-B)

Branch `sprint-6/web-remove-sample-content`. Decision Log #872, register Section 413 (the brief's numbers; `main` ends at 411 and the parallel A16-A branch takes 412). Web and admin front ends only, no backend, no API call, route or safeguarding rule changed. Pull request not merged.

## What changed

| Where | Before | After |
|---|---|---|
| Bants left rail "Trending News" | hard-coded `TRENDS`, "Sample content" | real `search/TrendingNewsPanel` (GET /articles) |
| Bants right rail "Fixtures", "Suggested" | hard-coded `FIXTURES`, `SUGGESTED`, "Sample content" | real `search/FixturesPanel` (GET /sports/fixtures) and `search/SuggestedPeoplePanel` (GET /users/suggested) |
| Community left rail "Trends" | `SAMPLE_TRENDS`, "Sample, not yet personalised" | real `search/TrendsForYou` (public GET /trending is a real, ranked endpoint) |
| Article pages | "Join the discussion" box, disabled form, `SAMPLE_COMMENTS`, "Sample, not real comments" | whole Comments section removed |
| `apps/admin/.../AdminStub.tsx` + `.css` | unused stub parts | deleted (no importer; the two tests that mention it only assert it is absent) |
| `banter/banterData.ts`, `blog/blogData.ts` | dummy data | deleted |

The three panels are reused as they are (props, loading, empty and error states, "Try again"); the only addition is importing `search/SearchTrendingPage.css`, where the `.trends-card` rules live, into the two pages. Same headings as before ("Trending News", "Fixtures", "Suggested", "Trends for you" is the real panel's own title). Empty cards keep the heading and the panel's own quiet line ("No news yet.", "No fixtures today.", "No suggestions right now.", "No trends yet."). Dead CSS removed with them: `.banter-trend/-fixture/-suggest*`, `.banter-card__note`, `.community-aside*`, `.community-trend*`, `.article-comment*`. Stale comments updated in `BanterPage.tsx`, `CommunityPage.tsx` (+ its CSS header), `ArticleDetailPage.tsx`, `BanterPage.test.tsx`; the "lorem-ipsum" wording in the `ProfilePage.tsx` and `PrivacySettingsPage.tsx` comments (describing the Figma frame) was reworded to "placeholder text".

## Sweep table

Searches: the brief's `grep -rniE "sample|lorem|dummy|illustrative|placeholder (data|content)|mock(ed)? (data|posts|rooms)|demo (data|content)|fake"` over `apps/web/src`, `apps/admin/src`, `packages` (non-test) and the hard-coded-array search `const [A-Z_]{4,} = [`.

| File | What | Action |
|---|---|---|
| `pages/BanterPage.tsx`, `banter/banterData.ts` | three sample cards | removed, real panels |
| `pages/CommunityPage.tsx` | `SAMPLE_TRENDS` | removed, real panel |
| `pages/blog/ArticleDetailPage.tsx`, `blogData.ts` | sample comments | removed |
| `admin/components/stub/AdminStub.*` | stub parts | removed |
| `app/router.tsx` (blog comment), `api/banter.ts`, `api/community-groups.ts`, `api/messaging.ts`, `api/notifications.ts`, `api/grassroots.ts` | comments saying "not sample data / no dummy phase" | kept: true statements |
| `api/moderation.ts`, `lib/reportReasons.ts`, `admin/api/moderation.ts` | the report reason `impersonation_or_fake_account` | kept: a real category |
| `pages/GuardianConsentConfirmPage.tsx`, `guardian-consent/CardVerificationPanel.tsx`, `SearchTrendingPage.tsx`, `ContestVotingPage.tsx`, `leaderboard/ContestBoard.tsx` | comments ("never a fake feed", "cannot fake it") | kept: describe safeguards |
| `pages/NotificationCentrePage.tsx`, `search/TrendsForYou.tsx`, `search/TrendingNewsPanel.tsx`, `CommunityGroupPage.tsx`, `settings/LanguagePage.tsx` | comments about the Figma frame's sample rows and illustrative language options | kept: describe the frames, no sample content renders (Language's three non-English options are a founder-chosen list, not sample data) |
| `pages/ProfilePage.tsx`, `PrivacySettingsPage.tsx` | comments about the Figma frame's placeholder text | reworded, kept |
| `admin/pages/activity/AuditLogPage.tsx`, `moderation/ContactEnquiryDetailPage.tsx`, `ModerationQueuePage.tsx`, `tournaments/TournamentDetailPage.tsx`, `media-review/MediaReviewItemPage.tsx` | comments about the frames' sample values | kept: no sample rows render; admin pages show no sample rows today |
| Hard-coded arrays: `GuardianConsent*Page`, `VerifyEmail*Page`, `HomePage` `PILLARS`, `MutedAccountsPage`/`NotificationFiltersPage` `ROWS`, `signup/types.ts` option lists, admin role/status lists, month-name lists | written pages, option lists, labels | kept: intentionally static wording and form options |
| `.test.` files | fixtures | kept |

Found and left alone, for your call: `.community-suggest*` rules in `community/CommunityPage.css` have no user in `apps/web/src` (dead CSS from an earlier pass).

## Seed audit (nothing changed)

`services/api`: `src/scripts/seed-clubs.ts` loads the researched club list (`prisma/seed-data/clubs.csv`, real club names) into `ClubPage`; it is idempotent, never updates or deletes, a real run needs `--yes`, and it has no production guard (it is meant for production too). `delete-test-users.ts` deletes named staging test users; it refuses `NODE_ENV=production`, needs `--expect-database`, dry run by default. `create-first-superadmin.ts` creates the one real first admin. `email-preview-samples.ts` / `render-email-previews.ts` render email samples to files and write nothing to a database. No script inserts demo users, posts, clubs, fixtures or tournaments; no Prisma seed hook exists (`package.json` has only `seed:clubs`).

## Tests and checks

`sampleContent.test.ts` (new) fails if `Sample content`, `Sample, not`, `lorem` or `SAMPLE_` appears in any non-test `.ts/.tsx/.css` under `apps/web/src` or `apps/admin/src`; the allow-list is empty (no entry needed). `BanterPage.test.tsx`, `CommunityPage.test.tsx` (panels stubbed so their unmocked requests add no alerts; new tests that the real panels mount and no sample text shows), `ArticleDetailPage.test.tsx` (asserts no Comments section), `communityPremium.test.ts` and `pagesSweepPublic.test.ts` (dropped the removed classes) updated. 43 web test files (1,027 tests) in the touched areas and the 2 admin tests that mention the stub pass; `tsc --noEmit` for web and admin and eslint on touched files clean. No full suite, build or e2e.

## Screenshots (`docs/screens/web-remove-sample-content/`)

Headless Chrome, mocked API, reduced motion. Before (from `main`): `bants-before`, `community-left-rail-before`, `article-before` at 1280 and 390. After: `bants-{data,empty,error}-after`, `community-left-rail-{data,empty,error}-after`, `article-after` at both widths. I opened 3 at full size (Bants data and empty at 1280, Community data at 1280); the other 21 I did not open one by one.

## Not checked

Real API responses and volumes, Safari, Firefox, a real phone, a screen reader, keyboard-only use, forced colours, the Bants error state beyond the screenshot taken. The "before" Bants and Community shots are the signed-in mocked page, not captured with real data.

## Code only (for the Figma builder, A16-I)

`bants-data-after-*` (all three real cards), `bants-empty-after-*` (heading plus quiet line), `bants-error-after-*`, `community-left-rail-{data,empty,error}-after-*`, `article-after-*` (no Comments section).
