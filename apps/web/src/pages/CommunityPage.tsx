// Community -- the authenticated feed. This is the destination a
// logged-in user lands on (Decision Log #152 routes signed-in visitors
// here from "/"), and the screen Build Plan Section 6's Sprint 2
// done-when criterion is measured against: "a user can post, follow
// another user or club, like/comment, and save a post, all reflected
// correctly on refresh."
//
// Figma source: "Community Home Page Template" (COMPONENT_SET 1306:7149),
// variant "Desktop - 6" (1306:7148). The template is a three-column
// social layout. Only the CENTRE column (composer + feed) is wired to
// real data:
//   - Composer  -> POST /posts                     (api/feed.ts)
//   - Feed      -> GET  /posts/feed                 (api/feed.ts)
//   - per post  -> like/unlike, save/unsave,
//                  comments (GET/POST), follow author (api/feed.ts + api/users.ts)
//
// The left "Trends" rail has NO backing endpoint anywhere in Build Plan
// Section 4 (no trending endpoint exists on this screen's data path) and
// renders illustrative sample content, clearly captioned "Sample", the
// same discipline ProfilePage.tsx applies to its own unbacked tabs.
//
// The right rail is the message sidebar + chat pop-ups (B-066, Figma frame
// 1306:354), wired to the Messaging endpoints (api/messaging.ts) -- see
// community/messages/CommunityMessages.tsx. Desktop only; on a phone-width
// viewport the right rail is hidden and /messages is the messaging screen.
//
// No-session handling mirrors ProfilePage.tsx: a visit with no stored
// access token renders an explicit "log in to see your feed" prompt and
// never calls the API, rather than a blank page or a thrown error.
// Session is read directly via src/lib/session.ts (no AuthContext exists
// yet -- see that file's header comment).
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { getFeed, FeedApiError, type FeedPost } from "../api/feed";
import { getCurrentContest, type CurrentContestResponse } from "../api/contest";
import { getUser, type UserProfile } from "../api/users";
import { decodeAccessToken, getStoredAccessToken } from "../lib/session";
import PostCard from "./community/PostCard";
import FinalWeekCarousel from "./community/FinalWeekCarousel";
import PostComposer from "./community/PostComposer";
import CommunityMessages from "./community/messages/CommunityMessages";
import "../styles/socialControls.css";
import "./community/CommunityPage.css";
import { COMPETITION_PLAY_COPY } from "./competitions/competitionCopy";
import { SkeletonList } from "../components/loading/Skeleton";

type LoadState = "loading" | "loaded" | "error" | "no-session";

// Entrance motion (look and feel only, Decision Log #703). The first posts of the feed animate in on the
// first load of the feed in this browser tab and never again: not on "Load more", not when the feed is
// fetched again, not when you come back to the page, not on a browser refresh (the flag lives in
// sessionStorage). A post you publish enters at the top. Both are cleared after a moment so a card that
// is mounted again later does not replay.
const INTRO_KEY = "sn-community-feed-intro";
const INTRO_COUNT = 6;
const ENTER_CLEAR_MS = 1500;

function claimFeedIntro(): boolean {
  try {
    if (window.sessionStorage.getItem(INTRO_KEY)) return false;
    window.sessionStorage.setItem(INTRO_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

// Hardcoded sample content for the side rails -- no endpoint backs any of
// it (see this file's header comment). Kept close to Figma frame
// 1306:7148's own placeholder content.
const SAMPLE_TRENDS = [
  { topic: "#ChelseaVsArsenal", meta: "2,500 posts" },
  { topic: "Manchester United", meta: "2,325 posts" },
  { topic: "Alex Ferguson", meta: "1,856 posts" },
  { topic: "#NPFL", meta: "1,213 posts" },
  { topic: "#Europa", meta: "998 posts" },
];

export default function CommunityPage() {
  const token = getStoredAccessToken();
  const decoded = token ? decodeAccessToken(token) : null;
  const [searchParams] = useSearchParams();
  // /community?compose=contest deep-links the composer into contest mode (used by the
  // Contest page's "Enter this week" CTA). Ignored if no contest is accepting entries.
  const composeContest = searchParams.get("compose") === "contest";
  // R119b: /community?forCompetition=<id> is "Write a new post" from a competition's enter screen. The
  // composer is unchanged apart from having no Contest tab; the new post goes back to that screen.
  const forCompetition = searchParams.get("forCompetition");
  const navigate = useNavigate();
  const competitionReturn = forCompetition ? `/competitions/${encodeURIComponent(forCompetition)}/enter` : null;

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  // A "Try again" press on the feed error is running (the error text stays until it succeeds or fails again).
  const [retrying, setRetrying] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [contest, setContest] = useState<CurrentContestResponse | null>(null);
  // post id -> how it enters. Only ever holds the first-load posts and the posts you just published.
  const [entering, setEntering] = useState<Record<string, { kind: "first" | "own"; index: number }>>({});

  useEffect(() => {
    if (Object.keys(entering).length === 0) return undefined;
    const timer = window.setTimeout(() => setEntering({}), ENTER_CLEAR_MS);
    return () => window.clearTimeout(timer);
  }, [entering]);

  // GET /contest/current -- drives the composer's mode-tab row (Decision Log #148/#188).
  // Non-critical: a failure just means no Contest tab, so it's swallowed like the
  // profile fetch, not part of the feed load path.
  const loadContest = useCallback(async () => {
    if (!token) return;
    try {
      setContest(await getCurrentContest(token));
    } catch {
      setContest(null);
    }
  }, [token]);

  // The first page of the feed arrived (on load, or after "Try again"): show it, and play the first-load
  // entrance if this tab has not yet.
  function applyFirstPage(page: { items: FeedPost[]; nextCursor: string | null }) {
    setPosts(page.items);
    setCursor(page.nextCursor);
    setLoadState("loaded");
    if (page.items.length > 0 && claimFeedIntro()) {
      const first: Record<string, { kind: "first" | "own"; index: number }> = {};
      page.items.slice(0, INTRO_COUNT).forEach((p, index) => {
        first[p.id] = { kind: "first", index };
      });
      setEntering(first);
    }
  }

  const loadFeed = useCallback(async () => {
    if (!token || !decoded) {
      setLoadState("no-session");
      return;
    }
    setLoadState("loading");
    try {
      applyFirstPage(await getFeed(token));
    } catch {
      setLoadState("error");
    }
    // The composer needs the caller's display name for its avatar; a
    // failure here must not block the feed, so it's a separate, swallowed
    // call rather than part of the load path above.
    try {
      if (token && decoded) setProfile(await getUser(token, decoded.sub));
    } catch {
      /* non-fatal -- composer falls back to a generic avatar */
    }
    await loadContest();
  }, [token, decoded?.sub, loadContest]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  // "Try again" under the feed error: the same request (GET /posts/feed). No loading state is shown, so the error
  // text stays until it succeeds; if it fails again nothing changes.
  async function retryFeed() {
    if (!token || retrying) return;
    setRetrying(true);
    try {
      applyFirstPage(await getFeed(token));
    } catch {
      /* the error text stays and the button can be pressed again */
    } finally {
      setRetrying(false);
    }
  }

  async function loadMore() {
    if (!token || !cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await getFeed(token, cursor);
      setPosts((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      // Keep what we have; surface nothing louder than a console note --
      // the "Load more" button stays and can be retried.
      if (!(err instanceof FeedApiError)) throw err;
    } finally {
      setLoadingMore(false);
    }
  }

  if (loadState === "no-session") {
    return (
      <div className="community-status" role="status">
        Log in to see your Community feed. <Link to="/login">Log in</Link>
      </div>
    );
  }

  const leftRail = (
    <div className="community__left">
      <div className="community-aside">
        <p className="community-aside__title">Trends for you</p>
        <p className="community-aside__note">Sample, not yet personalised</p>
        {SAMPLE_TRENDS.map((t) => (
          <div key={t.topic} className="community-trend">
            <span className="community-trend__topic">{t.topic}</span>
            <span className="community-trend__meta">{t.meta}</span>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="community">
      {leftRail}

      <div className="community__center">
        {competitionReturn && (
          <div className="community-status" role="status">
            {COMPETITION_PLAY_COPY.composeBanner} <Link to={competitionReturn}>{COMPETITION_PLAY_COPY.composeBack}</Link>
          </div>
        )}

        {token && (
          <PostComposer
            accessToken={token}
            authorName={profile?.publicName ?? "You"}
            contest={competitionReturn ? null : contest}
            initialMode={composeContest ? "contest" : "post"}
            onCreated={(post) => {
              if (competitionReturn) {
                navigate(`${competitionReturn}?post=${encodeURIComponent(post.id)}`);
                return;
              }
              // POST /posts doesn't return the per-caller viewer-state
              // fields (Decision Log #153); for a post you just created
              // they're all deterministically false.
              setPosts((prev) => [
                { ...post, isLiked: false, isSaved: false, author: { ...post.author, isFollowing: false } },
                ...prev,
              ]);
              setEntering((prev) => ({ ...prev, [post.id]: { kind: "own", index: 0 } }));
            }}
            onContestSubmitted={loadContest}
          />
        )}

        {/* The Final week carousel: only renders while a final week is live (B-092). */}
        {token && <FinalWeekCarousel accessToken={token} />}

        {loadState === "loading" && (
          <SkeletonList shape="cards" label="Loading your feed…" />
        )}

        {loadState === "error" && (
          <div className="community-status community-status--error" role="alert">
            Couldn&rsquo;t load your feed. Please try again shortly.
            <button type="button" className="community-retry" onClick={retryFeed} disabled={retrying}>
              Try again
            </button>
          </div>
        )}

        {loadState === "loaded" && posts.length === 0 && (
          <div className="community-status" role="status">
            Your feed is quiet. Post something above, or follow players and clubs to see their posts here.
          </div>
        )}

        {loadState === "loaded" &&
          token &&
          decoded &&
          posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              accessToken={token}
              currentUserId={decoded.sub}
              enter={entering[post.id]?.kind}
              enterIndex={entering[post.id]?.index}
            />
          ))}

        {cursor && loadState === "loaded" && (
          <button type="button" className="comments__more comments__more--posts" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Load more posts"}
          </button>
        )}
      </div>

      {/* B-066: the message sidebar replaces the sample right rail (Figma 1306:354). Desktop only. */}
      {token && decoded && (
        <div className="community__right">
          <CommunityMessages accessToken={token} currentUserId={decoded.sub} />
        </div>
      )}
    </div>
  );
}
