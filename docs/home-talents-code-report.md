# Home polish and Talents in code (Decision Log #644, #645; B-352)

Branch `feat/home-polish-talents`, 2026-11-29. API and web; no schema change. Stacked on `figma-home-polish` (PR #994).

## Who may appear in a public clip

All of these must hold. Anything unclear excludes the clip.

| Rule asked for | What is checked |
|---|---|
| 18 or over | `isMinor` and `isUnder16` false, and the stored date of birth gives 18 or more. Missing or unreadable date excludes |
| Public profile | `isProfilePublic` true |
| Media passed moderation | Every file on the post approved and not held; the video published; no open media report; author's "mark my media as sensitive" off |
| Post not removed or reported | Not removed by moderation, already visible, no open report, pending appeal or authority escalation |
| Not blocked, suspended or on hold | Account active, not suspended or pending deletion, no active account hold, no open report on the account, no media set aside as suspected illegal |

A block is between two users, so it cannot apply to a visitor who is not signed in.

## Choices made that the brief did not cover

- The name is the public username, never the real display name (#369). An account with no username is excluded.
- Contest entries are left out, so Home does not favour some entries in a vote.
- Posts from the home feed, club pages and active Banter Rooms can qualify.
- Video only; the first video on the post. Order is newest first.
- The caption is the first line of the post, at most 100 characters. It is not screened for sensitive words.
- The response is cached in memory for 60 seconds per API instance, so a takedown can take that long to leave Home.
- The service writes no logs.

## Web differences from the Figma frame

- The section sits between the fixtures and Why Soccernity, as the brief says. Frame `5204:6728` places it after Why Soccernity.
- No "See all talents" link: there is no talents or discover route.
- The duration sits bottom left; the player's mute button is bottom right.
- No poster image exists, so the tile shows the video's first frame once it is near the screen.
- Videos use the app's own player. Nothing autoplays.

## Checks

| Check | Result |
|---|---|
| API: new service spec and the rate-limit coverage spec | 24 passed |
| API typecheck; lint on touched files | clean |
| Web: `HomePage.test.tsx` | 42 passed |
| Web typecheck; lint on touched files | clean |

## Not verified

- No browser or built app: layout at desktop and phone widths, first-frame rendering (especially iOS Safari), playback and the content security policy for the media host.
- The Prisma query has not run against a database; the unit tests mock Prisma.
- The rate limit has not been exercised over HTTP, and app boot with the new module has not been run.
- The full test suites, e2e and builds were not run.
- Legal counsel has not reviewed showing user video to signed-out visitors.
