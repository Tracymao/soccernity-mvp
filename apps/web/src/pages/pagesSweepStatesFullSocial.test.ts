// @vitest-environment node
/* global Buffer */
import { afterAll, describe, it } from "vitest";
import {
  ENABLED, API_ORIGIN, ADE_ID, KEMI_ID, ME_ID, ME, POST_AT, SIGNED_OUT,
  author, closeBrowser, del, fail, get, hold, m, mkPost, ok, page, patch, post, put, runAll, jwt,
  type Mock, type Page, type Req, type Resp, type StateDef,
} from "./pagesSweepStatesFullHarness";
import { noContest, openContest } from "./contest/contestFixtures";

// FA-1: feed, post, messages, profile, notifications and talents states with no picture before. Run (from
// apps/web, dev server on 5199):
//   SWEEP_STATES=1 npx vitest run src/pages/pagesSweepStatesFullSocial.test.ts
// All names, addresses and texts are made up.

// ---------------------------------------------------------------------------------------------------------
// Helpers
const click = (name: string | RegExp, role = "button", nth = 0) => async (pg: Page) => {
  await pg.getByRole(role, { name, exact: typeof name === "string" }).nth(nth).click();
};
const seq = (...steps: Array<(pg: Page) => Promise<void>>) => async (pg: Page) => {
  for (const step of steps) await step(pg);
};
const css = (selector: string, nth = 0) => async (pg: Page) => {
  await pg.locator(selector).nth(nth).click();
};
const fill = (label: string, value: string) => async (pg: Page) => {
  await pg.getByLabel(label, { exact: true }).fill(value);
};
const fillSel = (selector: string, value: string) => async (pg: Page) => {
  await pg.locator(selector).first().fill(value);
};
const see = (text: string | RegExp) => async (pg: Page) => {
  await pg.getByText(text).first().waitFor({ state: "visible", timeout: 30000 });
};
const pause = (ms: number) => async (pg: Page) => {
  await pg.waitForTimeout(ms);
};
/** Answers with `first` the first `n` times after each page load, then with `then`. */
function counted(first: Resp, then: Resp, n = 1) {
  let calls = 0;
  return {
    handler: () => (++calls <= n ? first : then),
    reset: async () => {
      calls = 0;
    },
  };
}
const coded = (status: number, code: string, message: string, extra: Record<string, unknown> = {}): Resp => ({
  status,
  json: { message, code, ...extra },
});

/** A 500 with no message, so the page shows its own wording. */
const boom: Resp = { status: 500, json: {} };
/** Hides the skip link (see withoutSkipLink below). */
const noSkipLink = async (pg: Page) => {
  await pg.addInitScript("addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.sn-skip-link{display:none}'; document.head.append(s); });");
};
const PNG = (name: string) => `${API_ORIGIN}/files/${name}.png`;
const tiny = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+P+/HgAFhAJ/wlseKgAAAABJRU5ErkJggg==", "base64");

// A short real video for the player states: recorded once from a canvas in the browser, then served to the page.
let clipCache: Buffer | null = null;
const CLIP_URL = `${API_ORIGIN}/files/clip.webm`;
const serveClip = async (pg: Page) => {
  if (!clipCache) {
    await pg.goto("about:blank");
    const b64: string = await pg.evaluate(async () => {
      /* eslint-disable no-undef */
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 360;
      const ctx = canvas.getContext("2d")!;
      const stream = canvas.captureStream(25);
      const rec = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8" });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      const stopped = new Promise((r) => (rec.onstop = r));
      let frame = 0;
      const draw = () => {
        ctx.fillStyle = "#d9eac4";
        ctx.fillRect(0, 0, 640, 360);
        ctx.fillStyle = "#7BB929";
        ctx.fillRect((frame * 6) % 640, 140, 80, 80);
        frame += 1;
      };
      draw();
      const timer = setInterval(draw, 40);
      rec.start(200);
      await new Promise((r) => setTimeout(r, 3000));
      rec.stop();
      clearInterval(timer);
      await stopped;
      const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    });
    clipCache = Buffer.from(b64, "base64");
  }
  await pg.route(/\/files\/clip\.webm/, (route: Page) =>
    route.fulfill({ status: 200, contentType: "video/webm", headers: { "access-control-allow-origin": "*", "accept-ranges": "none" }, body: clipCache }),
  );
};

// ---------------------------------------------------------------------------------------------------------
// Community: feed, post card, comments, menus, report
const ADE_AUTHOR = author(ADE_ID, "ade_b");
const theirs = (over: Record<string, unknown> = {}) =>
  mkPost(31, { authorId: ADE_ID, author: ADE_AUTHOR, contentText: "Midweek five-a-side, who is in?", ...over });
const mine = (over: Record<string, unknown> = {}) => mkPost(1, over);
const feed = (items: unknown[], next: string | null = null) => get("/posts/feed", ok(page(items, next)));
const NO_CONTEST = get("/contest/current", ok(noContest()));
const OPEN_CONTEST = get("/contest/current", ok(openContest()));
const NO_CAROUSEL = get("/contest/final-week/carousel", ok({ live: false, items: [] }));
const base = (items: unknown[] = [theirs()], next: string | null = null): Mock[] => [feed(items, next), NO_CONTEST, NO_CAROUSEL];
const READY = "Midweek five-a-side, who is in?";

const C = (state: string, mocks: Mock[], rest: Partial<StateDef> = {}): StateDef => ({
  state,
  route: "/community",
  ready: READY,
  mocks: [...mocks, ...base()],
  ...rest,
});

const comment = (id: string, userId: string, name: string, text: string, over: Record<string, unknown> = {}) => ({
  id,
  postId: "post-31",
  authorId: userId,
  author: author(userId, name),
  contentText: text,
  createdAt: POST_AT,
  ...over,
});
const COMMENTS = [
  comment("cm1", KEMI_ID, "kemi_gk", "Count me in, I will bring gloves."),
  comment("cm2", ME_ID, "sam_okafor", "What time are we starting?"),
  comment("cm3", KEMI_ID, "kemi_gk", "Running a bit late.", { hidden: true }),
];
const comments = (items: unknown[], next: string | null = null, id = "post-31") => get(`/posts/${id}/comments`, ok(page(items, next)));
const openComments = seq(css(".post__action--comment, button[aria-expanded]", 0));
const toggleComments = async (pg: Page) => {
  await pg.getByRole("button", { name: /comment/i }).first().click();
};
void openComments;

const postMenu = click("Post options");
const reportMenu = click("Report");
const reportPost = seq(reportMenu, click(/^Report post$/));
const pickCategory = (label: string) => async (pg: Page) => {
  await pg.getByText(label, { exact: true }).click();
};

const feedStates: StateDef[] = [
  { state: "community-signed-out", route: "/community", ready: "Log in to see your Community feed.", mocks: [SIGNED_OUT] },
  { state: "community-loading", route: "/community", ready: "Trends for you", mocks: [get("/posts/feed", hold), NO_CONTEST, NO_CAROUSEL], widths: [1280] },
  { state: "community-loading", route: "/community", ready: "Post", mocks: [get("/posts/feed", hold), NO_CONTEST, NO_CAROUSEL], widths: [390] },
  { state: "community-error", route: "/community", ready: /Couldn.t load your feed/, mocks: [get("/posts/feed", boom), NO_CONTEST, NO_CAROUSEL] },
  (() => {
    const c = counted(boom, hold);
    return { state: "community-error-retrying", route: "/community", ready: /Couldn.t load your feed/, mocks: [get("/posts/feed", c.handler), NO_CONTEST, NO_CAROUSEL], init: c.reset, act: click("Try again") };
  })(),
  { state: "community-empty", route: "/community", ready: /Your feed is quiet/, mocks: [feed([]), NO_CONTEST, NO_CAROUSEL] },
  { state: "community-feed", route: "/community", ready: READY, mocks: [...base([theirs(), mine()])] },
  { state: "community-load-more", route: "/community", ready: "Load more posts", mocks: [...base([theirs(), mine()], "c1")] },
  (() => {
    return { state: "community-load-more-loading", route: "/community", ready: "Load more posts", mocks: [get("/posts/feed", (r: Req) => (r.url.searchParams.get("cursor") ? hold : ok(page([theirs()], "c1")))), NO_CONTEST, NO_CAROUSEL], act: click("Load more posts") };
  })(),
  { state: "community-competition-compose-banner", route: "/community?forCompetition=c-open", ready: /Writing a post for a competition/, mocks: base() },

  C("community-post-liked-saved-following", [feed([theirs({ isLiked: true, isSaved: true, likeCount: 4, author: author(ADE_ID, "ade_b", true) })])]),
  C("community-post-follow-requested", [feed([theirs({ author: { id: ADE_ID, publicName: "ade_b", isFollowing: false, followRequested: true } })])]),
  C("community-post-follow-busy", [post(`/users/${ADE_ID}/follow`, hold)], { act: click("Follow") }),
  C("community-post-action-error", [post(`/users/${ADE_ID}/follow`, fail(429, "You're following people too quickly. Please wait a little and try again."))], { act: click("Follow"), after: /too quickly/ }),
  C("community-post-contest-label", [feed([theirs({ contest: { entryId: "e1", kind: "weekly", weekNumber: 2, pinned: true, label: "Contest post" } })])]),
  C("community-post-context-lines", [feed([theirs({ clubPageId: "club-1" }), theirs({ id: "post-32", contentText: "Anyone watching the late game?", banterRoomId: "room-1" })])]),
  C("community-post-comments-open", [comments(COMMENTS, "c2")], { act: toggleComments, after: "Count me in, I will bring gloves." }),
  C("community-post-comments-own-post", [feed([mine()]), comments([comment("cm1", KEMI_ID, "kemi_gk", "Good work."), comment("cm3", ADE_ID, "ade_b", "Running a bit late.", { hidden: true })].map((c) => ({ ...c, postId: "post-1" })), null, "post-1")], { ready: "Training session 1 done", act: toggleComments, after: "Good work." }),
  C("community-post-comments-loading", [get("/posts/post-31/comments", hold)], { act: toggleComments, after: "Loading comments…" }),
  C("community-post-comments-empty", [comments([])], { act: toggleComments, after: "No comments yet. Be the first." }),
  C("community-post-comments-error", [get("/posts/post-31/comments", boom)], { act: toggleComments, after: /Couldn.t load comments/ }),
  (() => {
    const c = counted(boom, hold);
    return C("community-post-comments-retrying", [get("/posts/post-31/comments", c.handler)], { init: c.reset, act: seq(toggleComments, see(/Couldn.t load comments/), click("Try again")) });
  })(),
  C("community-post-comments-load-more-error", [get("/posts/post-31/comments", (r: Req) => (r.url.searchParams.get("cursor") ? boom : ok(page(COMMENTS, "c2"))))], { act: seq(toggleComments, click("Load more comments")), after: /Couldn.t load comments/ }),
  C("community-post-comment-sending", [comments(COMMENTS), post("/posts/post-31/comments", hold)], { act: seq(toggleComments, fillSel('input[placeholder="Write a comment…"], textarea[placeholder="Write a comment…"]', "I am in."), click("Reply")) }),
  C("community-post-comment-add-error", [comments(COMMENTS), post("/posts/post-31/comments", boom)], { act: seq(toggleComments, fillSel('[placeholder="Write a comment…"]', "I am in."), click("Reply")), after: /Couldn.t add/ }),
  C("community-post-comment-refused", [comments(COMMENTS), post("/posts/post-31/comments", coded(403, "email_verification_required", "Verify your email."))], { act: seq(toggleComments, fillSel('[placeholder="Write a comment…"]', "I am in."), click("Reply")), after: /Verify your email to/ }),
  C("community-post-comments-off", [feed([theirs({ commentPermission: "off" })]), comments([])], { act: toggleComments, after: "Comments are turned off for this post." }),

  C("community-post-menu-own", [feed([mine()])], { ready: "Training session 1 done", act: postMenu, after: "Delete post" }),
  C("community-post-menu-own-video", [feed([mine({ mediaUrls: [CLIP_URL], media: [{ id: "v1", kind: "video" }] })])], { ready: "Training session 1 done", init: serveClip, act: postMenu, after: "Feature on Home" }),
  C("community-post-feature-on-home-panel", [feed([mine({ mediaUrls: [CLIP_URL], media: [{ id: "v1", kind: "video" }] })]), get("/posts/post-1/feature-on-home", ok({ available: true, enabled: false, guardian: "not_needed" }))], { ready: "Training session 1 done", init: serveClip, act: seq(postMenu, click("Feature on Home", "menuitem")), after: /Editors can show this clip/ }),
  C("community-post-comment-settings", [feed([mine()])], { ready: "Training session 1 done", act: seq(postMenu, click(/Manage comment settings/, "menuitem")), after: "Who can comment" }),
  C("community-post-comment-settings-off", [feed([mine({ commentPermission: "off" })])], { ready: "Training session 1 done", act: seq(postMenu, click(/Manage comment settings/, "menuitem")), after: "Who can comment" }),
  C("community-post-comment-settings-saving", [feed([mine()]), patch("/posts/post-1/comment-settings", hold)], { ready: "Training session 1 done", act: seq(postMenu, click(/Manage comment settings/, "menuitem"), css('input[type="checkbox"]')) }),
  C("community-post-comment-settings-error", [feed([mine()]), patch("/posts/post-1/comment-settings", boom)], { ready: "Training session 1 done", act: seq(postMenu, click(/Manage comment settings/, "menuitem"), css('input[type="checkbox"]')), after: /Couldn.t update comment settings|Server error/ }),
  C("community-post-delete-confirm", [feed([mine()])], { ready: "Training session 1 done", act: seq(postMenu, click("Delete post", "menuitem")), after: /Delete this post\?/ }),
  C("community-post-deleting", [feed([mine()]), del("/posts/post-1", hold)], { ready: "Training session 1 done", act: seq(postMenu, click("Delete post", "menuitem"), click("Delete post")), after: "Deleting…" }),
  C("community-post-delete-error", [feed([mine()]), del("/posts/post-1", boom)], { ready: "Training session 1 done", act: seq(postMenu, click("Delete post", "menuitem"), click("Delete post")), after: /Couldn.t delete that post|Server error/ }),

  C("community-report-target-menu", [], { act: reportMenu, after: "Report user" }),
  C("community-report-dialog", [], { act: reportPost, after: /What.s the problem/, viewportOnly: true }),
  C("community-report-dialog-other-chosen", [], { act: seq(reportPost, pickCategory("Other")), after: "Details are required when you choose Other.", viewportOnly: true }),
  C("community-report-dialog-submitting", [post("/reports", hold)], { act: seq(reportPost, pickCategory("Spam or scam"), click("Submit report")), after: "Submitting…", viewportOnly: true }),
  C("community-report-dialog-error", [post("/reports", fail(429, "slow"))], { act: seq(reportPost, pickCategory("Spam or scam"), click("Submit report")), after: /too quickly/, viewportOnly: true }),
  C("community-report-dialog-done", [post("/reports", { status: 201, json: { id: "r1" } })], { act: seq(reportPost, pickCategory("Spam or scam"), click("Submit report")), after: "Reported, thanks", viewportOnly: true }),
  C("community-report-reported-note", [post("/reports", { status: 201, json: { id: "r1" } })], { act: seq(reportPost, pickCategory("Spam or scam"), click("Submit report"), see("Reported, thanks"), click("Close")) }),
];

// ---------------------------------------------------------------------------------------------------------
// Composer and media
const AREA = 'textarea[placeholder="What\'s happening?"]';
const CAPTION = 'textarea[placeholder="Add a caption for your contest entry…"]';
const contestTab = async (pg: Page) => {
  await pg.getByRole("tab", { name: /Contest/ }).click();
};
const K = (state: string, mocks: Mock[], rest: Partial<StateDef> = {}): StateDef => C(state, [...mocks], rest);
const created = (n: number) => ({ status: 201, json: mine({ id: `new-${n}`, contentText: "First touch drills today." }) });

const composerStates: StateDef[] = [
  K("community-composer-typed", [], { act: fillSel(AREA, "First touch drills today.") }),
  K("community-composer-over-limit", [], { act: fillSel(AREA, "drill ".repeat(520)) }),
  K("community-composer-posting", [post("/posts", hold)], { act: seq(fillSel(AREA, "First touch drills today."), click("Post")), after: "Posting…" }),
  K("community-composer-error", [post("/posts", boom)], { act: seq(fillSel(AREA, "First touch drills today."), click("Post")), after: /Couldn.t publish that post|Server error/ }),
  K("community-composer-refused", [post("/posts", coded(403, "guardian_consent_pending", "Waiting for consent."))], { act: seq(fillSel(AREA, "First touch drills today."), click("Post")), after: /restricted pending guardian consent/ }),
  K("community-composer-contest-tab", [OPEN_CONTEST], { act: contestTab, after: /entered into this week.s contest/ }),
  K("community-composer-contest-submitting", [OPEN_CONTEST, post("/posts", created(1)), post("/contest/entries", hold)], { act: seq(contestTab, fillSel(CAPTION, "First touch drills today."), click("Submit entry")), after: "Submitting…" }),
  K("community-composer-contest-success", [OPEN_CONTEST, post("/posts", created(1)), post("/contest/entries", { status: 201, json: { id: "e1", cycleId: "cycle-1", roundId: "round-2", weekNumber: 2, postId: "new-1", submittedAt: POST_AT } })], { act: seq(contestTab, fillSel(CAPTION, "First touch drills today."), click("Submit entry")), after: /Your entry is in for this week/ }),
  K("community-composer-contest-entry-error", [OPEN_CONTEST, post("/posts", created(1)), post("/contest/entries", boom)], { act: seq(contestTab, fillSel(CAPTION, "First touch drills today."), click("Submit entry")), after: /Your post was published, but/ }),
  K("community-composer-contest-already-entered", [get("/contest/current", ok(openContest({ callerEntry: { roundId: "round-2", weekNumber: 2, postId: "p9" }, callerCanEnter: false })))], { act: contestTab, after: /already entered|You.ve entered/ }),
  K("community-composer-contest-cannot-enter", [get("/contest/current", ok(openContest({ callerCanEnter: false })))], { act: contestTab, after: /enter this week.s contest right now/ }),
];

const view = (over: Record<string, unknown> = {}) => ({
  id: "u1", kind: "image", uploadState: "ready", status: "approved", rejectionReason: null, url: PNG("u1"), viewUrl: PNG("u1"),
  viewUrlExpiresAt: "2030-01-01T00:00:00.000Z", contentType: "image/png", byteSize: 2048, durationSeconds: null, postId: null, createdAt: POST_AT, ...over,
});
const LINK = { id: "u1", uploadUrl: `${API_ORIGIN}/upload-target/u1`, uploadMethod: "PUT", uploadHeaders: { "Content-Type": "image/png" }, expiresAt: "2030-01-01T00:00:00.000Z", maxBytes: 104857600 };
const uploadOk = (v: Record<string, unknown>): Mock[] => [
  post("/media/uploads", { status: 201, json: LINK }),
  put("/upload-target/u1", ok({})),
  post("/media/uploads/u1/confirm", ok(view(v))),
  get("/media/uploads/u1", ok(view(v))),
  del("/media/uploads/u1", { status: 204 }),
];
const attach = (testid = "picture-input", name = "pitch.png", type = "image/png") => async (pg: Page) => {
  await pg.getByTestId(testid).setInputFiles({ name, mimeType: type, buffer: tiny });
};
const attachVideo = attach("video-input", "drill.mp4", "video/mp4");
const startFail = (status: number, code: string, message: string): Mock => post("/media/uploads", coded(status, code, message));

const mediaStates: StateDef[] = [
  K("community-media-uploading", [post("/media/uploads", { status: 201, json: LINK }), put("/upload-target/u1", hold)], { act: attach(), after: /Uploading…/ }),
  K("community-media-checking", [...uploadOk({ uploadState: "processing", status: "pending", url: null })], { act: seq(attach(), pause(1200)) }),
  K("community-media-pending", [...uploadOk({ uploadState: "ready", status: "pending", url: null })], { act: seq(attach(), pause(1500)) }),
  K("community-media-under-review", [...uploadOk({ uploadState: "ready", status: "pending", url: null })], { act: seq(attach(), pause(22000)), after: "Under review" }),
  K("community-media-approved", [...uploadOk({})], { act: seq(attach(), see("pitch.png")) }),
  K("community-media-rejected", [...uploadOk({ status: "rejected", url: null, rejectionReason: "It does not meet our community rules." })], { act: attach(), after: "Not approved" }),
  K("community-media-remove-error", [...uploadOk({ uploadState: "processing", status: "pending", url: null }).filter((mk) => mk.method !== "DELETE"), del("/media/uploads/u1", boom)], { act: seq(attach(), pause(1200), click("Remove")), after: /Couldn.t remove that file|Server error/ }),
  K("community-media-error-too-large", [startFail(413, "file_too_large", "Videos can be up to 100 MB.")], { act: attachVideo, after: "That file is too large" }),
  K("community-media-error-type", [], { act: attach("picture-input", "notes.pdf", "application/pdf"), after: "That file type isn’t supported" }),
  K("community-media-error-video-too-long", [startFail(400, "video_too_long", "Videos can be up to 120 seconds long.")], { act: attachVideo, after: "That video is too long" }),
  K("community-media-error-already-under-review", [startFail(409, "duplicate_media_held", "You have already sent this file. It is still being checked.")], { act: attach(), after: "That file is already under review" }),
  K("community-media-error-generic", [startFail(500, "server_error", "Please try again later.")], { act: attach(), after: "Upload failed" }),
  K("community-media-uploads-off", [startFail(503, "uploads_unavailable", "Uploads are off.")], { act: attach(), after: /Uploads aren.t available right now/ }),
  K("community-media-notice-one-video", [...uploadOk({ kind: "video", url: CLIP_URL, viewUrl: CLIP_URL })], { init: serveClip, act: seq(attachVideo, see("drill.mp4"), attachVideo), after: "You can add one video to a post." }),
];

// Media on cards
const pic = (over: Record<string, unknown> = {}) => theirs({ mediaUrls: [PNG("p1")], media: [{ id: "m1", kind: "image" }], ...over });
const vid = (over: Record<string, unknown> = {}) => theirs({ mediaUrls: [CLIP_URL], media: [{ id: "v1", kind: "video" }], ...over });
const P = (state: string, items: unknown[], rest: Partial<StateDef> = {}, mocks: Mock[] = []): StateDef => C(state, [...mocks, feed(items)], rest);
const reportPic = click("Report this picture");
const LIMIT = coded(429, "media_report_daily_limit", "You can send up to 20 file reports a day. Try again tomorrow.");

const own = (over: Record<string, unknown> = {}) => mine({ mediaUrls: [PNG("o1")], media: [{ id: "o1", kind: "image", viewUrl: PNG("o1") }], ...over });
const ownView = (over: Record<string, unknown>) => get("/media/uploads/o1", ok(view({ id: "o1", url: null, viewUrl: PNG("o1"), postId: "post-1", ...over })));
const O = (state: string, mocks: Mock[], rest: Partial<StateDef> = {}): StateDef => P(state, [own()], { ready: "Training session 1 done", ...rest }, mocks);

const cardMediaStates: StateDef[] = [
  P("community-post-media-picture", [pic()]),
  P("community-post-media-video", [vid()], { init: serveClip, act: pause(900) }),
  P("community-post-media-sensitive", [pic({ mediaSensitive: true })], { after: "Sensitive content" }),
  P("community-post-media-sensitive-revealed", [pic({ mediaSensitive: true })], { act: seq(see("Sensitive content"), pause(500), css(".sensitive__cover")), after: "Hide" }),
  P("community-post-media-load-failed", [pic({ mediaSensitive: true })], {
    init: async (pg: Page) => {
      await pg.route(/\/files\/p1\.png/, (route: Page) => route.abort("failed"));
    },
    after: /Couldn.t load this/,
  }),
  P("community-media-report-confirm", [pic()], { act: reportPic, after: /Our team will review it/ }),
  P("community-media-report-sending", [pic()], { act: seq(reportPic, click("Submit report")), after: "Sending…" }, [post("/media/m1/report", hold)]),
  P("community-media-report-error", [pic()], { act: seq(reportPic, click("Submit report")), after: /Couldn.t send that report|isn.t available to report|Server error/ }, [post("/media/m1/report", boom)]),
  P("community-media-report-done", [pic()], { act: seq(reportPic, click("Submit report")), after: /Reported\. Thanks/ }, [post("/media/m1/report", ok({ reported: true, alreadyReported: false }))]),
  P("community-media-report-limit", [pic()], { act: seq(reportPic, click("Submit report")), after: /reached today.s report limit/ }, [post("/media/m1/report", LIMIT)]),
  P("community-media-report-urgent", [pic()], { act: seq(reportPic, click("Submit report"), click("Report the post or person")), after: "Report user" }, [post("/media/m1/report", LIMIT)]),
  O("community-own-media-checking", [ownView({ uploadState: "processing", status: "pending" })], { act: pause(1200) }),
  O("community-own-media-rejected", [ownView({ status: "rejected", rejectionReason: "It does not meet our community rules." })], { after: "Picture not approved" }),
  O("community-own-media-removing", [ownView({ status: "rejected", rejectionReason: "It does not meet our community rules." }), del("/media/uploads/o1", hold)], { act: seq(see("Picture not approved"), click("Remove picture")), after: "Removing…" }),
  O("community-own-media-remove-error", [ownView({ status: "rejected", rejectionReason: "It does not meet our community rules." }), del("/media/uploads/o1", boom)], { act: seq(see("Picture not approved"), click("Remove picture")), after: /Couldn.t remove that file|Server error/ }),
];

// Final week composer states not already pictured
const FINAL = get("/contest/current", ok(openContest({ phase: "weeks_1_3", calendarState: { kind: "final_upload", opensAt: "2026-09-22T07:00:00.000Z", revealsAt: "2026-09-25T00:00:00.000Z" }, isAcceptingEntries: true, activeRound: null, callerIsFinalist: true, callerCanEnter: true })));
const F = (state: string, mocks: Mock[], rest: Partial<StateDef> = {}): StateDef => ({
  state,
  route: "/community?compose=contest",
  ready: "WEEK 4 FINAL · UPLOAD WINDOW OPEN",
  mocks: [...mocks, FINAL, ...base()],
  ...rest,
});
const CLIPVIEW = { kind: "video", url: null, viewUrl: CLIP_URL, contentType: "video/mp4" };
const finalVideo = attach("final-video-input", "final.mp4", "video/mp4");
const finalCaption = fillSel('textarea[placeholder="Add a caption for your final entry…"]', "My final: left foot, top corner.");
const finalStates: StateDef[] = [
  F("community-final-entry-video-ready", [...uploadOk(CLIPVIEW)], { init: serveClip, act: seq(finalVideo, see(/hidden from everyone but you until the reveal/), finalCaption) }),
  F("community-final-entry-video-rejected", [...uploadOk({ ...CLIPVIEW, status: "rejected", rejectionReason: "It does not meet our community rules." })], { init: serveClip, act: finalVideo, after: /Remove it and upload another/ }),
  F("community-final-entry-uploads-off", [startFail(503, "uploads_unavailable", "Uploads are off.")], { act: finalVideo, after: /window is open until 23:59:59/ }),
  F("community-final-entry-submitting", [...uploadOk(CLIPVIEW), post("/contest/final-entry", hold)], { init: serveClip, act: seq(finalVideo, see("final.mp4"), finalCaption, click("Submit entry")), after: "Submitting…" }),
  F("community-final-entry-error", [...uploadOk(CLIPVIEW), post("/contest/final-entry", boom)], { init: serveClip, act: seq(finalVideo, see("final.mp4"), finalCaption, click("Submit entry")), after: /Couldn.t submit your final entry|Server error/ }),
];

// ---------------------------------------------------------------------------------------------------------
// Post page and video player
const POST = (state: string, mocks: Mock[], ready: string | RegExp, rest: Partial<StateDef> = {}): StateDef => ({ state, route: "/posts/post-v", ready, mocks, ...rest });
const videoPost = get("/posts/post-v", ok(mkPost(70, { id: "post-v", authorId: ADE_ID, author: ADE_AUTHOR, contentText: "Cone ladder, ten minutes.", mediaUrls: [CLIP_URL], media: [{ id: "v1", kind: "video" }] })));
const vComments = get("/posts/post-v/comments", ok(page([])));
const play = async (pg: Page) => {
  await pg.getByRole("button", { name: "Play video" }).first().click();
};
const postPageStates: StateDef[] = [
  POST("post-page-signed-out", [SIGNED_OUT], "Log in to see this post."),
  POST("post-page-loading", [get("/posts/post-v", hold)], "Loading…"),
  POST("post-page-error", [get("/posts/post-v", boom)], /Couldn.t load this post/),
  (() => {
    // The dev server mounts effects twice, so the request is held only once "Try again" is about to be pressed.
    let armed = false;
    return POST("post-page-error-retrying", [get("/posts/post-v", () => (armed ? hold : boom))], /Couldn.t load this post/, {
      init: async () => {
        armed = false;
      },
      act: async (pg) => {
        armed = true;
        await click("Try again")(pg);
      },
    });
  })(),
  POST("post-page-not-found", [get("/posts/post-v", fail(404, "Not found"))], /not found|can.t find|isn.t/i),
  POST("post-page-video-idle", [videoPost, vComments], "Cone ladder, ten minutes.", { init: serveClip, act: pause(1200) }),
  POST("post-page-video-playing", [videoPost, vComments], "Cone ladder, ten minutes.", { init: serveClip, act: seq(pause(800), play, pause(900)) }),
  POST("post-page-video-paused", [videoPost, vComments], "Cone ladder, ten minutes.", { init: serveClip, act: seq(pause(800), play, pause(1200), async (pg) => { await pg.getByRole("button", { name: "Pause video" }).first().click(); }, pause(800)) }),
  POST("post-page-video-ended", [videoPost, vComments], "Cone ladder, ten minutes.", { init: serveClip, act: seq(pause(800), play, pause(5000)) }),
  POST("post-page-video-muted", [videoPost, vComments], "Cone ladder, ten minutes.", { init: serveClip, act: seq(pause(800), play, pause(600), click("Mute video"), pause(300)) }),
];

// ---------------------------------------------------------------------------------------------------------
// Messages
const conv = (id: string, userId: string, name: string | null, text: string, unread = 0, senderId = userId, over: Record<string, unknown> = {}) => ({
  id,
  otherParticipant: name === null ? null : { id: userId, publicName: name },
  lastMessageAt: POST_AT,
  createdAt: POST_AT,
  lastMessage: { contentText: text, senderId, sentAt: POST_AT },
  unreadCount: unread,
  ...over,
});
const CONVS = [
  conv("cv1", ADE_ID, "ade_b", "See you at 9 on Sunday?", 2),
  conv("cv2", KEMI_ID, "kemi_gk", "Thanks, I will bring the bibs.", 0, ME_ID),
  conv("cv3", "u3", "tolu_wing", "", 0, "u3", { lastMessage: null }),
  conv("cv4", "u4", "chi_m", "", 0, "u4", { lastMessage: { id: "x1", sentAt: POST_AT, removedByModeration: true } }),
  conv("cv5", "u5", "femi_s", "", 0, "u5", { lastMessage: { contentText: null, senderId: "u5", sentAt: POST_AT } }),
  conv("cv6", "u6", null, "Good game last week.", 0, "u6"),
];
const convs = (items: unknown[], next: string | null = null) => get("/conversations", ok(page(items, next)));
const UNDER16 = coded(403, "under_16_restricted", "This isn't available for your account yet.");
const L = (state: string, mocks: Mock[], ready: string | RegExp, rest: Partial<StateDef> = {}): StateDef => ({ state, route: "/messages", ready, mocks, ...rest });

const inboxStates: StateDef[] = [
  L("messages-signed-out", [SIGNED_OUT], "Log in to see your messages."),
  L("messages-loading", [get("/conversations", hold)], "Loading your messages…"),
  L("messages-error", [get("/conversations", boom)], /Couldn.t load your messages/),
  L("messages-under-16", [get("/conversations", UNDER16)], /isn.t available for your account/),
  L("messages-empty", [convs([])], /You don.t have any messages yet/),
  L("messages-list", [convs(CONVS)], "See you at 9 on Sunday?"),
  L("messages-load-more", [convs(CONVS.slice(0, 2), "c1")], "Load more"),
  L("messages-load-more-loading", [get("/conversations", (r: Req) => (r.url.searchParams.get("cursor") ? hold : ok(page(CONVS.slice(0, 2), "c1"))))], "Load more", { act: click("Load more") }),
  L("messages-load-more-error", [get("/conversations", (r: Req) => (r.url.searchParams.get("cursor") ? boom : ok(page(CONVS.slice(0, 2), "c1"))))], "Load more", { act: click("Load more"), after: /Couldn.t load/ }),
];

const NOW = Date.now();
const ago = (min: number) => new Date(NOW - min * 60000).toISOString();
const msg = (id: string, senderId: string, text: string, sentAt: string, over: Record<string, unknown> = {}) => ({
  id, conversationId: "cv1", senderId, contentText: text, sentAt, readAt: null, editedAt: null, ...over,
});
// newest first, as the API answers
const THREAD = [
  msg("m6", ME_ID, "Bring a spare pair of boots too.", ago(2), { readAt: ago(1) }),
  { id: "m5", conversationId: "cv1", senderId: ADE_ID, sentAt: ago(8), editedAt: null, deletedForEveryone: true, contentText: null },
  { id: "m4", sentAt: ago(20), removedByModeration: true, isMine: false },
  msg("m3", ADE_ID, "Pitch 2, not pitch 1.", ago(30), { editedAt: ago(29) }),
  msg("m2", ME_ID, "Yes, see you there.", ago(90)),
  msg("m1", ADE_ID, "See you at 9 on Sunday?", ago(95)),
];
const thread = (items: unknown[] = THREAD, next: string | null = null) => get("/conversations/cv1/messages", ok(page(items, next)));
const readOk = patch("/conversations/cv1/read", ok({ conversationId: "cv1", markedRead: 1 }));
const openRow = async (pg: Page) => {
  await pg.getByText("ade_b", { exact: true }).first().click();
};
const T = (state: string, mocks: Mock[], rest: Partial<StateDef> = {}, wait: string | RegExp = "Pitch 2, not pitch 1."): StateDef => {
  const after = rest.act;
  return {
    state,
    route: "/messages",
    ready: "See you at 9 on Sunday?",
    mocks: [...mocks, convs(CONVS), thread(), readOk],
    ...rest,
    act: seq(openRow, see(wait), ...(after ? [after] : [])),
  };
};
const D = (state: string, mocks: Mock[], ready: string | RegExp, rest: Partial<StateDef> = {}): StateDef => ({ state, route: "/messages/cv1", ready, mocks: [...mocks, readOk], ...rest });
const WRITE = '[placeholder="Write a message…"]';
const msgMenu = (nthFromEnd: number) => async (pg: Page) => {
  const buttons = pg.getByRole("button", { name: "Message options" });
  const count = await buttons.count();
  await buttons.nth(count - 1 - nthFromEnd).click({ force: true });
};
const mineMenu = msgMenu(0);
const theirsMenu = msgMenu(1); // the newest message from the other person that still has a menu
const menuItem = (name: RegExp) => click(name, "menuitem");
const convMenu = click("Conversation options");
const reportMessage = seq(theirsMenu, menuItem(/^Report/));
const toContext = seq(reportMessage, pickCategory("Harassment or bullying"), click("Next"));
const MANY = [...Array.from({ length: 24 }, (_, i) => msg(`x${24 - i}`, i % 2 ? ME_ID : ADE_ID, `Message number ${24 - i}`, ago(100 + i))), msg("m3", ADE_ID, "Pitch 2, not pitch 1.", ago(1))];
MANY.sort((a, b) => (a.sentAt < b.sentAt ? 1 : -1));

const threadStates: StateDef[] = [
  D("conversation-signed-out", [SIGNED_OUT], "Log in to view this conversation."),
  D("conversation-loading", [get("/conversations/cv1/messages", hold)], "Loading conversation…"),
  D("conversation-not-found", [get("/conversations/cv1/messages", fail(404, "Not found"))], /Conversation not found/),
  D("conversation-error", [get("/conversations/cv1/messages", boom)], /Couldn.t load this conversation/),
  D("conversation-under-16", [get("/conversations/cv1/messages", UNDER16)], /isn.t available for your account/),
  D("conversation-direct-visit", [thread()], "Pitch 2, not pitch 1."),
  T("conversation-thread", []),
  T("conversation-empty", [thread([])], {}, "No messages yet. Say hello below."),
  T("conversation-load-earlier", [thread(THREAD, "c1")]),
  T("conversation-load-earlier-loading", [get("/conversations/cv1/messages", (r: Req) => (r.url.searchParams.get("cursor") ? hold : ok(page(THREAD, "c1"))))], { act: click("Load earlier messages") }),
  T("conversation-typed", [], { act: fillSel(WRITE, "On my way.") }),
  T("conversation-sending", [post("/conversations/cv1/messages", hold)], { act: seq(fillSel(WRITE, "On my way."), click("Send")), after: "Sending…" }),
  T("conversation-send-error", [post("/conversations/cv1/messages", boom)], { act: seq(fillSel(WRITE, "On my way."), click("Send")), after: /Couldn.t send that message|Server error/ }),
  T("conversation-send-refused", [post("/conversations/cv1/messages", coded(403, "email_verification_required", "Verify your email."))], { act: seq(fillSel(WRITE, "On my way."), click("Send")), after: /Verify your email to/ }),
  T("conversation-message-menu-own", [], { act: mineMenu, after: /You can edit for 15 minutes/ }),
  T("conversation-message-menu-own-expired", [thread(THREAD.slice(4))], { act: mineMenu, after: /Sent more than 15 minutes ago/ }, "Yes, see you there."),
  T("conversation-message-menu-theirs", [], { act: theirsMenu, after: "Delete for me" }),
  T("conversation-edit-bar", [], { act: seq(mineMenu, menuItem(/^Edit/)), after: "Editing message" }),
  T("conversation-edit-saving", [patch(/\/conversations\/cv1\/messages\/m6/, hold)], { act: seq(mineMenu, menuItem(/^Edit/), fillSel(".msg-edit textarea, .msg-edit input, [class*=edit] textarea, [class*=edit] input", "Bring shin pads too."), click("Save")), after: "Saving…" }),
  T("conversation-edit-error", [patch(/\/conversations\/cv1\/messages\/m6/, boom)], { act: seq(mineMenu, menuItem(/^Edit/), fillSel(".msg-edit textarea, .msg-edit input, [class*=edit] textarea, [class*=edit] input", "Bring shin pads too."), click("Save")), after: /Couldn.t save your edit/ }),
  T("conversation-delete-choice-own", [], { act: seq(mineMenu, menuItem(/^Delete/)), after: "Choose who this message is deleted for.", viewportOnly: true }),
  T("conversation-delete-choice-theirs", [], { act: seq(theirsMenu, menuItem(/^Delete for me/)), after: /Delete for me|Delete message/, viewportOnly: true }),
  T("conversation-delete-confirm-everyone", [], { act: seq(mineMenu, menuItem(/^Delete/), click(/^Delete for everyone/)), after: "Delete for everyone?", viewportOnly: true }),
  T("conversation-delete-confirm-me", [], { act: seq(mineMenu, menuItem(/^Delete/), click(/^Delete for me/)), after: "Delete for me?", viewportOnly: true }),
  T("conversation-delete-deleting", [del(/\/conversations\/cv1\/messages\/m6/, hold)], { act: seq(mineMenu, menuItem(/^Delete/), click(/^Delete for everyone/), click("Delete for everyone")), after: "Deleting…", viewportOnly: true }),
  T("conversation-delete-error", [del(/\/conversations\/cv1\/messages\/m6/, boom)], { act: seq(mineMenu, menuItem(/^Delete/), click(/^Delete for everyone/), click("Delete for everyone")), after: /Couldn.t delete the message/, viewportOnly: true }),
  T("conversation-menu", [], { act: convMenu, after: "View User Profile" }),
  T("conversation-toast-marked-read", [], { act: seq(convMenu, menuItem(/Mark as Read/)), after: "Marked as read.", viewportOnly: true }),
  (() => {
    const c = counted(ok({ conversationId: "cv1", markedRead: 1 }), boom);
    return T("conversation-toast-mark-read-error", [patch("/conversations/cv1/read", c.handler)], { init: c.reset, act: seq(pause(500), convMenu, menuItem(/Mark as Read/)), after: /Couldn.t mark this chat as read/, viewportOnly: true });
  })(),
  T("conversation-block-dialog", [], { act: seq(convMenu, menuItem(/Block User/)), after: /Block ade_b\?/, viewportOnly: true }),
  T("conversation-toast-blocked", [post(`/users/${ADE_ID}/block`, { status: 204 })], { act: seq(convMenu, menuItem(/Block User/), click("Block"), see("Blocked.")), viewportOnly: true }),
  T("conversation-delete-chat-dialog", [], { act: seq(convMenu, menuItem(/Delete Chat/)), after: "Delete this chat?", viewportOnly: true }),
  T("conversation-delete-chat-deleting", [del("/conversations/cv1", hold)], { act: seq(convMenu, menuItem(/Delete Chat/), click("Delete chat")), after: "Deleting…", viewportOnly: true }),
  T("conversation-delete-chat-error", [del("/conversations/cv1", boom)], { act: seq(convMenu, menuItem(/Delete Chat/), click("Delete chat")), after: /Couldn.t delete the chat/, viewportOnly: true }),
  T("conversation-report-dialog", [], { act: reportMessage, after: "Report this message", viewportOnly: true }),
  T("conversation-report-context", [], { act: toContext, after: "Add messages for context", viewportOnly: true }),
  T("conversation-report-context-selected", [], { act: seq(toContext, click("Include the messages shown")), after: "All shown messages included", viewportOnly: true }),
  T("conversation-report-context-limit", [thread(MANY)], { act: seq(msgMenu(13), menuItem(/^Report/), pickCategory("Harassment or bullying"), click("Next"), click("Include the messages shown")), after: /That.s the most we can include/, viewportOnly: true }),
  T("conversation-report-done", [post("/reports", { status: 201, json: { id: "r1" } })], { act: seq(toContext, click("Include the messages shown"), click(/^Submit with/)), after: "Reported, thanks", viewportOnly: true }),
];

const users = [{ id: ADE_ID, publicName: "ade_b" }, { id: KEMI_ID, publicName: "kemi_gk" }];
const found = (items: unknown[], next: string | null = null) => ({ items, nextCursor: next, users: { items, nextCursor: next } });
const searchFor = fillSel('[placeholder="Search people"]', "ade");
const N = (state: string, mocks: Mock[], ready: string | RegExp = "Search for someone to message.", rest: Partial<StateDef> = {}): StateDef => ({ state, route: "/messages/new", ready, mocks, ...rest });
const newMessageStates: StateDef[] = [
  N("new-message-signed-out", [SIGNED_OUT], "Log in to message people."),
  N("new-message-idle", []),
  N("new-message-searching", [get("/search", hold)], undefined, { act: searchFor, after: "Searching…" }),
  N("new-message-results", [get("/search", ok(found(users)))], undefined, { act: searchFor, after: "kemi_gk" }),
  N("new-message-results-load-more", [get("/search", ok(found(users, "c1")))], undefined, { act: searchFor, after: "Load more" }),
  N("new-message-no-results", [get("/search", ok(found([])))], undefined, { act: searchFor, after: /No one matches/ }),
  N("new-message-error", [get("/search", boom)], undefined, { act: searchFor, after: /Couldn.t search/ }),
  N("new-message-starting", [get("/search", ok(found(users))), post("/conversations", hold)], undefined, { act: seq(searchFor, click("Message")), after: "Starting…" }),
  N("new-message-start-error", [get("/search", ok(found(users))), post("/conversations", boom)], undefined, { act: seq(searchFor, click("Message")), after: /Couldn.t start that conversation|Server error/ }),
  N("new-message-refused", [get("/search", ok(found(users))), post("/conversations", coded(403, "guardian_consent_pending", "Waiting for consent."))], undefined, { act: seq(searchFor, click("Message")), after: /restricted pending guardian consent/ }),
];

// Community floating messages window (desktop only)
const bar = css(".msg-bar");
const W = (state: string, mocks: Mock[], rest: Partial<StateDef> = {}): StateDef => ({
  state,
  route: "/community",
  ready: READY,
  mocks: [...mocks, convs(CONVS), thread(), readOk, ...base()],
  widths: [1280],
  viewportOnly: true,
  ...rest,
});
const row = async (pg: Page) => {
  await pg.locator(".msg-window").getByText("ade_b", { exact: true }).first().click();
};
const chat = (...rest: Array<(pg: Page) => Promise<void>>) => seq(bar, row, ...rest);
const windowStates: StateDef[] = [
  W("community-messages-bar-unread", []),
  W("community-messages-window", [], { act: bar, after: "See you at 9 on Sunday?" }),
  W("community-messages-window-loading", [get("/conversations", hold)], { act: bar, after: /Loading/ }),
  W("community-messages-window-error", [get("/conversations", boom)], { act: bar, after: /Couldn.t load your messages/ }),
  W("community-messages-window-under-16", [get("/conversations", UNDER16)], { act: bar, after: /isn.t available for your account/ }),
  W("community-messages-window-empty", [convs([])], { act: bar, after: /messages yet|Start a conversation/ }),
  W("community-messages-window-no-match", [], { act: seq(bar, fillSel('[placeholder="Search Messages"]', "zzz")), after: "No conversations match that name." }),
  W("community-messages-window-load-more-error", [get("/conversations", (r: Req) => (r.url.searchParams.get("cursor") ? boom : ok(page(CONVS.slice(0, 2), "c1"))))], { act: seq(bar, click("Load more")), after: /Couldn.t load/ }),
  W("community-messages-chat-open", [], { act: chat(), after: "Pitch 2, not pitch 1." }),
  W("community-messages-chat-minimised", [], { act: chat(see("Pitch 2, not pitch 1."), click("Minimise chat")) }),
  W("community-messages-chat-loading", [get("/conversations/cv1/messages", hold)], { act: chat(), after: "Loading messages…" }),
  W("community-messages-chat-not-found", [get("/conversations/cv1/messages", fail(404, "Not found"))], { act: chat(), after: /This conversation isn.t available/ }),
  W("community-messages-chat-error", [get("/conversations/cv1/messages", boom)], { act: chat(), after: /Couldn.t load|Try again/ }),
  W("community-messages-chat-empty", [thread([])], { act: chat(), after: "No messages yet. Say hello below." }),
  W("community-messages-chat-send-error", [post("/conversations/cv1/messages", boom)], { act: chat(see("Pitch 2, not pitch 1."), fillSel(`.msg-window ${WRITE}, ${WRITE}`, "On my way."), click("Send")), after: /Couldn.t send that message|Server error/ }),
  W("community-messages-chat-edit-bar", [], { act: chat(see("Pitch 2, not pitch 1."), mineMenu, menuItem(/^Edit/)), after: "Editing message" }),
];

// ---------------------------------------------------------------------------------------------------------
// Own profile and Edit Profile
const ownPosts = get(`/users/${ME_ID}/posts`, ok(page([mine()])));
const NO_PIN = get(`/contest/users/${ME_ID}/pinned-entry`, ok({ entry: null }));
const profileBase = [ownPosts, NO_PIN, NO_CONTEST];
const meIs = (over: Record<string, unknown>) => get(`/users/${ME_ID}`, ok({ ...ME, ...over }));
const PR = (state: string, mocks: Mock[], rest: Partial<StateDef> = {}): StateDef => ({ state, route: "/profile", ready: "Member since", mocks: [...mocks, ...profileBase], ...rest });
const people = [{ id: ADE_ID, publicName: "ade_b" }, { id: KEMI_ID, publicName: "kemi_gk" }];
const followers = (reply: Resp | ((r: Req) => Resp)) => get(`/users/${ME_ID}/followers`, reply);
const openFollowers = click("Followers", "link");
const savedTab = async (pg: Page) => {
  await pg.getByRole("tab", { name: "Saved" }).or(pg.getByRole("button", { name: "Saved", exact: true })).first().click();
};
const savedEntry = (n: number) => ({ postId: `post-${n}`, savedAt: POST_AT, post: mkPost(n, { authorId: ADE_ID, author: ADE_AUTHOR, isSaved: true }) });
const saved = (reply: Resp | ((r: Req) => Resp)) => get(`/users/${ME_ID}/saved-posts`, reply);

const profileStates: StateDef[] = [
  { state: "profile-own-signed-out", route: "/profile", ready: "Log in to view your profile.", mocks: [SIGNED_OUT] },
  { state: "profile-own-loading", route: "/profile", ready: "Loading your profile…", mocks: [get(`/users/${ME_ID}`, hold), ...profileBase] },
  { state: "profile-own-error", route: "/profile", ready: /Couldn.t load your profile/, mocks: [get(`/users/${ME_ID}`, boom), ...profileBase] },
  PR("profile-own-with-pictures", [meIs({ avatar: { url: PNG("avatar"), status: "approved" }, cover: { url: PNG("cover"), status: "approved" } })]),
  PR("profile-own-not-set", [meIs({ bio: null, profileCountry: null, preferredClub: null, preferredClubRef: null, representedClub: null })], { after: "Not set" }),
  PR("profile-own-followers", [followers(ok(page(people, "c1")))], { act: openFollowers, after: "kemi_gk" }),
  PR("profile-own-following", [get(`/users/${ME_ID}/following`, ok(page(people)))], { act: click("Following", "link"), after: "kemi_gk" }),
  PR("profile-own-followers-loading", [followers(hold)], { act: openFollowers, after: "Loading…" }),
  PR("profile-own-followers-empty", [followers(ok(page([])))], { act: openFollowers, after: "Nobody here yet." }),
  PR("profile-own-followers-error", [followers(boom)], { act: openFollowers, after: /Couldn.t load that list|Couldn.t load followers|Server error/ }),
  PR("profile-own-followers-load-more-error", [followers((r: Req) => (r.url.searchParams.get("cursor") ? boom : ok(page(people, "c1"))))], { act: seq(openFollowers, click("Load more")), after: /Couldn.t load more|Couldn.t load followers|Server error/ }),
  PR("profile-own-saved-loading", [saved(hold)], { act: savedTab, after: "Loading your saved posts…" }),
  PR("profile-own-saved-error", [saved(boom)], { act: savedTab, after: /Couldn.t load your saved posts/ }),
  PR("profile-own-saved-load-more", [saved(ok(page([savedEntry(41)], "c1")))], { act: savedTab, after: "Load more" }),
  PR("profile-own-saved-load-more-error", [saved((r: Req) => (r.url.searchParams.get("cursor") ? boom : ok(page([savedEntry(41)], "c1"))))], { act: seq(savedTab, click("Load more")), after: /Couldn.t load more saved posts/ }),
];

// The two sweep-3 states that only had a 1280 picture.
profileStates.push(
  PR("profile-own-link-hover", [], { widths: [390], act: async (pg) => { await pg.getByRole("link", { name: "Followers" }).hover(); }, keepFocus: true }),
  PR("profile-own-link-focus", [], { widths: [390], keepFocus: true, act: async (pg) => {
    await pg.locator("a.profile-stat").first().focus();
    await pg.keyboard.press("Shift+Tab");
    await pg.keyboard.press("Tab");
  } }),
);

const EDIT = "/profile?edit=1";
const E = (state: string, mocks: Mock[], rest: Partial<StateDef> = {}): StateDef => ({ state, route: EDIT, ready: "Manage Account", mocks: [...mocks, ...profileBase], viewportOnly: true, ...rest });
const show = (target: string | RegExp) => async (pg: Page) => {
  const loc = typeof target === "string" && /^[.#]/.test(target) ? pg.locator(target) : pg.getByText(target);
  await loc.first().waitFor({ state: "visible", timeout: 15000 });
  await loc.first().evaluate((el: HTMLElement) => el.scrollIntoView({ block: "center" }));
};
const PANEL = ".manage-account__confirm-panel";
/** A window tall enough to hold the whole dialog. */
const tall = async (pg: Page) => {
  await pg.setViewportSize({ width: pg.viewportSize().width, height: 2900 });
  await pg.waitForTimeout(300);
};
const update = click("Update Profile");
const openPassword = click("Change Password");
const pw = (next: string, confirm: string) => seq(openPassword, fill("Current password", "old pass 123"), fill("New password", next), fill("Confirm new password", confirm), click("Save new password"));
const openDanger = (kind: "Deactivate" | "Delete") => click(kind);
const danger = (kind: "Deactivate" | "Delete", label: string, value: string, confirm: string) => seq(openDanger(kind), fill(label, value), click(confirm));
const PATCH_ME = (reply: Resp) => patch(`/users/${ME_ID}`, reply);
const bring = (selector: string) => async (pg: Page) => {
  await pg.locator(selector).first().scrollIntoViewIfNeeded();
};
void bring;

const editStates: StateDef[] = [
  E("edit-profile-form", [], { act: tall }),
  E("edit-profile-saving", [PATCH_ME(hold)], { act: seq(fill("Phone", "+44 7000 000000"), update, show("Updating…")) }),
  E("edit-profile-save-error", [PATCH_ME(boom)], { act: seq(fill("Phone", "+44 7000 000000"), update, show(/Couldn.t save those changes/)) }),
  E("edit-profile-name-required", [], { act: seq(fill("First name", ""), fill("Last name", ""), update, show("Enter your full name.")) }),
  E("edit-profile-username-invalid", [], { act: seq(fillSel("#edit-profile-username", "a!"), update, show(/Username must be 3-30 characters/)) }),
  E("edit-profile-bio-flagged", [PATCH_ME(coded(422, "sensitive_content_rephrase_required", "Please rephrase", { flaggedFields: [{ field: "bio", categories: ["other"] }] }))], { act: seq(fillSel("#edit-profile-bio", "A short line about me."), update, show("Please rephrase")) }),
  E("edit-profile-password-form", [], { act: seq(openPassword, show(PANEL)) }),
  E("edit-profile-password-mismatch", [], { act: seq(pw("new pass 1234", "new pass 9999"), see(/don.t match/), show(PANEL)) }),
  E("edit-profile-password-saving", [post("/auth/change-password", hold)], { act: seq(pw("new pass 1234", "new pass 1234"), see("Saving…"), show(PANEL)) }),
  E("edit-profile-password-success", [post("/auth/change-password", ok({ accessToken: jwt(ME_ID) }))], { act: seq(pw("new pass 1234", "new pass 1234"), see("Your password has been changed."), show(PANEL)) }),
  E("edit-profile-deactivate-form", [], { act: seq(openDanger("Deactivate"), show(PANEL)) }),
  E("edit-profile-deactivate-error", [post("/auth/deactivate-account", fail(401, "Wrong password"))], { act: seq(danger("Deactivate", "Password to confirm deactivation", "wrong password", "Confirm deactivation"), see(/password is incorrect|Couldn.t deactivate/), show(PANEL)) }),
  E("edit-profile-deactivate-done", [post("/auth/deactivate-account", ok({}))], { act: seq(danger("Deactivate", "Password to confirm deactivation", "right password", "Confirm deactivation"), see(/has been deactivated/), show(PANEL)) }),
  E("edit-profile-delete-form", [], { act: seq(openDanger("Delete"), show(PANEL)) }),
  E("edit-profile-delete-error", [post("/auth/delete-account", boom)], { act: seq(danger("Delete", "Password to confirm deletion", "wrong password", "Confirm account deletion request"), see(/Couldn.t process that request/), show(PANEL)) }),
  E("edit-profile-delete-done", [post("/auth/delete-account", ok({}))], { act: seq(danger("Delete", "Password to confirm deletion", "right password", "Confirm account deletion request"), see(/request has been received/), show(PANEL)) }),
];

const pickImage = (kind: "avatar" | "cover") => async (pg: Page) => {
  await pg.getByTestId(`profile-image-${kind}-input`).setInputFiles({ name: `${kind}.png`, mimeType: "image/png", buffer: tiny });
};
const withImage = (kind: "avatar" | "cover", status: string, over: Record<string, unknown> = {}) => meIs({ [kind]: { url: PNG(kind), status, ...over } });
const inImage = (kind: "avatar" | "cover", name: string) => async (pg: Page) => {
  await pg.locator(`.profile-image--${kind}`).getByRole("button", { name, exact: true }).click();
};
const imageStates: StateDef[] = [
  E("edit-profile-picture-uploading", [post(`/users/${ME_ID}/avatar`, hold)], { act: pickImage("avatar"), after: "Cancel" }),
  E("edit-profile-picture-checking", [withImage("avatar", "pending")], { after: "Replace picture" }),
  E("edit-profile-picture-approved", [withImage("avatar", "approved")], { after: "Remove picture" }),
  E("edit-profile-picture-rejected", [withImage("avatar", "rejected", { rejectionReason: "It does not meet our community rules." })], { after: "This picture wasn’t approved." }),
  E("edit-profile-picture-remove-confirm", [withImage("avatar", "approved")], { act: inImage("avatar", "Remove picture"), after: "Remove this picture?" }),
  E("edit-profile-picture-removing", [withImage("avatar", "approved"), del(`/users/${ME_ID}/avatar`, hold)], { act: seq(inImage("avatar", "Remove picture"), inImage("avatar", "Remove picture")), after: "Removing…" }),
  E("edit-profile-picture-upload-error", [post(`/users/${ME_ID}/avatar`, boom)], { act: pickImage("avatar"), after: /couldn.t upload that picture/i }),
  E("edit-profile-picture-uploads-off", [post(`/users/${ME_ID}/avatar`, coded(503, "uploads_unavailable", "Uploads are off."))], { act: pickImage("avatar"), after: /Uploads aren.t available right now/ }),
  E("edit-profile-cover-checking", [withImage("cover", "pending")], { after: "Replace cover photo" }),
  E("edit-profile-cover-approved", [withImage("cover", "approved")], { after: "Remove cover photo" }),
  E("edit-profile-cover-rejected", [withImage("cover", "rejected", { rejectionReason: "It does not meet our community rules." })], { after: "This cover photo wasn’t approved." }),
  E("edit-profile-cover-remove-confirm", [withImage("cover", "approved")], { act: inImage("cover", "Remove cover photo"), after: "Remove this cover photo?" }),
];
const bigCover = async (pg: Page) => {
  const png: string = await pg.evaluate(() => {
    /* eslint-disable no-undef */
    const c = document.createElement("canvas");
    c.width = 1600;
    c.height = 600;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#d9eac4";
    ctx.fillRect(0, 0, 1600, 600);
    ctx.fillStyle = "#7BB929";
    for (let x = 0; x < 1600; x += 160) ctx.fillRect(x, 0, 80, 600);
    return c.toDataURL("image/png").split(",")[1];
  });
  await pg.getByTestId("profile-image-cover-input").setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
};
const cropStates: StateDef[] = [
  E("cover-crop-load-failed", [], { act: async (pg) => { await pg.getByTestId("profile-image-cover-input").setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: Buffer.from("not an image") }); }, after: /couldn.t open that image/i, viewportOnly: true }),
  E("cover-crop-saving", [], {
    init: async (pg: Page) => {
      await pg.addInitScript("HTMLCanvasElement.prototype.toBlob = function () {};");
    },
    act: seq(bigCover, see("Crop your cover photo"), pause(500), click("Save cover photo")),
    after: "Saving…",
  }),
  E("edit-profile-cover-uploading", [post(`/users/${ME_ID}/cover`, hold)], { act: seq(bigCover, see("Crop your cover photo"), pause(500), click("Save cover photo")), after: "cover.png" }),
  E("cover-crop-error", [], {
    init: async (pg: Page) => {
      await pg.addInitScript("HTMLCanvasElement.prototype.__toBlob = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (cb) { cb(null); };");
    },
    act: seq(bigCover, see("Crop your cover photo"), pause(500), click("Save cover photo")),
    after: /couldn.t crop that image/i,
    viewportOnly: true,
  }),
];

const clubItem = (n: number, name: string) => ({ id: `club-${n}`, name, league: `Sunday League Division ${n}`, country: "England", logoUrl: null, memberCount: 100 + n });
const CLUBS = [clubItem(1, "Riverside FC"), clubItem(2, "Northgate Rovers"), clubItem(3, "Harbour Town")];
const NO_CLUB = meIs({ preferredClub: null, preferredClubRef: null });
const chooseClub = click("Choose a club");
const clubs = (reply: Resp) => get("/clubs", reply);
const clubStates: StateDef[] = [
  E("edit-profile-club-chosen", [meIs({ preferredClub: "Lagos Lions", preferredClubRef: { id: "club-1", name: "Lagos Lions", logoUrl: null }, preferredClubPage: { id: "club-1", name: "Lagos Lions", logoUrl: null } })], { act: show(".preferred-club__current") }),
  E("edit-profile-club-none", [NO_CLUB], { act: show(".preferred-club__current") }),
  E("edit-profile-club-picker", [NO_CLUB, clubs(ok(page(CLUBS, "c1")))], { act: seq(chooseClub, show("Northgate Rovers")) }),
  E("edit-profile-club-picker-loading", [NO_CLUB, clubs(hold)], { act: seq(chooseClub, show(".preferred-club__current")) }),
  E("edit-profile-club-picker-error", [NO_CLUB, clubs(boom)], { act: seq(chooseClub, show(/Couldn.t load clubs/)) }),
  E("edit-profile-club-picker-empty", [NO_CLUB, clubs(ok(page([])))], { act: seq(chooseClub, show("No clubs available yet.")) }),
  E("edit-profile-club-picker-no-match", [NO_CLUB, get("/clubs", (r: Req) => ok(page(r.url.searchParams.get("q") ? [] : CLUBS)))], { act: seq(chooseClub, see("Northgate Rovers"), fill("Search clubs by name", "zzz"), show("No clubs match that search.")) }),
];

// ---------------------------------------------------------------------------------------------------------
// Another person's profile
const ADE = { id: ADE_ID, publicName: "ade_b", guardianContact: null, bio: "Winger. Weekend warrior.", country: "NG", avatarUrl: null, coverUrl: null, isFollowing: false, followRequested: false, viewerHasBlocked: false, viewerHasMuted: false, isPrivate: false, viewerFollows: false };
const ade = (over: Record<string, unknown> = {}) => get(`/users/${ADE_ID}/public-profile`, ok({ ...ADE, ...over }));
const adePosts = get(`/users/${ADE_ID}/posts`, ok(page([mkPost(101, { authorId: ADE_ID, author: ADE_AUTHOR, contentText: "Winger drills, week four." })])));
const adeBase = [ade(), adePosts, get(`/contest/users/${ADE_ID}/pinned-entry`, ok({ entry: null })), NO_CONTEST];
const U = (state: string, mocks: Mock[], rest: Partial<StateDef> = {}): StateDef => ({ state, route: `/users/${ADE_ID}`, ready: "ade_b", mocks: [...mocks, ...adeBase], ...rest });
const more = click(/More|options|⋯|…/i);
const blockFlow = seq(more, menuItem(/^Block ade_b/));
const otherStates: StateDef[] = [
  { state: "profile-other-signed-out", route: `/users/${ADE_ID}`, ready: "Log in to view this profile.", mocks: [SIGNED_OUT] },
  U("profile-other-loading", [get(`/users/${ADE_ID}/public-profile`, hold)], { ready: "Loading this profile…" }),
  U("profile-other-error", [get(`/users/${ADE_ID}/public-profile`, boom)], { ready: /Couldn.t load this profile/ }),
  U("profile-other-following", [ade({ isFollowing: true, viewerFollows: true })]),
  U("profile-other-requested", [ade({ followRequested: true })], { after: /needs to approve your request first/ }),
  U("profile-other-follow-busy", [post(`/users/${ADE_ID}/follow`, hold)], { act: click("Follow") }),
  U("profile-other-follow-error", [post(`/users/${ADE_ID}/follow`, boom)], { act: click("Follow"), after: /Couldn.t follow/ }),
  U("profile-other-message-busy", [post("/conversations", hold)], { act: click(/Message/) }),
  U("profile-other-muted-menu", [ade({ viewerHasMuted: true })], { act: more, after: "Unmute ade_b" }),
  U("profile-other-link-copied", [], {
    init: async (pg: Page) => {
      await pg.addInitScript("Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.resolve() } });");
    },
    act: seq(more, menuItem(/Copy Profile Link/)),
    after: "Profile link copied.",
  }),
  U("profile-other-mute-error", [post(`/users/${ADE_ID}/mute`, boom)], { act: seq(more, menuItem(/^Mute ade_b/)), after: /Couldn.t mute that person|Server error/ }),
  U("profile-other-guardian-contact", [ade({ guardianContact: { label: "Guardian contact", email: "parent@example.com" } })], { after: "parent@example.com" }),
  U("profile-other-with-pictures", [ade({ avatarUrl: PNG("avatar"), coverUrl: PNG("cover") })]),
  U("profile-other-private-requested", [ade({ isPrivate: true, bio: null, country: null, followRequested: true })], { after: "This profile is private" }),
  (() => {
    let followed = false;
    const view = () => (followed ? boom : ok({ ...ADE, isPrivate: true, bio: null, country: null }));
    const follow = () => {
      followed = true;
      return ok({ following: true, requested: false });
    };
    return U("profile-other-refresh-failed", [get(`/users/${ADE_ID}/public-profile`, view), post(`/users/${ADE_ID}/follow`, follow)], {
      init: async () => {
        followed = false;
      },
      act: click("Follow"),
      after: /couldn.t refresh the profile/,
    });
  })(),
  U("profile-other-private-menu", [ade({ isPrivate: true, bio: null, country: null })], { act: more, after: "Report user" }),
  U("profile-other-block-dialog-busy", [post(`/users/${ADE_ID}/block`, hold)], { act: seq(blockFlow, click("Block")), after: "Blocking…", viewportOnly: true }),
  U("profile-other-block-dialog-error", [post(`/users/${ADE_ID}/block`, boom)], { act: seq(blockFlow, click("Block")), after: /Couldn.t block that user|Server error/, viewportOnly: true }),
  U("profile-other-unblocking", [ade({ viewerHasBlocked: true }), del(`/users/${ADE_ID}/block`, hold)], { act: click("Unblock ade_b") }),
  U("profile-other-unblock-error", [ade({ viewerHasBlocked: true }), del(`/users/${ADE_ID}/block`, boom)], { act: click("Unblock ade_b"), after: /Couldn.t unblock that user|Server error/ }),
  U("profile-other-report-dialog", [], { act: seq(more, menuItem(/Report user/)), after: "Report this user", viewportOnly: true }),
];

// ---------------------------------------------------------------------------------------------------------
// Notification Centre, follow requests
const notif = (n: number, type: string, data: unknown, read = false) => ({ id: `n-${n}`, type, read, createdAt: "2026-12-08T17:29:00.000Z", payloadRefId: null, data });
const notifs = (items: unknown[], unread: number, next: string | null = null): Mock => get("/notifications", ok({ items, nextCursor: next, unreadCount: unread }));
const Q = (state: string, mocks: Mock[], ready: string | RegExp, rest: Partial<StateDef> = {}): StateDef => ({ state, route: "/notifications", ready, mocks, ...rest });
const team = { id: "t1", name: "Lagos Lions" };
const fixture = (over: Record<string, unknown> = {}) => ({ fixture: { id: "f1", teamAName: "Riverside FC", teamBName: "Harbour Town", scheduledAt: POST_AT, status: "scheduled", result: null, waitingTeamId: null, ...over } });
const asked = { actor: { id: ADE_ID, publicName: "ade_b" }, request: { id: "fr1", status: "pending" } };
const REQUEST = [notif(1, "follow_request", asked), notif(2, "follow_request_approved", { actor: { id: KEMI_ID, publicName: "kemi_gk" } }, true)];
const FOLLOW = [notif(1, "follow", { actor: { id: ADE_ID, publicName: "ade_b" } })];
const noteStates: StateDef[] = [
  Q("notifications-signed-out", [SIGNED_OUT], "Log in to see your notifications."),
  Q("notifications-follow-request-rows", [notifs(REQUEST, 1)], "Approve"),
  Q("notifications-follow-request-busy", [notifs(REQUEST, 1), post("/users/me/follow-requests/fr1/approve", hold)], "Approve", { act: click(/^Approve/) }),
  Q("notifications-follow-request-answered", [notifs(REQUEST, 1), post("/users/me/follow-requests/fr1/approve", ok({ id: "fr1", status: "approved" }))], "Approve", { act: click(/^Approve/), after: /now follows you/ }),
  Q("notifications-follow-request-error", [notifs(REQUEST, 1), post("/users/me/follow-requests/fr1/approve", boom)], "Approve", { act: click(/^Approve/), after: /Couldn.t approve/ }),
  Q("notifications-fixture-rows", [notifs([
    notif(1, "fixture_scheduled", fixture()),
    notif(2, "fixture_accepted", fixture()),
    notif(3, "fixture_cancelled", fixture(), true),
    notif(4, "fixture_declined", { fixtureDeclined: { decliningTeam: { id: "t2", name: "Harbour Town" }, creatingTeam: team } }, true),
    notif(5, "fixture_withdrawn", { fixtureWithdrawn: { creatingTeam: { id: "t2", name: "Harbour Town" }, opposingTeam: team } }, true),
    notif(6, "result_logged", fixture({ result: { scoreA: 2, scoreB: 1 }, status: "completed" }), true),
    notif(7, "match_kickoff", { match: { externalRef: "x1", competition: "Cup", homeTeamName: "Riverside FC", awayTeamName: "Harbour Town", kickoffTime: POST_AT, status: "scheduled" } }, true),
  ], 2)], /scheduled a fixture/),
  Q("notifications-roster-and-age-proof-rows", [notifs([
    notif(1, "roster_request_received", { team }),
    notif(2, "roster_request_approved", { team }),
    notif(3, "roster_request_declined", { team }, true),
    notif(4, "roster_removed", { team }, true),
    notif(5, "tournament_age_proof_approved", { tournamentPlayer: { tournamentName: "Winter Cup", teamName: "Lagos Lions", publicName: "sam_okafor" } }, true),
    notif(6, "tournament_age_proof_rejected", { tournamentPlayer: { tournamentName: "Winter Cup", teamName: "Lagos Lions", publicName: "sam_okafor", reason: { code: "unclear", sentence: "The document was too blurred to read." } } }, true),
  ], 2)], /has a new request to join/),
  Q("notifications-unavailable-and-unknown-rows", [notifs([notif(1, "follow", null), notif(2, "something_new", null, true)], 1)], "This notification is no longer available."),
  Q("notifications-unread-tab", [notifs([...FOLLOW, notif(2, "like", { postId: "post-1" }, true)], 1)], "ade_b", { act: async (pg) => { await pg.getByRole("button", { name: /^Unread/ }).or(pg.getByRole("tab", { name: /^Unread/ })).first().click(); } }),
  Q("notifications-mark-all-busy", [notifs(FOLLOW, 1), m("PATCH", /^\/notifications/, hold), post(/^\/notifications/, hold)], "ade_b", { act: click("Mark all as read") }),
  Q("notifications-all-read", [notifs(FOLLOW, 1), m("PATCH", /^\/notifications/, ok({ count: 1 })), post(/^\/notifications/, ok({ count: 1 }))], "ade_b", { act: seq(click("Mark all as read"), pause(500)) }),
  Q("notifications-load-more-loading", [get("/notifications", (r: Req) => (r.url.searchParams.get("cursor") ? hold : ok({ items: FOLLOW, nextCursor: "c1", unreadCount: 1 })))], "Load more", { act: click("Load more") }),
  Q("notifications-load-more-error", [get("/notifications", (r: Req) => (r.url.searchParams.get("cursor") ? boom : ok({ items: FOLLOW, nextCursor: "c1", unreadCount: 1 })))], "Load more", { act: click("Load more"), after: /Couldn.t load/ }),
];

const reqItem = (n: number, name: string) => ({ id: `fr${n}`, createdAt: POST_AT, requester: { id: `u-${n}`, publicName: name, picture: null } });
const REQS = [reqItem(1, "ade_b"), reqItem(2, "kemi_gk")];
const reqs = (reply: Resp | ((r: Req) => Resp)) => get("/users/me/follow-requests", reply);
const G = (state: string, mocks: Mock[], ready: string | RegExp, rest: Partial<StateDef> = {}): StateDef => ({ state, route: "/follow-requests", ready, mocks, ...rest });
const followRequestStates: StateDef[] = [
  G("follow-requests-signed-out", [SIGNED_OUT], /Couldn.t load your follow requests|Log in/),
  G("follow-requests-loading", [reqs(hold)], "Loading…"),
  G("follow-requests-error", [reqs(boom)], /Couldn.t load your follow requests/),
  G("follow-requests-empty", [reqs(ok(page([])))], "You have no follow requests waiting."),
  G("follow-requests-list", [reqs(ok(page(REQS, "c1")))], "kemi_gk"),
  G("follow-requests-answer-busy", [reqs(ok(page(REQS))), post("/users/me/follow-requests/fr1/approve", hold)], "kemi_gk", { act: click(/^Approve/) }),
  G("follow-requests-answered", [reqs(ok(page(REQS))), post("/users/me/follow-requests/fr1/approve", ok({ id: "fr1", status: "approved" })), post("/users/me/follow-requests/fr2/decline", ok({ id: "fr2", status: "declined" }))], "kemi_gk", { act: seq(click(/^Approve/), see(/now follows you/), click(/^Decline/)), after: "Request declined." }),
  G("follow-requests-answer-error", [reqs(ok(page(REQS))), post("/users/me/follow-requests/fr1/approve", fail(404, "Not found"))], "kemi_gk", { act: click(/^Approve/), after: /no longer there|Couldn.t save your answer|Not found/ }),
  G("follow-requests-load-more-loading", [reqs((r: Req) => (r.url.searchParams.get("cursor") ? hold : ok(page(REQS, "c1"))))], "Load more", { act: click("Load more") }),
  G("follow-requests-load-more-error", [reqs((r: Req) => (r.url.searchParams.get("cursor") ? boom : ok(page(REQS, "c1"))))], "Load more", { act: click("Load more"), after: /Couldn.t load/ }),
];

// ---------------------------------------------------------------------------------------------------------
// Feature on Home (player), guardian answer, welcome-back banner
const FEATURE = "/posts/post-1/feature-on-home";
const feat = (over: Record<string, unknown>) => get(FEATURE, ok({ available: true, enabled: false, guardian: "not_needed", ...over }));
const H = (state: string, mocks: Mock[], rest: Partial<StateDef> = {}): StateDef => ({ state, route: "/feature-on-home/post-1", ready: /Your clip could be featured/, mocks, ...rest });
const toggle = css('input[role="switch"]');
const featureStates: StateDef[] = [
  H("feature-on-home-off", [feat({})]),
  H("feature-on-home-signed-out", [SIGNED_OUT], { after: "Sign in to answer." }),
  H("feature-on-home-on", [feat({ enabled: true })]),
  H("feature-on-home-guardian-pending", [feat({ enabled: true, guardian: "pending" })], { after: /Waiting for your guardian/ }),
  H("feature-on-home-guardian-approved", [feat({ enabled: true, guardian: "approved" })], { after: /Your guardian approved this clip/ }),
  H("feature-on-home-guardian-declined", [feat({ guardian: "declined" })], { after: /did not allow this clip/ }),
  H("feature-on-home-unavailable", [feat({ available: false })], { after: "This is not available for this video." }),
  H("feature-on-home-load-error", [get(FEATURE, boom)], { after: /Couldn.t load this right now|Server error/ }),
  H("feature-on-home-saving", [feat({}), put(FEATURE, hold)], { act: toggle }),
  H("feature-on-home-save-error", [feat({}), put(FEATURE, boom)], { act: toggle, after: /Couldn.t save that|Server error/ }),
];

const G_PATH = "/public/talents/guardian-feature";
const gview = (over: Record<string, unknown> = {}) => get(G_PATH, ok({ name: "Sam", status: "pending", expired: false, withdrawnByAuthor: false, mediaUrl: CLIP_URL, ...over }));
const GF = (state: string, mocks: Mock[], ready: string | RegExp, rest: Partial<StateDef> = {}): StateDef => ({ state, route: "/guardian-consent/feature?token=made-up-token", ready, mocks: [SIGNED_OUT, ...mocks], init: serveClip, ...rest });
const guardianStates: StateDef[] = [
  GF("guardian-feature-pending", [gview()], "Allow this clip"),
  GF("guardian-feature-busy", [gview(), post(G_PATH, hold)], "Allow this clip", { act: click("Allow this clip") }),
  GF("guardian-feature-save-error", [gview(), post(G_PATH, boom)], "Allow this clip", { act: click("Allow this clip"), after: /Couldn.t save your answer|Server error/ }),
  GF("guardian-feature-approved", [gview({ status: "approved" })], "You allowed this clip."),
  GF("guardian-feature-declined", [gview({ status: "declined" })], "You did not allow this clip."),
  GF("guardian-feature-closed", [gview({ expired: true })], "This request can no longer be approved."),
  GF("guardian-feature-answered-allow", [gview(), post(G_PATH, ok({ status: "approved" }))], "Allow this clip", { act: click("Allow this clip"), after: /Thank you\. This clip can be featured/ }),
  GF("guardian-feature-answered-decline", [gview(), post(G_PATH, ok({ status: "declined" }))], "Do not allow", { act: click("Do not allow"), after: "This clip will not be featured" }),
  GF("guardian-feature-invalid-link", [get(G_PATH, fail(404, "This link is not valid."))], "This link is not valid."),
];

const bannerStates: StateDef[] = [
  {
    state: "community-welcome-back-banner",
    route: "/login?returnTo=%2Fcommunity",
    ready: "Log in",
    mocks: [SIGNED_OUT, post("/auth/login", ok({ accessToken: jwt(ME_ID), user: { ...ME, nextStep: "none" }, nextStep: "none", deletionCancelled: true })), ...base()],
    act: async (pg) => {
      await pg.locator("#login-email").fill("sam@example.com");
      await pg.locator("#login-password").fill("made-up password");
      await pg.locator(".sn-login__submit").click();
      await pg.waitForTimeout(800);
      if (!(await pg.getByText(/Welcome back\. Your account deletion/).count())) throw new Error(`no banner at ${pg.url()}`);
      if (!pg.url().endsWith("/community")) await pg.waitForTimeout(300);
    },
    after: /Your account deletion is cancelled/,
  },
];

// A click on a control that then disappears can leave the "Skip to main content" link on screen in the full-page shot.
const withoutSkipLink = (d: StateDef): StateDef =>
  d.keepFocus ? d : { ...d, init: async (pg: Page) => { await noSkipLink(pg); if (d.init) await d.init(pg); } };

afterAll(async () => { if (ENABLED) await closeBrowser(); });
(ENABLED ? describe : describe.skip)("FA-1 social", () => {
  it("takes the states", () => runAll(([
    ...feedStates, ...composerStates, ...mediaStates, ...cardMediaStates, ...finalStates, ...postPageStates,
    ...inboxStates, ...threadStates, ...newMessageStates, ...windowStates,
    ...profileStates, ...editStates, ...imageStates, ...cropStates, ...clubStates, ...otherStates,
    ...noteStates, ...followRequestStates, ...featureStates, ...guardianStates, ...bannerStates,
  ] as StateDef[]).map(withoutSkipLink)), 3600000);
});
