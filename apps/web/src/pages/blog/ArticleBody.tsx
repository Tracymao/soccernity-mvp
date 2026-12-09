// The article body renderer (sprint-6/article-inline-images, Decision Log #866). The body is plain text: every non-blank line is a
// paragraph, as before. A line that is exactly [[image:N]] is a marker and becomes a <figure> with the Nth image. A marker inside a
// sentence is not a marker (it stays text); a marker with no matching image, or whose address is not one this app may draw
// (lib/safeImageUrl.ts), renders nothing. Only this renderer and its styles changed; the page around it did not.
import { useState } from "react";
import type { ArticleBodyImage } from "../../api/blog";
import { safeImageUrl } from "../../lib/safeImageUrl";
import "./ArticleBody.css";

export type BodyBlock = { kind: "paragraph"; text: string } | { kind: "image"; n: number };

const MARKER_LINE = /^\[\[image:(\d+)\]\]$/;

/** Turns the plain-text body into blocks: marker lines become image blocks, every other non-blank line a paragraph. */
export function parseArticleBody(body: string): BodyBlock[] {
  const blocks: BodyBlock[] = [];
  for (const raw of body.split(/\n+/)) {
    const line = raw.trim();
    if (!line) continue;
    const marker = MARKER_LINE.exec(line);
    blocks.push(marker ? { kind: "image", n: Number(marker[1]) } : { kind: "paragraph", text: line });
  }
  return blocks;
}

function BodyFigure({ image }: { image: ArticleBodyImage }) {
  const src = safeImageUrl(image.url);
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  const sized = image.width && image.height ? { width: image.width, height: image.height } : {};
  return (
    <figure className="article-body__figure">
      <img
        className="article-body__img"
        src={src}
        alt={image.alt}
        loading="lazy"
        decoding="async"
        {...sized}
        onError={() => setFailed(true)}
      />
      {image.caption ? <figcaption className="article-body__caption">{image.caption}</figcaption> : null}
    </figure>
  );
}

export default function ArticleBody({ body, images }: { body: string; images: ArticleBodyImage[] }) {
  return (
    <>
      {parseArticleBody(body).map((block, i) => {
        if (block.kind === "paragraph") return <p key={i}>{block.text}</p>;
        const image = images.find((candidate) => candidate.position === block.n);
        return image ? <BodyFigure key={i} image={image} /> : null;
      })}
    </>
  );
}
