# Sports data provider check: runbook

Four things about Highlightly's data are still not confirmed against a real response. The build
environment has only the placeholder key, so run this somewhere that holds the real one (staging).
About 15 minutes, 3 requests. All calls are read-only.

**Never paste the key, a header or a whole raw response into this file or into the repository.**
Write down only the field names and your yes/no answers.

## Calls

Set the key in your shell without writing it to a file or your shell history:

```bash
read -rs SPORTS_DATA_API_KEY && export SPORTS_DATA_API_KEY
BASE=https://soccer.highlightly.net
```

1. Pick one **finished** match that had a substitution, an own goal and a penalty (ideally a scored
   one, and a missed one if you can find it). Its id is the number in the Match Centre address on
   the site. If one match does not have all of these, use two or three.
2. Events:

   ```bash
   curl -s -H "x-rapidapi-key: $SPORTS_DATA_API_KEY" "$BASE/events/{matchId}"
   ```

3. Box score:

   ```bash
   curl -s -H "x-rapidapi-key: $SPORTS_DATA_API_KEY" "$BASE/box-score/{matchId}"
   ```

4. Open a public match report for the same match to compare against.

## What to look for

| Item | Read | Look for |
|---|---|---|
| (a) Substitution direction | Each event with `type` = `Substitution`: `player`, `substituted`, `team`, `time` | **CONFIRMED** (founder, staging, 2026-11-29): `player` = coming **off**, `substituted` = coming **on**. The original assumption was wrong. |
| (b) Own goal team | The own goal event: `team.name`, `player` | **CONFIRMED** (founder, staging, 2026-11-29, Everton v Liverpool): filed under the scorer's own team, counts for the opposition. It arrives as a `Goal` with an "(OG)" tag (founder, staging, 2026-11-29). |
| (c) Penalty filing | The penalty events | **PARTLY confirmed** (founder, staging, 2026-11-29): a scored penalty is a `Goal` with a "(pen)" tag, a miss is a missed-penalty event. Still unknown: which field holds the tag. |
| (d) `isSubstitute`, `minutesPlayed` | Two player rows: one who started, one who came off the bench | Do both keys exist? Is `isSubstitute` true for the bench player and false for the starter? Is `minutesPlayed` a number, and does it match the report? |
| Also | The `statistics` value of one player row | Is it a keyed object (seen 2026-10-03) or a list (as the provider's document says)? |
| Also | API logs after opening the match on staging | Any `keys the parsers do not know` warning? Copy the key names. |

## How the code defends against the unconfirmed answers

- The stored events are provider-shaped. `normalizeProviderEvents`
  (`services/api/src/sports-data/normalize-provider-events.ts`) corrects them when they are read:
  it swaps the two names on a substitution, turns a "(pen)" or "(OG)" `Goal` into `Penalty` or
  `Own Goal` (checking every string field except `team` and `time`), and files either
  missed-penalty wording as `Missed Penalty`.
- (b): confirmed, and the score check stays as a guard. The match summary and the momentum chart
  try both readings against the match score and prefer the opposition one when both fit. If
  neither fits, the half scores are hidden and the chart draws a neutral own goal marker with no
  bar.
- (c): a literal `Penalty` row with a `Goal` row for the same team and time is read once.

## If an answer differs from the code

- (a), (b), (c): `normalize-provider-events.ts` and its spec.
- (d): `toPublicBoxScorePlayer` in `sports.service.ts`.

## Results

| Item | Match id and date checked | Answer | Matches the code? |
|---|---|---|---|
| (a) | Brighton v Newcastle, 2026-11-29 (staging) | `player` off, `substituted` on | Yes, since CH-H30 |
| (b) | Everton v Liverpool, 2026-11-29 (staging) | Scorer's own team; counts for the opposition | Yes |
| (c) | staging, 2026-11-29 | `Goal` with "(pen)"; tag field unknown | Yes, since CH-H30 |
| (d) | | | |
| `statistics` shape | | | |
| Unknown key names | | | |
