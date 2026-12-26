// Profile view screen. Figma source: "Profile 1" (node 1455:4362),
// "Soccernity-MVP" file (weZWWqggy9j13eX8bhFgs6). Route: /profile.
//
// SCOPE NOTE (flagged, not silently narrowed): the source frame is a full
// social-network profile page -- a cover photo, a "Trending News" sidebar,
// a "Suggested" follows sidebar, a "Fixtures" sidebar, and a large
// "Comments and Replies" mock feed, all populated with static placeholder text
// content with no backing endpoint anywhere in Build Plan Section 4. This
// task's own brief scopes "Profile 1" to "wired to GET /users/:id"
// specifically, and reproducing that mock content as if it were real,
// working functionality (when it isn't backed by any real data source)
// would misrepresent placeholder content as a built feature -- the same
// discipline this codebase already applies elsewhere (e.g. Bio/Location
// in EditProfileModal.tsx are rendered disabled/flagged rather than
// silently accepting input that goes nowhere). What IS built here, for
// real: the profile header (real data from GET /users/:id), and
// Followers/Following as genuinely paginated lists (GET
// /users/:id/followers, GET /users/:id/following -- both real, merged
// Section 4.2 endpoints), matching Section 5.5's lazy-load discipline
// rather than an unbounded fetch. The Posts and Media tabs list the person's own posts
// (GET /users/:id/posts and /media, CH-H33; profile/ProfilePostsTab.tsx).
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  getUser,
  getFollowers,
  getFollowing,
  UsersApiError,
  type ProfileImage,
  type ProfileImageKind,
  type UserProfile,
  type FollowUserSummary,
} from "../api/users";
import { countryName } from "../lib/countries";
import { splitDisplayName } from "./profile/profileFields";
import { getStoredAccessToken, decodeAccessToken } from "../lib/session";
import { emitOwnAvatar } from "../lib/ownAvatarSignal";
import EditProfileModal from "./profile/EditProfileModal";
import PinnedEntry from "./community/PinnedEntry";
import SavedPostsTab from "./profile/SavedPostsTab";
import ProfilePostsTab from "./profile/ProfilePostsTab";
import PrivateProfileNote from "./profile/PrivateProfileNote";
import "./profile/ProfilePage.css";
import LoadingState from "../components/loading/LoadingState";
import AvatarPicture from "../components/DefaultAvatar/AvatarPicture";
import DefaultAvatar from "../components/DefaultAvatar/DefaultAvatar";

type LoadState = "loading" | "loaded" | "error" | "no-session";
type Tab = "posts" | "media" | "saved";
type FollowPanel = null | "followers" | "following";

export default function ProfilePage() {
  const token = getStoredAccessToken();
  const decoded = token ? decodeAccessToken(token) : null;

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [tab, setTab] = useState<Tab>("posts");
  // `/profile?edit=1` opens the edit form straight away: the image-decision notification row
  // (B-217) sends the owner there, because the rejection reason is shown on the rejected image.
  const [searchParams, setSearchParams] = useSearchParams();
  const [editing, setEditing] = useState(() => searchParams.get("edit") === "1");

  function closeEditing() {
    setEditing(false);
    if (searchParams.has("edit")) {
      const next = new URLSearchParams(searchParams);
      next.delete("edit");
      setSearchParams(next, { replace: true });
    }
  }

  // CH-H42: the Followers/Following lists are driven by the URL (`/profile?list=followers|following`),
  // so the stats are real links, a deep link opens the panel on load, and Back closes it.
  const listParam = searchParams.get("list");
  const followPanel: FollowPanel = listParam === "followers" || listParam === "following" ? listParam : null;
  const followersLinkRef = useRef<HTMLAnchorElement>(null);
  const followingLinkRef = useRef<HTMLAnchorElement>(null);
  const previousPanelRef = useRef<FollowPanel>(null);

  function closeFollowPanel() {
    const next = new URLSearchParams(searchParams);
    next.delete("list");
    setSearchParams(next, { replace: true });
  }

  const [followItems, setFollowItems] = useState<FollowUserSummary[]>([]);
  const [followCursor, setFollowCursor] = useState<string | null>(null);
  const [followLoading, setFollowLoading] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    if (!token || !decoded) {
      setLoadState("no-session");
      return;
    }
    setLoadState("loading");
    try {
      const result = await getUser(token, decoded.sub);
      setProfile(result);
      setLoadState("loaded");
    } catch {
      setLoadState("error");
    }
  }, [token, decoded?.sub]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  // A picture or cover changed in Edit profile (upload, replace, remove, or the automatic approved / rejected
  // result; Decision Log #927). These are already saved on the server, so the page shows them now. Only that
  // one image is replaced: every other field stays as it is, and the modal's unsaved text is untouched.
  const handleImageChange = useCallback((kind: ProfileImageKind, image: ProfileImage | null) => {
    setProfile((current) => (current ? { ...current, [kind]: image } : current));
    // The header shows the avatar only (not the cover), so only an avatar change is announced to it
    // (lib/ownAvatarSignal.ts, Decision Log #928). This page is the signed-in person's own profile.
    if (kind === "avatar") emitOwnAvatar(image);
  }, []);

  const profileId = profile?.id ?? null;
  useEffect(() => {
    setFollowItems([]);
    setFollowCursor(null);
    setFollowError(null);
    if (!followPanel || !token || !profileId) {
      setFollowLoading(false);
      return;
    }
    let cancelled = false;
    setFollowLoading(true);
    const fetcher = followPanel === "followers" ? getFollowers : getFollowing;
    fetcher(token, profileId)
      .then((page) => {
        if (cancelled) return;
        setFollowItems(page.items);
        setFollowCursor(page.nextCursor);
      })
      .catch((err) => {
        if (cancelled) return;
        setFollowError(err instanceof UsersApiError ? err.message : "Couldn't load that list.");
      })
      .finally(() => {
        if (!cancelled) setFollowLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [followPanel, token, profileId]);

  // Focus goes back to the link that opened the panel once it closes (close button or Back).
  useEffect(() => {
    const previous = previousPanelRef.current;
    previousPanelRef.current = followPanel;
    if (previous && !followPanel) {
      (previous === "followers" ? followersLinkRef : followingLinkRef).current?.focus();
    }
  }, [followPanel]);

  async function loadMoreFollow() {
    if (!token || !profile || !followPanel || !followCursor) return;
    setFollowLoading(true);
    try {
      const fetcher = followPanel === "followers" ? getFollowers : getFollowing;
      const page = await fetcher(token, profile.id, followCursor);
      setFollowItems((prev) => [...prev, ...page.items]);
      setFollowCursor(page.nextCursor);
    } catch (err) {
      setFollowError(err instanceof UsersApiError ? err.message : "Couldn't load more.");
    } finally {
      setFollowLoading(false);
    }
  }

  if (loadState === "no-session") {
    return (
      <div className="profile-status-message" role="status">
        Log in to view your profile. <Link to="/login">Log in</Link>
      </div>
    );
  }

  if (loadState === "loading") {
    return (
      <LoadingState variant="page" className="profile-status-message" label="Loading your profile…" />
    );
  }

  if (loadState === "error" || !profile) {
    return (
      <div className="profile-status-message profile-status-message--error" role="alert">
        Couldn&rsquo;t load your profile. Please try again shortly.
      </div>
    );
  }

  const firstName = splitDisplayName(profile.displayName).firstName;

  const preferredClubLabel = profile.preferredClubPage?.name ?? profile.preferredClub;
  return (
    <div className="profile-page">
      {/* The owner always sees their own cover and picture, including one still
          under review (W5/W6: nobody else sees it until the image check exists). */}
      {profile.cover && <img className="profile-cover" src={profile.cover.url} alt="" />}
      <div className="profile-header">
        <div className="profile-header__avatar" aria-hidden="true">
          {profile.avatar ? (
            <AvatarPicture src={profile.avatar.url} className="profile-header__avatar-image" />
          ) : (
            <DefaultAvatar />
          )}
        </div>

        <div className="profile-header__body">
          <div className="profile-header__top">
            <div>
              <h1 className="profile-header__name">{profile.publicName}</h1>
              {/* The line under the name is the first name. The account email lives in Edit Profile
                  (read-only, with a link to Change email). Decision Log #576; code-only. */}
              {firstName && <p className="profile-header__meta">{firstName}</p>}
              <p className="profile-header__meta">
                Member since{" "}
                {new Date(profile.createdAt).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
              </p>
            </div>
            <button type="button" className="profile-edit-button" onClick={() => setEditing(true)}>
              Edit Profile
            </button>
          </div>

          {/* B-060: one small line while "Public profile" is off (adult accounts only). */}
          <PrivateProfileNote isMinor={profile.isMinor} />

          <div className="profile-header__badges">
            <span className="profile-badge">{profile.role}</span>
            <span className={profile.verificationStatus === "verified" ? "profile-badge" : "profile-badge profile-badge--pending"}>
              {profile.verificationStatus}
            </span>
            {profile.isMinor && (
              <Link to="/guardian-consent" className="profile-badge profile-badge--pending" style={{ textDecoration: "none" }}>
                Guardian consent status
              </Link>
            )}
          </div>

          <div className="profile-header__stats">
            <Link ref={followersLinkRef} to="/profile?list=followers" className="profile-stat">
              Followers
            </Link>
            <Link ref={followingLinkRef} to="/profile?list=following" className="profile-stat">
              Following
            </Link>
            {profile.isMinor && (
              <Link to="/follow-requests" className="profile-stat">
                Follow requests
              </Link>
            )}
          </div>

          {profile.guardianContact && (
            <p className="profile-header__meta">
              {profile.guardianContact.label}:{" "}
              <a href={`mailto:${profile.guardianContact.email}`}>{profile.guardianContact.email}</a>
            </p>
          )}
        </div>
      </div>

      {followPanel && (
        <div className="profile-section">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 className="profile-section__title">{followPanel === "followers" ? "Followers" : "Following"}</h2>
            <button type="button" className="profile-load-more" onClick={closeFollowPanel}>
              Close
            </button>
          </div>
          {followError && (
            <p className="profile-status-message profile-status-message--error" role="alert">
              {followError}
            </p>
          )}
          {!followError && followItems.length === 0 && !followLoading && (
            <p className="profile-section__body">Nobody here yet.</p>
          )}
          <ul className="profile-follow-list">
            {followItems.map((item) => (
              <li key={item.id}>
                {/* The name links to the profile, as on People search and Suggested rows (#936). The viewer's own row
                    is plain text; the API leaves out blocked and deactivated accounts. */}
                {item.id === decoded?.sub ? (
                  item.publicName
                ) : (
                  <Link to={`/users/${item.id}`} className="profile-follow-list__link">
                    {item.publicName}
                  </Link>
                )}
              </li>
            ))}
          </ul>
          {followLoading && <LoadingState variant="section" className="profile-section__body" label="Loading…" />}
          {followCursor && !followLoading && (
            <button type="button" className="profile-load-more" onClick={loadMoreFollow}>
              Load more
            </button>
          )}
        </div>
      )}

      <div className="profile-section">
        <p className="profile-section__title">About</p>
        <div className="profile-field-row">
          <span className="profile-field-row__label">Bio</span>
          <span className={profile.bio ? "profile-field-row__value" : "profile-field-row__value profile-field-row__value--disabled"}>
            {profile.bio ?? "Not set"}
          </span>
        </div>
        <div className="profile-field-row">
          <span className="profile-field-row__label">Country</span>
          <span
            className={
              profile.profileCountry ? "profile-field-row__value" : "profile-field-row__value profile-field-row__value--disabled"
            }
          >
            {profile.profileCountry ? countryName(profile.profileCountry) : "Not set"}
          </span>
        </div>
        <div className="profile-field-row">
          <span className="profile-field-row__label">Preferred Club</span>
          {/* Owner only: no other user's response carries it (Decision Log #411 item 3). */}
          {/* A catalogue club (Decision Log #904), else the old free text until the person chooses. */}
          <span
            className={
              preferredClubLabel ? "profile-field-row__value" : "profile-field-row__value profile-field-row__value--disabled"
            }
          >
            {preferredClubLabel ?? "Not set"}
          </span>
        </div>
      </div>

      <div>
        <div className="profile-tabs">
          <button
            type="button"
            className={tab === "posts" ? "profile-tab profile-tab--active" : "profile-tab"}
            onClick={() => setTab("posts")}
          >
            Posts
          </button>
          <button
            type="button"
            className={tab === "media" ? "profile-tab profile-tab--active" : "profile-tab"}
            onClick={() => setTab("media")}
          >
            Media
          </button>
          {/* Own profile only: the saved-posts endpoint answers 403 for any other id, and
              OtherProfilePage has no such tab (B-064, Decision Log #22). */}
          <button
            type="button"
            className={tab === "saved" ? "profile-tab profile-tab--active" : "profile-tab"}
            onClick={() => setTab("saved")}
          >
            Saved
          </button>
        </div>
        {tab === "posts" && token && decoded && (
          <PinnedEntry accessToken={token} userId={decoded.sub} currentUserId={decoded.sub} />
        )}
        {tab === "saved" && token && decoded && <SavedPostsTab accessToken={token} userId={decoded.sub} />}
        {tab !== "saved" && token && decoded && (
          <ProfilePostsTab
            key={tab}
            kind={tab}
            accessToken={token}
            userId={decoded.sub}
            currentUserId={decoded.sub}
          />
        )}
      </div>

      {editing && token && (
        <EditProfileModal
          accessToken={token}
          user={profile}
          onClose={closeEditing}
          onImageChange={handleImageChange}
          onSaved={(updated) => {
            setProfile(updated);
            closeEditing();
          }}
        />
      )}
    </div>
  );
}
