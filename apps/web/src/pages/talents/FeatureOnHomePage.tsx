// Where the shortlist notification lands: one clip, one question (Figma
// "Talents creator — Notification — Shortlist", 7502:102804).
import { Link, useParams } from "react-router";
import FeatureOnHomeSetting from "../../components/talents/FeatureOnHomeSetting";
import { getStoredAccessToken } from "../../lib/session";

export default function FeatureOnHomePage() {
  const { postId = "" } = useParams();
  const token = getStoredAccessToken();
  return (
    <main style={{ maxWidth: 560, margin: "0 auto", padding: "32px 16px" }}>
      <h1>Your clip could be featured on the Soccernity homepage. Allow it?</h1>
      {token ? (
        <FeatureOnHomeSetting accessToken={token} postId={postId} />
      ) : (
        <p>
          <Link to="/login">Sign in</Link> to answer.
        </p>
      )}
      <p>
        <Link to="/notifications">Back to notifications</Link>
      </p>
    </main>
  );
}
