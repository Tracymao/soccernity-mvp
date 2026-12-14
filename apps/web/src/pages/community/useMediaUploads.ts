// The upload state machine behind the composer's attach controls and the Week 4 final-entry upload
// (FC10, B-240; Decision Log #419; Figma pass Q composer frames 01-11 and final-entry frames 01-05).
//
// One item per chosen file:
//   uploading  the server issued a one-time link and the browser is sending the file (progress, Cancel)
//   checking   confirmed: stored, metadata stripped, waiting for the automatic check or a moderator.
//              Only the uploader can see it. Polled (GET /media/uploads/:id) until it is decided.
//   approved   other people can see it once the post is out
//   underReview  still undecided after UNDER_REVIEW_AFTER_MS (20 s): the automatic check was not sure, so a
//              moderator decides. Polled more slowly. It is never attached to a post unless approved, and it does
//              not block Post: the person can Remove it or "Post without it" (the file stays under review, the
//              draft forgets it). A later decision (approved or rejected) is picked up by the same polling.
//   rejected   a reason is shown; the file must be removed before the post can go out
//   error      the upload itself failed (network, too large, wrong type, too long); Try again
//
// A post can be published when no item is `uploading`, `rejected` or `error`. A `checking` or `approved` file
// attaches (a file still in its first 20 seconds of checking: the post is then visible to its author only until
// the file is approved, services/api post-media-visibility.util.ts). An `underReview` file is left off the post.
//
// "Uploads aren't available right now" (Figma state 11) is the server saying uploads are off, in either of its two
// forms: 503 `uploads_unavailable` (no object store) or 403 `media_uploads_disabled` (the MEDIA_UPLOADS_ENABLED
// switch, off by default in production, B-306). Either can arrive from the link request or from the confirm step:
// the attach controls are disabled for the rest of the session and a plain text post still works.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PostMediaApiError,
  confirmUpload,
  createUpload,
  deleteUpload,
  getUpload,
  isSupportedUploadType,
  isUploadsOffError,
  putFile,
  POST_MEDIA_CODES,
  UNSUPPORTED_FILE_MESSAGE,
  type PostMediaKind,
  type PostMediaView,
} from "../../api/postMedia";

export type UploadPhase = "uploading" | "checking" | "underReview" | "approved" | "rejected" | "error";

export interface UploadItem {
  key: string;
  name: string;
  kind: PostMediaKind;
  /** An object URL for a picture's thumbnail, or null (videos, and environments without object URLs). */
  previewUrl: string | null;
  phase: UploadPhase;
  /** When the item entered "checking" (ms since epoch); drives the switch to "underReview". */
  checkingSince: number | null;
  /** 0..1 while uploading. */
  progress: number;
  /** True between the end of the PUT and the end of the server's processing. */
  processing: boolean;
  /** The server's id once a link was issued. */
  id: string | null;
  rejectionReason: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  /**
   * Which attach button the file came from (the picture button or the video button), or null when the caller
   * did not say. "Choose another file" uses it when the file's own type says nothing (Decision Log #927).
   */
  source?: PostMediaKind | null;
  /**
   * False when the file's own type is neither a picture nor a video (a PDF, a file with no type), so `kind` is
   * only a guess. Missing or true: `kind` is real. "Choose another file" opens the chooser of `kind` then.
   */
  kindKnown?: boolean;
}

interface Options {
  accessToken: string;
  /** "video" = the final entry: exactly one video, no pictures. */
  only?: PostMediaKind;
  /** Most pictures per post (the server's own limit is 10). */
  maxImages?: number;
}

export const POLL_INTERVAL_MS = 3000;
/** How long a file may stay in "checking" with no decision before it is shown as under review. */
export const UNDER_REVIEW_AFTER_MS = 20_000;
/** How often an under-review file is polled (a moderator decides, so there is no point asking every 3 s). */
export const UNDER_REVIEW_POLL_INTERVAL_MS = 10_000;
const TICK_MS = 1000;

let counter = 0;
function nextKey(): string {
  counter += 1;
  return `upload-${counter}`;
}

function kindOf(file: File): PostMediaKind {
  return file.type.startsWith("video/") ? "video" : "image";
}

/** True when the file's own type says it is a picture or a video (image/*, video/*), even an unsupported one. */
function hasMediaType(file: File): boolean {
  const type = file.type.trim().toLowerCase();
  return type.startsWith("image/") || type.startsWith("video/");
}

function makePreview(file: File, kind: PostMediaKind): string | null {
  if (kind !== "image" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return null;
  try {
    return URL.createObjectURL(file);
  } catch {
    return null;
  }
}

function revoke(url: string | null) {
  if (url && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
}

function fromView(view: PostMediaView): Pick<UploadItem, "phase" | "rejectionReason" | "checkingSince"> {
  if (view.status === "approved") return { phase: "approved", rejectionReason: null, checkingSince: null };
  if (view.status === "rejected") return { phase: "rejected", rejectionReason: view.rejectionReason, checkingSince: null };
  return { phase: "checking", rejectionReason: null, checkingSince: Date.now() };
}

export function useMediaUploads({ accessToken, only, maxImages = 10 }: Options) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [uploadsUnavailable, setUploadsUnavailable] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const itemsRef = useRef<UploadItem[]>([]);
  itemsRef.current = items;
  const files = useRef(new Map<string, File>());
  const controllers = useRef(new Map<string, AbortController>());
  const mounted = useRef(true);
  // The file inputs of the attach buttons register an opener here, one per kind, so "Choose another file" in
  // the tray can open the right picker (a video item opens the video input, a picture item the picture input).
  const pickers = useRef<Partial<Record<PostMediaKind, () => void>>>({});
  const lastPolled = useRef(new Map<string, number>());

  const patch = useCallback((key: string, change: Partial<UploadItem>) => {
    if (!mounted.current) return;
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...change } : item)));
  }, []);

  const removeLocal = useCallback((key: string) => {
    const item = itemsRef.current.find((i) => i.key === key);
    revoke(item?.previewUrl ?? null);
    files.current.delete(key);
    if (mounted.current) setItems((current) => current.filter((i) => i.key !== key));
  }, []);

  const run = useCallback(
    async (key: string) => {
      const file = files.current.get(key);
      if (!file) return;
      const controller = new AbortController();
      controllers.current.set(key, controller);
      patch(key, { phase: "uploading", progress: 0, processing: false, errorCode: null, errorMessage: null });
      let issuedId: string | null = null;
      try {
        const link = await createUpload(accessToken, { contentType: file.type, size: file.size });
        issuedId = link.id;
        patch(key, { id: link.id });
        await putFile(link, file, (fraction) => patch(key, { progress: fraction }), controller.signal);
        patch(key, { processing: true, progress: 1 });
        const view = await confirmUpload(accessToken, link.id);
        patch(key, { processing: false, ...fromView(view) });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return; // Cancel removes the item itself
        if (isUploadsOffError(err)) {
          if (mounted.current) setUploadsUnavailable(true);
          // Nothing the person can use was stored; drop the item rather than leave a failed card behind. If a
          // link had already been issued (the switch went off between the two steps), clean that upload up too
          // -- DELETE is not gated by the switch.
          if (issuedId) void deleteUpload(accessToken, issuedId).catch(() => undefined);
          removeLocal(key);
          return;
        }
        patch(key, {
          phase: "error",
          processing: false,
          errorCode: err instanceof PostMediaApiError ? (err.code ?? null) : null,
          errorMessage: err instanceof PostMediaApiError ? err.message : "Check your connection and try again.",
        });
      } finally {
        controllers.current.delete(key);
      }
    },
    [accessToken, patch, removeLocal],
  );

  const addFiles = useCallback(
    (picked: File[], source?: PostMediaKind) => {
      setNotice(null);
      const next: UploadItem[] = [];
      let imageCount = itemsRef.current.filter((i) => i.kind === "image").length;
      let videoCount = itemsRef.current.filter((i) => i.kind === "video").length;
      for (const file of picked) {
        // Decision Log #925: a file the server would refuse as `unsupported_file` (a PDF, a file with no type) is
        // stopped here and never sent. It shows the same state the server's refusal does, with "Choose another file".
        // It takes no place in the picture or video count. Decision Log #927: it also remembers which attach button
        // it came from, so "Choose another file" opens that button's chooser when the file's type says nothing.
        if (!isSupportedUploadType(file.type)) {
          next.push({
            key: nextKey(),
            name: file.name,
            kind: only ?? kindOf(file),
            previewUrl: null,
            phase: "error",
            checkingSince: null,
            progress: 0,
            processing: false,
            id: null,
            rejectionReason: null,
            errorCode: POST_MEDIA_CODES.unsupportedFile,
            errorMessage: UNSUPPORTED_FILE_MESSAGE,
            source: source ?? null,
            kindKnown: hasMediaType(file),
          });
          continue;
        }
        const kind = kindOf(file);
        if (only && kind !== only) {
          setNotice(only === "video" ? "Choose a video." : "Choose a picture.");
          continue;
        }
        if (kind === "video") {
          if (videoCount >= 1) {
            setNotice("You can add one video to a post.");
            continue;
          }
          videoCount += 1;
        } else {
          if (imageCount >= maxImages) {
            setNotice(`You can add up to ${maxImages} pictures to a post.`);
            continue;
          }
          imageCount += 1;
        }
        const key = nextKey();
        files.current.set(key, file);
        next.push({
          key,
          name: file.name,
          kind,
          previewUrl: makePreview(file, kind),
          phase: "uploading",
          checkingSince: null,
          progress: 0,
          processing: false,
          id: null,
          rejectionReason: null,
          errorCode: null,
          errorMessage: null,
          source: source ?? null,
          kindKnown: true,
        });
      }
      if (next.length === 0) return;
      setItems((current) => [...current, ...next]);
      for (const item of next) if (item.phase === "uploading") void run(item.key);
    },
    [only, maxImages, run],
  );

  /** Cancel an upload that is still sending: abort the PUT and forget the file. */
  const cancel = useCallback(
    (key: string) => {
      const item = itemsRef.current.find((i) => i.key === key);
      controllers.current.get(key)?.abort();
      removeLocal(key);
      if (item?.id) void deleteUpload(accessToken, item.id).catch(() => undefined);
    },
    [accessToken, removeLocal],
  );

  /** Remove a file that finished (under review, approved, rejected or failed): also deletes it on the server. */
  const remove = useCallback(
    async (key: string) => {
      const item = itemsRef.current.find((i) => i.key === key);
      if (item?.id && item.phase !== "error") {
        try {
          await deleteUpload(accessToken, item.id);
        } catch (err) {
          patch(key, { errorMessage: err instanceof PostMediaApiError ? err.message : "Couldn't remove that file." });
          return;
        }
      } else if (item?.id) {
        void deleteUpload(accessToken, item.id).catch(() => undefined);
      }
      removeLocal(key);
    },
    [accessToken, patch, removeLocal],
  );

  /** The attach controls tell the hook how to open their file input; pass null on unmount. */
  const registerPicker = useCallback((kind: PostMediaKind, open: (() => void) | null) => {
    if (open) pickers.current[kind] = open;
    else delete pickers.current[kind];
  }, []);

  /**
   * "Choose another file" on a failed item. The picker is opened FIRST and synchronously, inside the person's
   * click (a browser blocks input.click() once the click handler has awaited anything), then the failed item
   * is removed. Opens the input of the item's own kind where that is known (a real picture or video, including
   * one that is too big or too long); for a file with no usable type (a PDF) it opens the chooser of the attach
   * button the file came from (Decision Log #927).
   */
  const chooseAnother = useCallback(
    (key: string) => {
      const item = itemsRef.current.find((i) => i.key === key);
      if (item) {
        const which = item.kindKnown === false ? (item.source ?? item.kind) : item.kind;
        pickers.current[which]?.();
      }
      void remove(key);
    },
    [remove],
  );

  /**
   * "Post without it" on a file under review: the draft forgets the file and the rest of the post goes out.
   * Nothing is deleted on the server: the file stays in its moderator's queue and its record (and hash) stays.
   */
  const postWithout = useCallback(
    (key: string) => {
      lastPolled.current.delete(key);
      removeLocal(key);
    },
    [removeLocal],
  );

  const retry = useCallback(
    (key: string) => {
      const item = itemsRef.current.find((i) => i.key === key);
      if (item?.id) void deleteUpload(accessToken, item.id).catch(() => undefined);
      patch(key, { id: null });
      void run(key);
    },
    [accessToken, patch, run],
  );

  /** Throw away everything chosen so far (the person switched tabs): cancel what is sending, delete what is stored. */
  const discard = useCallback(() => {
    for (const item of itemsRef.current) {
      if (item.phase === "uploading") cancel(item.key);
      else void remove(item.key);
    }
  }, [cancel, remove]);

  /** After the post is published: the uploads now belong to it, so just forget them locally. */
  const clear = useCallback(() => {
    for (const item of itemsRef.current) revoke(item.previewUrl);
    files.current.clear();
    if (mounted.current) {
      setItems([]);
      setNotice(null);
    }
  }, []);

  // Poll the files that are waiting for a decision: every 3 s while "checking"; after 20 s with no decision the
  // item becomes "underReview" and is polled every 10 s. A decision at any point replaces the phase.
  const anyWaiting = items.some((i) => (i.phase === "checking" || i.phase === "underReview") && i.id);
  useEffect(() => {
    if (!anyWaiting) return undefined;
    const timer = setInterval(() => {
      const now = Date.now();
      for (const item of itemsRef.current) {
        if (!item.id || (item.phase !== "checking" && item.phase !== "underReview")) continue;
        const since = item.checkingSince ?? now;
        let phase: UploadPhase = item.phase;
        if (phase === "checking" && now - since >= UNDER_REVIEW_AFTER_MS) {
          phase = "underReview";
          patch(item.key, { phase });
        }
        const every = phase === "underReview" ? UNDER_REVIEW_POLL_INTERVAL_MS : POLL_INTERVAL_MS;
        if (now - (lastPolled.current.get(item.key) ?? since) < every) continue;
        lastPolled.current.set(item.key, now);
        getUpload(accessToken, item.id)
          .then((view) => {
            // Still pending: leave the phase alone (an under-review item must not slide back to "checking").
            if (view.status !== "pending") patch(item.key, fromView(view));
          })
          .catch(() => undefined); // a failed poll just tries again later
      }
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [anyWaiting, accessToken, patch]);

  useEffect(() => {
    mounted.current = true;
    const live = controllers.current;
    return () => {
      mounted.current = false;
      for (const controller of live.values()) controller.abort();
      for (const item of itemsRef.current) revoke(item.previewUrl);
    };
  }, []);

  const mediaIds = useMemo(
    () => items.filter((i) => i.id && (i.phase === "checking" || i.phase === "approved")).map((i) => i.id as string),
    [items],
  );
  const busy = items.some((i) => i.phase === "uploading");
  // An under-review file does not block Post: it is simply not attached (mediaIds above leaves it out).
  const blocked = items.some((i) => i.phase === "rejected" || i.phase === "error");
  const canPublish = !busy && !blocked;

  return { items, mediaIds, busy, blocked, canPublish, uploadsUnavailable, notice, addFiles, cancel, remove, retry, chooseAnother, postWithout, registerPicker, clear, discard };
}
