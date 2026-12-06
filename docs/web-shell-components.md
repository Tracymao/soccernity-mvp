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

**Update 2026-12-06 (CH-H46, Decision Log #758, register B-401): the arrow yields to a video's progress bar.** After CH-H45 the arrow could still sit over the left part of a video bar's 44px touch area on a phone (x 16 to 60 on a 390px screen) while the video's bottom edge was within about 88px of the screen bottom, and a thumb that started a seek there hit the arrow (z-index 30) and scrolled the page to the top. The rule: while the arrow's box, grown by 8px, meets the touch area of a video player's progress bar, the arrow fades out (the existing 150ms fade; none under `prefers-reduced-motion`) and cannot be clicked or tabbed to (`aria-hidden`, `inert`, `visibility: hidden`); it returns by itself once it is 16px clear of every bar (the 8px/16px gap is the hysteresis that stops it flickering). It never moves, the 1.5-screens rule is unchanged, and the route opt-out list is not touched.
- How: `BackToTop.tsx` does the check inside the existing passive scroll and resize handling (same `requestAnimationFrame` throttle; no new listener, no observer, no polling). On each frame, only while the arrow could be showing, it runs `document.querySelectorAll(".vp__bar")` and compares each bar's `getBoundingClientRect()` with the arrow's. Nothing is cached, so videos the feed adds or removes are picked up. The touch area is the `.vp__bar` element itself (`height: var(--vp-bar-area)`: 44px under `pointer: coarse`, 24px otherwise; the visible 3px track sits at its bottom), not a pseudo-element or wrapper. Bars or an arrow with no box (not rendered) are ignored. Class `sn-back-to-top--yielding` marks the state; `--visible` is removed at the same time, which is what reuses the fade.
- Phone (390 x 800, arrow x 16 to 60, y 740 to 784): it yields while a 44px bar's bottom edge is between y 732 and y 836 (about 104px of scrolling) and comes back when the bar is clear by 16px (bottom at or above 724, or top at or below 800).
- Desktop (arrow right 24px, bottom 24px, so at 821px wide and 800 high it is x 753 to 797, y 732 to 776, and x 745 to 805, y 724 to 784 once grown by 8px; the bar there is 24px high): the Community feed never triggers it, because from 821px the feed column ends at x 445 (the page content is inset 32px, the right column is 320px wide and the gap is 24px), far left of x 745. It CAN trigger on the Home page's "Clips from this weekend" grid: at 821px the content is 757px wide, the grid has three columns of about 244px with 12px gaps, and the third column ends at x 788, so a right-hand clip's bar meets the arrow for about 84px of scroll as it passes the bottom edge. That is the intended behaviour (the arrow would otherwise sit on the bar's right end). Other full-width players (Contest voting, talent pages) behave the same way. Checked by arithmetic from the CSS, not in a browser.
- Focus: a hidden (`inert`, `visibility: hidden`) element cannot keep focus, so if the arrow has focus when it yields the browser drops it to the page (the document body; the sequential-focus starting point stays where the arrow was, so the next Tab goes to the next focusable element after it, and Shift+Tab to the one before it). The arrow is the last control after `<main>`, so in practice that is the browser or the page start. Yielding only happens while the page scrolls, so a keyboard user who is tabbing is not affected. Not checked in a browser.
- Known limit: a bar moved under the arrow by a scroller inside the page (scroll events do not bubble to the window) or by a layout shift, with no window scroll or resize, is noticed on the next scroll or resize.
- Figma follow-up (for CH-F13, nothing to draw but one line): add "the arrow fades out while a video's progress bar is under it" to the arrow annotation frame.

**Update 2026-12-06 (APPSHELL A1-A, Decision Log #772, register B-404): the arrow's focus ring and motion.** The focus ring is now navy 2px with a 2px white (`--sn-background-surface`) ring in the offset gap, not green 2px: green on white is 2.38:1, and navy alone is 1.6:1 on a dark photo, so the white ring carries it there. Hidden, the arrow sits 8px low and rises as it fades in (transform and opacity, 150ms; none under reduced motion); pressed it scales to 0.96; hover applies only under `(hover: hover)`. The Figma "Back to top" component still draws the green ring (code-only list in `docs/web-appshell-premium-report.md`, Section 4).

## Header, account menu, drawer, footer, skip link and wordmark (APPSHELL A1-A, Decision Log #772)

Code: `apps/web/src/layout/` (`Header`, `AccountDropdown`, `NavDrawer`, `Footer`, `AuthTopBar`, `SkipLink.tsx`, `useFocusTrap.ts`, `wordmark.css`). Values, contrast numbers and every restyled state are in `docs/web-appshell-premium-report.md`; the area test `layout/appShellPremium.test.ts` holds them in place. Rules a new page or component should follow:

- **One wordmark.** Give the logo text the class `sn-wordmark` and import `layout/wordmark.css`; do not restyle it.
- **Skip link and main.** `AppShell` and `AuthChrome` render the skip link first and `<main id="main" tabIndex={-1}>`. A page must not render its own `<main>` (three existing pages still do; noted in the report, not changed).
- **Focus rings.** Navy 2px, offset 2px on light grounds; green 2px, offset 4px on the navy footer; inset (-2px) inside a panel that clips. No `outline: none` without a replacement (the area test keeps an allowlist).
- **Hit areas.** 44px minimum for anything pressable in the chrome.
- **Account menu.** A `<nav aria-label="Account">` list of links and a button, not an ARIA menu. Escape closes it and returns focus to the avatar.
- **Drawer.** Uses `useFocusTrap` and the `sn-scroll-locked` class on `<html>`; any new dialog-like panel should do the same.
- **Motion.** Transform and opacity only; every moving selector has a reduced-motion rule; hover rules live inside `@media (hover: hover)`.

