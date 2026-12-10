// sprint-6/article-inline-images (Decision Log #866). The article body is plain text. An image is placed by a line of its own that
// is exactly [[image:N]] (N = 1-based position in the images list). This is the admin's copy of the format the API and the web read.
export const ARTICLE_IMAGE_MAX = 5;

const MARKER_LINE = /^\[\[image:(\d+)\]\]$/;

export function markerNumber(line: string): number | null {
  const match = MARKER_LINE.exec(line.trim());
  return match ? Number(match[1]) : null;
}

/** How many marker lines for each N the body holds. */
export function markerCounts(body: string): Map<number, number> {
  const counts = new Map<number, number>();
  for (const line of body.split(/\r?\n/)) {
    const n = markerNumber(line);
    if (n !== null) counts.set(n, (counts.get(n) ?? 0) + 1);
  }
  return counts;
}

/** Put [[image:N]] on a line of its own at the cursor (or the selection), moving to a new paragraph when the cursor is mid-line. */
export function insertMarker(body: string, n: number, start: number, end: number): { body: string; cursor: number } {
  const marker = `[[image:${n}]]`;
  const before = body.slice(0, start).replace(/[ \t]+$/, "");
  const after = body.slice(end).replace(/^[ \t]+/, "");
  const prefix = before === "" ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const suffix = after === "" ? "\n" : after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  const head = `${before}${prefix}${marker}`;
  return { body: `${head}${suffix}${after}`, cursor: head.length + suffix.length };
}

/** Remove image k: its marker line goes, and every later marker moves down one so it still points at the same picture. */
export function removeImageFromBody(body: string, k: number): string {
  const lines = body.split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    const n = markerNumber(line);
    if (n === k) continue;
    out.push(n !== null && n > k ? `[[image:${n - 1}]]` : line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}

/**
 * Swap images a and b (1-based): every marker line for a becomes b and every one for b becomes a, so each marker still points at the
 * same picture after the two rows trade places. Only marker lines change. [[image:N]] is the same length for N = 1..9, so the
 * cursor and selection offsets in the body stay valid.
 */
export function swapImagesInBody(body: string, a: number, b: number): string {
  return body
    .split(/(\r?\n)/)
    .map((part) => {
      const n = markerNumber(part);
      if (n === a) return `[[image:${b}]]`;
      if (n === b) return `[[image:${a}]]`;
      return part;
    })
    .join("");
}
