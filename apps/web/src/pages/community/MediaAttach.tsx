// The attach controls and the tray/status block shared by every composer that uploads pictures or video:
// the Create Post composer (PostComposer.tsx) and the Bants room composer (BanterRoomPage.tsx; B-042,
// founder decision 2026-11-14: Bants takes photo and video exactly like Create Post -- same limits, same
// states, same behaviour). Markup, class names and wording are the ones PostComposer always had (FC10, B-240,
// Decision Log #419; Figma pass Q composer frames 01-11); they were moved here, not changed, so the two
// composers cannot drift. The state machine itself is useMediaUploads.ts.
//
// The standing note about the check, shown under an empty tray until now, was removed under Decision Log #583
// (code-only; passing checks are silent, #578). The check itself and the visibility rules are unchanged.
import { useEffect, useRef, type ChangeEvent } from "react";
import MediaUploadTray from "./MediaUploadTray";
import type { useMediaUploads } from "./useMediaUploads";
import "../../styles/socialControls.css";
import "./MediaUpload.css";

export type MediaUploads = ReturnType<typeof useMediaUploads>;

interface ButtonsProps {
  uploads: MediaUploads;
  /** "video" = a contest entry: one video, no pictures ("Upload a video"). */
  only?: "video";
}

/** The Picture and Video buttons (and their hidden file inputs). Disabled once the server says uploads are off. */
export function MediaAttachButtons({ uploads, only }: ButtonsProps) {
  const pictureInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);

  // Tell the hook how to open each input, so "Choose another file" in the tray opens the right one.
  const { registerPicker } = uploads;
  useEffect(() => {
    registerPicker("image", only === "video" ? null : () => pictureInput.current?.click());
    registerPicker("video", () => videoInput.current?.click());
    return () => {
      registerPicker("image", null);
      registerPicker("video", null);
    };
  }, [registerPicker, only]);

  // Each input says which button the files came from, so an item with no usable file type (a PDF) can reopen
  // that button's chooser from "Choose another file" (Decision Log #927).
  function onPicked(source: "image" | "video") {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const picked = Array.from(event.target.files ?? []);
      event.target.value = ""; // so choosing the same file again works
      if (picked.length > 0) uploads.addFiles(picked, source);
    };
  }

  return (
    <div className="media-attach">
      {only !== "video" && (
        <>
          <input
            ref={pictureInput}
            className="media-attach__input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            tabIndex={-1}
            aria-hidden="true"
            data-testid="picture-input"
            onChange={onPicked("image")}
          />
          <button
            type="button"
            className="media-attach__btn"
            disabled={uploads.uploadsUnavailable}
            onClick={() => pictureInput.current?.click()}
          >
            &#128247; Picture
          </button>
        </>
      )}
      <input
        ref={videoInput}
        className="media-attach__input"
        type="file"
        accept="video/mp4,video/webm,video/quicktime"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="video-input"
        onChange={onPicked("video")}
      />
      <button
        type="button"
        className="media-attach__btn"
        disabled={uploads.uploadsUnavailable}
        onClick={() => videoInput.current?.click()}
      >
        &#127909; {only === "video" ? "Upload a video" : "Video"}
      </button>
    </div>
  );
}

/** The tray of chosen files, then "Uploads aren't available right now" when uploads are off. */
export function MediaUploadStatus({ uploads }: { uploads: MediaUploads }) {
  return (
    <>
      <MediaUploadTray
        items={uploads.items}
        notice={uploads.notice}
        onCancel={uploads.cancel}
        onRemove={uploads.remove}
        onRetry={uploads.retry}
        onChooseAnother={uploads.chooseAnother}
        onPostWithout={uploads.postWithout}
      />
      {uploads.uploadsUnavailable && (
        <p className="media-unavailable" role="status">
          <strong>Uploads aren&rsquo;t available right now.</strong> You can still post text. Try adding pictures or
          video again later.
        </p>
      )}
    </>
  );
}
