// A picture (or a still thumbnail) that opens in the media viewer when tapped. The button takes its name from the
// picture's own alternative text; one with none is named "Open picture", or by `label`.
import type { ReactNode } from "react";
import "./OpenPicture.css";

interface Props {
  onOpen: () => void;
  /** The picture has alternative text, which names the button. */
  named: boolean;
  /** Fill the width of the container, as the picture inside does. */
  fill?: boolean;
  /** Names the button when the content cannot, such as a video's still thumbnail. */
  label?: string;
  /** The id of text that tells one opener from another in a list. */
  describedBy?: string;
  children: ReactNode;
}

export default function OpenPicture({ onOpen, named, fill, label, describedBy, children }: Props) {
  return (
    <button
      type="button"
      className={`media-open${fill ? " media-open--fill" : ""}`}
      onClick={onOpen}
      aria-label={label ?? (named ? undefined : "Open picture")}
      aria-describedby={describedBy}
    >
      {children}
    </button>
  );
}
