# Pre-launch FX21: guardian wording and table column

2026-12-31. Register Section 583, Decision Log #1055. Branch `fix/fx21-guardian-wording`, cut from main at `8a7baf3e`. No open pull requests then, and the `ci.yml` run on that commit was still going (the one before it passed). It has since passed. soccernity-mvp#1505 opened later: it shares only the register and the status log, and holds Section 582 and #1054, so this work takes the next ones.

## What changed

The founder's words, with no server or behaviour change.

1. **Seven guardian sentences (admin).** Each now says the guardian is emailed only when they have approved the account. Checked against `guardian-security-notice.service.ts`, `decide()`, and the notices each decision sends. Two code comments above the confirm boxes were brought in line.
2. **Age group column (admin, pending date of birth corrections).** 108px to 144px, table minimum 880px to 916px, and the label does not wrap above 720px. The longest label is about 140px. Cards at 720px and below are unchanged. No colour changed.

## The same claim elsewhere

Both apps were searched for other sentences that say a guardian is emailed or told without the approval. None was found, so nothing else changed. The date of birth confirmations already say "A guardian who had given consent".

## Tests

- Unit, one file at a time: `moderation` 37, `appealConfirm` 12, `actionConfirm` 27, `suspensionAppealContext` 25, all passed. `moderation` and `appealConfirm` were updated to the new words.
- Type check (admin, e2e) and eslint (admin; e2e has no eslint config): clean.
- Browser: 95-a and 96-a updated to the new words. New `e2e/tests/97-c-fx21-guardian-wording-and-age-column.spec.ts`: each longer sentence is whole at 390px, and all twelve age group labels are one line at 721, 1000, 1280 and 1440px, each in light and dark.

| Run | Commit | Spec files | Passed | Skipped | Failed | Flaky |
|---|---|---|---|---|---|---|
| 53023552534 | aef302bd | 22 | 194 | 0 | 2 | 0 |
| 53025982685 (97-c) | 43306b04 | 1 | 8 | 0 | 2 | 0 |
| 53026482195 (97-c) | a8bc64e7 | 1 | 10 | 0 | 0 | 0 |
| 53026955256 | a8bc64e7 | 22 | 196 | 0 | 0 | 0 |

The failures were all in the new 97-c and were mistakes in the test: its screenshot step dropped the phone width, and it expected the wrong name in the Warn box. No app code changed for them. Later commits change docs only.

The 22 files: 08, 20, 22, 27, 28, 47 (admin), 50, 52, 53, 54, 55, 60, 64, 93-a, 93-f, 93-h, 94-c, 95-a, 95-b, 96-a, 97-a, 97-c. The whole suite was not run.

## Not checked

No real device, Safari, Firefox or screen reader. No Windows browser with a visible scrollbar (by calculation the table still fits at 1280px).

## Seen, not changed

In the same table, the "Asked" date still takes two lines.
