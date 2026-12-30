# post-media — user post and contest-entry media (B-041, B-036)

`backend/w14-post-media-pipeline`. Decision Log #419 (reverses the links-only launch of #418 item 7).
Backend only: no frontend, no Figma, no Decision Log docx edit.

> **Updated by `backend/media-privacy-vetting-followups`** (Decision Log #430 items 2, 3 and 4; build register B-257,
> B-258, B-259). Where this README describes a file in the *public* prefix before approval, that is superseded: see
> "Private and public prefixes" below. The decision of record is **automatic check first, plus report-and-review**
> (#430 item 1, correcting #419 item 4 "every upload is approved by a person").

> **Updated by `sprint-6/remove-keeps-hash`** (Decision Log #916). A rejected file's **stored file is deleted** on every
> path below, but when its uploader presses Remove the **row is kept as a hash record** (status, `contentHash`,
> `uploaderId`, `removedByUserAt`; no keys, no URL) until the unattached purge (`POST_MEDIA_UNATTACHED_MAX_AGE_DAYS`,
> default 7, counted from the Remove), so a repeat of the same file by the same uploader is still caught. A held file
> that is removed is hidden but kept until a moderator decides. See "Remove keeps the hash (#916)".

> **Updated by `backend/b283-delete-rejected-media`** (build register B-283; Decision Log #462 (g), #464). A
> **rejected file's private object is now deleted** on every path that removes its row, and by a daily sweep.
> Everywhere below that says a rejected file is "never deleted" is superseded: see "Deleting a rejected file
> (B-283)". The rule from #430 item 2 that kept it is gone; evidence handling beyond an active hold and the
> statutory-reporting question stay OPEN under counsel (B-206).

> **Updated by `backend/b290-removed-post-media`** (build register B-290; Decision Log #484, on the content-removal
> columns of #483). When a moderator records **Remove Content on a post**, the **public** copy of every file attached to
> it is withdrawn at once and the **private** copy is kept as evidence until the removing report closes; see "Media of a
> post removed by moderation (B-290)". The reconciler invariant is now: a public object exists iff the file is approved,
> not held by reports **and its post is not removed by moderation**.

> **Updated by `claude/w3-d-media-and-video`.** The video steps described below as a "remux, no transcoding" are now a **full
> re-encode**; the frame schedule of the automatic check is no longer fixed; upload attempts and confirms have per-account limits;
> stored objects carry `Cache-Control`; a media report counts toward the hold only from a qualifying account; the staff media
> library goes through the same pipeline. See "Limits, caching and counting (media hardening)" at the end of this README.

> **Updated by `claude/quirky-gates-eqw9pm`** (Decision Log #945; build register B-486). Deleting a **published** file now also
> queues a purge of its cached copy at the edge, automatically. Where this README (or an older report) says the purge is a
> manual dashboard step or "nothing automatic exists yet", that is superseded: see "Caching" and "Founder steps for the bucket and
> the edge" below.

A user's photo or video reaches a post (or a contest final entry) only through this pipeline. A free URL
is no longer accepted from a user on any route.

## The flow

```
POST /media/uploads                a one-time link into the QUARANTINE prefix  (JwtAuthGuard + GuardianConsentGuard + EmailVerifiedGuard + ProfileCompleteGuard, the POST /posts set)
browser PUTs the file to the link  (type and exact length are part of the signature)
POST /media/uploads/:id/confirm    verify -> strip metadata -> PRIVATE prefix -> delete the original -> queue the check
(background sweep, every minute)   Amazon Rekognition check -> approved (copied to PUBLIC) | rejected (stays private until its post/upload/account is deleted) | left pending (stays private)
POST /posts  { mediaIds: [...] }   attaches the caller's own uploads
GET    /media/uploads/:id          the uploader's own view (status, reason, url, viewUrl)
DELETE /media/uploads/:id          remove an upload and its files
```

### Confirm, step by step (`PostMediaService.confirmUpload`)

1. The row is claimed (`awaiting_upload -> processing`) so two simultaneous confirms process the file once.
2. `HEAD` the quarantined object: missing -> 409 `upload_not_received` (nothing is lost, the client can retry);
   size is not the declared size, or over the limit -> 400 `file_too_large`, original and row deleted.
3. Download to a temp file. **Magic bytes** (`media-signature.util.ts`) must agree with the declared type
   (JPEG, PNG, WebP, MP4, QuickTime, WebM; no GIF) -> else 400 `unsupported_file`, original and row deleted. **HEIC/HEIF** (the
   default photo format on many iPhones) is refused with its own plain message and code `heic_not_supported`, whether declared
   (`image/heic`, `image/heif`, and the two `-sequence` types, at the link step) or sent under another type (detected by its
   `ftyp` brand on confirm; the file is discarded). **There is no conversion** (OPEN: needs a real-device QA run).
4. **Image**: re-encoded by `sharp` with all metadata removed (EXIF orientation is applied to the pixels first),
   decoded under a 100-megapixel guard. **Video**: `ffprobe` (duration, has a video stream; over the limit ->
   400 `video_too_long`), then `ffmpeg` **full re-encode** (decode, then encode again; see "Video re-encode" below): first video
   and first audio stream only, no metadata, no SEI or other embedded user data. **If ffmpeg/ffprobe are missing a video FAILS CLOSED: 503, nothing
   stored** (checked when the link is requested and again here).
5. Write to the **private prefix** `private-media/<uploaderId>/<uploadId>.<ext>` (`privateKey`), mark the row `ready`
   (`status: pending`, `checkState: queued`), then delete the quarantined original (on failure the key stays on the
   row and the purge finishes the job). The row also records the file's *future* public key and URL
   (`post-media/<uploaderId>/<uploadId>.<ext>`, from `DirectUploadStorageService.publicUrlFor`, no network call) so a post
   can point at it; **nothing exists there until the file is approved**.

Nothing in this flow approves anything.

### Private and public prefixes (B-257; `post-media-objects.service.ts`)

The rule: **a file is in the public prefix (`post-media/`) only while it is approved and not held by reports.** Anything
awaiting a decision (uncertain, gave up, never checked), anything held by reports, and anything rejected lives in the private
prefix (`private-media/`). The private prefix name deliberately does **not** start with `post-media`, so a path rule such as
`post-media*` cannot match it.

| Move | When | Behaviour |
|---|---|---|
| **publish** private -> public | an automatic approval, or a moderator Approve / Keep | copy (`copyObject`, server-side), **verify** (`head` size equals the private original), and only then write `approved` + `publishedAt`; then delete the private original. **Fails closed**: if the copy fails the item stays pending, the failure is logged, the automatic check records it as a check failure (retry with back-off, then a moderator) and a moderator gets a retryable `503 media_publish_failed`. A bad copy is deleted again. |
| **withdraw** public -> private | a moderator Reject of a published item, or reports reaching the hold threshold | the status is written first (the database visibility gate hides the file at once), then a verified private copy is made and the public object deleted. A failed move only leaves an object lingering; `publishedAt` stays set and the reconciler retries. |
| **reconcile** (`PostMediaSweepService.reconcileObjects`, every 5 minutes) | always | restores "a public object exists iff approved and not held": withdraws what should not be public, re-publishes an approved item whose public object is missing, deletes the private original of an approved published item. |

**A rejected file stays in the private prefix while its row exists** — none of the moves above (publish, withdraw, reconcile)
deletes it, and a moderator Reject does not delete it either. It is deleted when its row is removed: see "Deleting a rejected
file (B-283)" below. *(This replaces the earlier rule that no purge or cleanup path ever deleted it, #430 item 2.)*

**An approved file has NO private copy** once it is published: `finishPublish` deletes the private original after publishing, and
the reconciler removes any that is left (this is the B-257 design, and B-290 keeps it). Anything that needs a private copy of an
approved file therefore **makes one at that moment** by `withdraw()` (copy public -> private, verify the size, only then delete
the public object): a file held by reports, and a file whose post a moderator removed.

**Known narrow race:** a moderator "keep" landing in the same instant as an automatic withdraw of the same item can leave an
approved row whose public object was just removed; the reconciler heals it from the retained private copy.

**Two buckets (B-265; replaces the earlier "deployment caveat").** "Private" is enforced by storage, not by a rule on a shared
address. `S3_BUCKET` is the **public** bucket, served at `S3_PUBLIC_BASE_URL` (a custom domain, `https://media.soccernity.com`),
and holds only the allow-listed prefixes `post-media/`, `profile-media/` and `media/`. `S3_PRIVATE_BUCKET` is a **separate**
bucket with no public address of any kind; it holds everything else (`private-media/`, `private-profile/`, `quarantine/`,
`data-export/`, the legacy `avatars/` and `covers/`, and any prefix added later). The routing is inside `S3StorageService`, by
key prefix, with an explicit public allow-list in `storage/storage-prefixes.ts` and **default-private**: a new prefix is private
until someone adds it to that list. Callers pass keys only and are unchanged. The two moves above are now **cross-bucket**
copies: publish copies private -> public, withdraw/hold copies public -> private (`CopyObject` with the destination as `Bucket`
and `<source bucket>/<key>` as `CopySource`). Cloudflare's R2 S3 documentation lists `CopyObject` and `x-amz-copy-source` as
supported but does not say whether the source may be in another bucket; if the store refuses, `S3StorageService.copyObject` falls
back to reading the object and writing it to the destination through the API (via a temp file). Neither path has been run against
a real R2 account. The browser's presigned PUT to `quarantine/` is signed against the **private** bucket, so the bucket CORS rule
for browser uploads goes on the private bucket only. One R2 token with Object Read & Write **and** list permission on both
buckets serves both (the B-283 stray sweep lists them). Without `S3_PRIVATE_BUCKET` the service runs in single-bucket mode (the
earlier behaviour, with a start-up warning) for local development and tests only: `assertProductionEnv` refuses to start in
production when `S3_BUCKET` is set and `S3_PRIVATE_BUCKET` is missing, blank, `replace-me` or the same as `S3_BUCKET`.
Render sets `NODE_ENV=production` on staging as well, so staging is covered by the same refusal. The launch-gate steps are in
`docs/deployment.md` and `docs/launch-gate-runbook.md`.

### The automatic check (`MediaCheckService`, `PostMediaSweepService`)

The check reads the file from the **private** prefix. Images go to Rekognition `DetectModerationLabels` (an image over the API's 5 MB byte limit is downscaled **for the
check only**; the stored file is untouched). A video is sampled into frames (`MEDIA_CHECK_VIDEO_FRAME_INTERVAL_SECONDS`,
capped by `MEDIA_CHECK_VIDEO_MAX_FRAMES`, the interval widening to spread them) and **every frame is checked**. The frame times
cover the duration **measured by decoding the stored file**, always include the first and the last second, and vary per file (see
"Frame schedule" below).
Three outcomes, from configuration thresholds (`media-moderation-decision.util.ts`, a pure function):

| Outcome | Rule | Result |
|---|---|---|
| approved | every label on every frame is below the pass threshold | `status: approved`, `decisionSource: auto` |
| rejected | a label of a reject category at or above the reject threshold, on any frame | `status: rejected`, `decisionSource: auto`, reason "This file didn't meet our rules" |
| pending | anything between | stays `pending`, `decisionSource` NULL: the moderator queue |

Thresholds are **stricter for an uploader who is a minor** (`*_MINOR`). **Nothing is ever approved by default**:
Rekognition not configured -> the sweep does not run the check at all and the rows stay queued; a failure is retried
with doubling back-off (1, 2, 4 ... minutes, capped at an hour); after `MEDIA_CHECK_MAX_ATTEMPTS` the row is left
`gave_up` (pending) for a moderator. A decision is only written if no moderator decided first. A crashed worker's
10-minute lease expires and another worker takes the row over.

### Visibility (`post-media-visibility.util.ts`)

A post with **any** attached media that is not `approved` is visible to its **author only**; everyone else gets the same
404 as a post that does not exist. The fragment is ANDed into `visibleToViewer()` (feed, single post, saved posts,
comments, likes, saves, views) and applied to search, the contest entry list, the pinned entry, the Final-week
carousel and the final ranking. A contest final entry whose video is not approved by the reveal is not shown and is not
ranked at the crown.

### Deleting

- `DELETE /posts/:id` removes the media rows (cascade) and then the stored objects (best effort, after the commit).
- Anonymising an account (`AccountDeletionSweepService.anonymizeUser`) deletes the user's media rows, removes their URLs
  from the posts that survive (#341 keeps the post), and removes the objects after the commit.
- `DELETE /media/uploads/:id` (the uploader) removes one file; a contest entry's file cannot be removed (409).
- `PostMediaService.purgeUnattached` (hourly, B-259) removes **confirmed uploads never attached to a post** once older than
  `POST_MEDIA_UNATTACHED_MAX_AGE_DAYS` (default 7): objects first, then the row; a deletion failure is logged and retried next run.
  A rejected item is purged too (B-283), except for an uploader under an active hold (then it is left whole and tried again).
- Every one of these deletions of a **published** file (a key under `post-media/`, `profile-media/` or `media/`) goes through
  `StorageService.delete(key)`, which also queues the purge of the file's cached copy (see "Caching"). The callers are unchanged.
- `PostMediaService.purgeQuarantine` (hourly) removes quarantine objects older than `POST_MEDIA_QUARANTINE_MAX_AGE_HOURS` (24).
  A link never used loses its row; a confirmed upload whose original could not be deleted loses only the original — and, for a
  rejected one, its private object too (B-283).

### Remove keeps the hash (#916)

`DELETE /media/uploads/:id` (`PostMediaService.deleteOwnUpload`), same uploader only. Founder decision 2026-12-12; no counsel
review; the existing purge period is adopted. New nullable `PostMedia.removedByUserAt`.

| File when Remove is pressed | What happens |
|---|---|
| Held (pending, ready) | Hidden from the person and detached from any post. File, row and review item stay. Never purged while held. Approved later: deleted as an unattached removed upload. Rejected later: becomes the hash record. |
| Rejected (with a hash) | Stored objects deleted (same protection rule as B-283); the row stays as a **hash record**: `status` rejected, `contentHash`, `uploaderId`, `removedByUserAt`; keys, URL and post link cleared. |
| Approved, not on a post | Deleted as before. |
| In a contest or competition entry | Refused as before (409). |

A removed row is never shown to its owner (read, confirm, attach, signed links; the upload-attempt count is kept apart from the rows and a Remove does not undo it) and a hash record is never a
moderator item. The repeat check matches both kept kinds with the usual messages (same uploader only). The hash record is
deleted by `purgeUnattached` 7 days (the config above) after the Remove; a removed file is not purged while it is held.
`PostMediaObjectsService.finalizeRemoved` applies a decision to a removed file (called after every moderator and automatic
decision, and by `reconcile()` as the safety net).

### Deleting a rejected file (B-283)

`backend/b283-delete-rejected-media`; build register B-283; Decision Log #462 (g) and #464 (founder decision 2026-11-02).
**A rejected file's stored file is deleted on every path that removes its row** (and, when its uploader presses Remove, the stored file is deleted but the hash record is kept until the purge, #916): a post deleted by a live account,
`DELETE /media/uploads/:id`, the quarantine purge, the unattached purge, account anonymisation and the account purge
(`post-media-cleanup.util.ts`, `post-media.service.ts`, `AccountDeletionSweepService`, `AnonymizedRowPurgeService`).

**The protection rule** (`rejected-media-evidence.util.ts`, one place for every path). The object is NOT deleted, and the
deletion is retried later, when either holds:

1. the uploader has an **active admin hold** (a legal hold or a bad-faith hold; `findActiveAccountHold` from
   `account-hold.rules.ts`, not a copy of it); or
2. the **post** the file is attached to has a report that is **not yet closed** (`reportClosedAt`, the one closure
   predicate of the hold rules, so an open report, an appeal pending and a still-running appeal window all count).

It applies to the rejected file's private object only. A pending or approved file, a leftover quarantined original and a public
object are deleted as before.

**Why a record.** When a post or an upload is deleted its `PostMedia` row goes with it, so a skipped deletion has nothing left to
retry from. The skip is written to **`PostMediaDeferredDeletion`** (`objectKey` unique, `mediaId`, `uploaderId`, `postId`; no
foreign keys, so it outlives the account and the post) **in the same transaction as the row delete**. The purges instead leave
the whole row in place (no record needed) and try again next run.

**The daily sweep** (`rejected-media-sweep.service.ts`, `@Cron('0 0 4 * * *')`, after the 03:00 account sweep and 03:30 purge):

1. `processDeferred` — for each deferral record, deletes the object (and the record) once neither protection applies.
2. `sweepStrays` — **lists** the `private-media/`, `post-media/` and `quarantine/` prefixes and deletes every object that has
   **no `PostMedia` row**. Never: an object younger than `POST_MEDIA_STRAY_MIN_AGE_DAYS` (default 7, measured on the object's own
   last-modified time; an object with no time counts as young); an object that has a row; an object with a deferral record; an
   object whose uploader (named in the key) has an active hold; an object whose key shape it cannot attribute (counted, never
   deleted). At most `POST_MEDIA_STRAY_SWEEP_MAX_DELETES` (default 200, the cap convention of `ANONYMIZED_PURGE_MAX_PER_RUN`) per
   run. `POST_MEDIA_STRAY_SWEEP_DRY_RUN=true` only counts and logs. **A stray cannot be tied to a report** (the key names only the
   uploader and the media id), so the minimum age is the only protection a stray has against an open report.
3. `deleteUploaderObjects` — called by the account purge right after it deletes a `User` row: removes whatever is still under that
   user's media prefixes (no age limit: the account is gone), skipping an object with a row or a deferral record.

**Needs a LIST permission on the storage key** (the B-207 launch-gate step). Without it the sweep logs one plain error naming the
fix and deletes nothing; `processDeferred` and every lifecycle path still work. The same error class
(`StorageListNotPermittedError`) is raised by `S3StorageService.listObjects` for an `AccessDenied` / 403.

Logs carry counts and media ids only, never an uploader id, a key or any content.

### Media of a post removed by moderation (B-290)

`backend/b290-removed-post-media`; build register B-290; Decision Log #484, on the content-removal columns of #483
(`Post.removedByModerationAt` / `removedByReportId`, set by `content_removed` on a **post** report). Contest-entry videos are
ordinary `PostMedia` of the entry's post, so they follow exactly the same path.

| Step | When | What happens |
|---|---|---|
| **Withdraw** | Remove Content recorded (`ModerationService.actionReport`, after the commit, in the background) | `PostMediaObjectsService.withdrawForPost(postId)` calls `withdraw()` for each published file: a private copy is made from the public object and verified, `publishedAt` is cleared, the **public** object is deleted. The post is already hidden by the database read gate, so a failure only leaves an object lingering; **the reconciler is the repair** (its withdraw query now also selects files whose post is removed). |
| **Keep** | from then until closure | The **private** copy (`privateKey`) is kept as evidence. It is not reachable by any public URL. Nothing deletes it on its own. |
| **Republish** | an appeal on the removing report is **overturned**, and that report was the one that removed the post | `restoreContentRemoval` clears the removal; `republishForPost` copies the private copy back to the public prefix and `finishPublish` drops it again (back to the normal approved state, public only). The reconciler's publish query does the same on its next pass if the immediate call missed. |
| **Confirm (delete)** | the **removing report closes** | The private object is deleted, `privateKey` becomes `NULL`, and the row records `deletedByModerationAt`. **The `PostMedia` row and the `Post` stay.** |

**Approving a file whose post is removed (B-296, Decision Log #484).** Every approval path that used to publish at once now first
asks whether the post is removed (`Post.removedByModerationAt`): the **automatic check** (`MediaCheckService.apply`), a **moderator
Approve** of a pending file and a moderator **Keep** of a reported file (`PostMediaDecisionService.approve`, both branches). If it is,
the file is **approved but NOT published**: no public copy is made, `publishedAt` stays `NULL`, `finishPublish` is not called and the
private file stays where it is. Everything else about the decision (status, reports resolved, the uploader's notification) is
unchanged. The write that records publication also carries `POST_NOT_REMOVED_BY_MODERATION` **in its WHERE**, so a removal that lands
between the check and the write cannot be missed: that write matches nothing, the same approval is written without publishing, and
the copy that had been made is taken out again. When the removal is overturned `republishForPost` (or the reconciler) publishes the
approved file from its private copy. (`publishRow`, used by those two, already carried the condition.) `finishPublish` and
`reconcile` need no change. The evidence rules (`rejected-media-evidence.util.ts`) are untouched.

**Closure** is `reportClosedAt` (the one predicate of the hold rules): the appeal window lapsed (`REPORT_APPEAL_WINDOW_DAYS`, 30), or
the appeal was upheld. A report that is open, has an appeal pending, or is back to open after an overturn is **not** closed.
Because closure is always *after* a removal that was not overturned, a file whose private copy was deleted can never need to be
republished (`deletedByModerationAt` is also in the republish queries' `WHERE`).

**Confirm is step 4 of the daily sweep** (`RejectedMediaSweepService.confirmModerationRemovals`, 04:00, after the deferred
deletions and before the stray sweep). It pages candidate rows (`post` removed by a report, `privateKey` set, not published, not yet
deleted) and asks **one function** which may go: `removedMediaDeletableNow` in `rejected-media-evidence.util.ts`. That function is
the existing protection rule **unchanged** (`partitionEvidence`: the uploader has an **active admin hold** -> keep and retry next
run; the post has another **report not yet closed** -> keep) with one condition in front of it: the removing report must be closed.
It is capped like the other steps (`POST_MEDIA_STRAY_SWEEP_MAX_DELETES`, deletions plus failures per run), logs **counts only**
(deleted / waiting / failed / capped), and a delete that fails leaves the row untouched and is retried on the next run (the object
is deleted first, then the row is updated, so a failure between the two is also retried and harmless).

> **B-206 hook (OPEN under counsel):** the later evidence set-aside (statutory reporting, CSAM) is meant to plug into
> `removedMediaDeletableNow` and nowhere else: one more reason to put an item in `waiting`. Nothing else in the sweep decides
> whether a removed post's copy may be deleted.

**The author deletes the removed post before it closes.** The private copy is then evidence that has lost its row, so it follows the
B-283 rule: `evidenceKeyOf` treats it like a rejected file's private object (`post.removedByModerationAt` is set), the delete is
**not** done with the row, a `PostMediaDeferredDeletion` record is written in the same transaction, and `processDeferred` deletes it
once neither protection applies (the removing report included, because it is an unclosed report on the post until it closes).
Account anonymisation takes the same path (an account with an unclosed report on its post is held, so this is a second line of defence).

Defaults, founder-veto-able: only a **post** removal is handled (a removed comment or message has no media); the republish and the
confirm use the existing 30-day window and the existing hold; a file still published when the sweep runs waits (the reconciler
withdraws it first).

## What is stored, sent, retained and who can read it (for the DPIA drafter; NOT legal copy)

### Stored per upload (`PostMedia`, one row)

| Field | Content | Readable by |
|---|---|---|
| `id`, `sequence`, `createdAt`, `confirmedAt` | identifiers and timestamps | uploader (id, createdAt); admins via the (future) review queue |
| `uploaderId` | the uploading user | server; the uploader's own view omits it (it is them) |
| `kind`, `declaredContentType`, `declaredSize` | what the client declared | server |
| `contentType`, `byteSize`, `durationSeconds` | the PROCESSED file's type, size and (video) duration | uploader |
| `quarantineKey` | key of the unprocessed original while it exists | server only |
| `publicKey`, `publicUrl` | where the processed file is stored | uploader always; **everyone only after approval** (the API never returns the URL of a non-approved file to anyone else) |
| `status`, `decisionSource`, `decidedAt`, `decidedBy` | pending/approved/rejected, auto or moderator, when, which admin id (plain string) | uploader sees status; decidedBy/decisionSource server/admin only |
| `rejectionReason` | "This file didn't meet our rules" (auto) or a moderator's reason | uploader |
| `checkLabels` | **moderation category NAMES only** (no confidence, no image) at or above the pass threshold | server/admin only; **never returned to the uploader** |
| `checkState`, `checkAttempts`, `checkNextAt`, `checkLeaseUntil`, `checkedAt`, `checkError` | the check's bookkeeping; `checkError` is an error NAME, never content | server only |
| `postId` | the post it is attached to | uploader |
| `deletedByModerationAt` | when the private copy of a removed post's file was deleted at closure (B-290) | server only |
| `processingUntil` | confirm-in-progress lease | server only |

The processed **file itself** is also stored (object store: the private prefix until approved, the public prefix only while approved and not held) and, until it is deleted, the original in the quarantine prefix.
A reporter's optional **reason** (`PostMediaReport.reason`, at most 500 characters) is stored with the report and shown to moderators only.
Image metadata (EXIF/GPS/XMP/IPTC) and video metadata (global, stream, chapter, data tracks, embedded SEI user data) are removed before storage; the
original, which may carry them, is deleted straight after and in any case within 24 hours.

### Sent to Amazon Rekognition (`DetectModerationLabels`)

Per call: **one still image as bytes** (the photo, or one sampled frame of a video, at most 5 MB; larger images downscaled first)
and a `MinConfidence` number. **Nothing else**: no user id, no account data, no filename, no URL, no text. Region: `REKOGNITION_REGION`
(default `eu-west-1`, Ireland; Decision Log #391). Returned: moderation labels (name, parent name, confidence). **AWS terms to
check with counsel/the founder** (not decided here): whether to opt out of AWS using submitted content to improve its AI services
(the AWS Organizations "AI services opt-out policy"), and that the call is a transfer of children's images to a processor.

### Retention

| Item | Kept | Deleted when |
|---|---|---|
| Original in quarantine | seconds, normally | right after a successful confirm; otherwise by the hourly purge once older than 24 h |
| Never-confirmed upload (row + object) | up to 24 h | the purge |
| Processed file + `PostMedia` row | while the post exists | post deleted (objects removed by the app); uploader deletes it; account anonymised. A **rejected** file's private object goes too (B-283), unless the uploader is under an active hold or the post has an unclosed report: then it waits in `PostMediaDeferredDeletion` |
| Confirmed upload never attached to a post | 7 days (`POST_MEDIA_UNATTACHED_MAX_AGE_DAYS`) | the hourly unattached purge (a rejected one too, unless the uploader is held) |
| `checkLabels`, `rejectionReason`, decision fields | with the row | with the row. **No separate retention clock exists** (OPEN: see the report) |
| A removed post's media (B-290) | public copy withdrawn at removal; the **private** copy is kept | when the removing report closes (appeal window lapsed or appeal upheld), unless the uploader is under an active hold or another report on the post is open: then it waits. The row and the post stay (`deletedByModerationAt`) |
| A rejected file | stays in the **private** prefix while its row exists; deleted with its row / post / upload / account (B-283); a stray with no row is deleted by the daily sweep once older than `POST_MEDIA_STRAY_MIN_AGE_DAYS` (7) | protected by an active hold or an unclosed report on its post; statutory reporting / evidence beyond that is OPEN under counsel (B-206) |
| Edge purge queue (`EdgePurgeRequest`) | one row per deleted published file: its public address (`<S3_PUBLIC_BASE_URL>/<key>`, which contains the account id and the file id) and counters; **no other personal data** | the row is deleted as soon as Cloudflare accepts the purge, and in any case **24 hours** after it was queued (unsent, with one counted error line). The 7-day edge limit is the backstop after that |

### Who can read what

- **Uploader**: their own rows (status, reason, url, type, size, duration, postId) and a short-lived signed `viewUrl` to the file's current object (private while under review or rejected, public once approved; 5 minutes, never stored), never `checkLabels`. `url` is the file's *public* URL: it only works once approved. The same `viewUrl` appears on the author's own post media (`media[].viewUrl`) for files that are not public yet.
- **Other users**: the URL only of a file attached to a post they can see, i.e. only after approval. They can never list or read another user's `PostMedia`.
- **The object store**: a pending, held or rejected file sits in the **private** prefix, not fetchable by a public URL (subject to the
  deployment caveat above); only an approved, un-held file is in the public prefix. This supersedes the w14 note that a processed file
  sat in the public prefix before approval.
- **Admins**: moderators and superadmins read the review queue through `/admin/media-review` (see "The review queue" below); that module returns the uploader's public name and id, never an email, a short-lived signed view link to the file's current object, and reporters' optional reasons (never who wrote them). **A minor's items need a child-safety-vetted admin** (B-258).
- **Rekognition (AWS)**: only the still image(s) described above, for the duration of the call.

## The review queue (B-037, `backend/w15-media-review-queue`)

Server half; the admin screen and the web report control are FC10. Routes live in `modules/admin-media-review/` (moderator,
superadmin) and `post-media-report.controller.ts` (users).

**What is in the queue.** Only (a) pending files the automatic check left uncertain, gave up on, or never ran for
(`reviewEnteredAt` set, `reviewEntrySource = 'auto_check'`), and (b) approved files users have reported (`reportCount > 0`).
A file the check approved or rejected on its own is never here; a file still waiting for its check is not either. With the check
**not configured at all**, an upload that has waited `MEDIA_REVIEW_UNCHECKED_AFTER_MINUTES` (default 30) is sent to the queue so
it is not stuck forever; it is still never approved by default.

**Moderator routes** (`AdminJwtAuthGuard` + `AdminRolesGuard('moderator','superadmin')`):

```
GET  /admin/media-review?status=pending|approved|rejected&source=auto_check|user_report&order=newest|oldest&limit&cursor
GET  /admin/media-review/stats?days=7        counts over a window: autoApproved, autoRejected, sentToReview, reported, decidedByModerator
GET  /admin/media-review/:id                 one item that has been in the queue (404 otherwise)
POST /admin/media-review/:id/approve         pending -> approved;  approved-with-reports -> KEPT (hold lifted, uploader not told)
POST /admin/media-review/:id/reject  {reason}  pending or reported-approved -> rejected; reason required, 1 to 300 characters
```

`status=pending` (the default) means "waiting for a decision". A decision is one transaction: the status (guarded in the
`WHERE`, so two moderators acting at once cannot both win), the resolution of the open reports, and the uploader's `Notification`
for a REJECTION only (`post_media_rejected`, `payloadRefId` = the media id, reason NOT copied). A passing check is silent: no
`post_media_approved` row is written, and old ones are left out of the list, the unread count and read-all. A repeat or a decided item is
`409 already_decided`; an item the check has not finished with is `409 not_in_review_queue`. The admin action log
(`media.approved`, `media.rejected`, target `post_media`) is written after the commit. The automatic check writes the same
rejection notification when it rejects on its own, and nothing when it approves.

**What a moderator sees:** the uploader's public name and id (never email or real name), kind, size, age, why it is here
(`sources`), the check's category labels, the open report count, and a 5-minute signed view link
(`DirectUploadStorageService.createDownloadUrl`; if storage is down the item comes back without a link). Never any reporter.

**Reviewers of minors' media (B-258; Decision Log #430 item 3).** Where the uploader is a minor, listing, opening, approving and
rejecting require the admin to be **child-safety vetted** (`AdminUser.childSafetyVetted`, read fresh from Postgres on every call by
`isAdminChildSafetyVetted`, the one rule `ModerationService` also uses; applies regardless of role). A non-vetted admin does not see a
minor's items in the list and gets the **same 404** as a missing id by id or on a decision (never a 403, so nothing leaks). The
statistics card counts stay accurate and are counts only.

**User report** `POST /media/:id/report` (`JwtAuthGuard` + `GuardianConsentGuard`): the file must be approved, attached to a post
the reporter can see right now, and not already held; your own file is `400 cannot_report_own_media`; anything else the reporter
cannot see (pending, rejected, unattached, hidden, a blocked pair either way, unknown id) is the same 404. One report per user per
item, ever (a repeat is `200 { alreadyReported: true }`). The item enters the queue on the first report and stays **visible**; when
the open report count **of qualifying reporters** reaches `MEDIA_REPORT_HIDE_THRESHOLD` (default 3 distinct reporters, 0 = never; see "Which reports count" below) `hiddenPendingReview` is
set and the item and its post are hidden from everyone but the author (`POST_MEDIA_ALL_APPROVED` in
`post-media-visibility.util.ts`) until a moderator decides; **a newly held file is also moved back to the private prefix**.
**Per-account daily limit (B-258):** at most `POST_MEDIA_REPORT_DAILY_LIMIT` reports (default **20**, a founder-veto-able default) in any
rolling 24 hours, counted from the report records; over it, `429` with the stable code `media_report_daily_limit`. The hold
threshold (3) is unchanged. **Optional reason (B-259):** the body may carry `{ reason }`, trimmed, at most 500 characters (a blank
reason is stored as none); it is stored with the report and shown to moderators only (`reportReasons` on the review item).

**The uploader's own view of a rejection** is the existing `GET /media/uploads/:id` (status, `rejectionReason`); anyone else gets 404.

Open points and the defaults chosen: `docs/backend-w15-review-queue-report.md`.

## Configuration

All in `.env.example` and `render.yaml` (both services): `POST_MEDIA_*` limits, `FFMPEG_PATH`/`FFPROBE_PATH`,
`REKOGNITION_*`, `MEDIA_CHECK_*` thresholds, and (B-037) `MEDIA_REPORT_HIDE_THRESHOLD`, `MEDIA_REVIEW_UNCHECKED_AFTER_MINUTES`, and (B-258, B-259) `POST_MEDIA_REPORT_DAILY_LIMIT` (default 20), `POST_MEDIA_UNATTACHED_MAX_AGE_DAYS` (default 7), and (B-283, all founder-veto-able) `POST_MEDIA_STRAY_MIN_AGE_DAYS` (7), `POST_MEDIA_STRAY_SWEEP_MAX_DELETES` (200), `POST_MEDIA_STRAY_SWEEP_DRY_RUN` (false). Human steps before it works in production: R2 bucket + keys and a **CORS rule
allowing PUT from the web app origin** (B-207, B-090), ffmpeg/ffprobe on the host (not on Render's native Node runtime), an AWS
account and a `rekognition:DetectModerationLabels` IAM user, optionally a bucket lifecycle rule expiring `quarantine/` after 1 day
as a backstop to the purge. **B-283: the R2/S3 key must be allowed to LIST objects** (a founder step at the launch gate, B-207;
Cloudflare's "Object Read & Write" token permission is believed to include it, not re-checked against Cloudflare's documentation).
**Edge purge (Decision Log #945):** `EDGE_PURGE_ZONE_ID` and `EDGE_PURGE_API_TOKEN`, both set by hand (`sync: false` in `render.yaml`, both
services); production and staging refuse to start when `S3_PUBLIC_BASE_URL` is a real address and either one is missing. See "Caching".

## Uploads switch (B-306; Decision Log #501, #462 (g))

`MEDIA_UPLOADS_ENABLED` (`src/media-uploads/`) is the one switch for user uploads of images and video. In production
(`NODE_ENV=production`, which Render sets on staging too) uploads are OFF unless the value is exactly `true`; in any other
environment they are ON unless it is exactly `false`. The rule lives in ONE function, `isMediaUploadsEnabled`
(`media-uploads.switch.ts`); `MediaUploadsSwitchService` reads it through `ConfigService` on every call, and
`MediaUploadsEnabledGuard` is the only gate. When off, these routes answer `403 { code: 'media_uploads_disabled' }`
BEFORE any storage call or database write (the guard is first in the route guard list, ahead of consent, email and profile
checks and ahead of multipart parsing):

- GATED here: `POST /media/uploads` and `POST /media/uploads/:id/confirm`.
- GATED in the users module: `POST /users/:id/avatar` and `POST /users/:id/cover`.
- NOT gated: `GET` and `DELETE /media/uploads/:id`, `POST /media/:id/report`, the staff route `POST /admin/media/upload`, every
  read of existing media, `DELETE /users/:id/avatar` and `/cover`, and post creation without media. `POST /posts` and the
  contest final entry take a `mediaId` from an upload that already exists, so with the switch off they can only use media
  uploaded earlier; the contest final entry (`POST /contest/final-entry`) needs a video uploaded through `POST /media/uploads`,
  so it needs no gate of its own and cannot take new entries while the switch is off.

One warning is logged at start-up while uploads are off; the boot is never refused. The founder sets the value to `true` in
Render by hand at the launch gate. It is the off switch for uploads; the launch condition is in the launch-gate runbook (step 8.7) and Decision Log #524, and counsel's question list is not a condition (`render.yaml`, `docs/deployment.md`).

## Not built here

The frontend switch to `viewUrl` (apps/web still reads `url`; B-260); CSAM and statutory reporting for rejected files, and evidence retention beyond an active hold (B-206, OPEN under counsel);
HEIC conversion; direct-message media (`Message.mediaUrl` is **removed from the API** by B-259 — the send-message DTO, controller and
service no longer accept or return it, so a message is text only until DM upload exists; the database column is deliberately left);
admin article/cover media (`MediaAsset`, the admin-only path: it keeps its own tables and routes but now uses this pipeline's checks and re-encode, see the end of this README); avatars and covers (they have their own pipeline).
The AWS account, IAM user and AWS AI-services opt-out are founder-owned launch steps and are NOT done here.

## Suspected illegal imagery: protection (B-206, `backend/suspected-illegal-imagery-path`)

A file a vetted admin has set aside as suspected illegal imagery (module `suspected-illegal-media`) is PROTECTED by the one
evidence rule in `rejected-media-evidence.util.ts`: while its `SuspectedIllegalMedia` record is `set_aside`, or
`now < preserveUntil` (`SUSPECTED_MEDIA_PRESERVE_DAYS`, default 365). The record matches by `mediaId` and `objectKey`, so
protection survives the `PostMedia` row being deleted. **This supersedes "a rejected file is deleted on every path" for
those files only.** Paths that honour it: post deleted, upload deleted, quarantine purge, unattached purge, account
anonymised, account purged, B-290 closure deletion, stray sweep (counted as `skippedSetAside`). A held-back deletion is
written to `PostMediaDeferredDeletion` and finished by `processDeferred` once protection ends. Set-aside itself reuses
`PostMediaDecisionService.rejectForSetAside` and the existing generic rejection reason; nothing new is sent to the user.
Config: `SUSPECTED_MEDIA_PRESERVE_DAYS` (`post-media.config.ts`).

**Profile pictures and covers (`backend/suspected-illegal-profile-images`).** The same rule and the same
`PostMediaDeferredDeletion` table now protect a set-aside profile picture or cover (record `kind` `profile_avatar` /
`profile_cover`, `mediaId` = the profile item id, `postId` null). The profile paths that remove a stored object (replace,
delete, anonymise, minimise, the publish step's private-original delete, the rejection's discard of a withdrawn copy) call
`users/profile-image-evidence.util.ts`, which asks `suspectedMediaUnderProtection`; `processDeferred` finishes the
deferrals. See `suspected-illegal-media/README.md` for the path table. There is no stray-object sweep under
`private-profile/`. Protection is file-level only: it does not stop the person deleting their picture or account.

## Limits, caching and counting (media hardening)

`claude/w3-d-media-and-video`. Every default below is an adopted, founder-veto-able default; each has an environment variable
(`.env.example`, both services in `render.yaml`).

### Frame schedule (`sampleFrameTimes`, `MediaCheckService.evaluate`)

The check no longer samples the middle of each fixed slice, and no longer trusts the stated duration. It (1) measures the real
duration by decoding the stored file (`MediaProcessor.measureDecodedDuration`, `ffmpeg ... -f null` and the progress report),
(2) takes one sample per `MEDIA_CHECK_VIDEO_FRAME_INTERVAL_SECONDS`, capped at `MEDIA_CHECK_VIDEO_MAX_FRAMES` and never fewer than
two for a clip longer than a second, (3) always puts one sample in the first second and one in the last second, and (4) puts one
sample at a varying position inside each slice of the rest. The positions come from a generator seeded with the file's content
hash (`PostMedia.contentHash`, or the row id if there is none), so a re-check of the same file takes the same frames and another
file takes different ones. If the duration cannot be measured the check is recorded as a failure (retried, then a moderator): it
is never approved on a guess. A time near the very end that yields no frame is retried once a second earlier.

### Video re-encode (`FfmpegMediaProcessor.stripVideo`)

The published file is always a full re-encode, never a stream copy: MP4 and MOV as H.264 (`libx264`, CRF 21, `veryfast`) and AAC
160k, WebM as VP9 (CRF 30) and Opus 128k. Same container and frame rate as the source, picture size unchanged except that an odd
dimension is rounded down to an even one (the encoder needs even sizes). Global, stream and chapter metadata, data, subtitle and
extra tracks are dropped, SEI NAL units are removed from the H.264 stream (`filter_units=remove_types=6`, which also removes the
encoder's own settings message) and closed-caption data is not lifted. The encoder's own `encoder` stream tag (`Lavc libx264`) is
still written by this ffmpeg build; it names the tool, not anything from the source. The quality settings are a choice made here (a
copy has no quality of its own); they are the first thing to tune if sizes or speed need to change.

### Limits on uploads (`media-upload-limiter.service.ts`, Redis)

| Limit | Default | Behaviour |
|---|---|---|
| Upload attempts | `POST_MEDIA_UPLOAD_RATE_LIMIT_MAX` 30 per `POST_MEDIA_UPLOAD_RATE_LIMIT_WINDOW_SECONDS` 3600 | Counted when a link is asked for and **kept when the upload is discarded, removed or purged**; only a link that could not be issued at all gives its slot back. Before, the throttle counted upload rows, so discarding one undid it. Over the limit: 429 `upload_rate_limited` (unchanged). |
| Confirms at once | `POST_MEDIA_CONFIRM_CONCURRENCY` 1 per account | A second confirm while one runs: 429 `media_confirm_busy`; the upload stays confirmable. The slot is leased for the length of the processing claim (10 minutes), so a dead process cannot hold it. |
| Videos per hour | `POST_MEDIA_VIDEO_CONFIRMS_PER_HOUR` 3 per account | Counted when ffmpeg is about to start. Over it: 429 `video_confirm_limit`; the file is kept and the same confirm works once the hour has room. |
| ffmpeg run time | `POST_MEDIA_FFMPEG_TIMEOUT_SECONDS` 180 | The re-encode and the duration measurement are killed (SIGKILL) at the limit. The upload is discarded with 400 `video_processing_timeout`; the partial output is removed (the processor deletes it, and the confirm removes its whole temp directory in a `finally`). |

Redis unreachable: a generic 503 and a Sentry report, nothing is started (the same convention as `follow-pacing.service.ts`).

**One upload link, one file.** The link is signed for the exact key, content type and length. Beyond that, the confirm reads the
quarantined object **tied to the version that was measured** (`HEAD` returns its `ETag`; the read sends `If-Match`): an object
written again between the size check and the read is refused by the store, the upload is discarded, and the file that is checked
and stored is the file that was measured. A PUT after the confirm has finished touches only the quarantine object, which nothing
reads again (the row is `ready`) and the purge removes. A link that is made strictly single-use needs a conditional write
(`If-None-Match: *`) signed into the link and allowed by the bucket's CORS rule; that is not done here.

### Caching (`storage/storage-prefixes.ts`, `S3StorageService`, `EdgePurgeSweepService`)

Every object is written with `Cache-Control`: published keys (`post-media/`, `profile-media/`, `media/`; each key contains a
unique id and is never reused for different bytes) get `public, max-age=31536000, immutable`; everything else (the private
prefixes, quarantine, exports, identity documents) gets `no-store`. A copy replaces the metadata, so publish and withdraw set it
on the destination too. Deleting an object from the bucket does not remove a copy the edge cache already holds, so a deletion of a
published file also purges that copy.

**Purge on delete (Decision Log #945).** `S3StorageService.delete(key)` is the one place every deletion of a stored file goes through
(withdraw, reject, post delete, avatar and cover replacement, account anonymise and purge, the sweeps, admin media); no caller changed.
For a **published** key, when purge is on, it first records the file's public address (`<S3_PUBLIC_BASE_URL>/<key>`, exactly what
`upload()` returns, no query string) in the `EdgePurgeRequest` table, then deletes the object as before.

The purge of that one address covers every way of asking for a file because the media host reduces every request to the one plain
address (steps 12 to 14 of `docs/deployment.md`: query strings dropped, URL Normalization, encoded slashes blocked), with the edge
limit of one day as the backstop. These are Cloudflare settings, not code, so a change to them must be followed by the checks in the
promotion list.

- **Recorded before the delete**, so a crash between the two cannot lose the request. A purge for an object whose delete then failed is
  harmless. If recording fails, that is logged (no address) and the delete still happens; the delete's own errors reach the caller exactly as before.
  A purge problem never stops or fails a deletion.
- **Private keys are never recorded.** With `S3_PUBLIC_BASE_URL` unset or a placeholder, or without both `EDGE_PURGE_ZONE_ID` and
  `EDGE_PURGE_API_TOKEN`, nothing is recorded and nothing is done. `DirectUploadStorageService` and the development storage need no purge.
- **The same address twice is one row** (`url` is unique).
- **The worker** (`EdgePurgeSweepService`, every minute) claims due rows with a guarded update on `nextAttemptAt` (so two instances could
  never send the same row; there is one today) and sends them to Cloudflare in batches of at most 30 addresses:
  `POST https://api.cloudflare.com/client/v4/zones/<EDGE_PURGE_ZONE_ID>/purge_cache` with `{"files": [...]}`, `Authorization: Bearer
  <EDGE_PURGE_API_TOKEN>`, 10 second timeout. At most 10 batches (300 addresses) per run; the rest go in the next minute.
- **Success** (HTTP 2xx and `"success": true`): the rows are deleted. **Anything else** (network error, timeout, 429, 5xx, `success:
  false`): `attempts` goes up by one, `nextAttemptAt` moves out by a backoff (1 minute, then doubling, at most 1 hour), the rows stay, and
  the run stops (the rows not yet tried stay due). A 4xx other than 429 (a wrong token or zone) is treated the same way and also logs
  **one error line per run with the status code only**.
- **Giving up:** a row older than 24 hours that was never purged is deleted, with one error line giving the count. The 7-day edge limit
  (founder step 1 below) is the backstop after that.
- **Logs** carry counts only, one line per run and only when something was sent or failed. No address (it contains an account id), and the
  token and the zone id are never logged, never put in an error message and never sent to Sentry (an error's own text is not logged either,
  because a network error can quote the request address).
- **Data:** the queue holds no personal data beyond the ids inside the media address, and every row is gone after success or after 24 hours
  (see the Retention table).

### Which reports count (`post-media-report.service.ts`)

Every report is stored (`PostMediaReport`), raises `reportCount`, enters the moderator queue and shows its reason to moderators,
whoever sent it. Only a report from an account whose email is verified (`User.verificationStatus = 'verified'`) and that is at
least `MEDIA_REPORT_MIN_ACCOUNT_AGE_DAYS` (3) days old counts toward `MEDIA_REPORT_HIDE_THRESHOLD` (3, unchanged). One report per
reporter per item (unique in the database), and never against the reporter's own file (400 as before; also excluded when
counting). The existing per-account daily limit (`POST_MEDIA_REPORT_DAILY_LIMIT`, 20) is unchanged. **Per-author cap:** when an
author already has `MEDIA_REPORT_AUTHOR_HIDE_CAP_PER_DAY` (5) files that are held by reports and have an open report filed in the
last 24 hours, a further file is not held automatically: it stays visible and waits in the queue for a moderator. (The held time is
read from the open reports, since `PostMedia` records no "hidden at" time; a file a moderator has decided stops counting.)

### The staff media library (`modules/media`)

`POST /admin/media/upload` now goes through the same steps as a member upload: the type is read from the file's first bytes (the
declared type is only a hint and must agree in kind), images are re-encoded with no metadata under the pixel guard (GIF is still
accepted and re-encoded frame by frame), videos get the same probe, duration limit (`POST_MEDIA_VIDEO_MAX_SECONDS`, 120) and full
re-encode, the content type and extension come from the checked file, and the processed file is written to a private key
(`private-admin-media/<admin id>/...`), copied to the public key (`media/<admin id>/...`), verified by size, and the private copy is
deleted before the row is recorded. File types and the 50 MB size limit are unchanged. Staff uploads are not sent to the automatic
moderation check.

### Founder steps for the bucket and the edge (dashboard only, no code)

1. **Edge cache rule** (Cloudflare, the zone that serves `media.soccernity.com`): a Cache Rule for hostname `media.soccernity.com`,
   "Eligible for cache", Edge TTL "Use cache-control header if present", Browser TTL "Respect origin". The edge is capped at
   1 day with an Edge TTL override so a missed purge heals itself.
2. **Purge when media is withdrawn or removed is automatic** (Decision Log #945). Every deletion of a published file queues a purge of
   `https://media.soccernity.com/<key>` (or the staging host) and a worker sends it to Cloudflare within about a minute (see "Caching"). What
   you do by hand, once per environment: create a Cloudflare API token with exactly **Zone, Cache Purge, limited to the soccernity.com
   zone, and nothing else**, and set `EDGE_PURGE_ZONE_ID` and `EDGE_PURGE_API_TOKEN` on that environment's API service in Render
   (`docs/deployment.md`, step 7 of "Manual steps that stay human"). The API refuses to start without them once `S3_PUBLIC_BASE_URL` is set.
   **The manual Custom Purge by URL stays as an emergency tool** (Caching, Configuration, Custom Purge, by URL; purge by prefix is an
   Enterprise feature, "Purge Everything" works on every plan but empties the whole cache), for a file that must go at once or for a
   request the queue gave up on after 24 hours (the error line "gave up on N request(s)" says that happened).
3. **Lifecycle rules on the PRIVATE bucket** (`S3_PRIVATE_BUCKET`, Settings, Object lifecycle rules, "Delete uploaded objects"
   after **2 days**): prefix `quarantine/` (abandoned uploads; the hourly purge removes them after 24 hours, this is the backstop)
   and prefix `private-admin-media/` (a staff upload's private copy, deleted right after it is published; this catches one left by
   a crash, which the stray sweep does not list). Do **not** put a rule on `private-media/`: files under review live there.
