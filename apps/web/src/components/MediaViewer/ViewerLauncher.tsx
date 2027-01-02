// One file that can open in the media viewer on its own (a talent or contest clip): it holds whether the viewer
// is open, and, for a sensitive file, whether it has been revealed (shared by the tile and the viewer).
import { useRef, useState, type ReactNode } from "react";
import MediaViewer, { type ViewerItem } from "./MediaViewer";

interface Props {
  item: Omit<ViewerItem, "key" | "player">;
  children: (open: () => void, revealed: boolean, setRevealed: (revealed: boolean) => void) => ReactNode;
}

const KEY = "file";

export default function ViewerLauncher({ item, children }: Props) {
  const [open, setOpen] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const here = useRef<HTMLSpanElement>(null);
  return (
    <>
      {/* display: contents, so the tile's layout is untouched; it only finds the tile's own player. */}
      <span ref={here} style={{ display: "contents" }}>
        {children(() => setOpen(true), revealed, setRevealed)}
      </span>
      {open && (
        <MediaViewer
          items={[{ ...item, key: KEY, player: () => here.current?.querySelector("video") ?? null }]}
          startKey={KEY}
          revealed={new Set(revealed ? [KEY] : [])}
          onRevealChange={(_, next) => setRevealed(next)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
