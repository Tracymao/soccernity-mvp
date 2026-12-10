// "Images" area under the article body (sprint-6/article-inline-images, Decision Log #866). Replaces the disabled "Upload Images"
// stub. Images are placed INSIDE the text: "Insert in text" puts [[image:N]] on a line of its own at the cursor in the body.
//
// Upload goes through the Media library's own endpoint (uploadMedia, POST /admin/media/upload: re-encode, metadata stripping, the
// 50 MB limit and the allowed types are all done there). "Choose from library" reuses CoverImagePicker's panel. There is no second
// upload path. `fetch` gives no byte progress, so "Uploading…" is a state, not a percentage (same disclosure as MediaUploadPage).
import { useRef, useState } from "react";
import type { RefObject } from "react";
import { AdminApiError } from "../../api/adminClient";
import { uploadMedia, type MediaAsset } from "../../api/adminMedia";
import { CoverImagePickerPanel } from "./CoverImagePicker";
import { ARTICLE_IMAGE_MAX, insertMarker, markerCounts, removeImageFromBody, swapImagesInBody } from "./articleImageMarkers";
import "./articleImages.css";

export const IMAGE_TEXT_MAX = 200;
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export interface EditorImage {
  key: string;
  media: MediaAsset;
  alt: string;
  caption: string;
  width?: number;
  height?: number;
}

/** Plain sentences for what blocks saving; empty when the images and the text agree. */
export function imageProblems(images: EditorImage[], body: string): string[] {
  const problems: string[] = [];
  const counts = markerCounts(body);
  images.forEach((image, index) => {
    const n = index + 1;
    if (image.alt.trim().length === 0) problems.push(`Image ${n} needs alt text.`);
    else if (image.alt.trim().length > IMAGE_TEXT_MAX) problems.push(`Image ${n}'s alt text is over ${IMAGE_TEXT_MAX} characters.`);
    const placed = counts.get(n) ?? 0;
    if (placed === 0) problems.push(`Image ${n} is not placed in the text yet.`);
    if (placed > 1) problems.push(`[[image:${n}]] is in the text more than once.`);
  });
  for (const n of counts.keys()) {
    if (n < 1 || n > images.length) problems.push(`[[image:${n}]] in the text has no image.`);
  }
  return problems;
}

function measure(url: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const probe = new Image();
    probe.onload = () => resolve(probe.naturalWidth > 0 ? { width: probe.naturalWidth, height: probe.naturalHeight } : null);
    probe.onerror = () => resolve(null);
    probe.src = url;
  });
}

interface Props {
  images: EditorImage[];
  onImagesChange: (next: EditorImage[]) => void;
  body: string;
  onBodyChange: (next: string) => void;
  bodyRef: RefObject<HTMLTextAreaElement | null>;
  disabled?: boolean;
}

type Upload = { name: string; file: File; error: string | null };

export default function ArticleImagesEditor({ images, onImagesChange, body, onBodyChange, bodyRef, disabled }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [touched, setTouched] = useState<Set<string>>(new Set());
  // Announced to screen readers after a move ("Image moved to position 1").
  const [moveNote, setMoveNote] = useState("");
  const keySeed = useRef(0);
  const counts = markerCounts(body);
  const full = images.length >= ARTICLE_IMAGE_MAX;
  const uploading = upload !== null && upload.error === null;

  // The measuring promise outlives this render, so it reads the latest list from a ref.
  const latest = useRef(images);
  latest.current = images;

  function attach(media: MediaAsset) {
    if (latest.current.length >= ARTICLE_IMAGE_MAX) return;
    keySeed.current += 1;
    const key = `img-${keySeed.current}`;
    onImagesChange([...latest.current, { key, media, alt: "", caption: "" }]);
    // Best effort: the Media library does not store width and height, so the browser measures them, to stop the public page jumping.
    void measure(media.url).then((size) => {
      if (size) onImagesChange(latest.current.map((i) => (i.key === key ? { ...i, ...size } : i)));
    });
  }

  async function runUpload(file: File) {
    if (!file.type.startsWith("image/")) {
      setUpload({ name: file.name, file, error: "That file is not an image. Choose a JPG, PNG or WebP picture." });
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUpload({ name: file.name, file, error: "That image is larger than 50 MB. Choose a smaller one." });
      return;
    }
    setUpload({ name: file.name, file, error: null });
    try {
      const media = await uploadMedia(file);
      setUpload(null);
      attach(media);
    } catch (err) {
      setUpload({ name: file.name, file, error: err instanceof AdminApiError ? err.message : "The upload didn't work. Try again." });
    }
  }

  function update(key: string, patch: Partial<EditorImage>) {
    onImagesChange(images.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }

  function insertInText(n: number) {
    const area = bodyRef.current;
    const start = area?.selectionStart ?? body.length;
    const end = area?.selectionEnd ?? body.length;
    const result = insertMarker(body, n, start, end);
    onBodyChange(result.body);
    requestAnimationFrame(() => {
      if (!area) return;
      area.focus();
      area.setSelectionRange(result.cursor, result.cursor);
    });
  }

  // Move the image at `index` one place (dir -1 up, +1 down). The list and the markers change in the same event, so React renders them
  // together and there is no moment when the body and the list disagree. The cursor, selection and scroll are put back after.
  function move(index: number, dir: -1 | 1) {
    const to = index + dir;
    if (to < 0 || to >= images.length) return;
    const area = bodyRef.current;
    const saved = area ? { start: area.selectionStart, end: area.selectionEnd, top: area.scrollTop } : null;
    const next = images.slice();
    [next[index], next[to]] = [next[to], next[index]];
    onBodyChange(swapImagesInBody(body, index + 1, to + 1));
    onImagesChange(next);
    setMoveNote(`Image moved to position ${to + 1}`);
    requestAnimationFrame(() => {
      if (!area || !saved) return;
      area.scrollTop = saved.top;
      // Changing the value of a controlled textarea moves its cursor to the end, so put it back (this does not focus it).
      area.setSelectionRange(saved.start, saved.end);
    });
    // Keep keyboard focus on the same picture's button, which is now one row over (or the other one, if that end is now disabled).
    requestAnimationFrame(() => {
      const row = document.querySelectorAll<HTMLElement>(".ai-list > .ai-row")[to];
      const wanted = row?.querySelector<HTMLButtonElement>(dir === -1 ? ".ai-move--up" : ".ai-move--down");
      const other = row?.querySelector<HTMLButtonElement>(dir === -1 ? ".ai-move--down" : ".ai-move--up");
      (wanted && !wanted.disabled ? wanted : other)?.focus();
    });
  }

  function remove(index: number) {
    onBodyChange(removeImageFromBody(body, index + 1));
    onImagesChange(images.filter((_, i) => i !== index));
  }

  return (
    <section className="ai-area" aria-labelledby="ai-title">
      <div className="ai-head">
        <h2 id="ai-title" className="ai-title">
          Images
        </h2>
        <span className="ai-count" aria-live="polite">
          {images.length} of {ARTICLE_IMAGE_MAX}
        </span>
      </div>
      <p className="ai-hint">
        Add up to {ARTICLE_IMAGE_MAX} images, each no larger than 50 MB. Put the cursor in the article body where a picture should
        go, then choose Insert in text. Every image needs alt text and goes in the text once.
      </p>

      <div className="ai-actions">
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          className="ai-file"
          aria-label="Choose an image file to upload"
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void runUpload(file);
          }}
        />
        <button type="button" className="ai-btn ai-btn--outline" disabled={disabled || full || uploading} onClick={() => fileInput.current?.click()}>
          Upload image
        </button>
        <button
          type="button"
          className="ai-btn ai-btn--outline"
          disabled={disabled || full || uploading}
          aria-expanded={libraryOpen}
          onClick={() => setLibraryOpen((o) => !o)}
        >
          {libraryOpen ? "Close library" : "Choose from library"}
        </button>
        {full ? <span className="ai-hint">You have added all {ARTICLE_IMAGE_MAX} images.</span> : null}
      </div>

      {upload ? (
        <div className="ai-upload" role={upload.error ? "alert" : "status"}>
          {upload.error ? (
            <>
              <span className="ai-error-text">{upload.error}</span>
              <span className="ai-upload__buttons">
                <button type="button" className="ai-btn ai-btn--outline" onClick={() => void runUpload(upload.file)}>
                  Try again
                </button>
                <button type="button" className="ai-btn ai-btn--outline" onClick={() => setUpload(null)}>
                  Dismiss
                </button>
              </span>
            </>
          ) : (
            <>
              <span className="ai-spinner" aria-hidden="true" />
              <span>Uploading {upload.name}…</span>
            </>
          )}
        </div>
      ) : null}

      {libraryOpen ? (
        <CoverImagePickerPanel
          ariaLabel="Choose an image from the library"
          onPick={(media) => {
            attach(media);
            setLibraryOpen(false);
          }}
        />
      ) : null}

      <p className="ai-sr-only" role="status" aria-live="polite">
        {moveNote}
      </p>

      {images.length > 0 ? (
        <ol className="ai-list">
          {images.map((image, index) => {
            const n = index + 1;
            const placed = (counts.get(n) ?? 0) > 0;
            const altMissing = image.alt.trim().length === 0;
            const showAltError = altMissing && touched.has(image.key);
            return (
              <li key={image.key} className="ai-row">
                <img className="ai-thumb" src={image.media.url} alt="" />
                <div className="ai-fields">
                  <div className="ai-row__top">
                    <strong className="ai-row__name">
                      Image {n} of {images.length}
                    </strong>
                    <span className={`ai-chip${placed ? " ai-chip--placed" : ""}`}>{placed ? "Placed in text" : "Not placed yet"}</span>
                  </div>
                  <label className="ai-field">
                    <span>Alt text (required)</span>
                    <input
                      value={image.alt}
                      maxLength={IMAGE_TEXT_MAX}
                      disabled={disabled}
                      aria-invalid={showAltError}
                      aria-describedby={showAltError ? `${image.key}-alt-error` : undefined}
                      onChange={(e) => update(image.key, { alt: e.target.value })}
                      onBlur={() => setTouched((t) => new Set(t).add(image.key))}
                    />
                  </label>
                  {showAltError ? (
                    <p className="ai-error-text" id={`${image.key}-alt-error`}>
                      Add alt text. It tells people who can't see the picture what it shows.
                    </p>
                  ) : null}
                  <label className="ai-field">
                    <span>Caption (optional)</span>
                    <input
                      value={image.caption}
                      maxLength={IMAGE_TEXT_MAX}
                      disabled={disabled}
                      onChange={(e) => update(image.key, { caption: e.target.value })}
                    />
                  </label>
                  <div className="ai-actions">
                    <button
                      type="button"
                      className="ai-btn ai-btn--outline ai-move ai-move--up"
                      aria-label={`Move image ${n} up`}
                      disabled={disabled || index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <span aria-hidden="true">↑</span>
                    </button>
                    <button
                      type="button"
                      className="ai-btn ai-btn--outline ai-move ai-move--down"
                      aria-label={`Move image ${n} down`}
                      disabled={disabled || index === images.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <span aria-hidden="true">↓</span>
                    </button>
                    <button type="button" className="ai-btn ai-btn--outline" disabled={disabled || placed} onClick={() => insertInText(n)}>
                      Insert in text
                    </button>
                    <button type="button" className="ai-btn ai-btn--outline" disabled={disabled} onClick={() => remove(index)}>
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}
