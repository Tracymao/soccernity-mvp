# Media upload fixes and the feed video replay cap (Decision Log #914, register Section 455)

Branch `claude/stoic-volta-uvp23u` (prompt: three media-upload problems and a feed replay cap), one pull request into `main`, not merged by the agent. Numbers taken: `main` held Decision Log #913 and register Section 454 (A22-B). Others may renumber.

## 1. "Choose another file" opens the picker

- `useMediaUploads` now holds an opener per kind (`registerPicker`) and a `chooseAnother(key)` that calls the opener of the item's own kind (video item: video input; picture item: picture input) **synchronously inside the click**, then removes the failed item. Nothing is awaited before `input.click()`.
- `MediaAttachButtons` registers its two inputs; `MediaUploadStatus` and the Week 4 final entry (`FinalWeekPanel`) pass `uploads.chooseAnother` to the tray. The final entry's hidden video input is now always mounted (it used to exist only while the tray was empty, so there was nothing to open).
- Composers covered: the Community post box and its contest-entry mode (`PostComposer`), Bants rooms (`BanterRoomPage`), and the Week 4 final entry (`FinalWeekPanel`). **There is no comments composer that uses `MediaAttach`**: comments take text only, so nothing to change there.

## 2a. Under review

- New phase `underReview`. After 20 s (`UNDER_REVIEW_AFTER_MS`) in `checking` with no decision the item switches to it; polling continues every 10 s (`UNDER_REVIEW_POLL_INTERVAL_MS`; `checking` still polls every 3 s). A decision found later replaces the phase with the normal approved or not-approved state. A poll that still says pending never moves an under-review item back to `checking`.
- Actions: **Remove** (deletes the upload on the server, as before) and **Post without it** (the draft forgets the file; nothing is deleted, the file stays in the moderator queue). The Post button is not disabled by an under-review item. An under-review item is left out of `mediaIds`, so it is never attached to a post; the server rule that only approved media is shown is unchanged.
- Week 4 final entry: only **Remove** is offered (the entry needs its video, so "Post without it" makes no sense), and because the video is now left out of `mediaIds` while under review, the entry can be submitted again once the video is approved. Before this change a still-checking video could be submitted and stayed hidden until approved; that still holds for the first 20 s only.
- Behaviour note: an item still in its first 20 s of `checking` keeps attaching exactly as before.

## 2b. Repeat uploads, same uploader only

- `PostMedia.contentHash` (nullable SHA-256 hex) and an index on `(uploaderId, contentHash)`. Migration `20261214140000_post_media_content_hash` (additive; rollback in its header). **Not run against any database**; only `prisma generate` was run locally.
- The server computes the hash in `confirmUpload` from the **processed bytes it is about to store** (the metadata-stripped image buffer or the stripped video file), never from anything the client sends. It does this before the file is written to the private prefix.
- If the same uploader already has a record with that hash that is `pending` and `ready` (held) or `rejected`, the confirm is refused with **409** and a distinct code, the new row and its quarantine original are discarded, and nothing is queued, so **no moderator review item is created**. Held wins over rejected when both exist. Approved matches are allowed.
  - `duplicate_media_held`: "This file is already under review. Choose a different one or wait for the decision."
  - `duplicate_media_rejected`: "This file wasn't approved before. Choose a different one."
- The query is scoped to `uploaderId`. **Cross-user repeat detection is deliberately not built**: no match across users, no shared list. That is gated by the B-206 counsel work.
- The web tray shows both with the same "Choose another file" fix.

### What happens on Remove (needs a founder decision)

`deleteOwnUpload` deletes the **whole `PostMedia` row** (`tx.postMedia.delete`), so the hash goes with it. After Remove, the same file is accepted again. The practical consequences:

- A **rejected** file: the tray forces Remove before the post can go out (`blocked`), so in normal use the rejected record is gone before the person picks a file again. The rejected-duplicate refusal therefore only fires when the record still exists, for example the person closed the page or changed tab without pressing Remove (the row stays until the unattached purge) or picked the same file twice in a row.
- A **held** file: it matches until the person presses Remove. **Post without it** keeps the record, so the refusal still works after it.
- A row removed because it failed validation is already deleted at confirm time (`discard`) and never had a hash.

No workaround was added (no separate hash table, no soft delete). Options for the founder: (a) leave it as built; (b) keep a small per-uploader hash record that outlives Remove, which needs a new table and a retention decision for counsel (it would hold a fingerprint of a rejected file after the person deleted it); (c) make Remove soft for held and rejected files. A test pinned today's behaviour. **Superseded by Decision Log #916 (register Section 457): Remove now keeps the hash; see `post-media-remove-keeps-hash.spec.ts`.**

## 3. Feed videos stop after 3 plays

`VideoPlayer` in feed mode no longer sets `loop`. The ended handler counts plays (`FEED_MAX_PLAYS = 3`: the first play plus two automatic replays), restarts from 0 for the first two, and on the third stops on the existing ended state with "Replay video". The count resets when the video goes under 30% in view and when Replay is pressed. Autoplay at 60%, reduced motion, data-saver and non-feed mode are untouched. The pause that comes just before an automatic replay is not rendered, so the play glyph does not flash between plays.

## New user-facing strings

None carry `[COPY PENDING LEGAL REVIEW]`: this code currently tags none (the manifest is empty after R108 and TRN-3D1) and the tray's wording is functional, so they are untagged; `pendingCopyManifest.test.ts` still passes. Existing tags were left alone.

- "Under review" (heading) and "A moderator is checking this file. It won't appear on your post until it's approved."
- "Post without it" (button). "Remove" is the existing string.
- "That file is already under review" and "That file wasn't approved before" (tray headings).
- Server messages above (`duplicate_media_held`, `duplicate_media_rejected`).

## Checks run (single worker, targeted)

- `apps/web`: vitest on `VideoPlayer`, `MediaUploadFixes`, `PostComposer.media`, `useMediaUploads`, `FinalWeek*`, `BanterRoomPage`, `pendingCopyManifest`, `noDeveloperNotes`; `tsc --noEmit`; eslint on the touched folders.
- `services/api`: jest on `post-media-duplicate.spec.ts` and `post-media.service.spec.ts`; `tsc --noEmit`; eslint on `src/modules/post-media`.
- Not run: the full suites, e2e, integration, root `npm test`, a release build, the migration. `npm ci --ignore-scripts` was needed first (no `node_modules` in the container).
