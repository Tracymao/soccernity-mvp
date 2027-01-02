// A picture that opens in the media viewer when tapped. The button takes its name from the picture's own
// alternative text; a picture with none is named "Open picture".
import type { ReactNode } from "react";
import "./OpenPicture.css";

interface Props {
  onOpen: () => void;
  /** The picture has alternative text, which names the button. */
  named: boolean;
  /** Fill the width of the container, as the picture inside does. */
  fill?: boolean;
  children: ReactNode;
}

export default function OpenPicture({ onOpen, named, fill, children }: Props) {
  return (
    <button
      type="button"
      className={`media-open${fill ? " media-open--fill" : ""}`}
      onClick={onOpen}
      aria-label={named ? undefined : "Open picture"}
    >
      {children}
    </button>
  );
}
