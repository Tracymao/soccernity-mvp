// Create-post composer for the Community feed.
//
// Figma source: the dedicated "Create a Post" frames — mobile
// "Community — Create Post — Mobile" (5701:8328, base) / "… Contest Mode — Mobile"
// (5818:8997) / "… Active Contest" (5982:10905) / "… No Active Contest" (5982:10932),
// and the desktop page-with-modal frames "Create a post" (2008:655) / "Create a post -
// For Contest" (2009:2913) / PR G's "Create Post — Desktop — Active/No Active Contest"
// (6171:14797 / 6171:16994). The composer itself carries a "Create a Post | Contest"
// mode-tab row.
//
// MODE-TAB VISIBILITY (Decision Log #148, resolved): the tab row is shown iff an
// ACTIVE CONTEST currently exists — precisely, GET /contest/current's
// `isAcceptingEntries` (cycle 'active' AND a weekly round open right now). It is NOT a
// permanent affordance and NOT driven by which mode the user picked. When no contest
// is accepting entries the composer renders exactly the plain post form, no tabs
// (Figma "No Active Contest").
//
// POST MODE  -> POST /posts               (api/feed.ts createPost). contentText plus `mediaIds`: pictures
//               and one video are uploaded straight to storage through a one-time link (FC10, B-240,
//               Decision Log #419; useMediaUploads.ts, MediaUploadTray.tsx). A file that is still being
//               checked still attaches -- the post is then visible to its author only until it is approved;
//               a rejected or failed file must be removed first. A person can never type a media URL.
// CONTEST MODE -> POST /posts, then POST /contest/entries with the new post's id
//               (api/contest.ts submitContestEntry). Contest entries are video-skill challenges, so the
//               attachment affordance is VIDEO-ONLY here ("Upload a video"). This video-only framing is
//               scoped to contest entries alone; the plain post form takes pictures and one video.
//
// Both POST /posts and POST /contest/entries are gated by GuardianConsentGuard in
// addition to JwtAuthGuard, so a restricted-pending minor gets a 403 on either —
// surfaced as an inline message linking to /guardian-consent, not a silent failure.
//
// WEEK 4 (B-096, Decision Log #386, #403 item 1): during the finalist upload window (days 22-24,
// `calendarState.kind === "final_upload"`) the Contest tab is still shown to everyone, but the
// weekly flow above does not apply (POST /contest/entries is refused outside the weekly windows).
// FinalWeekPanel renders instead: a finalist uploads a final entry (POST /contest/final-entry, which
// creates the hidden post itself), a non-finalist sees the "finalists only" closed state.
//
// CLOSED TAB AFTER THE DEADLINE (CH-H51, docs/contest-spec.md section 12): from 00:00 on day 25 the entry window
// is over, so `isAcceptingEntries` is false, but the Contest tab is NOT removed any more. While
// `calendarState.kind === "final_live"` (reveal to month end) the tab row stays and the tab shows the same
// closed panel the non-finalist sees (FinalWeekPanel `closed`), for EVERYONE, finalists included. What the tab
// does in each calendarState (nothing else changed): upcoming, week_voting, week_forfeited, between_weeks,
// no_final, completed and "no contest" keep today's behaviour (no tab row, plain post form); week_entries shows
// the weekly tab; final_upload shows the finalist or non-finalist panel; final_live shows the closed tab.
import { useEffect, useLayoutEffect, useRef, useState, type ElementType, type FormEvent } from "react";
import { Link } from "react-router";
import { createPost, FeedApiError, type CreatedPost } from "../../api/feed";
import { submitContestEntry, ContestApiError, type CurrentContestResponse } from "../../api/contest";
import { setFeatureOnHome } from "../../api/talents";
import FinalWeekPanel from "./FinalWeekPanel";
import { MediaAttachButtons, MediaUploadStatus } from "./MediaAttach";
import { useMediaUploads } from "./useMediaUploads";
import { classifyWriteRefusal, WriteRefusalNotice, type WriteRefusal } from "./writeRefusal";
import PersonAvatar from "../../components/DefaultAvatar/PersonAvatar";
import { useOwnPictureUrl } from "../../lib/ownPictureCopy";

const MAX_LENGTH = 3000;

type Mode = "post" | "contest";

interface PostComposerProps {
  accessToken: string;
  /** GET /contest/current, or null if it hasn't loaded / failed. */
  contest: CurrentContestResponse | null;
  /** Deep-link a starting mode (e.g. /community?compose=contest). Ignored if the tab row isn't shown. */
  initialMode?: Mode;
  onCreated: (post: CreatedPost) => void;
  /** Fired after a contest entry lands, so the parent can refetch GET /contest/current. */
  onContestSubmitted?: () => void;
}

export default function PostComposer({
  accessToken,
  contest,
  initialMode = "post",
  onCreated,
  onContestSubmitted,
}: PostComposerProps) {
  const contestOpen = contest?.isAcceptingEntries === true;
  const alreadyEntered = contest?.callerEntry != null;
  const finalWeek = contest?.calendarState?.kind === "final_upload";
  // CH-H51: after the day-24 deadline (reveal to month end) the tab stays, closed, for everyone.
  const closedFinal = contest?.calendarState?.kind === "final_live";
  const tabsShown = contestOpen || closedFinal;
  // CH-H54 clean-up C: the "1" badge ("One contest entry per week") only means something while an entry is
  // possible. On day 25 to month end the tab reads CONTEST ENTRIES CLOSED, so it is hidden there, and in any state
  // where this caller cannot enter (already entered this week, or not a finalist during the final upload).
  const entryBadgeShown = !closedFinal && contest?.callerCanEnter !== false;

  const [mode, setMode] = useState<Mode>(tabsShown && initialMode === "contest" ? "contest" : "post");
  // GET /contest/current usually resolves AFTER this component first mounts, so a
  // ?compose=contest deep-link can't be honoured at useState-init time. Apply it once,
  // when the contest first shows as open, unless the user has already picked a tab.
  const userPickedMode = useRef(false);
  useEffect(() => {
    if (tabsShown && initialMode === "contest" && !userPickedMode.current) {
      setMode("contest");
    }
  }, [tabsShown, initialMode]);

  // Decision Log #934: the signed-in person's own approved picture, from the header's profile copy (the same
  // approved-only rule as the header avatar); the default avatar otherwise.
  const ownPictureUrl = useOwnPictureUrl();
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<WriteRefusal | null>(null);
  const [contestDone, setContestDone] = useState(false);
  // Optional and off by default (Decision Log #649).
  const [featureOnHome, setFeature] = useState(false);

  // If the contest closes (or wasn't open to begin with), never sit in contest mode.
  const effectiveMode: Mode = tabsShown ? mode : "post";

  // The active tab's underline is one bar that slides to the chosen tab (CommunityPage.css .composer__tabs::after).
  // Measure the tab here and hand its position to the CSS; transform only, so nothing reflows.
  const tabsRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const bar = tabsRef.current;
    if (!bar) return undefined;
    const place = () => {
      const active = bar.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      if (!active) return;
      bar.style.setProperty("--tab-x", `${active.offsetLeft}px`);
      bar.style.setProperty("--tab-w", String(active.offsetWidth));
    };
    place();
    window.addEventListener("resize", place);
    void document.fonts?.ready.then(place);
    return () => window.removeEventListener("resize", place);
  }, [effectiveMode, tabsShown]);

  const uploads = useMediaUploads({ accessToken, only: effectiveMode === "contest" ? "video" : undefined });

  const trimmed = text.trim();
  const over = text.length > MAX_LENGTH;
  const canSubmit = trimmed.length > 0 && !over && !submitting && uploads.canPublish;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    setRefusal(null);

    let post: CreatedPost;
    try {
      post = await createPost(accessToken, {
        contentText: trimmed,
        ...(uploads.mediaIds.length > 0 ? { mediaIds: uploads.mediaIds } : {}),
      });
    } catch (err) {
      const refused = classifyWriteRefusal(err);
      if (refused) setRefusal(refused);
      else setError(err instanceof FeedApiError ? err.message : "Couldn't publish that post.");
      setSubmitting(false);
      return;
    }

    if (effectiveMode === "contest") {
      try {
        await submitContestEntry(accessToken, post.id);
        if (featureOnHome) {
          // The entry stands either way; the post menu offers the same switch again.
          await setFeatureOnHome(accessToken, post.id, true).catch(() => {
            setError("Your entry was sent, but we could not save \"Feature on Home\". Try it from the post menu.");
          });
          setFeature(false);
        }
        onCreated(post);
        setText("");
        uploads.clear();
        setContestDone(true);
        onContestSubmitted?.();
      } catch (err) {
        // The post itself IS published — show it in the feed rather than lose it —
        // but be honest that it didn't make it into the contest.
        onCreated(post);
        setText("");
        uploads.clear();
        // The post itself went live, so a neutral "you can't do that" would be untrue. Only the two
        // refusals with their own wording get a notice; any other 403 keeps the server's reason below.
        const refused = classifyWriteRefusal(err);
        if (refused === "guardian-consent" || refused === "verify-email") {
          setRefusal(refused);
        } else {
          const why = err instanceof ContestApiError ? err.message : "the entry couldn't be submitted";
          setError(`Your post was published, but ${why.charAt(0).toLowerCase()}${why.slice(1)}`);
        }
        onContestSubmitted?.();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    onCreated(post);
    setText("");
    uploads.clear();
    setSubmitting(false);
  }

  // The Week 4 upload panel carries its own <form>. A <form> inside a <form> is invalid HTML and,
  // in a real browser, a click on the inner submit button reaches the OUTER form's handler (which has
  // no caption, so it does nothing) and the entry is never sent. So while that panel is showing the
  // composer's root is a plain <div>, and only the panel's own form exists. Found by e2e spec 17.
  const showsFinalPanel = effectiveMode === "contest" && (finalWeek || closedFinal) && contest != null;
  const Root: ElementType = showsFinalPanel ? "div" : "form";
  const rootProps = showsFinalPanel ? {} : { onSubmit: handleSubmit };

  return (
    <Root className="composer" {...rootProps}>
      {tabsShown && (
        <div className="composer__tabs" role="tablist" aria-label="Post type" ref={tabsRef}>
          <button
            type="button"
            role="tab"
            aria-selected={effectiveMode === "post"}
            className={effectiveMode === "post" ? "composer__tab composer__tab--active" : "composer__tab"}
            onClick={() => {
              userPickedMode.current = true;
              if (effectiveMode !== "post") uploads.discard();
              setMode("post");
              setError(null);
              setContestDone(false);
            }}
          >
            Create a Post
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={effectiveMode === "contest"}
            className={effectiveMode === "contest" ? "composer__tab composer__tab--active" : "composer__tab"}
            onClick={() => {
              userPickedMode.current = true;
              if (effectiveMode !== "contest") uploads.discard();
              setMode("contest");
              setError(null);
            }}
          >
            Contest
            {entryBadgeShown && (
              <span className="composer__tab-badge" title="One contest entry per week">
                1
              </span>
            )}
          </button>
        </div>
      )}

      {showsFinalPanel && contest ? (
        <FinalWeekPanel
          accessToken={accessToken}
          contest={contest}
          closed={closedFinal}
          onSubmitted={onContestSubmitted}
        />
      ) : effectiveMode === "contest" && alreadyEntered ? (
        <p className="composer__contest-done" role="status">
          You&rsquo;ve entered this week&rsquo;s contest (week {contest?.callerEntry?.weekNumber}). Your entry is locked in
          You can enter again when next week&rsquo;s round opens.{" "}
          <Link to="/contest">See the contest</Link>.
        </p>
      ) : effectiveMode === "contest" && contest && !contest.callerCanEnter ? (
        <p className="composer__contest-done" role="status">
          You can&rsquo;t enter this week&rsquo;s contest right now. <Link to="/contest">See the contest</Link>.
        </p>
      ) : (
        <div className="composer__row">
          <div className="composer__avatar" aria-hidden="true">
            <PersonAvatar url={ownPictureUrl} />
          </div>
          <div className="composer__field">
            <textarea
              className="composer__textarea"
              placeholder={
                effectiveMode === "contest" ? "Add a caption for your contest entry…" : "What's happening?"
              }
              aria-label={effectiveMode === "contest" ? "Add a caption for your contest entry" : "What's happening?"}
              value={text}
              maxLength={MAX_LENGTH + 200 /* allow typing slightly over so the counter can warn */}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="composer__foot">
              <div className="composer__attachments">
                <MediaAttachButtons uploads={uploads} only={effectiveMode === "contest" ? "video" : undefined} />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <span className={over ? "composer__count composer__count--over" : "composer__count"}>
                  {text.length}/{MAX_LENGTH}
                </span>
                <button type="submit" className="composer__submit" disabled={!canSubmit}>
                  {submitting
                    ? effectiveMode === "contest"
                      ? "Submitting…"
                      : "Posting…"
                    : effectiveMode === "contest"
                      ? "Submit entry"
                      : "Post"}
                </button>
              </div>
            </div>
            <MediaUploadStatus uploads={uploads} />
            {effectiveMode === "contest" && (
              <p className="composer__note">
                Your caption is posted to the feed and entered into this week&rsquo;s contest.
              </p>
            )}
            {effectiveMode === "contest" && (
              <label className="composer__note">
                <input type="checkbox" checked={featureOnHome} onChange={(e) => setFeature(e.target.checked)} /> Soccernity
                may feature this clip on the homepage if it reaches the voting stage. Optional.
              </label>
            )}
            {contestDone && (
              <p className="composer__contest-done" role="status">
                Your entry is in for this week&rsquo;s contest. <Link to="/contest">See the contest</Link>.
              </p>
            )}
            {error && (
              <p className="composer__error" role="alert">
                {error}
              </p>
            )}
            {refusal && <WriteRefusalNotice refusal={refusal} verb="post" className="composer__error" />}
          </div>
        </div>
      )}
    </Root>
  );
}
