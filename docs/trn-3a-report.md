# TRN-3A report: tournament players, consent and clearance (API only)

Branch `trn-3a-tournament-player-clearance-backend`. Decision Log #746 to #757. Register rows B-398 (built), B-399 (TRN-3B Figma, planned), B-400 (TRN-3C web, planned). Section 313 of `docs/build-register.md`. Backend only: **no Figma frames and no web code exist for this phase.**

## What was built

- Migration `20261208090000_add_tournament_players` (additive; rollback note in the file): `TournamentPlayer` and `Tournament.showPlayerNames` (default false). String columns, no enums, every relation Restrict. Applied cleanly on an empty database and on top of the current schema, with no drift.
- Clearance (`tournament-player-clearance.service.ts`): computed on every read, never stored. Order: removed, not_eligible, consent_withdrawn, awaiting_age_proof, awaiting_guardian or awaiting_player_consent, cleared. Age from the encrypted date of birth on the tournament start date; `User.isMinor` decides only who consents.
- Organiser routes, the person's own routes, the public guardian consent routes, the admin age-proof review routes, the admin player list and the `showPlayerNames` switch, and the public squad. Routes are listed in `services/api/src/modules/tournaments/README.md`.
- Three guardian emails, in-app notices, team deletion and account anonymisation handling, five new admin action log actions.
- `roster.service.ts` and the guardian-consent services are not edited (`roster.service.spec.ts` got mock lines only so it still compiles).

## Decisions as recorded

| # | Decision |
|---|---|
| 746 | New table and column |
| 747 | Clearance computed on read; resolves the TRN-2A open item in #733 |
| 748 | Guardian consents for a minor, the player for an adult |
| 749 | Emergency contact typed by whoever consents, not the manager |
| 750 | Guardian phone stored, never returned |
| 751 | Public names are usernames; no date of birth or age to a manager, guardian page, public route or admin list |
| 752 | `showPlayerNames` off by default, superadmin only |
| 753 | Age proof reviewed by moderator and superadmin, file deleted on decision |
| 754 | 14-day consent link, persistent withdraw link |
| 755 | One team per player per tournament |
| 756 | Players addable and removable until the tournament runs |
| 757 | No way to fix a wrong date of birth here |

Defaults flagged for the founder to veto: #752, #754, the 14-day length, the full reset of a proof when a removed player is added again, the age-proof upload sitting behind the media-uploads switch, and the in-app-only notices.

## Age-proof storage and deletion

Stored in the private bucket as `tournament-age-proof/<playerId>/<uuid>.<ext>`. The type is decided by the file's first bytes (JPEG, PNG, WebP, PDF), 5 MB at most, no public URL, never through post media or the image check, and the file name and bytes are never logged. A reviewer reads it through `GET admin/tournaments/age-proofs/:playerId/file`, streamed through the API to a temporary file (`no-store`, inline). The file is deleted when a reviewer decides, when the player replaces it, when the registration ends and when the account is anonymised. The outcome, who decided and when are kept. A decision is guarded on the file key the reviewer saw, so a replaced file cannot be approved unseen.

## Questions for the founder (recorded, not decided)

- **B-206 (illegal-imagery detection):** does it say anything about files like these? These are photos or PDFs of identity documents, possibly of children, held in private storage and not scanned. Should they be scanned, or deliberately not?
- Do age-proof reviewers need child-safety vetting? Should the five new audit actions be child-safety rows (`ADMIN_ACTION_LOG_CHILD_SAFETY_ACTIONS`)? They are not added.
- A date-of-birth correction elsewhere does not undo an earlier approval.
- An entry withdrawn, a reclaimed team or a cancelled tournament does not by itself release the emergency contact; only team deletion, account anonymisation, removal and consent withdrawal do.
- The admin age-proof screen shows the account name and the date of birth (only there).
- `teamId` is now returned on the public area team list so the squad route can be reached.

## Strings tagged `[COPY PENDING LEGAL REVIEW]`

The tag is in code comments, not in the strings (the repo convention); each is in `docs/pending-copy-manifest.md`.

- The three emails: `guardian-tournament-consent`, `guardian-tournament-consent-given`, `guardian-tournament-consent-withdrawn`.
- `GUARDIAN_APPROVAL_STATEMENTS` and `SELF_APPROVAL_STATEMENTS` (five lines each).
- `AGE_PROOF_REASON_SENTENCES` (five sentences).
- `DEAD_CONSENT_LINK_MESSAGE`, `CONSENT_NOT_AVAILABLE_MESSAGE`, `AGE_PROOF_FILE_REFUSED_MESSAGE`, `AGE_PROOF_NOT_ALLOWED_MESSAGE`.

Organiser and staff wording is not tagged.

## For TRN-3B and TRN-3C

Guardian pages: `/guardian-consent/tournament` and `/guardian-consent/tournament/withdraw`. A guardian can use the age-proof route on the child's device. There is no way to fix a wrong date of birth: the reviewer rejects with `dob_mismatch` and the player uses Contact Us.

## Not built

Fixtures, results, team sheets, stage state and any stub for them (phases 4 and 5). The notice to an organiser when a player is removed. Tournament registrations in a person's own data export. Figma frames and web code.

## Not run

See the pull request body for the list of what was and was not run.
