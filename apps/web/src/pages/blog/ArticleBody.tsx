// The article body renderer (sprint-6/article-inline-images, Decision Log #866). The body is plain text: every non-blank line is a
// paragraph, as before. A line that is exactly [[image:N]] is a marker and becomes a <figure> with the Nth image. A marker inside a
// sentence is not a marker (it stays text); a marker with no matching image, or whose address is not one this app may draw
// (lib/safeImageUrl.ts), renders nothing. Only this renderer and its styles changed; the page around it did not.
// sprint-6/a17-followups (Decision Log #876): the picture always reserves its box (aspect-ratio from the size the API read from the
// stored file), so nothing shifts when it loads.
// A picture opens in the media viewer (Decision Log #1068); swiping there stays inside this article. No report.
import { useState } from "react";
import type { ArticleBodyImage } from "../../api/blog";
import { safeImageUrl } from "../../lib/safeImageUrl";
import MediaViewer, { type ViewerItem } from "../../components/MediaViewer/MediaViewer";
import OpenPicture from "../../components/MediaViewer/OpenPicture";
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

/** Used only for an image stored before the API began reading sizes from the file; every newer image has its real ratio. */
export const FALLBACK_ASPECT_RATIO = "4 / 3";

/** The box the picture always gets, so nothing shifts when it loads: the stored size as `w / h`, else the fallback. */
export function imageAspectRatio(image: Pick<ArticleBodyImage, "width" | "height">): string {
  return image.width && image.height ? `${image.width} / ${image.height}` : FALLBACK_ASPECT_RATIO;
}

function BodyFigure({ image, onOpen, onFail }: { image: ArticleBodyImage; onOpen: () => void; onFail: () => void }) {
  const src = safeImageUrl(image.url);
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  const sized = image.width && image.height ? { width: image.width, height: image.height } : {};
  return (
    <figure className="article-body__figure">
      <OpenPicture onOpen={onOpen} named={Boolean(image.alt)} fill>
        <img
          className="article-body__img"
          src={src}
          alt={image.alt}
          loading="lazy"
          decoding="async"
          {...sized}
          style={{ aspectRatio: imageAspectRatio(image) }}
          onError={() => {
            setFailed(true);
            onFail();
          }}
        />
      </OpenPicture>
      {image.caption ? <figcaption className="article-body__caption">{image.caption}</figcaption> : null}
    </figure>
  );
}

export default function ArticleBody({ body, images }: { body: string; images: ArticleBodyImage[] }) {
  const [opened, setOpened] = useState<string | null>(null);
  // Pictures that failed to load are not drawn, so the viewer leaves them out too.
  const [failed, setFailed] = useState<ReadonlySet<number>>(new Set());
  const blocks = parseArticleBody(body).map((block, i) => ({
    block,
    key: String(i),
    image: block.kind === "image" ? images.find((candidate) => candidate.position === block.n) : undefined,
  }));
  const viewable: ViewerItem[] = [];
  for (const { key, image } of blocks) {
    const src = image ? safeImageUrl(image.url) : null;
    if (image && src && !failed.has(image.position)) viewable.push({ key, kind: "image", src, label: image.alt });
  }
  return (
    <>
      {blocks.map(({ block, key, image }) => {
        if (block.kind === "paragraph") return <p key={key}>{block.text}</p>;
        return image ? (
          <BodyFigure
            key={key}
            image={image}
            onOpen={() => setOpened(key)}
            onFail={() => setFailed((all) => new Set(all).add(image.position))}
          />
        ) : null;
      })}
      {opened !== null && <MediaViewer items={viewable} startKey={opened} onClose={() => setOpened(null)} />}
    </>
  );
}
