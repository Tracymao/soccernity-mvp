# Web shell components

Components that live in the app shell (`apps/web/src/layout/AppShell.tsx`) rather than in a page. A page never copies them; a new page gets them for free.

## Back to top (CH-H43, Decision Log #714, register B-386 and Section 291)

Code: `apps/web/src/components/BackToTop/` (`BackToTop.tsx`, `BackToTop.css`, `backToTopRoutes.ts`, `scrollTarget.tsx`). Mounted once in `AppShell`, after the page area (`<main id="main">`).

**Rule.** A round 44px "Back to top" button (upward chevron, bottom left below 821px, bottom right from 821px) appears when the person has scrolled down more than 1.5 viewport heights, and fades out (150ms) back at the top. That is also the length rule: a page can only be scrolled that far if it is at least 2.5 viewports tall, so a short page can never show the arrow and a long page always can.

**Click.** Scrolls the window to the top (smooth, instant under `prefers-reduced-motion`), then moves keyboard focus to the page's `h1` (else `<main id="main">`, else the first focusable element in the site header) so keyboard users keep their place. The URL does not change.

**Stacking and placement.** `z-index: 30`: above page content, below the account menu (40), the nav drawer (50) and every dialog (100 and up). Below 821px it is `left: 16px` (CH-H45: a video's mute button is at the bottom right of the video, and a bottom-right arrow covered it); from 821px it is `right: 24px`. `bottom` is `16px` (24px from 821px) plus `env(safe-area-inset-bottom)` plus `--sn-shell-bottom-offset`. That variable is the hook for anything fixed along the bottom edge; nothing sets it today because the web app has no mobile bottom nav, no cookie banner and no sticky footer action. The first one that is added sets `--sn-shell-bottom-offset` on `.sn-app-shell` to its height.

**Where it shows (by the length rule).** Home; Sports Hub; Match Centre tabs; Blog list and Article; Community feed, Groups list and group pages; Clubs list and Club fan pages; Leaderboard; Contest and Contest voting; Grassroots browse and team pages; Notification Centre; Profile and Other profile (Posts, Media, Saved, followers, following); Search; Talents; Terms, Privacy and other long legal pages; Contact and Help pages and Settings hubs only if they are long enough.

**Where it never shows (route opt-out, `BACK_TO_TOP_OPT_OUT_ROUTES` in `backToTopRoutes.ts`).**

| Pages | Why |
|---|---|
| `/messages/*`, `/banter/:roomId` | Chat threads scroll to the newest message; an arrow to the top fights that. Chat keeps its own "jump to latest". |
| `/guardian-consent`, `/guardian-consent/*`, `/two-factor-recovery/*`, `/verify-email` | Short, deliberate safeguarding flows; nothing should compete with the main action. |
| `/login`, `/signup`, `/signup/clubs`, `/forgot-password`, `/reset-password`, `/verify-email/prompt`, `/create-profile`, `/continue`, `/account/inactive`, `/email-change/confirm` | Short single-purpose forms. These sit under `AuthChrome`, which never mounts `AppShell`, so they cannot show it today; listed so a move under `AppShell` stays opted out. |
| `/report` | Short form. |
| `/scouting`, `/academy`, and the Not Found splat | Nothing to scroll. Not Found is recognised by the router's `*` param, not a pattern. |
| Settings leaf pages (19 patterns; the six hubs follow the length rule) | Short. |

Any open modal, drawer or full-screen video covers the arrow by stacking order and traps focus itself. The admin app (`apps/admin`) has its own shell and is out of scope.

`backToTopRoutes.test.ts` fails if an opt-out pattern stops matching a route in `apps/web/src/app/router.tsx`.

**Pages that scroll an inner element.** None scrolls the page area itself. The inner scrollers that exist are all bounded lists inside a page, a sheet or a dialog (the Grassroots picker list at 220px, the onboarding club picker at 480px, the Leaderboard club sheet and search results, the message and chat lists, modal bodies); none is a full-page feed, so the window scroll is the right target everywhere. A page that does scroll an inner element calls `useBackToTopScrollTarget(ref)` and the arrow watches and scrolls that element instead.

**Figma follow-up (not done here).** One component, "Back to top" (44px circle, navy fill, white chevron, elevation 2; hover state green fill with navy chevron; focus ring 2px green, 2px offset), plus its placement over one long page frame: mobile (16px from the right and bottom edges) and desktop (24px), drawn on a Blog Article frame scrolled past 1.5 viewports.

**Update 2026-12-05:** the follow-up above was done in CH-F11 (Decision Log #721, `docs/figma-f11-h41-h44-report.md`): component set "Back to top" (Default, Hover, Focus) and the placement over copies of the logged-in Blog Article desktop and mobile frames.

**Update 2026-12-06 (CH-H45, Decision Log #742):** below 821px the arrow moved from the bottom-right to the bottom-left so it cannot cover a video's mute button; no fixed control sits at the bottom-left of a phone. The Figma placement frames still draw it bottom-right on mobile (CH-F12).
