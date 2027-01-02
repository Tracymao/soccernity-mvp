// Another person's profile (build register B-082, B-108; Decision Log #371,
// #396, #402 item 4, #403 items 12 and 17, #404 item 8, #406 item 12, #411
// item 5). Route: /users/:userId. Figma: other-user profile 6747:28894
// (desktop), 6669:27188 (mobile, with the open "..." menu), Block confirmation
// 6655:29600 (mobile) / 6655:27355 (desktop).
//
// Data: GET /users/:id/public-profile (any signed-in viewer): public name, bio,
// the optional profile country (only when filled in), the APPROVED avatar and
// cover (nothing is approved until the image check exists, so both are null
// today), a minor's guardian contact, and the viewer's own `isFollowing` and
// `viewerHasBlocked`. The preferred club is never returned (owner only).
//
// Posts and Media tabs (CH-H33, profile/ProfilePostsTab.tsx): GET /users/:id/posts and /media. No Saved
// tab (saved posts are private to their owner). Neither tab is drawn on a private card or for someone
// the viewer blocked. Follower / following counts are not built: no endpoint returns another user's.
//
// PRIVATE PROFILE (build register B-060, founder decision 2026-11-08; backend PR #689; Figma PV1 7015:58577
// mobile, PV5 7015:58750 desktop). When the owner turned "Public profile" off and the viewer is neither the
// owner nor a follower, `isPrivate` is true and the response is the minimal card only. The page then draws
// just: a neutral tinted band in place of the cover, the avatar, the public name, Follow, and "This profile
// is private" with one tagged sentence. NOTHING else of the profile: no bio, country, guardian contact,
// pinned entry, counts or posts, and no Message button. After a successful Follow the profile is read again
// (silently) so the full view appears; Following is instant, there is no approval step.
//
// ADOPTED DEFAULT, founder-veto-able, and an OVERRIDE OF THE FRAME: the Figma card hides the "..." menu, but
// this page keeps a small one on the private card with ONLY "Report user" and "Block {name}". A person who can
// see nothing but a name and a picture must still be able to report or block them (a safeguarding reason),
// and both actions work without seeing the profile. Copy Profile Link and Message are not offered there.
//
// The private card's menu stays ONLY Report user and Block (pinned by OtherProfilePage.private.test.tsx); Mute / Unmute
// is offered in the full profile menu only.
//
// REPORT: "Report user" is in both menus and opens the same report dialog (community/ReportAction). Closing it puts
// focus back on the "..." button. (Each post on the profile also has its own "Report" control.)
//
// BLOCK (all of it server-enforced; this page only offers it):
//   - "..." menu: Copy Profile Link, Mute / Unmute {name} (immediate; notifications only, not a block; not drawn in
//     Figma, added in code by sprint-6/muted-accounts-list), Report user, Block {name}. Block opens a confirmation
//     with an optional private note ("Reason (optional)", kept for the blocker
//     only); only "Block" calls the API. The dialog states what blocking does and
//     that the other person is not told.
//   - When the VIEWER has blocked this person the page shows "You blocked
//     {name}" and Unblock; Follow and Message are not offered.
//   - A viewer who has been blocked by the owner gets the SAME 404 a
//     non-existent profile gets, and this page renders the SAME generic "Page
//     not found" view for it (#406 item 12): nothing on screen distinguishes
//     the two.
//   - A 403 `you_blocked_this_user` (follow or message while blocked, only ever
//     received by the blocker) shows the server's own message.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import {
  UsersApiError,
  followUser,
  getPublicProfile,
  muteUser,
  unblockUser,
  unmuteUser,
  unfollowUser,
  type PublicProfile,
} from "../api/users";
import { startConversation, startConversationError } from "../api/messaging";
import { useOwnAccountLimits } from "../lib/ownAccountLimits";
import { countryName } from "../lib/countries";
import { announceFollowState, onFollowState } from "../lib/followSignal";
import { followButtonLabel, followStateFrom } from "../lib/useFollowToggle";
import { decodeAccessToken, getStoredAccessToken } from "../lib/session";
import BlockUserDialog from "../components/block/BlockUserDialog";
import ReportAction from "./community/ReportAction";
import NotFoundPage from "./NotFoundPage";
import PinnedEntry from "./community/PinnedEntry";
import ProfilePostsTab from "./profile/ProfilePostsTab";
import AvatarPicture from "../components/DefaultAvatar/AvatarPicture";
import DefaultAvatar from "../components/DefaultAvatar/DefaultAvatar";
import "./profile/ProfilePage.css";
import "./profile/OtherProfilePage.css";
import LoadingState from "../components/loading/LoadingState";

type LoadState = "loading" | "loaded" | "not-found" | "error";

// The private-card callout (Figma PV1 / PV5). The second sentence is tagged exactly as the frame tags it
// (B-124, docs/pending-copy-manifest.md).
export const PRIVATE_PROFILE_TITLE = "This profile is private";
export const PRIVATE_PROFILE_BODY = "Follow to see their profile, posts and activity.";

export default function OtherProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const token = getStoredAccessToken();
  const myId = token ? decodeAccessToken(token)?.sub : undefined;

  const { under16 } = useOwnAccountLimits();

  const [state, setState] = useState<LoadState>("loading");
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [following, setFollowing] = useState(false);
  // An adult who asked to follow someone under 18 and has not been approved (or was declined less than 30 days ago).
  const [requested, setRequested] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [tab, setTab] = useState<"posts" | "media">("posts");
  const [menuOpen, setMenuOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  // The "More options" button: focused before the Block dialog opens, so closing the dialog returns focus to it.
  const menuButton = useRef<HTMLButtonElement>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // `silent` reads the profile again WITHOUT the "Loading…" screen (used after a follow or unfollow). It
  // reports whether the read worked; on a failure the page keeps what it was showing.
  const load = useCallback(
    async (silent = false): Promise<boolean> => {
      if (!token || !userId || userId === myId) return false;
      if (!silent) setState("loading");
      try {
        const result = await getPublicProfile(token, userId);
        setProfile(result);
        setFollowing(result.isFollowing);
        setRequested(result.followRequested === true);
        setBlocked(result.viewerHasBlocked);
        setMuted(result.viewerHasMuted);
        setState("loaded");
        return true;
      } catch (err) {
        if (!silent) setState(err instanceof UsersApiError && err.status === 404 ? "not-found" : "error");
        return false;
      }
    },
    [token, userId, myId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // A Follow button on one of this person's posts changes the header too.
  useEffect(
    () =>
      onFollowState((changedId, next) => {
        if (changedId !== userId) return;
        setFollowing(next === "following");
        setRequested(next === "requested");
      }),
    [userId],
  );

  if (!token) {
    return (
      <div className="profile-status-message" role="status">
        Log in to view this profile. <Link to="/login">Log in</Link>
      </div>
    );
  }
  if (userId && myId && userId === myId) return <Navigate to="/profile" replace />;

  if (state === "loading") {
    return (
      <LoadingState variant="page" className="profile-status-message" label="Loading this profile…" />
    );
  }
  // The same page for a missing profile and for "you have been blocked".
  if (state === "not-found") return <NotFoundPage />;
  if (state === "error" || !profile || !userId) {
    return (
      <div className="profile-status-message profile-status-message--error" role="alert">
        <p>Couldn&rsquo;t load this profile. Please try again shortly.</p>
        <button type="button" className="profile-load-more" onClick={() => void load()}>
          Try again
        </button>
      </div>
    );
  }

  const person = profile;
  const accessToken = token;
  const targetId = userId;

  async function toggleFollow() {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      // "Requested" cancels the request, like "Following" unfollows.
      const result =
        following || requested ? await unfollowUser(accessToken, targetId) : await followUser(accessToken, targetId);
      setFollowing(result.following);
      setRequested(result.requested === true);
      announceFollowState(targetId, followStateFrom(result));
      // The view can change with the follow: following a private profile reveals it, and unfollowing a
      // private person's profile hides it again. Asking to follow someone under 18 (or taking that back) shows or
      // hides their guardian contact; both answer with `following: false`. Read it again (silently). On a public
      // profile a plain follow changes nothing, so nothing is requested.
      if (person.isPrivate || !result.following) {
        const refreshed = await load(true);
        if (!refreshed && person.isPrivate) {
          setActionError("You're now following them, but we couldn't refresh the profile. Reload the page.");
        }
      }
    } catch (err) {
      setActionError(err instanceof UsersApiError ? err.message : "Couldn't update that follow.");
    } finally {
      setBusy(false);
    }
  }

  async function message() {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const { conversation } = await startConversation(accessToken, targetId);
      navigate(`/messages/${conversation.id}`, { state: { otherParticipant: conversation.otherParticipant } });
    } catch (err) {
      setActionError(startConversationError(err));
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    setMenuOpen(false);
    const url = `${window.location.origin}/users/${targetId}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Profile link copied.");
    } catch {
      setNotice(url);
    }
  }

  // Mute / Unmute (sprint-6/muted-accounts-list): immediate, no confirmation. A mute only stops new like,
  // comment and follow notifications from this person; it is not a block and they are not told.
  async function toggleMute() {
    setMenuOpen(false);
    if (busy) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      if (muted) await unmuteUser(accessToken, targetId);
      else await muteUser(accessToken, targetId);
      setMuted(!muted);
    } catch (err) {
      setActionError(
        err instanceof UsersApiError ? err.message : muted ? "Couldn't unmute that person." : "Couldn't mute that person.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function unblock() {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await unblockUser(accessToken, targetId);
      setBlocked(false);
    } catch (err) {
      setActionError(err instanceof UsersApiError ? err.message : "Couldn't unblock that user.");
    } finally {
      setBusy(false);
    }
  }

  function openReport() {
    setMenuOpen(false);
    menuButton.current?.focus();
    setReportOpen(true);
  }

  function closeReport() {
    setReportOpen(false);
    menuButton.current?.focus();
  }

  const reportDialog = reportOpen && (
    <ReportAction
      accessToken={accessToken}
      targets={[{ label: "Report user", targetType: "user", targetId }]}
      startOpen
      onCancel={closeReport}
      onFinished={closeReport}
    />
  );

  // The private card (B-060, Figma PV1 / PV5): the minimal view for a non-follower. Only what the server
  // returned for it is drawn; the cover photo is replaced by the neutral tinted band, and nothing about
  // the profile itself (bio, country, guardian contact, pinned entry, counts, posts) is rendered.
  if (person.isPrivate) {
    return (
      <div className="profile-page other-profile other-profile--private" data-testid="private-profile">
        <div className="other-profile__private-band" aria-hidden="true" />
        <div className="profile-header">
          <div className="profile-header__avatar" aria-hidden="true">
            {person.avatarUrl ? (
              <AvatarPicture src={person.avatarUrl} className="profile-header__avatar-image" />
            ) : (
              <DefaultAvatar />
            )}
          </div>

          <div className="profile-header__body">
            <div className="profile-header__top">
              <div>
                <h1 className="profile-header__name">{person.publicName}</h1>
              </div>

              {!blocked && (
                <div className="other-profile__actions">
                  {/* ONLY Report user and Block: see the header comment (override of the frame). */}
                  <div className="other-profile__menu-wrap">
                    <button
                      ref={menuButton}
                      type="button"
                      className="other-profile__icon-button"
                      onClick={() => setMenuOpen((open) => !open)}
                      aria-label="More options"
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                    >
                      ⋯
                    </button>
                    {menuOpen && (
                      <ul className="other-profile__menu" role="menu">
                        <li role="none">
                          <button type="button" role="menuitem" onClick={openReport}>
                            Report user
                          </button>
                        </li>
                        <li role="none">
                          <button
                            type="button"
                            role="menuitem"
                            className="other-profile__menu-block"
                            onClick={() => {
                              setMenuOpen(false);
                              setActionError(null);
                              menuButton.current?.focus();
                              setBlockOpen(true);
                            }}
                          >
                            Block {person.publicName}
                          </button>
                        </li>
                      </ul>
                    )}
                  </div>
                  <button
                    type="button"
                    className="profile-edit-button"
                    onClick={() => void toggleFollow()}
                    disabled={busy}
                    aria-pressed={following || requested}
                  >
                    {followButtonLabel(followStateFrom({ following, requested }))}
                  </button>
                </div>
              )}
            </div>
            {requested && !following && !blocked && (
              <p className="other-profile__request-note">{person.publicName} needs to approve your request first.</p>
            )}
          </div>
        </div>

        {blocked ? (
          <div className="profile-section other-profile__blocked" role="status">
            <p className="profile-section__title">You blocked {person.publicName}</p>
            <p className="profile-section__body">
              You can&rsquo;t follow or message them, and you won&rsquo;t see their posts. Unblocking does not restore
              follows.
            </p>
            <button type="button" className="profile-load-more" onClick={() => void unblock()} disabled={busy}>
              Unblock {person.publicName}
            </button>
          </div>
        ) : (
          <div className="profile-section other-profile__private-note">
            <p className="profile-section__title">{PRIVATE_PROFILE_TITLE}</p>
            <p className="profile-section__body">{PRIVATE_PROFILE_BODY}</p>
          </div>
        )}

        {notice && (
          <p className="profile-status-message" role="status">
            {notice}
          </p>
        )}
        {actionError && !blockOpen && (
          <p className="profile-status-message profile-status-message--error" role="alert">
            {actionError}
          </p>
        )}

        {reportDialog}

        {blockOpen && (
          <BlockUserDialog
            accessToken={accessToken}
            userId={targetId}
            name={person.publicName}
            onClose={() => setBlockOpen(false)}
            onBlocked={() => {
              setBlocked(true);
              setFollowing(false);
            setRequested(false);
              setRequested(false);
              setBlockOpen(false);
              setNotice(null);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="profile-page other-profile">
      {person.coverUrl && <img className="profile-cover" src={person.coverUrl} alt="" />}
      <div className="profile-header">
        <div className="profile-header__avatar" aria-hidden="true">
          {person.avatarUrl ? (
            <AvatarPicture src={person.avatarUrl} className="profile-header__avatar-image" />
          ) : (
            <DefaultAvatar />
          )}
        </div>

        <div className="profile-header__body">
          <div className="profile-header__top">
            <div>
              <h1 className="profile-header__name">{person.publicName}</h1>
              {person.country && <p className="profile-header__meta">{countryName(person.country)}</p>}
            </div>

            {!blocked && (
              <div className="other-profile__actions">
                {!under16 && (
                  <button
                    type="button"
                    className="other-profile__icon-button"
                    onClick={() => void message()}
                    disabled={busy}
                    aria-label="Message"
                  >
                    ✉
                  </button>
                )}
                <div className="other-profile__menu-wrap">
                  <button
                    ref={menuButton}
                    type="button"
                    className="other-profile__icon-button"
                    onClick={() => setMenuOpen((open) => !open)}
                    aria-label="More options"
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                  >
                    ⋯
                  </button>
                  {menuOpen && (
                    <ul className="other-profile__menu" role="menu">
                      <li role="none">
                        <button type="button" role="menuitem" onClick={() => void copyLink()}>
                          Copy Profile Link
                        </button>
                      </li>
                      <li role="none">
                        <button type="button" role="menuitem" onClick={() => void toggleMute()}>
                          {muted ? "Unmute" : "Mute"} {person.publicName}
                        </button>
                      </li>
                      <li role="none">
                        <button type="button" role="menuitem" onClick={openReport}>
                          Report user
                        </button>
                      </li>
                      <li role="none">
                        <button
                          type="button"
                          role="menuitem"
                          className="other-profile__menu-block"
                          onClick={() => {
                            setMenuOpen(false);
                            setActionError(null);
                            menuButton.current?.focus();
                            setBlockOpen(true);
                          }}
                        >
                          Block {person.publicName}
                        </button>
                      </li>
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  className={following ? "profile-edit-button other-profile__follow--on" : "profile-edit-button"}
                  onClick={() => void toggleFollow()}
                  disabled={busy}
                  aria-pressed={following || requested}
                >
                  {followButtonLabel(followStateFrom({ following, requested }))}
                </button>
              </div>
            )}
          </div>

          {requested && !following && !blocked && (
            <p className="other-profile__request-note">{person.publicName} needs to approve your request first.</p>
          )}

          {person.bio && <p className="other-profile__bio">{person.bio}</p>}

          {person.guardianContact && (
            <p className="profile-header__meta">
              {person.guardianContact.label}:{" "}
              <a href={`mailto:${person.guardianContact.email}`}>{person.guardianContact.email}</a>
            </p>
          )}
        </div>
      </div>

      {blocked && (
        <div className="profile-section other-profile__blocked" role="status">
          <p className="profile-section__title">You blocked {person.publicName}</p>
          <p className="profile-section__body">
            You can&rsquo;t follow or message them, and you won&rsquo;t see their posts. Unblocking does not restore
            follows.
          </p>
          <button type="button" className="profile-load-more" onClick={() => void unblock()} disabled={busy}>
            Unblock {person.publicName}
          </button>
        </div>
      )}

      {notice && (
        <p className="profile-status-message" role="status">
          {notice}
        </p>
      )}
      {actionError && !blockOpen && (
        <p className="profile-status-message profile-status-message--error" role="alert">
          {actionError}
        </p>
      )}

      {token && myId && userId && (
        <PinnedEntry accessToken={token} userId={userId} currentUserId={myId} />
      )}

      {!blocked && myId && (
        <div>
          <div className="profile-tabs">
            {(["posts", "media"] as const).map((name) => (
              <button
                key={name}
                type="button"
                className={tab === name ? "profile-tab profile-tab--active" : "profile-tab"}
                onClick={() => setTab(name)}
              >
                {name === "posts" ? "Posts" : "Media"}
              </button>
            ))}
          </div>
          <ProfilePostsTab
            key={`${targetId}:${tab}`}
            kind={tab}
            accessToken={accessToken}
            userId={targetId}
            currentUserId={myId}
          />
        </div>
      )}

      {reportDialog}

      {blockOpen && token && (
        <BlockUserDialog
          accessToken={token}
          userId={targetId}
          name={person.publicName}
          onClose={() => setBlockOpen(false)}
          onBlocked={() => {
            setBlocked(true);
            setFollowing(false);
            setBlockOpen(false);
            setNotice(null);
          }}
        />
      )}
    </div>
  );
}
