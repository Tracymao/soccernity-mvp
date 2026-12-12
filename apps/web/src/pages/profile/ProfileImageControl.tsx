// Profile picture and cover photo control (build register B-215; Decision Log
// #371, #394 A2, #398 D2, #411 items 1 and 4, #412 items 2 and 3). One component
// for both pictures, used on Create Profile (optional) and Edit Profile.
// Figma: the K6 states (docs/figma-pass-k6-report.md section 5) -- avatar
// 6799:29324 to 6799:29492, cover 6800:29312 to 6800:29464 -- and the "choose"
// state on Create Profile 1498:2303 / 1629:2449.
//
// States, as drawn:
//   none        "Add a ..." choose button
//   uploading   file name, indeterminate bar, Cancel (aborts the request, so a
//               cancelled upload leaves nothing behind on the server)
//   pending     the picture with a quiet progress bar (no text) and Replace / Remove; only the owner can
//               see it (passing checks are silent, CH-H13)
//   approved    just Replace / Remove (no pill, no note)
//   rejected    "wasn't approved" with the reason when the server gives one,
//               and "Choose another"
//   error       the upload failed (type, size, no storage, network)
//   confirm     "Remove this picture?"  Remove / Keep
//
// What the server does (W5 / W6 / W8): POST /users/:id/avatar|cover takes a JPEG,
// PNG or WebP of at most 5 MB; a new upload is always `pending` and nobody but
// its owner can see it until the image check and review queue exist (#411
// item 1), so on today's backend `approved` and `rejected` are never reached
// by a real upload. They are built because the server's own status values
// include them and a reviewer's decision must have somewhere to show. The
// moderator's REASON for a rejection (B-214, W8) comes back as
// `rejectionReason` on the owner's own GET /users/:id and is shown on the
// rejected state (B-217 / FC6); an absent reason shows the rejection without
// one. A new upload clears it server-side.
//
// Cover crop (#414 item 2, B-210 / B-227): choosing a cover photo opens
// CoverCropDialog, ONE interactive crop at the cover slot's 796:192 ratio (drag
// to move, zoom 1x to 3x, refusal under 796 px wide), done in the browser
// before upload. Only the cropped file is uploaded; the original never leaves
// the browser. The avatar is not cropped (#412: "an avatar crop step" is not
// decided); CSS shows it as a circle.
//
// Wording (#412 item 5): a string carries the tag only when it makes a legal or
// safety promise (what is checked, who sees it). Buttons, progress and status
// labels do not.
import { useEffect, useRef, useState } from "react";
import {
  PROFILE_IMAGE_MAX_BYTES,
  PROFILE_IMAGE_TYPES,
  UsersApiError,
  deleteProfileImage,
  uploadProfileImage,
  type ProfileImage,
  type ProfileImageKind,
} from "../../api/users";
import { isUploadsOffError } from "../../api/postMedia";
import QuietProgress from "../community/QuietProgress";
import CoverCropDialog from "./CoverCropDialog";
import "./ProfileImageControl.css";

const COPY = {
  avatar: {
    noun: "picture",
    addLabel: "Add a Profile Picture (Optional)",
    hasLabel: "Profile Picture",
    replaceLabel: "Replace picture",
    removeLabel: "Remove picture",
    keepLabel: "Keep picture",
    chooseAnother: "Choose another picture",
    removeTitle: "Remove this picture?",
    removeBody: "Your profile will show a placeholder instead.",
    rejectedTitle: "This picture wasn’t approved.",
  },
  cover: {
    noun: "cover photo",
    addLabel: "Add a Cover Photo (Optional)",
    hasLabel: "Cover Photo",
    replaceLabel: "Replace cover photo",
    removeLabel: "Remove cover photo",
    keepLabel: "Keep cover photo",
    chooseAnother: "Choose another cover photo",
    removeTitle: "Remove this cover photo?",
    removeBody: "Your profile will show the default cover instead.",
    rejectedTitle: "This cover photo wasn’t approved.",
  },
} as const;

type Phase = "idle" | "uploading" | "error" | "confirm-remove";

// A 401 that is still a 401 after the silent refresh's one replay (lib/silentRefresh.ts): the session is over.
// Shown with a "Sign in again" link next to "Try again". Functional wording, untagged (Decision Log #412 item 5).
const SESSION_ENDED = "Your session ended, so we couldn’t upload that. Sign in again and try once more.";

const ERROR_FALLBACK =
  "We couldn’t upload that picture. Use a JPEG, PNG or WebP file under 5 MB and try again.";

// Shown when the server says uploads are off (403 media_uploads_disabled, the B-306 switch, or 503
// uploads_unavailable, no object store). The same wording the post composers use (MediaAttach), so the
// two places a person can upload say the same thing. No "Try again": nothing the person does helps.
const UPLOADS_OFF = "Uploads aren’t available right now.";

interface Props {
  kind: ProfileImageKind;
  accessToken: string;
  userId: string;
  /** The image already on the account, or null. */
  image: ProfileImage | null;
  onChange?: (image: ProfileImage | null) => void;
  /** Initials shown in the empty avatar circle. */
  initials?: string;
}

export default function ProfileImageControl({ kind, accessToken, userId, image, onChange, initials }: Props) {
  const copy = COPY[kind];
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [current, setCurrent] = useState<ProfileImage | null>(image);
  const [phase, setPhase] = useState<Phase>("idle");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  // True when the upload failed with a 401 that survived the refresh: offers "Sign in again".
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [removing, setRemoving] = useState(false);
  // True once an upload came back "uploads are off". Choosing and changing the picture are then
  // disabled for the life of this control; removing a picture still works (the switch does not gate it).
  const [uploadsOff, setUploadsOff] = useState(false);
  // The chosen cover file while the crop step is open (B-210 / B-227). Nothing has been uploaded yet.
  const [cropFile, setCropFile] = useState<File | null>(null);

  useEffect(() => {
    setCurrent(image);
  }, [image]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function update(next: ProfileImage | null) {
    setCurrent(next);
    onChange?.(next);
  }

  function choose() {
    setError(null);
    inputRef.current?.click();
  }

  async function handleFile(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;
    // The 5 MB limit is on the file that is UPLOADED: the avatar as chosen, the cover after the crop
    // (a large phone photo is often well under the limit once cropped), so a cover is size-checked in upload().
    const tooBig = kind === "avatar" && file.size > PROFILE_IMAGE_MAX_BYTES;
    if (!(PROFILE_IMAGE_TYPES as readonly string[]).includes(file.type) || tooBig) {
      setPhase("error");
      setError(ERROR_FALLBACK);
      return;
    }
    setError(null);
    // The cover goes through the crop step first; the avatar uploads as chosen.
    if (kind === "cover") {
      setCropFile(file);
      return;
    }
    await upload(file, file);
  }

  // `body` is what is sent: the cropped Blob for a cover, the chosen file for an avatar. The original
  // cover file is never sent.
  async function upload(body: Blob, source: File) {
    if (body.size > PROFILE_IMAGE_MAX_BYTES) {
      setPhase("error");
      setError(ERROR_FALLBACK);
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setFileName(source.name);
    setError(null);
    setNeedsSignIn(false);
    setPhase("uploading");
    try {
      const uploaded = await uploadProfileImage(accessToken, userId, kind, body, source.name, controller.signal);
      // A new upload clears any reason shown for the previous one (#412 item 2).
      update(uploaded);
      setPhase("idle");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setPhase("idle");
        return;
      }
      if (isUploadsOffError(err)) {
        setUploadsOff(true);
        setError(null);
        setPhase("idle");
        return;
      }
      setPhase("error");
      if (err instanceof UsersApiError && err.status === 401) {
        setNeedsSignIn(true);
        setError(SESSION_ENDED);
      } else {
        setError(err instanceof UsersApiError && err.message ? err.message : ERROR_FALLBACK);
      }
    } finally {
      abortRef.current = null;
    }
  }

  function saveCrop(cropped: Blob) {
    const source = cropFile;
    setCropFile(null);
    if (source) void upload(cropped, source);
  }

  function chooseAnotherCover() {
    setCropFile(null);
    choose();
  }

  function cancelUpload() {
    abortRef.current?.abort();
  }

  async function confirmRemove() {
    setRemoving(true);
    setError(null);
    try {
      await deleteProfileImage(accessToken, userId, kind);
      update(null);
      setPhase("idle");
    } catch (err) {
      setPhase("error");
      setError(err instanceof UsersApiError && err.message ? err.message : `Couldn’t remove that ${copy.noun}.`);
    } finally {
      setRemoving(false);
    }
  }

  // "Add a ..." only while there is nothing to show; once an image exists (approved, under review or
  // rejected) the section is just named (QA second run D-21).
  const sectionLabel = current ? copy.hasLabel : copy.addLabel;

  const preview = current ? (
    <img className="profile-image__preview" src={current.url} alt="" />
  ) : null;

  return (
    <div className={`profile-image profile-image--${kind}`} data-testid={`profile-image-${kind}`}>
      <p className="profile-image__label">{sectionLabel}</p>

      <div className="profile-image__row">
        <div className="profile-image__frame" aria-hidden="true">
          {preview ?? (
            <span className="profile-image__placeholder">{kind === "avatar" ? (initials ?? "") : ""}</span>
          )}
        </div>

        <div className="profile-image__side">
          {uploadsOff && phase !== "uploading" && (
            <p className="profile-image__alert" role="alert" data-testid={`profile-image-${kind}-uploads-off`}>
              {UPLOADS_OFF}
            </p>
          )}

          {phase === "uploading" && (
            <>
              <p className="profile-image__filename">{fileName}</p>
              <div className="profile-image__bar" role="progressbar" aria-label={`Uploading ${copy.noun}`}>
                <span className="profile-image__bar-fill" />
              </div>
              <button type="button" className="profile-image__button" onClick={cancelUpload}>
                Cancel
              </button>
            </>
          )}

          {phase === "confirm-remove" && (
            <>
              <p className="profile-image__title">{copy.removeTitle}</p>
              <p className="profile-image__note">{copy.removeBody}</p>
              <div className="profile-image__actions">
                <button
                  type="button"
                  className="profile-image__button profile-image__button--primary"
                  onClick={confirmRemove}
                  disabled={removing}
                >
                  {removing ? "Removing…" : copy.removeLabel}
                </button>
                <button
                  type="button"
                  className="profile-image__button"
                  onClick={() => setPhase("idle")}
                  disabled={removing}
                >
                  {copy.keepLabel}
                </button>
              </div>
            </>
          )}

          {phase === "error" && (
            <>
              <p className="profile-image__alert" role="alert">
                {error ?? ERROR_FALLBACK}
              </p>
              <div className="profile-image__actions">
                <button type="button" className="profile-image__button" onClick={choose}>
                  Try again
                </button>
                {needsSignIn && (
                  <a className="profile-image__button profile-image__button--primary" href="/login">
                    Sign in again
                  </a>
                )}
              </div>
            </>
          )}

          {phase === "idle" && !current && (
            <>
              <button
                type="button"
                className="profile-image__button profile-image__button--primary profile-image__button--choose"
                onClick={choose}
                disabled={uploadsOff}
              >
                {kind === "avatar" ? "Choose a picture" : "Choose a cover photo"}
              </button>
            </>
          )}

          {phase === "idle" && current && current.status === "pending" && (
            <>
              <QuietProgress label={`Checking ${copy.noun}`} />
              <ReplaceRemove
                copy={copy}
                onReplace={choose}
                onRemove={() => setPhase("confirm-remove")}
                replaceDisabled={uploadsOff}
              />
            </>
          )}

          {phase === "idle" && current && current.status === "approved" && (
            <>
              <ReplaceRemove
                copy={copy}
                onReplace={choose}
                onRemove={() => setPhase("confirm-remove")}
                replaceDisabled={uploadsOff}
              />
            </>
          )}

          {phase === "idle" && current && current.status === "rejected" && (
            <>
              <p className="profile-image__alert" role="alert">
                {copy.rejectedTitle}
              </p>
              {current.rejectionReason ? (
                <p className="profile-image__note" data-testid={`profile-image-${kind}-reason`}>
                  Reason: {current.rejectionReason}
                </p>
              ) : null}
              <button type="button" className="profile-image__button" onClick={choose} disabled={uploadsOff}>
                {copy.chooseAnother}
              </button>
            </>
          )}
        </div>
      </div>

      {cropFile && (
        <CoverCropDialog
          file={cropFile}
          onSave={saveCrop}
          onCancel={() => setCropFile(null)}
          onChooseAnother={chooseAnotherCover}
        />
      )}

      <input
        ref={inputRef}
        type="file"
        accept={PROFILE_IMAGE_TYPES.join(",")}
        className="profile-image__input"
        data-testid={`profile-image-${kind}-input`}
        aria-label={sectionLabel}
        onChange={(event) => void handleFile(event.target.files?.[0])}
        hidden
      />
    </div>
  );
}

function ReplaceRemove({
  copy,
  onReplace,
  onRemove,
  replaceDisabled,
}: {
  copy: (typeof COPY)[ProfileImageKind];
  onReplace: () => void;
  onRemove: () => void;
  replaceDisabled: boolean;
}) {
  return (
    <div className="profile-image__actions">
      <button type="button" className="profile-image__button" onClick={onReplace} disabled={replaceDisabled}>
        {copy.replaceLabel}
      </button>
      <button type="button" className="profile-image__button profile-image__button--remove" onClick={onRemove}>
        {copy.removeLabel}
      </button>
    </div>
  );
}
