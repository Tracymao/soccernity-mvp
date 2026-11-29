# Talents weekly slate in code (Decision Log #649, B-356)

Branch `feat/talents-weekly-slate`, 2026-11-29. API, admin and web. **Adds a schema migration, `20261204090000_add_talent_slate`. It has not been applied to any database.** Frames: `docs/figma-talents-slate-report.md` (Decision Log #647).

Replaces the "newest 3 clips" feed (#644, #645) with a weekly slate of up to 10 clips that a person publishes.

## Data

| Model | Holds |
|---|---|
| `TalentWeek` | week start (London date: 1, 8, 15 or 22), source, published by and at, ended at |
| `TalentSlateItem` | position, post, headline, slot type, sponsor name, added by and at, pulled by and at |
| `PostFeatureConsent` | per-clip opt-in (who, when, withdrawn) and the guardian's answer for under-16s |

New tables only. Draft, scheduled, live and ended are worked out from the dates, so no job flips a status.

## Rules

- **Who may be featured:** the checks from the old feed, with two changes. Age is 13 or over (was 18), and a per-clip opt-in is required. Under 16 also needs the guardian's approval, a confirmed guardian and guardian notices not withheld. Checked when suggested, added, published and on every public read.
- **Public profile:** an under-18 account counts as public, as everywhere else (`profile-visibility.util.ts`).
- **Contest entries:** left out until their contest has ended.
- **Guardian approval:** there was no per-action guardian approval to reuse. It uses the confirmed guardian on the account and the existing email sender, with a hashed 14-day link. It adds no way to become a guardian. A replaced guardian voids the earlier answer.
- **Withdrawal:** the author can switch it off, and the guardian can withdraw from the same link.
- **Community score:** qualified views (the view-qualification ledger rows), unique likers, commenters, saves and follows gained, divided by the square root of followers plus 10. Self-interaction and accounts under 7 days old are ignored. A burst is flagged.
- **Contest ranking:** weekly placement, then votes. At most 2 per contest (the monthly cycle), one per player, 6 month cooldown.
- **Cooldown and caps** are checked again at publish.
- **Sponsored:** positions 4 to 10, headline and sponsor name required. If clips drop out, a sponsored one still never reaches the first three places.
- **Public response:** position, media URL, duration, headline, username, slot type, sponsor name, source label, and the week's source. No post or user id.
- **Cache:** 60 seconds. Publish, add, edit, move, pull, end, consent withdrawal and guardian answers purge it.

## Roles and log

Editors and superadmins run the slate. Moderators may look, pull a clip and end a week. Every admin write goes to the admin action log (target type `talent_week`).

## Not done, or different from the request

- **Shares are not scored:** nothing in the database records a share.
- **Qualified views are capped:** a viewer past their daily points cap leaves no ledger row, so that view is not counted.
- **Purge is per API instance.** With more than one instance, the others keep a pulled clip for up to 60 seconds. Moderation takedowns made elsewhere also take up to 60 seconds.
- **Ending the current week does not hide it.** It becomes the last ended slate and shows until another is published. To remove a clip, pull it.
- A published week with no qualifying clips shows nothing; it does not fall back to an older week.
- "Ignore accounts under 7 days old" is applied to the people interacting, not to clip authors.
- `PostFeatureConsent` is not in the data export.
- The privacy notice does not yet describe homepage featuring.
- Admin pages were built from the frame structure; they were not compared pixel by pixel.
- Legal review is not required (founder decision 2026-11-29).

## Checked

Targeted only. Typecheck of `services/api`, `apps/web` and `apps/admin` and lint of touched files pass. Unit tests of touched areas pass: Talents (22), admin action log, purge references, registration emails and text snapshots, notifications, route guards and rate-limit coverage, the web Home, notification, post card, composer and router specs, and the admin routes, shell and action log kinds specs. The consent service (guardian link) has no unit test of its own.

## Not verified

No built app and no database were used.

- The migration has not been run, and no query has run against Postgres.
- Admin and web pages have not been seen in a browser, at any width.
- No email was sent; the guardian email and link have not been opened.
- The notification, contest entry checkbox and post menu have not been clicked through.
- Cache purge and rate limit have not been tried against a running server.
- Full test, API (e2e) and build runs were not done.
