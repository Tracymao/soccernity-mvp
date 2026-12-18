# suspected-illegal-media (B-206, founder decision 2026-11-15)

A child-safety-vetted admin can **set a file aside** as suspected illegal imagery, and later record that it was
**filed** with a receiving body or **not filed**. This module records and protects evidence. **It never contacts an
authority, never calls a vendor, and never acts on a Rekognition label.** Filing is a human act done outside the system;
the system only keeps the file and records what the human says they did.

## Routes (all `AdminJwtAuthGuard`; vetted admin required for every file)

| Route | Roles | Notes |
|---|---|---|
| `POST /admin/media-review/:id/suspected-illegal` `{ reason, reportId? }` | moderator, superadmin | one transaction: reject through the existing decision path (generic reason), create the record, audit row `media.suspected_illegal_set_aside` (no reason text in notes). `:id` is a post-media id OR a profile item id (`avatar:<user>:<file>` / `cover:<user>:<file>`). 404 unknown media, stale profile id or report, 409 already set aside. A published profile picture is first withdrawn to the private prefix by the existing rejection path; if that step fails (503) **nothing is rejected and nothing is set aside**. |
| `GET /admin/suspected-illegal-media` | moderator, superadmin | keyset list, `?status=`, `?limit=` (max 50) |
| `GET /admin/suspected-illegal-media/:id` | moderator, superadmin | adds `suggestedBodies` and, while the object exists, a signed view link; each link issued writes one `media.suspected_illegal_evidence_viewed` row (no notes), before the response |
| `POST /admin/suspected-illegal-media/:id/filed` `{ bodyKey, bodyOther?, reference, filedAt?, note? }` | moderator, superadmin | 409 if already decided |
| `POST /admin/suspected-illegal-media/:id/not-filed` `{ reason }` | moderator, superadmin | 409 if already decided |

Vetting: **every route is for a child-safety-vetted admin only**, whoever uploaded the file. A non-vetted admin gets the
one coded 403 `child_safety_vetting_required` on the list, the item, the view link, the filing routes and the set-aside
action itself (checked before the id is even parsed), for a minor's file, an adult's file, a profile picture and an id
that does not exist alike. The media review queue and the admin search leave set-aside items out for a non-vetted
admin (see `admin-media-review/set-aside-media.util.ts`). Audit rows
`media.suspected_illegal_filed` / `media.suspected_illegal_not_filed` never contain the reference or the reason text.

## What set-aside does, and does not do

Only the existing generic rejection: status `rejected`, reason "This file didn't meet our rules", the public copy of an
approved file withdrawn, the guardian notice a rejection already sends. **No** extra notification, **no** account hold,
**no** change to what the uploader sees beyond that rejection. For a profile picture the rejection is
`UserImageReviewService.rejectProfileImage` with the shown file as the expected key, so a picture the person has since
replaced gives 404 and nothing is set aside (the id names the file, not the slot).

## Protection (the one evidence rule)

`post-media/rejected-media-evidence.util.ts` treats a file as **protected** while its record has `status='set_aside'`
**or** `now < preserveUntil` (`SUSPECTED_MEDIA_PRESERVE_DAYS`, default 365, counted from the set-aside time). The match
is by `mediaId`/`objectKey` on the record, so it still protects the object after the `PostMedia` row is deleted. Every
private-object deletion path honours it: post deleted, upload deleted, quarantine purge, unattached purge, account
anonymised, account purged, B-290 closure deletion, the stray-object sweep. A held-back deletion is deferred in
`PostMediaDeferredDeletion` and finished by the daily `processDeferred` once protection ends. The report-retention sweep
skips a report that is a record's `reportId`, or that is on a post whose media has an active record.

### Profile pictures and covers (`backend/suspected-illegal-profile-images`)

A record for a profile picture has `kind` `profile_avatar` / `profile_cover` (`kind` is a free string with no CHECK, so
**no migration was needed**), `mediaId` = the profile item id (DEFAULT; the id is file-name based, so it is the same at the
private and the public key), `postId` null, `uploaderId` = the person, `objectKey` = the private key the file ended at.
The audit row has target type `profile_image` and `targetId` = the person's user id, notes `record=<id>; kind=<kind>`.
The detail's view link is signed from the record's `objectKey` (not from the live row, which a re-upload changes).

The same one rule protects the stored object on the profile paths (`users/profile-image-evidence.util.ts`
`profileKeysToDeleteNow`, which asks `suspectedMediaUnderProtection` and writes the deferral):

| Path | Protected how |
|---|---|
| the person replaces the picture (`UserAvatarService`, `UserCoverService`) | the old file is not deleted; deferral written |
| the person deletes the picture (`DELETE /users/:id/avatar`, `/cover`) | same |
| account anonymised / held account minimised (`AccountDeletionSweepService`) | the key is left out of the objects to delete; deferral written in the same transaction |
| publish step's private-original delete (`ProfileImagePublishService`) | kept and deferred; also kept if the row points at that key again (the race with a moderator withdraw) |
| rejection's discard of a withdrawn private copy (`UserImageReviewService.discardPrivateCopy`) | checked first; set-aside passes `keepWithdrawnCopyOnFailure` |
| stray sweeps | none exist under `private-profile/` (the sweep lists only `private-media/`, `post-media/`, `quarantine/`), so nothing to protect |

**Protection is file-level only.** It does not stop the person deleting their picture or their account; it keeps the
stored file. A residual few-millisecond race remains between the publish step's check and its delete (a set-aside landing
in between); the withdrawn copy is then at the same private key, which the publish step re-reads and keeps.

## Tournament age proofs (TRN-3D1)

`kind: 'tournament_age_proof'` extends B-206 to the age-proof file a player uploads for a tournament. It is set aside by
`POST /admin/tournaments/age-proofs/:playerId/suspected-illegal` (see `tournaments/README.md`), through
`SuspectedIllegalMediaService.setAsideTournamentAgeProof`.

- `mediaId` names the **document**: the registration id and the file's own id, joined by a colon (`ageProofItemIdOf`).
  Records written before that held the registration id alone; such a record still protects every file of that registration.
  `postId` is null, `uploaderId` is the player's user id and
  `objectKey` is the private `tournament-age-proof/...` key. There is no `PostMedia` row: the detail route builds the
  signed link from `objectKey`. `mediaId` is unique, so one file has one such record (setting the same file aside twice gets
  409 `suspected_illegal_already_recorded`), while a second, different file of the same registration can still be set aside.
- The list, detail, filed and not-filed routes work unchanged. Their audit rows use target type `tournament_player` and the
  registration id. The country snapshot rules are the same; **no country is added**, and the per-country receiving-body
  table stays configuration.
- **The file is protected by the one evidence rule** (`suspectedMediaUnderProtection`), never a copy of it. Every delete path
  for the prefix asks it first and defers into `PostMediaDeferredDeletion`: the player's replacement, the reviewer's
  decision, the entry release (withdrawn, rejected, cancelled, team deleted), the account anonymise and minimise paths. The
  stray-object sweep never reads this prefix. The evidence rule is asked with the document id and the registration id, both taken from the key.
- The player and guardian see only the generic rejection. No extra notice, no hold, nothing to the manager.
- **Founder decision (2026-12-06): age-proof files are never scanned automatically** (no IWF, no Hive, no vendor), at launch
  or after. There is no scan hook, vendor call or queue, and the `tournament-age-proof/` prefix must not be added to any
  detection job. Spotting a suspect file is a person's act.

## Receiving bodies — PENDING COUNSEL

`receiving-bodies.constants.ts`: GB (IWF, NCA), US (NCMEC), EU (INHOPE-network national hotline), NG (none listed). Every
entry is `pendingCounsel: true`; **no URL is stored** (none was verified). `suggestBodiesForCountry` only orders
suggestions; the admin may pick any key or `other` with a name. Which body, if any, a given case goes to is counsel's
decision, not the code's.

## Data

`SuspectedIllegalMedia` has **no foreign keys** by design (it must outlive the file, the post and the account). It stores
the uploader id, a country snapshot (derived country, else declared, else null), whether the uploader was a minor, the
reason text (admin only, never in audit notes), and the filing outcome. A genuine addition beyond Section 3: a Decision
Log candidate, not transcribed here.

## Not covered

Retention of the record itself is not decided. Whether and when evidence is ever released or deleted after `preserveUntil` is counsel's
call (B-206).
