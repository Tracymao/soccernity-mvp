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
| (a) Substitution direction | Each event with `type` = `Substitution`: `player`, `substituted`, `team`, `time` | Is `player` the person who came **on**? Compare with the match report. The code assumes `player` = on and `substituted` = off. Check at least two substitutions, one per team. |
| (b) Own goal team | The event with `type` = `Own Goal`: `team.name`, `player` | Is `team` the **scorer's own** team, or the team **credited** with the goal? |
| (c) Penalty filing | Events with `type` = `Penalty` or `Missed Penalty` | Is a scored penalty a single `Penalty` row, or is there also a `Goal` row at the same minute for the same player? (A double row would count the goal twice.) Is a miss filed as `Missed Penalty`? |
| (d) `isSubstitute`, `minutesPlayed` | Two player rows: one who started, one who came off the bench | Do both keys exist? Is `isSubstitute` true for the bench player and false for the starter? Is `minutesPlayed` a number, and does it match the report? |
| Also | The `statistics` value of one player row | Is it a keyed object (seen 2026-10-03) or a list (as the provider's document says)? |
| Also | API logs after opening the match on staging | Any `keys the parsers do not know` warning? Copy the key names. |

## How the code defends against the unconfirmed answers

- (b): the match summary and the momentum chart try both readings against the match score and use
  one only if exactly one fits. Otherwise the chart draws a neutral own goal marker with no bar.
- (c): the momentum chart counts a `Goal` and a `Penalty` row for the same team and minute once.
  The summary's half-score count does not, so a double row would hide its scores.

## If an answer differs from the code

- (a) reversed: swap the two in `services/api/src/modules/sports/sports.service.ts` (the
  `substitutions` list and the event `detail` text) and the comment on `RawMatchEvent` in
  `services/api/src/sports-data/sports-data-client.ts`. Check the Match Centre's commentary and
  summary timeline, which read the same events.
- (b): `apps/web/src/pages/sports-hub/matchSummaryEvents.ts` already tries both readings against the
  final score; with a confirmed answer that guess can be removed.
- (c) double row: the half-score count in `matchSummaryEvents.ts` needs to skip one of them.
- (d): `toPublicBoxScorePlayer` in `sports.service.ts`.

## Results

| Item | Match id and date checked | Answer | Matches the code? |
|---|---|---|---|
| (a) | | | |
| (b) | | | |
| (c) | | | |
| (d) | | | |
| `statistics` shape | | | |
| Unknown key names | | | |
