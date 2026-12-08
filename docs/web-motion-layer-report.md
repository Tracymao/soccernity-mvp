# Web motion layer: route transitions (A12-M1, Decision Log #834, register Section 371)

Branch `sprint-6/web-motion-layer`, from `origin/main` `c0112d4`. Not merged. Dev half of PAIR M; the Figma half is A12-M2.

## What shipped

| File | Change |
|---|---|
| `styles/viewTransitions.css` (new) | `sn-page` name, root group inert, fade-out 120ms ease-in, fade-in 200ms ease-out with a 4px rise, reduced-motion block, rules comment at the top |
| `layout/RootLayout.tsx` | imports the sheet in the component |
| `components/loading/usePageArrival.ts` | `topLevelLinkProps()`, `supportsViewTransitions()`, the `popstate` mark, and the skip in the hook |
| `layout/Header.tsx`, `NavDrawer.tsx`, `Footer.tsx` | `{...topLevelLinkProps()}` on the logo, the nine icon links, the drawer nav list, the footer links |
| `theme/motionLayer.test.ts`, `layout/viewTransitionLinks.test.tsx` | the two tests |

No bottom bar exists in `apps/web` (searched); nothing to opt in there. `AppShell.tsx`, `AuthChrome.tsx` and `loading.css` needed no edit: the named element is selected by its existing class.
No duration, copy, route, API call or safeguarding behaviour changed. No dependency added.

## How the arrival fade was started, and how the two are exclusive

Before: `usePageArrival()` (used by `AppShell` and `AuthChrome` on their `<main>`) has a layout effect keyed on `pathname`: it removes `sn-page-arrive`, forces a reflow and adds it again (200ms fade + 4px rise, `loading.css`); `onAnimationEnd` removes the class. Scroll is not reset by the app on navigation (there is no `ScrollRestoration`; only `BackToTop` scrolls); I left that as it is.

Now: the layout effect first removes the class, then returns without adding it when `:root:active-view-transition` matches. React Router commits the new page inside the view transition's update callback, so the check runs while the transition is still active. Why this and not `useViewTransitionState`: that hook needs a target `to` and the layout hook has none; the pseudo-class is the browser's own answer. The other half: links opt in (`topLevelLinkProps()`) only when `startViewTransition` exists, `:active-view-transition` is supported and reduced motion is off, so a browser that cannot report the transition never starts one.

## Found while testing: react-router replays transitions on back and forward

Browser Back after a header click ran a view transition in reverse (react-router remembers the page pair, `router.js` `appliedViewTransitions`). That breaks decision 3. Fix: a capture `popstate` listener sets `<html data-sn-pop>`; `viewTransitions.css` names nothing while it is set (the transition then has only the inert root group); the hook clears the mark and plays the arrival fade as before. A mark left by a cancelled navigation is cleared by the next location change and at worst gives today's behaviour for one navigation.

## Elements with their own `view-transition-name`

- `sn-footer`: the footer is rendered inside the page region by `FooterLayout`. Old one hidden, new one shown at once (never cross-faded).
- `sn-chat-tray`: the Community chat tray is `position: fixed` inside the page. Same treatment.
- Header, drawer, Back to top (`AppShell` sibling, fixed), account menu, route progress bar: outside `main`, so they sit in the root snapshot, which is inert. No name needed. The header is not sticky in this app (`Header.css`): it is in the root snapshot at its place in the new page.
- All names exist only while `:root:active-view-transition` matches (a named element becomes a stacking context, so naming it permanently could move fixed descendants).

## Real browser (Playwright, Chromium headless, throwaway harness, API mocked with `page.route`, not committed)

| Check | Result |
|---|---|
| 1. Header link Community to Leaderboard | `startViewTransition` called once; arrival class not added; mid-transition shots at ~40% and ~80% (2s durations set in the test page only) show both pages cross-fading, header unmoved, no jump |
| 1b. Browser Back | before the fix: a transition ran in reverse; after: no page naming, arrival fade ran (class added) |
| 2. Drawer link at 390 (drawer to Scouting; Blog crashed on my empty mock, not on the change) | called once, drawer closed in the new state, no arrival class |
| 3. Query-only change on Leaderboard (through the app's own router, no opt-in) | no transition, no arrival class |
| 4. `reducedMotion: 'reduce'` | links do not opt in, no transition, no running animations after the click (0), arrival fade as today |
| Fixed element inside the page (an injected `.chat-tray` in the Community page, scrolled 300px) | stayed at its window position, dropped when the page changed; no ghost |
| Firefox, WebKit | not run |

Screenshots in `docs/screens/web-motion-layer/`: `route-community-to-leaderboard-40.png`, `-80.png`, `route-drawer-community-to-scouting-40-390.png`, `-80-390.png`, `drawer-open-390.png`, `route-reduced-motion-after-click.png`. I opened all six at full size. No before/after pairs: nothing was restyled. No recording.

## Tests (run one file at a time, one worker)

- `theme/motionLayer.test.ts` (7): reduced-motion block, opacity and transform only, tokens only, `sn-page` named once, nothing named during back/forward, no `transition: all` anywhere, reduced-motion rule in every stylesheet with motion. `ProfileImageControl.css` is listed as pending: A12-C2 is not on `main`. `VideoPlayer.css` already has its rule.
- `layout/viewTransitionLinks.test.tsx` (2): without the API a link navigates and the arrival class is applied; with a stub the call happens once for a top-level link, not for a query-only link, and the class is not added.
- Also run and green: `Footer`, `NavDrawer`, `Header`, `AppShell`, `AuthChrome` tests. ESLint clean on the touched files; `tsc --noEmit` of `apps/web` clean.

## Audit (item 6): by reading CSS and the existing tests, not by running each state in a browser

| Item | Result |
|---|---|
| Feed entrance, first 6, 8px, 240ms, 40ms stagger | OK in CSS (`post--enter-first`, `community-enter`, `--social-enter`, `--social-stagger`); first-load-only logic not re-run |
| Own post and comment enter at the top, fade and 8px | OK in CSS (`post--enter-own`, `comment--enter-own`) |
| Live incoming message fades with no movement | OK in CSS (`chat-bubble-fade`) |
| Opening a conversation does not animate messages already there | not checked (JS state not run) |
| Like and save pop 150ms | OK (`community-pop` on `--social-fast`) |
| Comments open/close fade and 4px rise | OK (`community-rise`, `community-exit`) |
| Bants tab underline slides | OK in CSS (`translateX(var(--tab-x)) scaleX(var(--tab-w))`) |
| Skeleton to content 150ms fade | `community-fade` on `--social-fast` exists; I did not confirm it is the skeleton swap |
| Chat tray: radius 16, elevation 2, fade and 4px rise in and out | OK (`--sn-radius-xl` 16px, `--sn-elevation-2`, `chat-window-in/out`) |

Nothing found broken, nothing changed.

## Code only (for the Figma builder)

- The route cross-fade itself (spec above); `route-community-to-leaderboard-40.png`, `-80.png`, `route-drawer-community-to-scouting-40-390.png`, `-80-390.png`.
- The footer and the chat tray are dropped, not cross-faded.

## Not checked

Safari and Firefox (also on real devices), a real phone, a screen reader, keyboard-only use, forced colours, slow networks and lazy-loaded route chunks, logged-in pages with real data (the harness was logged out; Leaderboard and Community showed their log-in prompt), the real Community chat tray (a stand-in element was used), AuthChrome routes (login to signup), a recording.

## Noted but left out

- Clicking the link of the page you are already on also runs the cross-fade (same page). Fix would be an `isActive` check in each link.
- `viewTransition` on `Link` is marked deprecated in react-router 8.5 (React's `<ViewTransition>` is the replacement); the prompt names the prop, so I used it.
- Old page snapshot is of the top of the page, not of the scrolled viewport: after scrolling a long page, the fading-out page shows from its top for 120ms.
- Chat-window and message keyframes use literal `ease-out`/`ease-in` instead of `--sn-ease-*`; left as they are.
- No bottom bar exists in the web app.
- The Build Plan docx has no #834 row.
