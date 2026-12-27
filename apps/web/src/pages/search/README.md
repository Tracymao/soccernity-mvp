# Search and Trending page

`SearchTrendingPage.tsx` and the right and left rail cards: Trends for you (`TrendsForYou.tsx`), Suggested (`SuggestedPeoplePanel.tsx`), Fixtures (`FixturesPanel.tsx`) and Trending news (`TrendingNewsPanel.tsx`). The per-row three-dots icon on Trends for you has no backing action (no mute or hide-hashtag endpoint exists), so it renders disabled.

## Filter tabs (Decision Log #996)

Each tab changes what is shown under the search field. The words in the field stay when you switch.

| Tab | Nothing searched | Searching | Data |
|---|---|---|---|
| For you | A prompt | People, clubs and posts (in `SearchTrendingPage.tsx`) | `GET /search` |
| Trending | Trending topics; choosing one searches for it | Recent matching posts, most likes and comments first (`TrendingTab.tsx`) | `GET /trending`, `GET /search?scope=posts&sort=trending` |
| News | Latest articles | Matching articles (`NewsTab.tsx`) | `GET /articles?q=` |
| Sport (desktop only) | Today's fixtures | Matching clubs, and today's fixtures for a matching team or competition (`SportTab.tsx`) | `GET /search?scope=clubs`, `GET /sports/fixtures` |

"For you" is not personalised; it is the plain search. News and Sport drop a leading `#`, so a chosen topic searches them for the word.

## Refresh behaviour (all four cards, `RailRefresh.tsx`)

The four cards share one hook and one button so they cannot drift:

- While a refresh runs the refresh icon spins for at least 600ms, the button is `aria-busy` and `aria-disabled` (still focusable) and ignores clicks, so a double click sends one request. Under reduced motion (the device setting or the site's Reduce motion setting) it does not spin.
- The rows already on screen stay visible during a refresh; there is no skeleton flash.
- A small "Updated 14:32" line under the title shows the 24-hour local time the last successful fetch finished. A visually hidden `aria-live="polite"` copy announces it.
- If a refresh fails the rows stay and the card's error line (`role="alert"`) appears above them; the same refresh button tries again. Only a failed first load shows the error without rows.
- "See more" (Trends for you, Suggested) goes through the same hook but does not spin the refresh icon.

Tests: `RailRefresh.test.tsx` runs the same cases against all four cards.
