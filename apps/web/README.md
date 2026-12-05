# apps/web

The Soccernity web app (React). Environment variables and the monorepo layout are described in the root `CLAUDE.md`.

## Video player

`src/components/VideoPlayer/VideoPlayer.tsx` is the one player for every video in the web app (`apps/admin` keeps
native controls on purpose). There are no native controls: tap or click anywhere to play and pause, a thin progress bar
along the bottom (arrow keys seek 5 seconds), and a mute button that is always visible at the bottom right.

Two modes (CH-H44, Decision Log #712; the behaviour follows Instagram's player, not its look):

- `feed` for a video in a scrolling list (the community feed card and the Home Talents clips). It starts muted when at
  least 60% of it is on screen, pauses below 30% or when the tab is hidden, and loops. It never autoplays under
  `prefers-reduced-motion` or the browser data-saver setting (the first tap plays). Only one video plays at a time.
- the default for a video a person opened to watch (contest voting, the guardian clip preview, a post on its own
  page). It never starts or loops by itself. `autoPlay` is only for a video a tap has just opened.

Sound is one flag for the page session (`soundOn`, off on every page load, never stored). Only a person pressing a
mute button changes it; feed videos that start afterwards follow it, and a browser that refuses sound makes a video fall
back to muted. Do not add autoplay with sound anywhere, and do not use `feed` for sensitive (blurred) media.

The view-heartbeat engine looks for a playing `<video>` inside the observed element and does not care about sound, so
keep a real `<video>` in the DOM.
