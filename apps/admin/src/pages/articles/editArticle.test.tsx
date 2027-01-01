// Edit article (Decision Log #1063): the saved values load into the Create form, and saving sends PATCH /admin/articles/:id.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/adminContent", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminContent")>();
  return { ...actual, createArticle: vi.fn(), getArticle: vi.fn(), updateArticle: vi.fn(), listCategories: vi.fn() };
});

import { createArticle, getArticle, listCategories, updateArticle, type Article } from "../../api/adminContent";
import EditArticlePage from "./EditArticlePage";

const ARTICLE = {
  id: "art-1",
  title: "Old title",
  body: "Old body\n\n[[image:1]]",
  excerpt: "Old summary",
  status: "draft",
  category: { id: "c-off", name: "Retired category", slug: "retired" },
  coverImage: { id: "m9", url: "https://m.example.com/9.jpg", type: "image" },
  images: [{ id: "i1", mediaAssetId: "m1", url: "https://m.example.com/1.jpg", alt: "A pitch", caption: null, width: 10, height: 10 }],
} as unknown as Article;

beforeEach(() => {
  vi.mocked(createArticle).mockReset();
  vi.mocked(getArticle).mockReset().mockResolvedValue(ARTICLE);
  vi.mocked(updateArticle).mockReset().mockResolvedValue(ARTICLE);
  vi.mocked(listCategories).mockResolvedValue({
    items: [{ id: "c1", name: "News", slug: "news", status: "active", createdAt: "2026-01-01T00:00:00Z", articleCount: 0 }],
    nextCursor: null,
  });
});
afterEach(cleanup);

function mount() {
  render(
    <MemoryRouter initialEntries={["/articles/art-1/edit"]}>
      <Routes>
        <Route path="/articles/:id/edit" element={<EditArticlePage />} />
        <Route path="/articles" element={<div>ARTICLES LIST</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("EditArticlePage", () => {
  it("loads the saved values, keeps a category that was switched off, and saves the whole article without changing its status", async () => {
    mount();
    const body = (await screen.findByLabelText("Article body")) as HTMLTextAreaElement;
    expect(body.value).toBe(ARTICLE.body);
    await screen.findByRole("option", { name: "News" });
    fireEvent.change(screen.getByDisplayValue("Old title"), { target: { value: "New title" } });
    fireEvent.click(screen.getByRole("button", { name: "Save as Draft" }));
    await screen.findByText("ARTICLES LIST");
    expect(updateArticle).toHaveBeenCalledWith("art-1", {
      title: "New title",
      body: ARTICLE.body,
      categoryId: "c-off",
      excerpt: "Old summary",
      coverImageId: "m9",
      images: [{ mediaAssetId: "m1", alt: "A pitch", caption: undefined }],
    });
    expect(createArticle).not.toHaveBeenCalled();
  });

  it("a published article offers one button, Save changes, and stays published", async () => {
    vi.mocked(getArticle).mockResolvedValue({ ...ARTICLE, status: "published" });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(updateArticle).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateArticle).mock.calls[0][1]).not.toHaveProperty("status");
    expect(screen.queryByRole("button", { name: "Save as Draft" })).toBeNull();
  });

  it("says so when the article cannot be loaded, and offers Try again", async () => {
    vi.mocked(getArticle).mockRejectedValueOnce(new AdminApiError(404, "Article not found"));
    mount();
    expect((await screen.findByRole("alert")).textContent).toContain("Article not found");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByDisplayValue("Old title")).not.toBeNull();
  });
});
