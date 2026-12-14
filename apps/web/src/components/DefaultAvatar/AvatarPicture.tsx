// A person's picture with the default avatar behind it (Decision Log #932). The caller decides WHICH
// picture may be shown (the picture rules are unchanged: approved only for other people, the owner's
// own for their own profile); this draws it and, if the picture cannot be loaded (a broken or
// not-yet-public object-store URL, B-207), shows the default avatar instead of a broken-image icon
// or an empty circle. A new `src` gets a fresh try.
//
// Most places draw the picture INSIDE a circle they already own, so the default avatar simply fills
// that circle. Where the <img> is itself the circle, pass `frameClassName` (the circle's class): the
// fallback then draws that circle around the default avatar.
import { useState } from "react";
import DefaultAvatar from "./DefaultAvatar";

export default function AvatarPicture({
  src,
  className,
  frameClassName,
}: {
  src: string;
  className: string;
  frameClassName?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (failedSrc === src) {
    return frameClassName ? (
      <span className={frameClassName} aria-hidden="true">
        <DefaultAvatar />
      </span>
    ) : (
      <DefaultAvatar />
    );
  }
  return <img className={className} src={src} alt="" onError={() => setFailedSrc(src)} />;
}
