// sprint-6/article-inline-images (Decision Log #866). An image is placed in an article's plain-text body by a line of its own that is
// exactly [[image:N]] (N is the 1-based position of the image in the article's images list). A marker inside a sentence is not a
// marker: it stays text. Shared by the admin validation and the public excerpt, so both read the format the same way.
export const ARTICLE_IMAGE_MAX = 5;

const MARKER_LINE = /^\[\[image:(\d+)\]\]$/;

/** The N of a marker line, or null when the line is anything else (including a marker with other text on its line). */
export function markerNumber(line: string): number | null {
  const match = MARKER_LINE.exec(line.trim());
  return match ? Number(match[1]) : null;
}

/** Every marker line in the body, in order, as its N (not range-checked). */
export function listMarkers(body: string): number[] {
  const found: number[] = [];
  for (const line of body.split(/\r?\n/)) {
    const n = markerNumber(line);
    if (n !== null) found.push(n);
  }
  return found;
}

/** The body without its marker lines and without the blank lines they leave behind. Used for excerpts and share previews. */
export function stripMarkerLines(body: string): string {
  return body
    .split(/\r?\n/)
    .filter((line) => markerNumber(line) === null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}

/** Text for a summary: marker lines removed, and any [[image:N]] left inside a sentence removed too, so a summary never shows one. */
export function textForExcerpt(body: string): string {
  return stripMarkerLines(body)
    .replace(/\[\[image:\d+\]\]/g, '')
    .replace(/[ \t]{2,}/g, ' ');
}
