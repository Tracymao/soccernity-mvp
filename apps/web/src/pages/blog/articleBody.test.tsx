// sprint-6/article-inline-images (Decision Log #866): the article body renderer. The parser (marker lines, an unknown marker, a
// marker inside a sentence, no images), the figure it draws, and the CSS it ships.
import { describe, it, expect, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";
import ArticleBody, { FALLBACK_ASPECT_RATIO, imageAspectRatio, parseArticleBody } from "./ArticleBody";
import type { ArticleBodyImage } from "../../api/blog";

afterEach(cleanup);

const img = (position: number, over: Partial<ArticleBodyImage> = {}): ArticleBodyImage => ({
  position,
  url: `/media/${position}.jpg`,
  alt: `Alt ${position}`,
  caption: null,
  width: 800,
  height: 600,
  ...over,
});

describe("parseArticleBody", () => {
  it("turns each marker line into an image block and every other line into a paragraph", () => {
    expect(parseArticleBody("One.\n\n[[image:1]]\n\nTwo.\n[[image:2]]")).toEqual([
      { kind: "paragraph", text: "One." },
      { kind: "image", n: 1 },
      { kind: "paragraph", text: "Two." },
      { kind: "image", n: 2 },
    ]);
  });
  it("a marker inside a sentence stays text", () => {
    expect(parseArticleBody("See [[image:1]] for the photo.")).toEqual([{ kind: "paragraph", text: "See [[image:1]] for the photo." }]);
  });
  it("a body with no markers parses exactly as the old paragraph split did (blank lines dropped, lines trimmed)", () => {
    expect(parseArticleBody("  First  \n\n\nSecond\n")).toEqual([
      { kind: "paragraph", text: "First" },
      { kind: "paragraph", text: "Second" },
    ]);
  });
  it("tolerates spaces around a marker line", () => {
    expect(parseArticleBody("   [[image:3]]   ")).toEqual([{ kind: "image", n: 3 }]);
  });
});

describe("ArticleBody", () => {
  it("draws a figure with the alt text, lazy loading, async decoding and the size attributes, between its paragraphs", () => {
    const { container } = render(<ArticleBody body={"Before.\n\n[[image:1]]\n\nAfter."} images={[img(1, { caption: "Rex on the pitch" })]} />);
    const picture = screen.getByRole("img", { name: "Alt 1" });
    expect(picture.getAttribute("loading")).toBe("lazy");
    expect(picture.getAttribute("decoding")).toBe("async");
    expect(picture.getAttribute("width")).toBe("800");
    expect(picture.getAttribute("height")).toBe("600");
    expect(screen.getByText("Rex on the pitch").tagName).toBe("FIGCAPTION");
    const order = [...container.children].map((el) => el.tagName);
    expect(order).toEqual(["P", "FIGURE", "P"]);
  });

  it("always reserves the box: the aspect ratio comes from the stored size, and an old row with no size gets the fallback ratio", () => {
    const { container } = render(<ArticleBody body={"[[image:1]]\n\n[[image:2]]"} images={[img(1), img(2, { width: null, height: null })]} />);
    const pictures = [...container.querySelectorAll("img")];
    expect(pictures[0].style.aspectRatio).toBe("800 / 600");
    expect(pictures[1].style.aspectRatio).toBe("4 / 3");
    expect(imageAspectRatio({ width: 1200, height: 630 })).toBe("1200 / 630");
    expect(imageAspectRatio({ width: null, height: null })).toBe(FALLBACK_ASPECT_RATIO);
    expect(imageAspectRatio({ width: 800, height: null })).toBe(FALLBACK_ASPECT_RATIO);
  });

  it("no caption means no figcaption; no size means no size attributes", () => {
    const { container } = render(<ArticleBody body="[[image:1]]" images={[img(1, { width: null, height: null })]} />);
    expect(container.querySelector("figcaption")).toBeNull();
    const picture = screen.getByRole("img");
    expect(picture.hasAttribute("width")).toBe(false);
  });

  it("an unknown marker renders nothing, and a body with no images shows its text only", () => {
    const { container } = render(<ArticleBody body={"Text.\n\n[[image:4]]"} images={[img(1)]} />);
    expect(container.querySelectorAll("figure")).toHaveLength(0);
    expect(container.textContent).toBe("Text.");
    cleanup();
    const plain = render(<ArticleBody body={"Only text."} images={[]} />);
    expect(plain.container.querySelectorAll("img")).toHaveLength(0);
  });

  it("an image whose address this app may not draw renders nothing (safeImageUrl)", () => {
    const { container } = render(<ArticleBody body="[[image:1]]" images={[img(1, { url: "https://tracker.example.net/a.jpg" })]} />);
    expect(container.querySelectorAll("figure")).toHaveLength(0);
  });

  it("an image that fails to load leaves no broken box behind", () => {
    const { container } = render(<ArticleBody body={"Text.\n\n[[image:1]]"} images={[img(1)]} />);
    fireEvent.error(screen.getByRole("img"));
    expect(container.querySelectorAll("figure")).toHaveLength(0);
  });

  it("a marker inside a sentence is shown as written and draws nothing", () => {
    const { container } = render(<ArticleBody body="See [[image:1]] here." images={[img(1)]} />);
    expect(container.querySelectorAll("figure")).toHaveLength(0);
    expect(container.textContent).toBe("See [[image:1]] here.");
  });
});

describe("ArticleBody.css", () => {
  // eslint-disable-next-line no-undef -- Node global in a vitest file.
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/pages/blog/ArticleBody.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  it("uses tokens only, radius 12 (the large token), no shadow at rest, no font under 12px", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(css).toMatch(/border-radius:\s*var\(--sn-radius-lg\)/);
    expect(css).not.toMatch(/box-shadow/);
    for (const m of css.matchAll(/font:\s*\d+\s+(\d+)px/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(12);
  });
  it("keeps the image inside the text column and has no transition, animation or interactive class", () => {
    expect(css).toMatch(/\.article-body__img\s*\{[^}]*max-width:\s*100%/);
    expect(css).not.toMatch(/transition|animation|:hover/);
  });
});
