// Edit an article (Decision Log #1063): loads it, then hands it to the same form that creates one.
// No Figma frame yet; it is the Create New Post form (G4-1 to G4-8) with the saved values in it.
import { Link, useParams } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import { getArticle } from "../../api/adminContent";
import { useAsyncData } from "../content/adminContentShared";
import { ArticleForm } from "./CreateArticlePage";
import "../content/content.css";

export default function EditArticlePage() {
  const { id = "" } = useParams<{ id: string }>();
  const { data: article, loading, error, reload } = useAsyncData(() => getArticle(id), [id]);

  if (article && !loading) return <ArticleForm key={article.id} article={article} />;
  return (
    <>
      <AdminPageHeader title="Edit article" />
      <div className="ac-page ac-create">
        <div className="ac-back">
          <Link to="/articles">← Articles</Link>
        </div>
        {loading ? <p className="ac-loading">Loading the article…</p> : null}
        {error ? (
          <p className="ac-error" role="alert">
            {error}{" "}
            <button type="button" className="ac-link" onClick={reload}>
              Try again
            </button>
          </p>
        ) : null}
      </div>
    </>
  );
}
