// One picture or video of a post, as the bare element (moved out of PostMedia.tsx so the sensitive-media
// wrapper can reuse it; unchanged behaviour for every existing caller).
import type { FeedPostMedia } from "../../api/feed";
import VideoPlayer from "../../components/VideoPlayer/VideoPlayer";
import OpenPicture from "../../components/MediaViewer/OpenPicture";

interface Props {
  kind: FeedPostMedia["kind"];
  src: string;
  playVideo?: boolean;
  /**
   * A video in the scrolling feed: it autoplays muted when in view and loops (CH-H44). Only the plain feed card
   * sets this; a post opened on its own page, a pinned entry, sensitive media (blurred or revealed) and the
   * author's own not-yet-approved files never do, so there a person starts the video.
   */
  inFeed?: boolean;
  onLoadError?: () => void;
  /** Called when the picture has loaded, or the video's first frame is available (sensitive media only). */
  onLoaded?: () => void;
  /** Called with the video's length in seconds once it is known (sensitive media only). */
  onDuration?: (seconds: number) => void;
  /** Opens this file in the media viewer: a picture on a tap, a video from its "Open video" button. */
  onOpen?: () => void;
}

export default function MediaElement({ kind, src, playVideo, inFeed, onLoadError, onLoaded, onDuration, onOpen }: Props) {
  if (kind === "video") {
    return (
      <VideoPlayer
        src={src}
        feed={inFeed}
        videoClassName="post__media-video"
        preload={playVideo || onLoaded ? "metadata" : "none"}
        videoLabel="Video attached to this post"
        onLoadError={onLoadError}
        onLoadedData={onLoaded}
        onDuration={onDuration}
        onOpen={onOpen}
      />
    );
  }
  const picture = (
    <img
      className="post__media-img"
      src={src}
      alt="Picture attached to this post"
      loading="lazy"
      onError={onLoadError}
      onLoad={onLoaded}
    />
  );
  if (!onOpen) return picture;
  return (
    <OpenPicture onOpen={onOpen} named>
      {picture}
    </OpenPicture>
  );
}
