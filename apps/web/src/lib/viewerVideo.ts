// The video playing in the media viewer, by the place on the page it was opened from. The viewer is drawn on
// <body>, outside the post card, so the view heartbeat (useViewHeartbeat) asks here: a video watched in the
// viewer counts exactly as one watched on the card does.
const viewing = new Map<Element, HTMLVideoElement>();
const listeners = new Set<() => void>();

/** `owner` is an element inside the card the viewer was opened from; pass null when the video goes away. */
export function setViewerVideo(owner: Element, video: HTMLVideoElement | null): void {
  if (video) viewing.set(owner, video);
  else if (!viewing.delete(owner)) return;
  listeners.forEach((listener) => listener());
}

export function viewerVideoWithin(element: Element): HTMLVideoElement | null {
  for (const [owner, video] of viewing) if (element.contains(owner)) return video;
  return null;
}

export function subscribeViewerVideo(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
