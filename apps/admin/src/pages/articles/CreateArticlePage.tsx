// Create New Post — Figma frames G4-1 to G4-8 (Decision Log #625).
//
// Real data: POST /admin/articles (Build Plan Section 4.8, built by
// sprint-5/admin-articles-categories-backend). Title/body/category are
// wired and submittable. Images placed INSIDE the text (the "Images" area under the body;
// sprint-6/article-inline-images, Decision Log #866) replace the old disabled "Upload Images" stub:
// [[image:N]] on a line of its own places image N; see ArticleImagesEditor.tsx. Separate from the
// cover image field below.
//
// Excerpt (Decision Log #333, resolved by feat/article-excerpt-field) —
// a real, optional field, not on the original Figma frame, now drawn in G4-1 to G4-8
// (G4-1 7122:69271 to G4-8 7122:70459). Left blank,
// the public Blog feed falls back to a computed truncation of the body
// (services/api's own excerpt.util.ts); the fallback is unaffected by
// this addition.
//
// Cover image (Decision Log #334, resolved by feat/article-cover-image)
// — a real, optional field, also not on the original Figma frame, now drawn in G4-1 to G4-8
// (G4-1 7122:69271 to G4-8 7122:70459) (see
// CoverImagePicker.tsx's own header comment). A PICKER, not an uploader
// — reuses the already-shipped Media library (GET /admin/media) rather
// than adding a new upload flow inline; distinct from the still-disabled
// inline attachment control above.
//
// The Save as Draft / Publish pair is drawn in G4-1 to G4-8 (G4-1 7122:69271;
// G4-6 saving 7122:70123; G4-7 publishing 7122:70291; G4-8 submit error
// 7122:70459). (The original "Submit Post" button just POSTs, and CreateArticleDto's own
// `status` is optional, defaulting server-side to 'draft') — the single
// button is split into two ("Save as Draft" / "Publish") rather than
// inventing a checkbox, matching this project's established "no design
// exists, build plainly and flag it" precedent (AdminProfilePage.tsx's
// Change Password panel, PR #245's ReportAction component). Both call
// the same createArticle(), differing only in the `status` sent.
import { useRef, useState } from "react";
import { useNavigate, Link } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import { AdminApiError } from "../../api/adminClient";
import { createArticle, listCategories, updateArticle, type Article, type ArticleStatus, type Category } from "../../api/adminContent";
import type { MediaAsset } from "../../api/adminMedia";
import { useAsyncData } from "../content/adminContentShared";
import CoverImagePicker from "./CoverImagePicker";
import ArticleImagesEditor, { imageProblems, type EditorImage } from "./ArticleImagesEditor";
import "../content/content.css";

// The Media library row an article already points at. Only the id and url are known here, and only they are used.
function savedMedia(id: string, url: string): MediaAsset {
  return { id, url, type: "image", size: 0, uploaderId: "", createdAt: "" };
}

export default function CreateArticlePage() {
  return <ArticleForm />;
}

/** With `article`, the same form edits it: a draft can be saved or published; a published article is saved in place. */
export function ArticleForm({ article }: { article?: Article }) {
  const navigate = useNavigate();
  const { data: categoryPage, loading: loadingCategories, error: categoryError } = useAsyncData(
    () => listCategories({ status: "active", limit: 50 }),
    [],
  );
  const active: Pick<Category, "id" | "name">[] = categoryPage?.items ?? [];
  // The article's own category may have been switched off since; keep it selectable so saving does not move the article.
  const categories = article && !active.some((c) => c.id === article.category.id) ? [article.category, ...active] : active;

  const [title, setTitle] = useState(article?.title ?? "");
  const [body, setBody] = useState(article?.body ?? "");
  const [categoryId, setCategoryId] = useState(article?.category.id ?? "");
  const [excerpt, setExcerpt] = useState(article?.excerpt ?? "");
  const [coverImage, setCoverImage] = useState<MediaAsset | null>(
    article?.coverImage ? savedMedia(article.coverImage.id, article.coverImage.url) : null,
  );
  // sprint-6/article-inline-images (#866): images placed in the body by [[image:N]] lines.
  const [images, setImages] = useState<EditorImage[]>(() =>
    (article?.images ?? []).map((i) => ({ key: `saved-${i.id}`, media: savedMedia(i.mediaAssetId, i.url), alt: i.alt, caption: i.caption ?? "" })),
  );
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const problems = imageProblems(images, body);
  const [error, setError] = useState<string | null>(null);
  // Which target status is currently in flight — null when idle. Tracked
  // per-status (not a plain boolean) so only the button that was actually
  // clicked shows its own "…ing" label while the other stays disabled.
  const [saving, setSaving] = useState<ArticleStatus | null>(null);

  const canSubmit = title.trim().length > 0 && body.trim().length > 0 && categoryId.length > 0 && problems.length === 0;

  const handleSubmit = async (status: ArticleStatus) => {
    setError(null);
    if (!canSubmit) {
      setError(problems.length > 0 ? problems.join(" ") : "Title, article body, and category are all required.");
      return;
    }
    setSaving(status);
    const imageInputs = images.map((i) => ({
      mediaAssetId: i.media.id,
      alt: i.alt.trim(),
      caption: i.caption.trim() || undefined,
      // No width or height: the API reads them from the stored file (the browser's measurement is for the preview only).
    }));
    try {
      if (article) {
        // Everything is sent, so an emptied field is really cleared. The status is sent only when it changes.
        await updateArticle(article.id, {
          title: title.trim(),
          body: body.trim(),
          categoryId,
          excerpt: excerpt.trim(),
          coverImageId: coverImage?.id ?? null,
          images: imageInputs,
          ...(status !== article.status ? { status } : {}),
        });
        navigate("/articles");
        return;
      }
      const created = await createArticle({
        title: title.trim(),
        body: body.trim(),
        categoryId,
        status,
        excerpt: excerpt.trim() || undefined,
        coverImageId: coverImage?.id,
        ...(images.length > 0
          ? { images: imageInputs }
          : {}),
      });
      navigate("/articles", { state: { createdArticleId: created.id } });
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : `Couldn't ${article ? "save" : "create"} the article. Please try again.`);
      setSaving(null);
    }
  };

  return (
    <>
      <AdminPageHeader title={article ? "Edit article" : "Create New Post"} />
      <div className="ac-page ac-create">
        <div className="ac-back">
          <Link to="/articles">← Articles</Link>
        </div>

        {error ? (
          <p className="ac-error" role="alert">
            {error}
          </p>
        ) : null}

        <label className="ac-field">
          <span>Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} disabled={saving !== null} />
        </label>

        <label className="ac-field">
          <span>Article body</span>
          <textarea ref={bodyRef} value={body} onChange={(e) => setBody(e.target.value)} rows={10} disabled={saving !== null} />
        </label>

        {/* Not `<label className="ac-field">...</label>` like the fields
            above — the hint text sits OUTSIDE the <label> element on
            purpose, so it isn't folded into the textarea's own
            accessible name (an unconditional sibling, unlike the
            Category field's own conditional ac-hint spans below, which
            in their default not-rendered state don't hit this). */}
        <div className="ac-field">
          <label>
            <span>Excerpt (optional)</span>
            <textarea
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              rows={2}
              maxLength={300}
              disabled={saving !== null}
            />
          </label>
          <span className="ac-hint">
            Shown on the public Blog feed. Leave blank to use an automatic summary of the article body instead.
          </span>
        </div>

        <CoverImagePicker selected={coverImage} onChange={setCoverImage} disabled={saving !== null} />

        <label className="ac-field">
          <span>Category</span>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            disabled={saving !== null || loadingCategories}
          >
            <option value="">{loadingCategories ? "Loading categories…" : "Select category…"}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {categoryError ? <span className="ac-hint">Couldn't load categories: {categoryError}</span> : null}
          {!loadingCategories && !categoryError && categories.length === 0 ? (
            <span className="ac-hint">
              No active categories exist yet. <Link to="/categories/new">Add one first</Link>.
            </span>
          ) : null}
        </label>

        <ArticleImagesEditor
          images={images}
          onImagesChange={setImages}
          body={body}
          onBodyChange={setBody}
          bodyRef={bodyRef}
          disabled={saving !== null}
        />

        {problems.length > 0 ? (
          <p className="ac-error" role="alert" data-testid="image-problems">
            Before you save: {problems.join(" ")}
          </p>
        ) : null}

        <div className="ac-action-row">
          {article?.status === "published" ? null : (
            <button
              type="button"
              className="ac-btn ac-btn--outline"
              onClick={() => handleSubmit("draft")}
              disabled={saving !== null || !canSubmit}
            >
              {saving === "draft" ? "Saving…" : "Save as Draft"}
            </button>
          )}
          <button
            type="button"
            className="ac-btn ac-btn--primary"
            onClick={() => handleSubmit("published")}
            disabled={saving !== null || !canSubmit}
          >
            {article?.status === "published"
              ? saving === "published"
                ? "Saving…"
                : "Save changes"
              : saving === "published"
                ? "Publishing…"
                : "Publish"}
          </button>
        </div>
      </div>
    </>
  );
}
