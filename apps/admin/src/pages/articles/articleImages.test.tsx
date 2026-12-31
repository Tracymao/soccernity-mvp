// sprint-6/article-inline-images (Decision Log #866): the Images area on Create article. Marker helpers, upload, choose from the
// library, insert in text, remove, the submit gates, the request body, and the CSS rules this area follows.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import fs from "node:fs";
import path from "node:path";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/adminContent", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminContent")>();
  return { ...actual, createArticle: vi.fn(), listCategories: vi.fn() };
});
vi.mock("../../api/adminMedia", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminMedia")>();
  return { ...actual, listMedia: vi.fn(), uploadMedia: vi.fn() };
});

import { createArticle, listCategories } from "../../api/adminContent";
import { listMedia, uploadMedia, type MediaAsset } from "../../api/adminMedia";
import CreateArticlePage from "./CreateArticlePage";
import { insertMarker, markerCounts, markerNumber, removeImageFromBody, swapImagesInBody } from "./articleImageMarkers";

const media = (n: number): MediaAsset => ({ id: `m${n}`, uploaderId: "u", url: `https://m.example.com/${n}.jpg`, type: "image", size: 2048, createdAt: "2026-12-01T00:00:00Z" });

beforeEach(() => {
  vi.mocked(createArticle).mockReset();
  vi.mocked(listMedia).mockReset();
  vi.mocked(uploadMedia).mockReset();
  vi.mocked(listCategories).mockResolvedValue({ items: [{ id: "c1", name: "News", slug: "news", status: "active", createdAt: "2026-01-01T00:00:00Z", articleCount: 0 }], nextCursor: null });
});
afterEach(cleanup);

function mount() {
  return render(
    <MemoryRouter>
      <CreateArticlePage />
    </MemoryRouter>,
  );
}
const body = () => screen.getByLabelText("Article body") as HTMLTextAreaElement;
const uploadFile = (file: File) => fireEvent.change(screen.getByLabelText("Choose an image file to upload"), { target: { files: [file] } });

async function attachFromLibrary(n: number) {
  vi.mocked(listMedia).mockResolvedValue({ items: [media(n)], nextCursor: null });
  fireEvent.click(screen.getByRole("button", { name: /Choose from library/ }));
  fireEvent.click(await screen.findByTitle(`${n}.jpg`));
}

describe("marker helpers", () => {
  it("reads a marker only when it is a line of its own", () => {
    expect(markerNumber("[[image:3]]")).toBe(3);
    expect(markerNumber("a [[image:3]] b")).toBeNull();
    expect([...markerCounts("[[image:1]]\n\n[[image:1]]\ntext [[image:2]]")]).toEqual([[1, 2]]);
  });
  it("inserts on its own line: at the start, mid-line, and between paragraphs", () => {
    expect(insertMarker("", 1, 0, 0)).toEqual({ body: "[[image:1]]\n", cursor: 12 });
    const mid = insertMarker("Hello world", 2, 5, 5);
    expect(mid.body).toBe("Hello\n\n[[image:2]]\n\nworld");
    const between = insertMarker("One\n\nTwo", 1, 5, 5);
    expect(between.body).toBe("One\n\n[[image:1]]\n\nTwo");
    expect(insertMarker("End", 1, 3, 3).body).toBe("End\n\n[[image:1]]\n");
  });
  it("removing image k drops its line and renumbers the later markers", () => {
    expect(removeImageFromBody("A\n\n[[image:1]]\n\nB\n\n[[image:2]]\n\nC\n\n[[image:3]]", 2)).toBe("A\n\n[[image:1]]\n\nB\n\nC\n\n[[image:2]]");
  });
});

describe("swapImagesInBody", () => {
  it("swaps the two numbers on marker lines only and leaves every other character alone", () => {
    const text = "Intro [[image:1]] stays.\r\n[[image:1]]\r\nMid\n\n[[image:2]]\n\n[[image:3]]\nEnd";
    expect(swapImagesInBody(text, 1, 2)).toBe("Intro [[image:1]] stays.\r\n[[image:2]]\r\nMid\n\n[[image:1]]\n\n[[image:3]]\nEnd");
  });
  it("swapping twice gives the original body back", () => {
    const text = "A\n\n[[image:2]]\n\nB\n\n[[image:3]]";
    expect(swapImagesInBody(swapImagesInBody(text, 2, 3), 2, 3)).toBe(text);
  });
});

describe("Images area", () => {
  it("starts empty with 0 of 5, and no problems line", () => {
    mount();
    expect(screen.getByText("0 of 5")).not.toBeNull();
    expect(screen.queryByTestId("image-problems")).toBeNull();
  });

  it("uploads through the Media library endpoint, shows Uploading, and attaches the image", async () => {
    let finish!: (m: MediaAsset) => void;
    vi.mocked(uploadMedia).mockReturnValue(new Promise((r) => (finish = r)));
    mount();
    uploadFile(new File(["x"], "dog.jpg", { type: "image/jpeg" }));
    expect(await screen.findByText(/Uploading dog\.jpg/)).not.toBeNull();
    expect((screen.getByRole("button", { name: "Upload image" }) as HTMLButtonElement).disabled).toBe(true);
    finish(media(1));
    expect(await screen.findByText("Image 1 of 1")).not.toBeNull();
    expect(screen.getByText("1 of 5")).not.toBeNull();
    expect(uploadMedia).toHaveBeenCalledTimes(1);
  });

  it("shows an upload failure with Try again and Dismiss, and retries the same file", async () => {
    vi.mocked(uploadMedia).mockRejectedValueOnce(new AdminApiError(413, "The file is too large.")).mockResolvedValueOnce(media(1));
    mount();
    uploadFile(new File(["x"], "dog.jpg", { type: "image/jpeg" }));
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("The file is too large.")).not.toBeNull();
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Image 1 of 1")).not.toBeNull();
    expect(uploadMedia).toHaveBeenCalledTimes(2);
  });

  it("refuses a non-image and a file over 50 MB without calling the server", async () => {
    mount();
    uploadFile(new File(["x"], "notes.pdf", { type: "application/pdf" }));
    expect(await screen.findByText(/not an image/)).not.toBeNull();
    const big = new File(["x"], "big.jpg", { type: "image/jpeg" });
    Object.defineProperty(big, "size", { value: 51 * 1024 * 1024 });
    uploadFile(big);
    expect(await screen.findByText(/That image is larger than 50 MB/)).not.toBeNull();
    expect(uploadMedia).not.toHaveBeenCalled();
  });

  it("chooses from the library, and a load error offers a retry through reopening", async () => {
    vi.mocked(listMedia).mockRejectedValueOnce(new AdminApiError(500, "Couldn't load the media library."));
    mount();
    fireEvent.click(screen.getByRole("button", { name: /Choose from library/ }));
    expect(await screen.findByText("Couldn't load the media library.")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Close library/ }));
    await attachFromLibrary(2);
    expect(await screen.findByText("Image 1 of 1")).not.toBeNull();
    expect(screen.queryByRole("group", { name: "Choose an image from the library" })).toBeNull();
  });

  it("Insert in text puts the marker at the cursor and then disables itself; the row says Placed in text", async () => {
    mount();
    fireEvent.change(body(), { target: { value: "First paragraph.\n\nSecond paragraph." } });
    body().setSelectionRange(16, 16);
    await attachFromLibrary(1);
    expect(screen.getByText("Not placed yet")).not.toBeNull();
    const insert = screen.getByRole("button", { name: "Insert in text" }) as HTMLButtonElement;
    fireEvent.click(insert);
    expect(body().value).toBe("First paragraph.\n\n[[image:1]]\n\nSecond paragraph.");
    expect(screen.getByText("Placed in text")).not.toBeNull();
    expect((screen.getByRole("button", { name: "Insert in text" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("Remove takes out the image and its marker and renumbers the rest", async () => {
    mount();
    await attachFromLibrary(1);
    await attachFromLibrary(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Insert in text" })[0]);
    fireEvent.click(screen.getAllByRole("button", { name: "Insert in text" })[1]);
    expect(body().value).toContain("[[image:1]]");
    expect(body().value).toContain("[[image:2]]");
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    expect(body().value.trim()).toBe("[[image:1]]");
    expect(screen.getByText("1 of 5")).not.toBeNull();
  });

  it("stops at five images: 5 of 5, and Upload and Choose are disabled", async () => {
    mount();
    for (let n = 1; n <= 5; n += 1) await attachFromLibrary(n);
    expect(screen.getByText("5 of 5")).not.toBeNull();
    expect((screen.getByRole("button", { name: "Upload image" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: /Choose from library/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/all 5 images/)).not.toBeNull();
  });
});

describe("reorder", () => {
  const up = (n: number) => screen.getByRole("button", { name: `Move image ${n} up` }) as HTMLButtonElement;
  const down = (n: number) => screen.getByRole("button", { name: `Move image ${n} down` }) as HTMLButtonElement;
  const altBoxes = () => screen.getAllByLabelText(/Alt text/) as HTMLInputElement[];

  // Insert in text disables itself once an image is placed, so click the next enabled one each time.
  const insertAll = () => {
    for (;;) {
      const next = (screen.getAllByRole("button", { name: "Insert in text" }) as HTMLButtonElement[]).find((b) => !b.disabled);
      if (!next) return;
      fireEvent.click(next);
    }
  };

  async function three() {
    mount();
    fireEvent.change(body(), { target: { value: "Top.\n\nMiddle.\n\nBottom." } });
    for (const n of [1, 2, 3]) await attachFromLibrary(n);
    altBoxes().forEach((box, i) => fireEvent.change(box, { target: { value: `Alt ${i + 1}` } }));
    body().setSelectionRange(0, 0);
    insertAll();
    return body().value;
  }

  it("shows the position in each title, and disables Move up on the first and Move down on the last", async () => {
    await three();
    expect(screen.getByText("Image 1 of 3")).not.toBeNull();
    expect(screen.getByText("Image 3 of 3")).not.toBeNull();
    expect(up(1).disabled).toBe(true);
    expect(down(3).disabled).toBe(true);
    expect(up(2).disabled).toBe(false);
    expect(down(1).disabled).toBe(false);
  });

  it("moving an image down swaps the rows and rewrites the markers in the same step, so each marker still points at the same picture", async () => {
    await three();
    const before = body().value;
    expect([...markerCounts(before)]).toEqual([[1, 1], [2, 1], [3, 1]]);
    const order = (v: string) => v.split("\n").map((l) => markerNumber(l)).filter((n) => n !== null);
    const firstOrder = order(before);
    fireEvent.click(down(1));
    // Rows: the picture that was 1 is now 2.
    expect(altBoxes().map((b) => b.value)).toEqual(["Alt 2", "Alt 1", "Alt 3"]);
    // Body: the picture that was marker 1 now says 2 and the other way round, the text itself is unchanged.
    const after = body().value;
    expect(after).toBe(swapImagesInBody(before, 1, 2));
    expect(order(after)).toEqual(firstOrder.map((n) => (n === 1 ? 2 : n === 2 ? 1 : n)));
    expect(after.replace(/\[\[image:\d\]\]/g, "X")).toBe(before.replace(/\[\[image:\d\]\]/g, "X"));
    expect(document.querySelector(".ai-sr-only")?.textContent).toBe("Image moved to position 2");
    // Still agreeing: nothing blocks saving.
    expect(screen.queryByTestId("image-problems")).toBeNull();
  });

  it("moving the last image up, then the first down, keeps list and markers agreeing; first and last end up disabled correctly", async () => {
    await three();
    fireEvent.click(up(3));
    expect(altBoxes().map((b) => b.value)).toEqual(["Alt 1", "Alt 3", "Alt 2"]);
    expect(document.querySelector(".ai-sr-only")?.textContent).toBe("Image moved to position 2");
    fireEvent.click(up(2));
    expect(altBoxes().map((b) => b.value)).toEqual(["Alt 3", "Alt 1", "Alt 2"]);
    expect(document.querySelector(".ai-sr-only")?.textContent).toBe("Image moved to position 1");
    expect(up(1).disabled).toBe(true);
    expect(screen.queryByTestId("image-problems")).toBeNull();
    expect([...markerCounts(body().value)].sort()).toEqual([[1, 1], [2, 1], [3, 1]]);
  });

  it("puts the cursor and selection in the body back where they were", async () => {
    await three();
    await new Promise((r) => requestAnimationFrame(() => r(null))); // let the Insert in text cursor move finish first
    body().setSelectionRange(5, 9);
    fireEvent.click(down(2));
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    expect(body().selectionStart).toBe(5);
    expect(body().selectionEnd).toBe(9);
  });

  it("works from the keyboard: the buttons are real buttons reachable in tab order, and Enter/Space (a click) moves", async () => {
    await three();
    const button = down(1);
    expect(button.tagName).toBe("BUTTON");
    expect(button.tabIndex).toBe(0);
    expect(button.getAttribute("aria-label")).toBe("Move image 1 down");
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    expect(altBoxes().map((b) => b.value)).toEqual(["Alt 2", "Alt 1", "Alt 3"]);
  });

  it("sends the images in the new order, with the markers renumbered to match", async () => {
    vi.mocked(createArticle).mockResolvedValue({} as never);
    mount();
    await screen.findByRole("option", { name: "News" });
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "A title" } });
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "c1" } });
    fireEvent.change(body(), { target: { value: "Text." } });
    await attachFromLibrary(1);
    await attachFromLibrary(2);
    altBoxes().forEach((box, i) => fireEvent.change(box, { target: { value: `Alt ${i + 1}` } }));
    insertAll();
    fireEvent.click(down(1));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(createArticle).toHaveBeenCalled());
    const sent = vi.mocked(createArticle).mock.calls[0][0];
    expect(sent.images?.map((i) => i.mediaAssetId)).toEqual(["m2", "m1"]);
    // Image m1 was first in the text and is now second in the list, so its marker says 2 and comes first in the text.
    const lines = sent.body.split("\n").filter((l) => /^\[\[image:\d\]\]$/.test(l));
    expect(lines).toEqual(["[[image:2]]", "[[image:1]]"]);
  });
});

describe("submit gates and request", () => {
  async function ready() {
    mount();
    await screen.findByRole("option", { name: "News" });
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "A title" } });
    fireEvent.change(body(), { target: { value: "Some text." } });
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "c1" } });
  }
  const publish = () => screen.getByRole("button", { name: "Publish" }) as HTMLButtonElement;

  it("cannot be saved while an image is unplaced or lacks alt text, with plain sentences saying why", async () => {
    await ready();
    expect(publish().disabled).toBe(false);
    await attachFromLibrary(1);
    expect(publish().disabled).toBe(true);
    const line = screen.getByTestId("image-problems");
    expect(line.textContent).toContain("Image 1 needs alt text.");
    expect(line.textContent).toContain("Image 1 is not placed in the text yet.");
    fireEvent.change(screen.getByLabelText(/Alt text/), { target: { value: "A dog on grass" } });
    expect(screen.getByTestId("image-problems").textContent).not.toContain("alt text");
    fireEvent.click(screen.getByRole("button", { name: "Insert in text" }));
    expect(screen.queryByTestId("image-problems")).toBeNull();
    expect(publish().disabled).toBe(false);
  });

  it("shows the alt error under the field after the person leaves it empty, as navy text", async () => {
    await ready();
    await attachFromLibrary(1);
    const alt = screen.getByLabelText(/Alt text/);
    expect(screen.queryByText(/Add alt text\./)).toBeNull();
    fireEvent.blur(alt);
    expect(screen.getByText(/Add alt text\./)).not.toBeNull();
    expect(alt.getAttribute("aria-invalid")).toBe("true");
  });

  it("flags a marker typed by hand that points at no image, and a marker repeated", async () => {
    await ready();
    fireEvent.change(body(), { target: { value: "Text\n\n[[image:2]]" } });
    expect(screen.getByTestId("image-problems").textContent).toContain("[[image:2]] in the text has no image.");
    await attachFromLibrary(1);
    fireEvent.change(body(), { target: { value: "[[image:1]]\n\n[[image:1]]" } });
    expect(screen.getByTestId("image-problems").textContent).toContain("more than once");
  });

  it("sends images in order with trimmed alt and caption, and no browser-measured size (the API reads it from the file)", async () => {
    vi.mocked(createArticle).mockResolvedValue({} as never);
    await ready();
    await attachFromLibrary(1);
    fireEvent.change(screen.getByLabelText(/Alt text/), { target: { value: "  A dog  " } });
    fireEvent.change(screen.getByLabelText(/Caption/), { target: { value: "  Rex  " } });
    fireEvent.click(screen.getByRole("button", { name: "Insert in text" }));
    fireEvent.click(publish());
    await waitFor(() => expect(createArticle).toHaveBeenCalled());
    const sent = vi.mocked(createArticle).mock.calls[0][0];
    expect(sent.body).toContain("[[image:1]]");
    expect(sent.images).toEqual([{ mediaAssetId: "m1", alt: "A dog", caption: "Rex" }]);
  });

  it("sends no images key for an article without images (unchanged request)", async () => {
    vi.mocked(createArticle).mockResolvedValue({} as never);
    await ready();
    fireEvent.click(publish());
    await waitFor(() => expect(createArticle).toHaveBeenCalled());
    expect(vi.mocked(createArticle).mock.calls[0][0]).not.toHaveProperty("images");
  });

  it("shows the API's plain 422 message as the page error", async () => {
    vi.mocked(createArticle).mockRejectedValue(new AdminApiError(422, "Image 1 is not placed in the text. Add [[image:1]] on a line of its own, or remove the image."));
    await ready();
    fireEvent.click(publish());
    expect((await screen.findByRole("alert")).textContent).toContain("Image 1 is not placed");
  });
});

describe("styles", () => {
  // eslint-disable-next-line no-undef -- Node global in a vitest file.
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/pages/articles/articleImages.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  it("uses theme tokens only: no hex or rgb colours", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/);
    expect([...css.matchAll(/var\((--[a-z0-9-]+)/g)].every((m) => m[1].startsWith("--sn-"))).toBe(true);
  });
  it("uses only the allowed radii (token, or 50% for the spinner circle)", () => {
    for (const m of css.matchAll(/border-radius:\s*([^;]+);/g)) expect(["var(--sn-radius-md)", "50%"]).toContain(m[1].trim());
  });
  it("has no font size under 12px, and fields are 48px and inline buttons 40px", () => {
    for (const m of css.matchAll(/font-size:\s*(\d+)px/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(12);
    expect(css).toMatch(/\.ai-field input\s*\{[^}]*height:\s*48px/);
    expect(css).toMatch(/\.ai-btn\s*\{[^}]*height:\s*40px/);
  });
  it("disabled buttons are navy text on a grey fill, and error text is navy", () => {
    expect(css).toMatch(/\.ai-btn:disabled\s*\{[^}]*background-color:\s*var\(--sn-icon-inactive\)[^}]*color:\s*var\(--sn-text-primary\)/);
    expect(css).toMatch(/\.ai-error-text\s*\{[^}]*color:\s*var\(--sn-text-primary\)/);
  });
  it("has a reduced-motion block where there is a transition or animation, and focus-visible rules", () => {
    expect(css).toMatch(/transition:/);
    expect(css).toMatch(/animation:/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*transition:\s*none[\s\S]*animation:\s*none/);
    expect(css).toMatch(/\.ai-btn:focus-visible/);
    expect(css).toMatch(/\.ai-move\s*\{[^}]*width:\s*40px/);
    expect(css).toMatch(/\.ai-field input:focus-visible/);
  });
});
