// @vitest-environment node
/* global Buffer, process */
import { afterAll, describe, it } from "vitest";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { openContest, roundSummary } from "./contest/contestFixtures";

// A19-A (Decision Log #896, register Section 434) and A20-A (Decision Log #903, register Section 444): screenshots of
// the web states that had no Dev picture. No product code. This file is a SCREENSHOT RUNNER, not a unit test: it is skipped unless SWEEP_STATES=1, because
// it needs a running Vite dev server (APP_URL, default http://localhost:5199) and a Chromium that Playwright can
// launch. It drives the real app in headless Chrome with every API call mocked through page.route (nothing
// reaches a real service), signs in by answering POST /auth/refresh, and writes
// docs/screens/web-states-sweep-3/<state>-after-1280.png and -390.png, plus INDEX.md.
//
// Run (from apps/web, dev server already up with `npx vite --port 5199`):
//   SWEEP_STATES=1 npx vitest run src/pages/pagesSweepStates.test.ts            # everything
//   SWEEP_STATES=1 npx vitest run src/pages/pagesSweepStates.test.ts -t "profile-own"   # one group
// Playwright is not a dependency of the repo (no new dependency was added): it is loaded lazily with require,
// so a machine without it can still run the rest of the suite, where this file is skipped.
//
// Fixtures live in this file only. The earlier sweeps (pagesSweepAccount / pagesSweepPublic) are CSS-text
// checks and are not touched.

const ENABLED = process.env.SWEEP_STATES === "1";
const APP_URL = process.env.APP_URL ?? "http://localhost:5199";
// The admin console (Admin group only): its own Vite dev server, e.g. cd apps/admin && vite --port 5198 --strictPort.
const ADMIN_URL = process.env.ADMIN_URL ?? "http://localhost:5198";
const API_ORIGIN = "http://localhost:3000";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, "../../../../docs/screens/web-states-sweep-3");
const INDEX_JSON = path.join(OUT, "index.json");

// ---------------------------------------------------------------------------------------------------------
// Loose Playwright types (the package is not installed as a dependency).
/* eslint-disable @typescript-eslint/no-explicit-any */
type Page = any;
type Route = any;

interface Resp {
  status?: number;
  json?: unknown;
  /** Never answer (a loading state): the request stays pending until the context closes. */
  hold?: boolean;
  /** Answer only when this promise resolves (a "saving" state held open, then released). */
  until?: Promise<void>;
  headers?: Record<string, string>;
  /** Answer with the 1x1 PNG (a media upload read). */
  png?: boolean;
  /** Refuse the connection (a network failure: the page's fetch rejects). */
  abort?: boolean;
}
interface Req {
  url: URL;
  method: string;
  body: any;
}
type Handler = (req: Req) => Resp | Promise<Resp>;
interface Mock {
  method: string;
  path: string | RegExp;
  reply: Resp | Handler;
}
const m = (method: string, p: string | RegExp, reply: Resp | Handler): Mock => ({ method, path: p, reply });
const get = (p: string | RegExp, reply: Resp | Handler) => m("GET", p, reply);
const post = (p: string | RegExp, reply: Resp | Handler) => m("POST", p, reply);
const patch = (p: string | RegExp, reply: Resp | Handler) => m("PATCH", p, reply);
const ok = (json: unknown): Resp => ({ status: 200, json });
const fail = (status = 500, message = "Server error"): Resp => ({ status, json: { message } });

// ---------------------------------------------------------------------------------------------------------
// Fixtures.
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (sub: string, role = "player") => `${b64({ alg: "none" })}.${b64({ sub, role, exp: 4102444800 })}.x`;

const ME_ID = "11111111-1111-4111-8111-111111111111";
const ADE_ID = "22222222-2222-4222-8222-222222222222";
const KEMI_ID = "33333333-3333-4333-8333-333333333333";

const ME = {
  id: ME_ID,
  email: "sam@example.com",
  phone: null,
  displayName: "Sam Okafor",
  username: "sam_okafor",
  publicName: "sam_okafor",
  guardianContact: null,
  dateOfBirth: "1998-04-02",
  isMinor: false,
  role: "player",
  verificationStatus: "verified",
  createdAt: "2026-01-14T10:00:00.000Z",
  clubAffiliationId: null,
  isTeamOrganiser: false,
  representedClub: { id: "club-1", name: "Lagos Lions" },
  bio: "Left back, Sunday league. Love a long throw.",
  preferredClub: "Lagos Lions",
  profileCountry: "NG",
  avatar: null,
  cover: null,
  profileComplete: true,
  guardianConsentStatus: "not_required",
  nextStep: "home",
};

const author = (id: string, name: string, isFollowing = false) => ({ id, publicName: name, isFollowing });
const POST_AT = "2026-12-01T09:00:00.000Z";
const mkPost = (n: number, over: Record<string, unknown> = {}) => ({
  id: `post-${n}`,
  authorId: ME_ID,
  author: author(ME_ID, "sam_okafor"),
  contentText: n === 1 ? "Training session 1 done. Back at it Saturday." : `Training session ${n} done. Back at it Saturday.`,
  mediaUrls: [],
  media: [],
  mediaSensitive: false,
  clubPageId: null,
  banterRoomId: null,
  likeCount: 3,
  commentCount: 1,
  viewCount: 12,
  commentPermission: "everyone",
  contest: null,
  createdAt: POST_AT,
  isLiked: false,
  isSaved: false,
  ...over,
});
const page = (items: unknown[], nextCursor: string | null = null) => ({ items, nextCursor });

// Every fixture image URL is answered with one striped brand-tint PNG (built lazily, see stripedPng below).
let photoCache: Buffer | null = null;
const photo = () => (photoCache ??= stripedPng(640, 360));

// ---------------------------------------------------------------------------------------------------------
// The default API: what every signed-in page needs from the app shell. Anything not matched by a state's own
// mocks or by these is recorded in `unmocked` and answered with an empty 404, so a missing mock is visible.
const DEFAULT_MOCKS: Mock[] = [
  post("/auth/refresh", () => ok({ accessToken: jwt(ME_ID) })),
  post("/auth/logout", { status: 204 }),
  get(`/users/${ME_ID}`, ok(ME)),
  get("/users/me/settings", ok({ dmPermission: "everyone", mediaSensitive: false, readReceipts: true, isProfilePublic: true })),
  get(/^\/media\/uploads\//, { png: true }),
  get("/users/me/username-review", ok({ state: "none", requestableUntil: null })),
  post(/^\/posts\/[^/]+\/view/, { status: 204 }),
  get("/articles", ok({ items: [], nextCursor: null })),
  get("/sports/fixtures", ok({ items: [], nextCursor: null })),
  get("/posts/feed", ok({ items: [], nextCursor: null })),
  get(/^\/trending/, ok({ items: [{ tag: "sundayleague", postCount: 42, score: 9 }, { tag: "longthrow", postCount: 31, score: 7 }, { tag: "trials", postCount: 18, score: 5 }] })),
  get(/^\/users\/suggested/, ok({ items: [{ id: ADE_ID, publicName: "ade_b" }, { id: KEMI_ID, publicName: "kemi_gk" }] })),
  get(/^\/notifications\/unread-count$/, ok({ count: 0, unreadCount: 0 })),
  get(/^\/notifications/, ok(page([]))),
  get(/^\/messages\/unread/, ok({ count: 0, unreadCount: 0 })),
  get(/^\/conversations/, ok(page([]))),
];

// Admin console defaults (Admin group only). The admin session is restored by POST /admin/auth/refresh.
const ADM_ME = "aaaaaaaa-0000-4000-8000-000000000001";
const ADM_TOLA = "aaaaaaaa-0000-4000-8000-000000000002";
const ADM_LAST = "aaaaaaaa-0000-4000-8000-000000000003";
const admJwt = (sub: string, role: string) => `${b64({ alg: "none" })}.${b64({ sub, role, aud: "admin-console", exp: 4102444800 })}.x`;
const ADMIN_ME = { id: ADM_ME, email: "founder@example.test", fullName: "Dayo Founder", phone: null, role: "superadmin", accountStatus: "active", childSafetyVetted: true };
const staffRow = (id: string, fullName: string, role: string, blocked: "self" | "last_superadmin" | null = null) => ({
  id, email: `${fullName.split(" ")[0].toLowerCase()}@example.test`, fullName, role, accountStatus: "active", createdAt: "2026-06-01T09:00:00.000Z",
  childSafetyVetted: false, vettedAt: null, vettedByAdminId: null, twoFactorEnabled: true,
  actionsAllowed: { changeRole: true, assignableRoles: ["editor", "moderator"], deactivate: true, resetTwoFactor: true, sendPasswordReset: true },
  removeBlockedReason: blocked,
});
const STAFF = [staffRow(ADM_ME, "Dayo Founder", "superadmin", "self"), staffRow(ADM_TOLA, "Tola Bello", "editor"), staffRow(ADM_LAST, "Ngozi Eze", "superadmin", "last_superadmin")];
const ADMIN_DEFAULT_MOCKS: Mock[] = [
  post("/admin/auth/refresh", () => ok({ accessToken: admJwt(ADM_ME, "superadmin") })),
  post("/admin/auth/logout", { status: 204 }),
  get("/admin/profile", ok(ADMIN_ME)),
  get("/admin/staff", ok({ items: STAFF, nextCursor: null })),
  get("/admin/categories", ok({ items: [{ id: "c1", name: "News", slug: "news", status: "active", createdAt: "2026-01-01T00:00:00Z", articleCount: 0 }], nextCursor: null })),
  get(/^\/media\/uploads\//, { png: true }),
];

const unmocked = new Set<string>();

function cors(origin: string): Record<string, string> {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
  };
}

async function installApi(page: Page, own: Mock[], released: { release: () => void }, admin = false) {
  const all = [...own, ...(admin ? ADMIN_DEFAULT_MOCKS : DEFAULT_MOCKS)];
  const appUrl = admin ? ADMIN_URL : APP_URL;
  await page.route(`${API_ORIGIN}/**`, async (route: Route) => {
    const req = route.request();
    const origin = (await req.headerValue("origin")) ?? appUrl;
    const headers = cors(origin);
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const url = new URL(req.url());
    let body: any = null;
    try {
      body = req.postDataJSON();
    } catch {
      body = null;
    }
    const hit = all.find(
      (mk) =>
        mk.method === req.method() &&
        (typeof mk.path === "string" ? mk.path === url.pathname : mk.path.test(url.pathname + url.search)),
    );
    if (!hit) {
      unmocked.add(`${req.method()} ${url.pathname}`);
      return route.fulfill({ status: 404, headers, contentType: "application/json", body: JSON.stringify({ message: "not mocked" }) });
    }
    const r = typeof hit.reply === "function" ? await hit.reply({ url, method: req.method(), body }) : hit.reply;
    if (r.hold) return; // stays pending
    if (r.abort) return route.abort("failed");
    if (r.until) await r.until;
    const status = r.status ?? 200;
    if (r.png) return route.fulfill({ status: 200, headers: { ...headers, ...r.headers }, contentType: "image/png", body: photo() });
    if (status === 204 || r.json === undefined) return route.fulfill({ status, headers: { ...headers, ...r.headers } });
    return route.fulfill({
      status,
      headers: { ...headers, ...r.headers },
      contentType: "application/json",
      body: JSON.stringify(r.json),
    });
  });
  await page.route(/\.(png|jpe?g|webp)(\?.*)?$/i, (route: Route) => {
    const u = route.request().url();
    if (u.startsWith(appUrl) && !u.includes("/assets/")) return route.continue();
    return route.fulfill({ status: 200, contentType: "image/png", body: photo() });
  });
  void released;
}

// ---------------------------------------------------------------------------------------------------------
// State runner.
interface IndexRow {
  state: string;
  files: string[];
  route: string;
  fixture: string;
  notes: string;
  status: "captured" | "not-captured";
}

interface StateDef {
  state: string;
  route: string;
  /** How it was reached, if more than the route (click, hold, hover). */
  how?: string;
  fixture: string;
  notes?: string;
  mocks?: Mock[];
  /** Text (or a regexp) that must be visible before the shot. */
  ready: string | RegExp;
  /** Runs after the page is ready (open a menu, click, hover, focus). Receives a releaser for held requests. */
  act?: (page: Page, ctx: { release: () => void }) => Promise<void>;
  /** Extra text to wait for after `act`. */
  after?: string | RegExp;
  widths?: number[];
  /** Leave the device's reduced-motion setting off (the Accessibility page shows 'locked' when the device asks). */
  deviceMotionOff?: boolean;
  /** Keep the keyboard focus the act left (focus-ring states). Otherwise the focus is dropped before the shot. */
  keepFocus?: boolean;
  /** Take the shot of the viewport (an overlay) instead of the full page. */
  viewportOnly?: boolean;
  /** Extra setup on the context before navigation (e.g. localStorage). */
  init?: (page: Page) => Promise<void>;
  /** Which app the route belongs to. Default: the web app. */
  app?: "web" | "admin";
}

let browserP: Promise<any> | null = null;
function browser() {
  if (!browserP) {
    const require = createRequire(import.meta.url);
    const { chromium } = require("playwright");
    browserP = chromium.launch();
  }
  return browserP;
}

const rows = new Map<string, IndexRow>();
const slug = (s: string) => s.replace(/[^a-z0-9-]+/gi, "-").toLowerCase();

async function waitFor(page: Page, what: string | RegExp, timeout = 15000) {
  await page.getByText(what).first().waitFor({ state: "visible", timeout });
}

async function settle(page: Page) {
  await page.evaluate(() => (document as any).fonts?.ready);
  await page.waitForTimeout(350);
}

async function capture(def: StateDef) {
  mkdirSync(OUT, { recursive: true });
  const b = await browser();
  const files: string[] = [];
  const widths = def.widths ?? [1280, 390];
  for (const width of widths) {
    const ctx = await b.newContext({
      viewport: { width, height: width >= 1000 ? 900 : 844 },
      deviceScaleFactor: 1,
      reducedMotion: def.deviceMotionOff ? "no-preference" : "reduce",
    });
    const pg: Page = await ctx.newPage();
    let release: () => void = () => {};
    const gate = new Promise<void>((res) => {
      release = res;
    });
    const mocks = def.mocks ?? [];
    await installApi(pg, mocks.map((mk) => resolveGate(mk, gate)), { release }, def.app === "admin");
    if (def.init) await def.init(pg);
    try {
      await pg.goto(`${def.app === "admin" ? ADMIN_URL : APP_URL}${def.route}`, { waitUntil: "domcontentloaded" });
      await waitFor(pg, def.ready);
      if (def.act) await def.act(pg, { release });
      if (def.after) await waitFor(pg, def.after);
      await settle(pg);
      if (!def.keepFocus) {
        const active = await pg.evaluate(() => { const a = document.activeElement as HTMLElement | null; const d = a ? `${a.tagName}.${a.className}` : "none"; a?.blur?.(); return d; });
        if (process.env.SWEEP_DEBUG) console.log(`focus ${def.state} ${width}: ${active}`);
      }
      const file = `${slug(def.state)}-after-${width}.png`;
      await pg.screenshot({ path: path.join(OUT, file), fullPage: !def.viewportOnly });
      files.push(file);
    } finally {
      await ctx.close();
    }
  }
  rows.set(def.state, {
    state: def.state,
    files,
    route: def.how ? `${def.route} — ${def.how}` : def.route,
    fixture: def.fixture,
    notes: def.notes ?? "",
    status: "captured",
  });
}

/** A mock whose reply carries `gated: true` waits for the state's release() before answering. */
function resolveGate(mk: Mock, gate: Promise<void>): Mock {
  const r = mk.reply;
  if (typeof r === "function") {
    return {
      ...mk,
      reply: async (req) => {
        const out = await r(req);
        return (out as any).gated ? { ...out, until: gate } : out;
      },
    };
  }
  return (r as any).gated ? { ...mk, reply: { ...r, until: gate } } : mk;
}

function notCaptured(state: string, route: string, reason: string) {
  rows.set(state, { state, files: [], route, fixture: "—", notes: reason, status: "not-captured" });
}

function writeIndex() {
  mkdirSync(OUT, { recursive: true });
  let all: Record<string, IndexRow> = {};
  if (existsSync(INDEX_JSON)) all = JSON.parse(readFileSync(INDEX_JSON, "utf8"));
  for (const [k, v] of rows) all[k] = v;
  writeFileSync(INDEX_JSON, JSON.stringify(all, null, 2) + "\n");
  const list = Object.values(all).sort((a, b) => a.state.localeCompare(b.state));
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
  const lines = [
    "# Web states sweep 3: index",
    "",
    "Generated by `apps/web/src/pages/pagesSweepStates.test.ts` (A19-A, Decision Log #896; A20-A, Decision Log #903; A21-A, Decision Log #910; A22-A, Decision Log #912). One state, one file per width. States that could not be reached are listed with the reason and have no file.",
    "",
    "| State | File(s) | Route or how it was reached | Fixture | Notes |",
    "| --- | --- | --- | --- | --- |",
    ...list.map(
      (r) =>
        `| ${esc(r.state)} | ${r.files.length ? r.files.map((f) => `\`${f}\``).join(", ") : "none"} | ${esc(r.route)} | ${esc(r.fixture)} | ${esc(
          r.status === "not-captured" ? `NOT CAPTURED: ${r.notes}` : r.notes,
        )} |`,
    ),
    "",
  ];
  writeFileSync(path.join(OUT, "INDEX.md"), lines.join("\n"));
  if (unmocked.size) console.log("UNMOCKED API CALLS:\n" + [...unmocked].sort().join("\n"));
}

async function runAll(defs: StateDef[]) {
  const failed: string[] = [];
  // SWEEP_ONLY=state-a,state-b re-takes just those states (handy after fixing one fixture).
  const only = process.env.SWEEP_ONLY?.split(",").filter(Boolean);
  for (const d of only ? defs.filter((x) => only.includes(x.state)) : defs) {
    try {
      await capture(d);
    } catch (e) {
      failed.push(`${d.state}: ${(e as Error).message.split("\n")[0]}`);
    }
  }
  if (failed.length) throw new Error(`States not captured:\n${failed.join("\n")}`);
}

afterAll(async () => {
  if (!ENABLED) return;
  writeIndex();
  if (browserP) await (await browserP).close();
});

const suite = ENABLED ? describe : describe.skip;

// ---------------------------------------------------------------------------------------------------------
// Group 1: profile, own.
const ownPosts = (items: unknown[], next: string | null = null) => get(`/users/${ME_ID}/posts`, ok(page(items, next)));
const NO_PIN = get(`/contest/users/${ME_ID}/pinned-entry`, ok({ entry: null }));
const THREE = [mkPost(1), mkPost(2), mkPost(3)];

const MEDIA_POSTS = [
  mkPost(11, {
    contentText: "Goal from the weekend.",
    mediaUrls: ["http://localhost:3000/media/a.png"],
    media: [{ id: "m1", kind: "image" }],
  }),
  mkPost(12, {
    contentText: "Warm-up routine.",
    mediaUrls: ["http://localhost:3000/media/b.png"],
    media: [{ id: "m2", kind: "image" }],
  }),
];

const tabClick = (name: string) => async (pg: Page) => {
  await pg.getByRole("button", { name, exact: true }).click();
};
/** Keyboard focus (so :focus-visible matches): focus the element, tab away, tab back. */
async function keyboardFocus(pg: Page, selector: string) {
  const el = pg.locator(selector).first();
  await el.focus();
  await pg.keyboard.press("Shift+Tab");
  await pg.keyboard.press("Tab");
}
const SETTINGS = (isProfilePublic: boolean) =>
  get("/users/me/settings", ok({ dmPermission: "everyone", mediaSensitive: false, readReceipts: true, isProfilePublic }));
const moreFails = (list: string, first: unknown[], next = "c1"): Mock =>
  get(list, (r) => (r.url.searchParams.get("cursor") ? fail(500) : ok(page(first, next))));
const savedEntries = (posts: unknown[], next: string | null = null) =>
  page(posts.map((p: any) => ({ postId: p.id, savedAt: POST_AT, post: { ...p, isSaved: true } })), next);
const FINAL_PIN = (userId: string, postId: string) =>
  get(`/contest/users/${userId}/pinned-entry`, ok({ entry: { entryId: "e1", kind: "final", weekNumber: 5, pinnedUntil: "2026-12-31T23:59:00.000Z", postId } }));
const finalPost = (authorId: string, name: string) =>
  mkPost(90, {
    id: "post-final",
    authorId,
    author: author(authorId, name),
    contentText: "My final entry: first touch, turn, strike.",
    contest: { entryId: "e1", kind: "final", weekNumber: 5, pinned: true, label: "Contest post" },
  });

const ownMedia = (items: unknown[], next: string | null = null) => get(`/users/${ME_ID}/media`, ok(page(items, next)));

const profileOwn: StateDef[] = [
  {
    state: "profile-own-posts-populated",
    route: "/profile",
    fixture: "ME + 3 posts + next cursor",
    ready: "Training session 1 done",
    mocks: [NO_PIN, ownPosts(THREE, "c1")],
  },
  {
    state: "profile-own-posts-empty",
    route: "/profile",
    fixture: "ME + empty posts page",
    ready: "No posts yet.",
    mocks: [NO_PIN, ownPosts([])],
  },
  {
    state: "profile-own-posts-error",
    route: "/profile",
    fixture: "ME + GET posts 500",
    ready: /Couldn.t load posts/,
    mocks: [NO_PIN, get(`/users/${ME_ID}/posts`, fail())],
  },
  {
    state: "profile-own-posts-loading",
    route: "/profile",
    how: "the posts request is held open",
    fixture: "ME + GET posts never answers",
    ready: /Loading posts/,
    mocks: [NO_PIN, get(`/users/${ME_ID}/posts`, { hold: true })],
  },
  {
    state: "profile-own-posts-load-more-error",
    route: "/profile",
    how: "Load more clicked, second page answers 500",
    fixture: "ME + 3 posts + cursor; page 2 fails",
    ready: "Load more",
    mocks: [NO_PIN, moreFails(`/users/${ME_ID}/posts`, THREE)],
    act: async (pg) => {
      await pg.getByRole("button", { name: "Load more" }).click();
    },
    after: /Couldn.t load more posts/,
  },
  {
    state: "profile-own-media-populated",
    route: "/profile",
    how: "Media tab",
    fixture: "ME + 2 posts with one image each",
    ready: "Training session 1 done",
    mocks: [NO_PIN, ownPosts(THREE), ownMedia(MEDIA_POSTS)],
    act: tabClick("Media"),
    after: "Goal from the weekend.",
  },
  {
    state: "profile-own-media-load-more",
    route: "/profile",
    how: "Media tab, a next page exists",
    fixture: "ME + 2 media posts + cursor",
    ready: "Training session 1 done",
    mocks: [NO_PIN, ownPosts(THREE), ownMedia(MEDIA_POSTS, "c1")],
    act: tabClick("Media"),
    after: "Goal from the weekend.",
  },
  {
    state: "profile-own-media-load-more-error",
    route: "/profile",
    how: "Media tab, Load more clicked, page 2 answers 500",
    fixture: "ME + 2 media posts + cursor; page 2 fails",
    ready: "Training session 1 done",
    mocks: [NO_PIN, ownPosts(THREE), moreFails(`/users/${ME_ID}/media`, MEDIA_POSTS)],
    act: async (pg) => {
      await tabClick("Media")(pg);
      await waitFor(pg, "Goal from the weekend.");
      await pg.getByRole("button", { name: "Load more" }).click();
    },
    after: /Couldn.t load more photos and videos/,
  },
  {
    state: "profile-own-media-empty",
    route: "/profile",
    how: "Media tab",
    fixture: "ME + empty media page",
    ready: "Training session 1 done",
    mocks: [NO_PIN, ownPosts(THREE), ownMedia([])],
    act: tabClick("Media"),
    after: "No photos or videos yet.",
  },
  {
    state: "profile-own-media-loading",
    route: "/profile",
    how: "Media tab, media request held open",
    fixture: "ME + GET media never answers",
    ready: "Training session 1 done",
    mocks: [NO_PIN, ownPosts(THREE), get(`/users/${ME_ID}/media`, { hold: true })],
    act: tabClick("Media"),
    after: /Loading photos and videos/,
  },
  {
    state: "profile-own-media-error",
    route: "/profile",
    how: "Media tab",
    fixture: "ME + GET media 500",
    ready: "Training session 1 done",
    mocks: [NO_PIN, ownPosts(THREE), get(`/users/${ME_ID}/media`, fail())],
    act: tabClick("Media"),
    after: /Couldn.t load photos and videos/,
  },
  {
    state: "profile-own-saved-populated",
    route: "/profile",
    how: "Saved tab",
    fixture: "ME + 2 saved posts by ade_b",
    ready: "Training session 1 done",
    mocks: [
      NO_PIN,
      ownPosts(THREE),
      get(`/users/${ME_ID}/saved-posts`, ok(savedEntries([mkPost(21, { authorId: ADE_ID, author: author(ADE_ID, "ade_b"), contentText: "Cone drill ladder, ten minutes." }), mkPost(22, { authorId: ADE_ID, author: author(ADE_ID, "ade_b"), contentText: "Pre-match stretch routine." })]))),
    ],
    act: tabClick("Saved"),
    after: "Cone drill ladder",
  },
  {
    state: "profile-own-saved-empty",
    route: "/profile",
    how: "Saved tab",
    fixture: "ME + empty saved page",
    ready: "Training session 1 done",
    mocks: [NO_PIN, ownPosts(THREE), get(`/users/${ME_ID}/saved-posts`, ok(page([])))],
    act: tabClick("Saved"),
    after: /haven.t saved any posts/,
  },
  {
    state: "profile-own-link-hover",
    route: "/profile",
    how: "mouse over the Followers link",
    fixture: "ME + 3 posts",
    ready: "Training session 1 done",
    widths: [1280],
    mocks: [NO_PIN, ownPosts(THREE)],
    act: async (pg) => {
      await pg.getByRole("link", { name: "Followers" }).hover();
    },
  },
  {
    state: "profile-own-link-focus",
    route: "/profile",
    how: "keyboard focus on the Followers link",
    fixture: "ME + 3 posts",
    ready: "Training session 1 done",
    widths: [1280],
    mocks: [NO_PIN, ownPosts(THREE)],
    keepFocus: true,
    act: async (pg) => {
      await keyboardFocus(pg, "a.profile-stat");
    },
  },
  {
    state: "profile-own-private-note",
    route: "/profile",
    how: "Public profile is off in Settings",
    fixture: "ME + settings isProfilePublic=false",
    ready: "Only people who follow you can see your profile.",
    mocks: [NO_PIN, ownPosts(THREE), SETTINGS(false)],
  },
  {
    state: "profile-own-pinned-final-entry",
    route: "/profile",
    how: "a pinned final Contest entry above the posts; /contest/current answers 500 so the owner's copy is the locked one",
    fixture: "ME + pinned-entry kind final + the post",
    ready: "Pinned",
    mocks: [FINAL_PIN(ME_ID, "post-final"), get("/posts/post-final", ok(finalPost(ME_ID, "sam_okafor"))), get("/contest/current", fail()), ownPosts(THREE)],
  },
];


suite("profile-own", () => {
  it("captures the own-profile states", () => runAll(profileOwn), 900000);
});

// ---------------------------------------------------------------------------------------------------------
// Group 2: profile, other person.
const ADE = {
  id: ADE_ID,
  publicName: "ade_b",
  guardianContact: null,
  bio: "Winger. Weekend warrior.",
  country: "NG",
  avatarUrl: null,
  coverUrl: null,
  isFollowing: false,
  viewerHasBlocked: false,
  viewerHasMuted: false,
  isPrivate: false,
  viewerFollows: false,
};
const adePost = (n: number, over: Record<string, unknown> = {}) =>
  mkPost(100 + n, { authorId: ADE_ID, author: author(ADE_ID, "ade_b"), contentText: n === 1 ? "Winger drills, week four. Crossing off the left." : `Winger drills, week ${n + 3}. Crossing off the left.`, ...over });
const ADE_POSTS = [adePost(1), adePost(2), adePost(3)];
const ADE_MEDIA = [
  adePost(11, { contentText: "Corner routine on camera.", mediaUrls: ["http://localhost:3000/media/c.png"], media: [{ id: "m3", kind: "image" }] }),
  adePost(12, { contentText: "Sprint test, 40m.", mediaUrls: ["http://localhost:3000/media/d.png"], media: [{ id: "m4", kind: "image" }] }),
];
const otherProfile = (over: Record<string, unknown> = {}) => get(`/users/${ADE_ID}/public-profile`, ok({ ...ADE, ...over }));
const adePosts = (items: unknown[], next: string | null = null) => get(`/users/${ADE_ID}/posts`, ok(page(items, next)));
const adeMedia = (items: unknown[], next: string | null = null) => get(`/users/${ADE_ID}/media`, ok(page(items, next)));
const NO_ADE_PIN = get(`/contest/users/${ADE_ID}/pinned-entry`, ok({ entry: null }));
const OTHER = `/users/${ADE_ID}`;
const BASE_OTHER = [otherProfile(), NO_ADE_PIN];
const openMenu = async (pg: Page) => {
  await pg.getByRole("button", { name: "More options" }).click();
};
const MINOR = { guardianContact: { label: "Guardian contact", email: "parent.ade@example.com" } };

const profileOther: StateDef[] = [
  { state: "profile-other-posts-populated", route: OTHER, fixture: "ade_b public profile + 3 posts + cursor", ready: "Winger drills, week four", mocks: [...BASE_OTHER, adePosts(ADE_POSTS, "c1")] },
  { state: "profile-other-posts-empty", route: OTHER, fixture: "ade_b + empty posts", ready: "No posts yet.", mocks: [...BASE_OTHER, adePosts([])] },
  { state: "profile-other-posts-error", route: OTHER, fixture: "ade_b + GET posts 500", ready: /Couldn.t load posts/, mocks: [...BASE_OTHER, get(`/users/${ADE_ID}/posts`, fail())] },
  { state: "profile-other-posts-loading", route: OTHER, how: "the posts request is held open", fixture: "ade_b + GET posts never answers", ready: /Loading posts/, mocks: [...BASE_OTHER, get(`/users/${ADE_ID}/posts`, { hold: true })] },
  {
    state: "profile-other-posts-load-more-error",
    route: OTHER,
    how: "Load more clicked, page 2 answers 500",
    fixture: "ade_b + 3 posts + cursor; page 2 fails",
    ready: "Load more",
    mocks: [...BASE_OTHER, moreFails(`/users/${ADE_ID}/posts`, ADE_POSTS)],
    act: async (pg) => {
      await pg.getByRole("button", { name: "Load more" }).click();
    },
    after: /Couldn.t load more posts/,
  },
  { state: "profile-other-media-populated", route: OTHER, how: "Media tab", fixture: "ade_b + 2 media posts", ready: "Winger drills, week four", mocks: [...BASE_OTHER, adePosts(ADE_POSTS), adeMedia(ADE_MEDIA)], act: tabClick("Media"), after: "Corner routine on camera." },
  { state: "profile-other-media-load-more", route: OTHER, how: "Media tab, a next page exists", fixture: "ade_b + 2 media posts + cursor", ready: "Winger drills, week four", mocks: [...BASE_OTHER, adePosts(ADE_POSTS), adeMedia(ADE_MEDIA, "c1")], act: tabClick("Media"), after: "Corner routine on camera." },
  {
    state: "profile-other-media-load-more-error",
    route: OTHER,
    how: "Media tab, Load more clicked, page 2 answers 500",
    fixture: "ade_b + 2 media posts + cursor; page 2 fails",
    ready: "Winger drills, week four",
    mocks: [...BASE_OTHER, adePosts(ADE_POSTS), moreFails(`/users/${ADE_ID}/media`, ADE_MEDIA)],
    act: async (pg) => {
      await tabClick("Media")(pg);
      await waitFor(pg, "Corner routine on camera.");
      await pg.getByRole("button", { name: "Load more" }).click();
    },
    after: /Couldn.t load more photos and videos/,
  },
  { state: "profile-other-media-empty", route: OTHER, how: "Media tab", fixture: "ade_b + empty media", ready: "Winger drills, week four", mocks: [...BASE_OTHER, adePosts(ADE_POSTS), adeMedia([])], act: tabClick("Media"), after: "No photos or videos yet." },
  { state: "profile-other-media-loading", route: OTHER, how: "Media tab, request held open", fixture: "ade_b + GET media never answers", ready: "Winger drills, week four", mocks: [...BASE_OTHER, adePosts(ADE_POSTS), get(`/users/${ADE_ID}/media`, { hold: true })], act: tabClick("Media"), after: /Loading photos and videos/ },
  { state: "profile-other-media-error", route: OTHER, how: "Media tab", fixture: "ade_b + GET media 500", ready: "Winger drills, week four", mocks: [...BASE_OTHER, adePosts(ADE_POSTS), get(`/users/${ADE_ID}/media`, fail())], act: tabClick("Media"), after: /Couldn.t load photos and videos/ },
  { state: "profile-other-menu-open", route: OTHER, how: "the More options menu opened (Block in red)", fixture: "ade_b + 3 posts", ready: "Winger drills, week four", mocks: [...BASE_OTHER, adePosts(ADE_POSTS)], act: openMenu, after: /Block ade_b/ },
  {
    state: "profile-other-block-dialog",
    route: OTHER,
    how: "More options, Block ade_b",
    fixture: "ade_b + 3 posts",
    ready: "Winger drills, week four",
    mocks: [...BASE_OTHER, adePosts(ADE_POSTS)],
    act: async (pg) => {
      await openMenu(pg);
      await pg.getByRole("menuitem", { name: /Block ade_b/ }).click();
    },
    after: "Block ade_b?",
  },
  { state: "profile-other-blocked-by-you", route: OTHER, fixture: "ade_b with viewerHasBlocked=true", ready: "You blocked ade_b", mocks: [otherProfile({ viewerHasBlocked: true }), NO_ADE_PIN, adePosts([])] },
  { state: "profile-other-private-non-follower", route: OTHER, fixture: "ade_b with isPrivate=true, not following (minimal card)", ready: "This profile is private", mocks: [otherProfile({ isPrivate: true, bio: null, country: null, guardianContact: null })] },
  { state: "profile-other-not-found-blocked-by-owner", route: OTHER, how: "the owner blocked the viewer: the API answers 404 as for a missing user", fixture: "GET public-profile 404", ready: /not found|doesn.t exist|can.t find/i, mocks: [get(`/users/${ADE_ID}/public-profile`, fail(404, "Not found"))] },
  { state: "profile-other-minor-posts-populated", route: OTHER, how: "a minor's profile: the guardian contact line shows under the name", fixture: "ade_b with guardianContact + 3 posts", ready: "Guardian contact", mocks: [otherProfile(MINOR), NO_ADE_PIN, adePosts(ADE_POSTS)] },
  { state: "profile-other-minor-posts-empty", route: OTHER, fixture: "ade_b with guardianContact + empty posts", ready: "No posts yet.", mocks: [otherProfile(MINOR), NO_ADE_PIN, adePosts([])] },
  { state: "profile-other-minor-media-populated", route: OTHER, how: "Media tab", fixture: "ade_b with guardianContact + 2 media posts", ready: "Guardian contact", mocks: [otherProfile(MINOR), NO_ADE_PIN, adePosts(ADE_POSTS), adeMedia(ADE_MEDIA)], act: tabClick("Media"), after: "Corner routine on camera." },
  { state: "profile-other-minor-media-empty", route: OTHER, how: "Media tab", fixture: "ade_b with guardianContact + empty media", ready: "Guardian contact", mocks: [otherProfile(MINOR), NO_ADE_PIN, adePosts(ADE_POSTS), adeMedia([])], act: tabClick("Media"), after: "No photos or videos yet." },
  {
    state: "profile-other-pinned-final-entry",
    route: OTHER,
    how: "a pinned final Contest entry above the posts",
    fixture: "ade_b + pinned-entry kind final + the post",
    ready: "Pinned",
    mocks: [otherProfile(), FINAL_PIN(ADE_ID, "post-final"), get("/posts/post-final", ok(finalPost(ADE_ID, "ade_b"))), get("/contest/current", fail()), adePosts(ADE_POSTS)],
  },
];

suite("profile-other", () => {
  it("captures the other-person states", () => runAll(profileOther), 1200000);
});

// ---------------------------------------------------------------------------------------------------------
// Group 3: profile dialogs.

/** A striped PNG of any size (brand green and navy tints), so a crop window has something to show. */
function stripedPng(w: number, h: number): Buffer {
  const rowLen = 1 + w * 3;
  const raw = Buffer.alloc(rowLen * h);
  for (let y = 0; y < h; y++) {
    const off = y * rowLen;
    raw[off] = 0;
    const band = Math.floor(y / 24) % 2 === 0;
    for (let x = 0; x < w; x++) {
      const shade = Math.floor(x / 60) % 2 === 0;
      const [r, g, b] = band ? (shade ? [123, 185, 41] : [160, 205, 100]) : shade ? [40, 46, 101] : [90, 96, 150];
      raw[off + 1 + x * 3] = r;
      raw[off + 2 + x * 3] = g;
      raw[off + 3 + x * 3] = b;
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const CP_USER = { ...ME, nextStep: "create_profile", profileComplete: false, bio: null, preferredClub: null, profileCountry: "NG", username: "sam_okafor" };
const CP_PICS = {
  avatar: { url: "http://localhost:3000/img/avatar.png", status: "approved" },
  cover: { url: "http://localhost:3000/img/cover.png", status: "approved" },
};
const cpUser = (over: Record<string, unknown> = {}) => get(`/users/${ME_ID}`, ok({ ...CP_USER, ...over }));
const REPHRASE = {
  status: 422,
  json: { message: "Please rephrase", code: "sensitive_content_rephrase_required", flaggedFields: [{ field: "bio", categories: ["abuse"] }] },
};
const fillCreateProfile = async (pg: Page) => {
  await pg.locator("#create-profile-bio").fill("An example bio the check will flag.");
  await pg.getByRole("button", { name: "Continue" }).click();
};
const reviewUser = cpUser({ username: null });
const REVIEW = (state: string) => get("/users/me/username-review", ok({ state, requestableUntil: state === "can_request" ? "2026-12-20T00:00:00.000Z" : null }));
const askForReview = async (pg: Page) => {
  await pg.getByRole("button", { name: "Ask for a review" }).click();
};
const sendReview = async (pg: Page) => {
  await askForReview(pg);
  await pg.getByRole("button", { name: "Send request" }).click();
};

const EDIT = "/profile?edit=1";
const editBase = [NO_PIN, ownPosts(THREE)];
const openManage = (kind: "Deactivate" | "Delete", pwLabel: string, confirm: string) => async (pg: Page) => {
  await pg.getByRole("button", { name: kind, exact: true }).click();
  await pg.getByLabel(pwLabel).fill("correct horse battery");
  await pg.getByRole("button", { name: confirm }).click();
};
const pickFile = (kind: "cover" | "avatar", w: number, h: number) => async (pg: Page) => {
  await pg.locator(`.profile-image--${kind} input[type=file]`).setInputFiles({ name: `${kind}.png`, mimeType: "image/png", buffer: stripedPng(w, h) });
};
const notifSettings = (over: Record<string, boolean>) =>
  get("/notification-settings", ok({ qualityFilter: false, muteNonFollowing: false, muteNonFollowers: false, muteNewAccounts: false, ...over }));

const profileDialogs: StateDef[] = [
  { state: "create-profile-flagged", route: "/create-profile", how: "bio typed, Continue pressed, the server answers 422 rephrase (Preferred Club is a picker since #910, never flagged)", fixture: "ME at nextStep create_profile; PATCH 422 sensitive_content_rephrase_required for bio", ready: "Create your profile", mocks: [cpUser(), patch(`/users/${ME_ID}`, REPHRASE)], act: fillCreateProfile, after: "Please rephrase" },
  { state: "create-profile-images-chosen", route: "/create-profile", fixture: "ME at create_profile with an approved avatar and cover (Replace / Remove shown)", ready: "Create your profile", mocks: [cpUser(CP_PICS)] },
  { state: "create-profile-illustration-pane", route: "/create-profile", how: "full page, desktop only: the right-hand pane with the illustration", fixture: "ME at create_profile", ready: "Create your profile", widths: [1280], mocks: [cpUser()], notes: "the pane is the page's right half; at 390 it is not drawn" } as StateDef,
  { state: "edit-profile-deactivate-saving", route: EDIT, how: "Manage Account, Deactivate, password typed, Confirm deactivation pressed; POST /auth/deactivate-account held open", fixture: "ME; deactivate request never answers", ready: "Manage Account", mocks: [...editBase, post("/auth/deactivate-account", { hold: true })], act: openManage("Deactivate", "Password to confirm deactivation", "Confirm deactivation"), after: "Deactivating…" },
  { state: "edit-profile-delete-saving", route: EDIT, how: "Manage Account, Delete, password typed, Confirm account deletion request pressed; POST /auth/delete-account held open", fixture: "ME; delete request never answers", ready: "Manage Account", mocks: [...editBase, post("/auth/delete-account", { hold: true })], act: openManage("Delete", "Password to confirm deletion", "Confirm account deletion request"), after: "Submitting…" },
  { state: "cover-crop-dialog", route: EDIT, how: "Edit Profile, a 1600 x 600 PNG chosen for the cover", fixture: "ME with no cover; striped 1600x600 PNG", ready: "Manage Account", mocks: editBase, act: pickFile("cover", 1600, 600), after: /Save|Crop|Zoom/i },
  { state: "cover-crop-image-too-small", route: EDIT, how: "Edit Profile, a 500 x 200 PNG chosen for the cover (under the 796 px minimum)", fixture: "ME with no cover; striped 500x200 PNG", ready: "Manage Account", mocks: editBase, act: pickFile("cover", 500, 200), after: /too small|at least/i },
  { state: "username-review-can-request", route: "/create-profile", fixture: "username removed; GET username-review state can_request", ready: "Your username was removed", mocks: [reviewUser, REVIEW("can_request")] },
  { state: "username-review-form", route: "/create-profile", how: "Ask for a review pressed", fixture: "state can_request", ready: "Your username was removed", mocks: [reviewUser, REVIEW("can_request")], act: askForReview, after: "Send request" },
  { state: "username-review-submitting", route: "/create-profile", how: "Send request pressed; POST held open", fixture: "state can_request; POST never answers", ready: "Your username was removed", mocks: [reviewUser, REVIEW("can_request"), post("/users/me/username-review", { hold: true })], act: sendReview, after: "Sending…" },
  { state: "username-review-sent", route: "/create-profile", how: "Send request pressed; POST answers 201 pending", fixture: "state can_request; POST 201", ready: "Your username was removed", mocks: [reviewUser, REVIEW("can_request"), post("/users/me/username-review", { status: 201, json: { state: "pending", requestableUntil: null } })], act: sendReview, after: "Request sent" },
  { state: "username-review-pending", route: "/create-profile", fixture: "state pending", ready: "Your review request", mocks: [reviewUser, REVIEW("pending")] },
  { state: "username-review-declined", route: "/create-profile", fixture: "state declined", ready: "Review decided", mocks: [reviewUser, REVIEW("declined")] },
  { state: "username-review-window-passed", route: "/create-profile", how: "Send request pressed after the window closed (POST answers username_review_window_closed)", fixture: "state can_request; POST 400 code window_closed", ready: "Your username was removed", mocks: [reviewUser, REVIEW("can_request"), post("/users/me/username-review", { status: 400, json: { message: "closed", code: "username_review_window_closed" } })], act: sendReview, after: "The time to ask for a review has passed." },
  { state: "username-review-error-could-not-send", route: "/create-profile", how: "Send request pressed; POST answers 500", fixture: "state can_request; POST 500", ready: "Your username was removed", mocks: [reviewUser, REVIEW("can_request"), post("/users/me/username-review", fail())], act: sendReview, after: /couldn.t send|could not send|try again/i },
  { state: "username-review-error-too-many", route: "/create-profile", how: "Send request pressed; POST answers 429", fixture: "state can_request; POST 429", ready: "Your username was removed", mocks: [reviewUser, REVIEW("can_request"), post("/users/me/username-review", { status: 429, json: { message: "slow" } })], act: sendReview, after: "Too many attempts. Wait a minute and try again." },
  { state: "muted-accounts-some-on", route: "/settings/notifications/muted-accounts", fixture: "notification-settings: muteNonFollowing and muteNewAccounts on", ready: "Muted accounts", mocks: [notifSettings({ muteNonFollowing: true, muteNewAccounts: true })] },
  { state: "muted-accounts-all-off", route: "/settings/notifications/muted-accounts", fixture: "notification-settings: all four off", ready: "Muted accounts", mocks: [notifSettings({})] },
  { state: "muted-accounts-all-on", route: "/settings/notifications/muted-accounts", fixture: "notification-settings: the three mute switches on", ready: "Muted accounts", mocks: [notifSettings({ muteNonFollowing: true, muteNonFollowers: true, muteNewAccounts: true })] },
  { state: "muted-accounts-loading", route: "/settings/notifications/muted-accounts", how: "settings request held open", fixture: "GET notification-settings never answers", ready: "Muted accounts", mocks: [get("/notification-settings", { hold: true })], after: /Loading your settings/ },
  { state: "muted-accounts-error", route: "/settings/notifications/muted-accounts", fixture: "GET notification-settings 500", ready: "Muted accounts", mocks: [get("/notification-settings", fail())], after: /load your settings/ },
];

suite("profile-dialogs", () => {
  it("captures the profile dialog states", async () => {
    notCaptured("profile-picture-crop", "/profile?edit=1, Profile Picture", "not built: the avatar is uploaded as chosen, there is no picture crop step (ProfileImageControl.tsx header comment, Decision Log #412)");
    notCaptured("username-review-reinstated", "/create-profile", "not reachable: the server declares `reinstated` but cannot return it; a reinstated user simply has a username and the card is replaced by the onboarding redirect");
    notCaptured("muted-accounts-empty", "/settings/notifications/muted-accounts", "not built: the page is three switches, there is no list of muted people and so no empty-list state");
    await runAll(profileDialogs);
  }, 1800000);
});

// ---------------------------------------------------------------------------------------------------------
// Group 4: Contest (the monthly weekly-video contest, /contest). Fixtures: pages/contest/contestFixtures.ts.
const CONTEST = "/contest";
const contestCurrent = (body: unknown) => get("/contest/current", ok(body));
const winner = (weekNumber: number, position: number, name: string, n: number) => ({
  weekNumber,
  position,
  userId: `u-${n}`,
  publicName: name,
  entryId: `entry-w${weekNumber}-${position}`,
  postId: `post-w${weekNumber}-${position}`,
});
const NEXT = "2026-09-15T07:00:00.000Z";
const betweenWeeks = (result: "winners" | "forfeited", over: Record<string, unknown> = {}, nextWeek: 2 | 3 | 4 = 2, afterWeek: 1 | 2 | 3 = 1) =>
  openContest({
    phase: "week_1",
    calendarState: { kind: "between_weeks", afterWeek, nextWeek, nextOpensAt: NEXT, result },
    isAcceptingEntries: false,
    callerCanEnter: false,
    rounds: [roundSummary(1, { status: "judged", forfeited: result === "forfeited", forfeitReason: result === "forfeited" ? "Fewer than three entries were sent in." : null })],
    ...over,
  });
const entryView = (n: number, name: string, text: string) => ({
  entryId: `entry-${n}`,
  roundId: "round-2",
  weekNumber: 2,
  kind: "weekly",
  entrant: { userId: `u-${n}`, publicName: name },
  post: { id: `post-e${n}`, contentText: text, mediaUrls: n % 2 ? ["http://localhost:3000/media/e.png"] : [], createdAt: POST_AT },
  submittedAt: POST_AT,
  qualified: false,
  phase1Rank: null,
  voteCount: null,
  votedByCaller: false,
  position: null,
  pinned: false,
});
const roundEntries = (items: unknown[], next: string | null = null) =>
  get(/^\/contest\/rounds\/round-2\/entries/, ok({ round: roundSummary(2), calendarState: openContest().calendarState, items, nextCursor: next, callerVote: null }));
const FORFEITED_1 = [{ weekNumber: 1, reason: "Fewer than three entries were sent in." }];

const contestStates: StateDef[] = [
  { state: "contest-between-weeks-winners", route: CONTEST, fixture: "calendarState between_weeks after week 1, result winners, three winners", ready: "Between weeks", mocks: [contestCurrent(betweenWeeks("winners", { weeklyWinners: [winner(1, 1, "ade_b", 1), winner(1, 2, "kemi_gk", 2), winner(1, 3, "tolu_wing", 3)] }))] },
  { state: "contest-between-weeks-forfeited", route: CONTEST, fixture: "between_weeks after week 1, result forfeited", ready: "Between weeks", mocks: [contestCurrent(betweenWeeks("forfeited"))], act: async (pg) => { await pg.getByRole("button", { name: "OK" }).click().catch(() => undefined); } },
  { state: "contest-between-weeks-no-winners", route: CONTEST, fixture: "between_weeks after week 1, result winners but no winner rows", ready: "Between weeks", mocks: [contestCurrent(betweenWeeks("winners"))] },
  { state: "contest-between-weeks-before-final", route: CONTEST, fixture: "between_weeks after week 3, next is the final (week 4)", ready: "Between weeks", mocks: [contestCurrent(betweenWeeks("winners", { weeklyWinners: [winner(3, 1, "ade_b", 1)] }, 4, 3))] },
  { state: "contest-entries-so-far-populated", route: CONTEST, fixture: "week 2 entries open; round entries: 3 (two with a picture), cursor", ready: "Entries so far", mocks: [contestCurrent(openContest()), roundEntries([entryView(1, "ade_b", "First touch, left foot."), entryView(2, "kemi_gk", "Wall volley, ten in a row."), entryView(3, "tolu_wing", "Cone weave then strike.")], "c1")], after: "First touch, left foot." },
  { state: "contest-entries-so-far-empty", route: CONTEST, fixture: "week 2 entries open; round entries empty", ready: "Entries so far", mocks: [contestCurrent(openContest()), roundEntries([])], after: "There are no entries yet." },
  { state: "contest-entries-so-far-loading", route: CONTEST, how: "round entries request held open", fixture: "week 2 entries open; entries never answer", ready: "Entries so far", mocks: [contestCurrent(openContest()), get(/^\/contest\/rounds\//, { hold: true })], after: /Loading the entries/ },
  { state: "contest-entries-so-far-error", route: CONTEST, fixture: "week 2 entries open; entries 500", ready: "Entries so far", mocks: [contestCurrent(openContest()), get(/^\/contest\/rounds\//, fail())], after: /load the entries/ },
  { state: "contest-forfeit-popup", route: CONTEST, how: "one forfeited week: the pop-up opens on load", fixture: "openContest + forfeitedWeeks [week 1]", ready: "Week 1 was forfeited", mocks: [contestCurrent(openContest({ forfeitedWeeks: FORFEITED_1 })), roundEntries([])], viewportOnly: true },
  { state: "contest-forfeit-popup-two-weeks", route: CONTEST, how: "two forfeited weeks: OK pressed once, the second pop-up shows", fixture: "openContest + forfeitedWeeks [week 1, week 2]", ready: "Week 1 was forfeited", mocks: [contestCurrent(openContest({ forfeitedWeeks: [...FORFEITED_1, { weekNumber: 2, reason: "Fewer than three entries were sent in." }] })), roundEntries([])], act: async (pg) => { await pg.getByRole("button", { name: "OK" }).click(); }, after: "Week 2 was forfeited", viewportOnly: true },
  { state: "contest-week-forfeited", route: CONTEST, how: "the page behind the pop-up, after OK", fixture: "calendarState week_forfeited week 2", ready: "Week 2 was forfeited", mocks: [contestCurrent(openContest({ calendarState: { kind: "week_forfeited", weekNumber: 2, locksAt: "2026-09-14T19:00:00.000Z" }, rounds: [roundSummary(1, { status: "judged" }), roundSummary(2, { forfeited: true, forfeitReason: "Fewer than three entries were sent in." })], isAcceptingEntries: false }))] },
  { state: "contest-final-upload", route: CONTEST, fixture: "calendarState final_upload (week 4, finalists uploading)", ready: "Week 4 final: finalists are uploading", mocks: [contestCurrent(openContest({ phase: "weeks_1_3", calendarState: { kind: "final_upload", opensAt: "2026-09-22T07:00:00.000Z", revealsAt: "2026-09-25T00:00:00.000Z" }, isAcceptingEntries: false }))] },
  { state: "contest-final-live", route: CONTEST, fixture: "calendarState final_live with a final ranking of 3", ready: "The final is live", mocks: [contestCurrent(openContest({ phase: "final_live", calendarState: { kind: "final_live", revealedAt: "2026-09-25T00:00:00.000Z", endsAt: "2026-10-01T00:00:00.000Z" }, isAcceptingEntries: false, finalRanking: [1, 2, 3].map((n) => ({ rank: n, entryId: `fe${n}`, postId: `fp${n}`, userId: `u-${n}`, publicName: ["ade_b", "kemi_gk", "tolu_wing"][n - 1], points: 40 - n * 5 })) }))] },
  { state: "contest-no-final", route: CONTEST, fixture: "calendarState no_final", ready: "No final this month", mocks: [contestCurrent(openContest({ phase: "crowned", calendarState: { kind: "no_final" }, isAcceptingEntries: false, finalOutcome: "no_final" }))] },
  { state: "contest-completed", route: CONTEST, fixture: "calendarState completed, finalOutcome winners, monthly standings", ready: /contest is over/, mocks: [contestCurrent(openContest({ phase: "crowned", calendarState: { kind: "completed", endedAt: "2026-10-01T00:00:00.000Z" }, isAcceptingEntries: false, finalOutcome: "winners", monthlyStandings: [1, 2, 3].map((n) => ({ position: n, userId: `u-${n}`, publicName: ["ade_b", "kemi_gk", "tolu_wing"][n - 1] })) }))] },
  { state: "contest-upcoming", route: CONTEST, fixture: "calendarState upcoming (opens soon)", ready: /Contest|contest/, mocks: [contestCurrent(openContest({ phase: "vacant", calendarState: { kind: "upcoming", opensAt: "2026-10-01T07:00:00.000Z" }, isAcceptingEntries: false, activeRound: null, rounds: [] }))] },
  { state: "contest-loading", route: CONTEST, how: "GET /contest/current held open", fixture: "current never answers", ready: /Loading|Contest/, mocks: [get("/contest/current", { hold: true })] },
  { state: "contest-error", route: CONTEST, fixture: "GET /contest/current 500", ready: /Couldn.t load|try again/i, mocks: [get("/contest/current", fail())] },
];

suite("contest", () => {
  it("captures the Contest states", async () => {
    notCaptured("contest-rules-modal", "/contest, Rules link", "not retaken: the earlier sweep already has contest-rules-after-1280 and -390 in docs/screens/web-pages-sweep-account/");
    notCaptured("contest-voting", "/contest/voting", "not retaken: the earlier sweep already has contest-voting-after-1280 and -390 in docs/screens/web-pages-sweep-account/");
    await runAll(contestStates);
  }, 1800000);
});

// ---------------------------------------------------------------------------------------------------------
// Group 5: Competitions (/competitions, a separate feature from the monthly Contest) and the Final week.
const compSummary = (id: string, name: string, over: Record<string, unknown> = {}) => ({
  id,
  name,
  type: "commentary",
  status: "open",
  opensAt: "2026-12-01T09:00:00.000Z",
  closesAt: "2026-12-20T18:00:00.000Z",
  votingClosesAt: null,
  entryCount: 14,
  myEntryCount: 0,
  entryBrief: "Commentate the best goal you saw this month in under a minute.",
  maxEntriesPerUser: 1,
  topThree: [],
  ...over,
});
const sectionPage = (items: unknown[], nextCursor: string | null = null) => ({ items, nextCursor });
const EMPTY_SECTIONS = { open: sectionPage([]), voting: sectionPage([]), closed: sectionPage([]), past: sectionPage([]) };
const compSections = {
  open: sectionPage([compSummary("c-open", "December Commentary Challenge"), compSummary("c-pred", "Weekend Score Predictor", { type: "prediction", myEntryCount: 1 })]),
  voting: sectionPage([compSummary("c-vote", "November Goal Commentary", { status: "closed", closesAt: "2026-12-05T18:00:00.000Z", votingClosesAt: "2026-12-14T18:00:00.000Z" })]),
  closed: sectionPage([compSummary("c-closed", "Derby Day Predictor", { type: "prediction", status: "closed", closesAt: "2026-12-06T12:00:00.000Z" })]),
  past: sectionPage([compSummary("c-past", "October Commentary Cup", { status: "published", closesAt: "2026-10-30T18:00:00.000Z", topThree: [{ rank: 1, publicName: "ade_b", medal: "gold" }, { rank: 2, publicName: "kemi_gk", medal: "silver" }, { rank: 3, publicName: "tolu_wing", medal: "bronze" }] })], "p2"),
};
const compDetail = (over: Record<string, unknown> = {}) => {
  const { topThree: _t, ...base } = compSummary("c-open", "December Commentary Challenge") as Record<string, unknown>;
  void _t;
  return {
    ...base,
    mechanism: "community_vote",
    customScoringText: null,
    leaderboardVisible: true,
    publishedAt: null,
    fixtures: [],
    myEntries: [],
    results: null,
    canEnter: true,
    cannotEnterReason: null,
    notEligibleBecause: null,
    votingOpen: false,
    callerVote: null,
    ...over,
  };
};
const compFixtures = [
  { matchId: "m1", kickoffTime: "2026-12-12T15:00:00.000Z", matchStatus: "scheduled", leagueName: "Premier League", homeTeamName: "Arsenal", awayTeamName: "Chelsea", voided: false, locked: false },
  { matchId: "m2", kickoffTime: "2026-12-12T17:30:00.000Z", matchStatus: "scheduled", leagueName: "Premier League", homeTeamName: "Liverpool", awayTeamName: "Everton", voided: false, locked: false },
];
const compGet = (body: unknown) => get("/competitions/c-open", ok(body));
const compResults = {
  metric: "votes",
  items: [1, 2, 3].map((n) => ({ entryId: `r${n}`, userId: `u-${n}`, publicName: ["ade_b", "kemi_gk", "tolu_wing"][n - 1], club: null, rank: n, score: null, accuracy: null, votes: 30 - n * 6 })),
  hasMore: false,
  mine: { entryId: "r9", rank: null, score: null, accuracy: null, votes: 2 },
};
const compEntries = (items: unknown[]) => get("/competitions/c-open/entries", ok({ competitionId: "c-open", votingOpen: true, callerVote: null, items, nextCursor: null }));
const compEntryItem = (n: number, name: string) => ({ entryId: `ce${n}`, entrant: { userId: `u-${n}`, publicName: name }, post: { id: `cp${n}`, contentText: "Top bins from thirty yards, and the keeper never moved.", mediaUrls: [] }, submittedAt: POST_AT, votedByCaller: false });
const COMP = "/competitions/c-open";

const competitionStates: StateDef[] = [
  { state: "competitions-list", route: "/competitions", fixture: "four sections populated (open 2, voting 1, closed 1, past 1 with Show more)", ready: "December Commentary Challenge", mocks: [get("/competitions", ok(compSections))] },
  { state: "competitions-list-empty", route: "/competitions", fixture: "all four sections empty", ready: /no competitions|nothing|No /i, mocks: [get("/competitions", ok(EMPTY_SECTIONS))] },
  { state: "competitions-list-loading", route: "/competitions", how: "request held open", fixture: "GET /competitions never answers", ready: /Competitions/, mocks: [get("/competitions", { hold: true })] },
  { state: "competitions-list-error", route: "/competitions", fixture: "GET /competitions 500", ready: /Competitions/, mocks: [get("/competitions", fail())], after: /couldn.t|try again/i },
  { state: "competition-detail-open-can-enter", route: COMP, fixture: "commentary competition open, canEnter, no entries of mine", ready: "December Commentary Challenge", mocks: [compGet(compDetail())] },
  { state: "competition-detail-open-entered", route: COMP, fixture: "commentary competition open, one entry of mine, limit reached", ready: "December Commentary Challenge", mocks: [compGet(compDetail({ canEnter: false, cannotEnterReason: "limit_reached", myEntryCount: 1, myEntries: [{ entryId: "me1", sequence: 1, postId: "cp-mine", submittedAt: POST_AT, removed: false, predictions: [], score: null, rank: null }] }))] },
  { state: "competition-detail-prediction-fixtures", route: COMP, fixture: "prediction competition open with two fixtures and one prediction entry", ready: "December Commentary Challenge", mocks: [compGet(compDetail({ type: "prediction", mechanism: "accuracy", fixtures: compFixtures, myEntries: [{ entryId: "me1", sequence: 1, postId: null, submittedAt: POST_AT, removed: false, predictions: [{ matchId: "m1", homeGoals: 2, awayGoals: 1 }], score: null, rank: null }] }))] },
  { state: "competition-detail-not-open-yet", route: COMP, fixture: "status open, cannotEnterReason not_open_yet", ready: "December Commentary Challenge", mocks: [compGet(compDetail({ canEnter: false, cannotEnterReason: "not_open_yet", opensAt: "2026-12-18T09:00:00.000Z" }))] },
  { state: "competition-detail-not-eligible-age", route: COMP, fixture: "cannotEnterReason not_eligible, notEligibleBecause age", ready: "December Commentary Challenge", mocks: [compGet(compDetail({ canEnter: false, cannotEnterReason: "not_eligible", notEligibleBecause: "age" }))] },
  { state: "competition-detail-not-eligible-consent", route: COMP, fixture: "cannotEnterReason not_eligible, notEligibleBecause guardian_consent_pending", ready: "December Commentary Challenge", mocks: [compGet(compDetail({ canEnter: false, cannotEnterReason: "not_eligible", notEligibleBecause: "guardian_consent_pending" }))] },
  { state: "competition-detail-voting-open", route: COMP, fixture: "status closed, votingOpen true, voting closes in the future", ready: "December Commentary Challenge", mocks: [compGet(compDetail({ status: "closed", canEnter: false, cannotEnterReason: "closed", votingOpen: true, votingClosesAt: "2026-12-14T18:00:00.000Z" }))] },
  { state: "competition-detail-closed", route: COMP, fixture: "status closed, no voting, cannotEnterReason closed", ready: "December Commentary Challenge", mocks: [compGet(compDetail({ status: "closed", canEnter: false, cannotEnterReason: "closed" }))] },
  { state: "competition-detail-published-results", route: COMP, fixture: "status published with a top three and my own result", ready: "December Commentary Challenge", mocks: [compGet(compDetail({ status: "published", canEnter: false, cannotEnterReason: "closed", publishedAt: POST_AT, results: compResults }))] },
  { state: "competition-detail-loading", route: COMP, how: "request held open", fixture: "GET competition never answers", ready: /Competition|Loading/, mocks: [get("/competitions/c-open", { hold: true })] },
  { state: "competition-detail-error", route: COMP, fixture: "GET competition 500", ready: /Couldn.t|try again/i, mocks: [get("/competitions/c-open", fail())] },
  { state: "competition-detail-not-found", route: COMP, fixture: "GET competition 404", ready: "This competition isn’t available.", mocks: [get("/competitions/c-open", fail(404, "Not found"))] },
  { state: "competition-vote-entries", route: `${COMP}/vote`, fixture: "voting open, two entries", ready: "ade_b", mocks: [compGet(compDetail({ status: "closed", votingOpen: true, votingClosesAt: "2026-12-14T18:00:00.000Z" })), compEntries([compEntryItem(1, "ade_b"), compEntryItem(2, "kemi_gk")])] },
  { state: "competition-vote-empty", route: `${COMP}/vote`, fixture: "voting open, no entries", ready: /Competition|vote|Vote/, mocks: [compGet(compDetail({ status: "closed", votingOpen: true, votingClosesAt: "2026-12-14T18:00:00.000Z" })), compEntries([])] },
  { state: "competition-predict", route: `${COMP}/predict`, fixture: "prediction competition open, two fixtures, no entry yet", ready: "December Commentary Challenge", mocks: [compGet(compDetail({ type: "prediction", mechanism: "accuracy", fixtures: compFixtures }))] },
  { state: "competition-enter", route: `${COMP}/enter`, fixture: "commentary competition open, my posts: one ready, one checking", ready: /Enter|enter/, mocks: [compGet(compDetail()), get("/competitions/my-posts", ok({ items: [{ postId: "mp1", contentText: "My commentary clip, take two.", createdAt: POST_AT, mediaUrls: [], media: [], mediaKinds: ["video"], mediaSensitive: false, mediaState: "ready", inCompetition: false }, { postId: "mp2", contentText: "Late edit, still checking.", createdAt: POST_AT, mediaUrls: [], media: [], mediaKinds: ["video"], mediaSensitive: false, mediaState: "checking", inCompetition: false }], nextCursor: null }))] },
];

const FINAL_UPLOAD = { kind: "final_upload", opensAt: "2026-09-22T07:00:00.000Z", revealsAt: "2026-09-25T00:00:00.000Z" };
const finalContest = (over: Record<string, unknown> = {}) =>
  openContest({ phase: "weeks_1_3", calendarState: FINAL_UPLOAD as never, isAcceptingEntries: true, activeRound: null, ...over } as never);
const COMMUNITY_BASE = [get("/posts/feed", ok(page([mkPost(31, { authorId: ADE_ID, author: author(ADE_ID, "ade_b"), contentText: "Midweek five-a-side, who is in?" })])))];
const carouselItem = (n: number, name: string) => ({ entryId: `fe${n}`, postId: `fp${n}`, finalist: { userId: `u-${n}`, publicName: name }, post: { id: `fp${n}`, contentText: "Final entry", mediaUrls: [], createdAt: POST_AT } });
const toContestTab = async (pg: Page) => {
  await pg.getByRole("tab", { name: /Contest/ }).click();
};

const finalStates: StateDef[] = [
  { state: "final-week-carousel", route: "/community", how: "final week live: the carousel above the feed (3 tiles per page, 5 finalists)", fixture: "GET final-week/carousel live true, 5 items; feed with 1 post", ready: "Midweek five-a-side", mocks: [...COMMUNITY_BASE, contestCurrent(openContest({ calendarState: { kind: "final_live", revealedAt: "2026-09-25T00:00:00.000Z", endsAt: "2026-10-01T00:00:00.000Z" }, isAcceptingEntries: false })), get("/contest/final-week/carousel", ok({ live: true, items: ["ade_b", "kemi_gk", "tolu_wing", "chi_m", "sam_o"].map((n, i) => carouselItem(i + 1, n)) }))], after: "ade_b" },
  { state: "final-entry-finalist-upload", route: "/community?compose=contest", how: "Week 4 upload window, a finalist: Contest tab of the composer", fixture: "calendarState final_upload, callerIsFinalist true", ready: "Contest", mocks: [...COMMUNITY_BASE, contestCurrent(finalContest({ callerIsFinalist: true, callerCanEnter: true })), get("/contest/final-week/carousel", ok({ live: false, items: [] }))], act: toContestTab },
  { state: "final-entry-not-finalist", route: "/community?compose=contest", how: "Week 4 upload window, not a finalist", fixture: "calendarState final_upload, callerIsFinalist false", ready: "Contest", mocks: [...COMMUNITY_BASE, contestCurrent(finalContest({ callerIsFinalist: false, callerCanEnter: false })), get("/contest/final-week/carousel", ok({ live: false, items: [] }))], act: toContestTab, after: "WEEK 4 FINAL · FINALISTS ONLY" },
  { state: "final-entry-submitted", route: "/community?compose=contest", how: "Week 4 upload window, finalist who has already sent a final entry", fixture: "callerFinalEntry set", ready: "Contest", mocks: [...COMMUNITY_BASE, contestCurrent(finalContest({ callerIsFinalist: true, callerCanEnter: false, callerFinalEntry: { entryId: "fe1", postId: "fp1", submittedAt: POST_AT } })), get("/contest/final-week/carousel", ok({ live: false, items: [] }))], act: toContestTab, after: /final entry is in/ },
  { state: "final-entry-closed", route: "/community?compose=contest", how: "After the reveal: the Contest tab reads CONTEST ENTRIES CLOSED for everyone", fixture: "calendarState final_live", ready: "Contest", mocks: [...COMMUNITY_BASE, contestCurrent(openContest({ phase: "final_live", calendarState: { kind: "final_live", revealedAt: "2026-09-25T00:00:00.000Z", endsAt: "2026-10-01T00:00:00.000Z" }, isAcceptingEntries: false })), get("/contest/final-week/carousel", ok({ live: false, items: [] }))], act: toContestTab, after: "CONTEST ENTRIES CLOSED" },
];

suite("final-week", () => {
  it("captures the Final week and Final entry states", () => runAll(finalStates), 900000);
});

suite("competitions", () => {
  it("captures the Competition states", async () => {
    notCaptured("promo-contest-carousel-banner", "searched: grep -rn \"Promo\" apps/web/src --include=*.tsx", "not built: no Promo / Contest Carousel Banner component exists in apps/web (the only Promo hit is a form field in components/auth/AuthField.tsx)");
    notCaptured("contest-showcase-sets", "searched: grep -rn \"showcase\" apps/web/src --include=*.tsx --include=*.ts", "not built: no showcase component or route exists in apps/web");
    await runAll(competitionStates);
  }, 1800000);
});

// ---------------------------------------------------------------------------------------------------------
// Group 6: Search, Notification Centre, Clubs, Club picker, Which club do I represent.
const notif = (n: number, type: string, data: unknown, read = false, at = "2026-12-08T17:29:00.000Z") => ({
  id: `n-${n}`,
  type,
  read,
  createdAt: at,
  payloadRefId: null,
  data,
});
const notifPage = (items: unknown[], unread: number, next: string | null = null) => get("/notifications", ok({ items, nextCursor: next, unreadCount: unread }));
const NOTIFS = "/notifications";
const NC_FEED = [
  notif(1, "follow", { actor: { id: ADE_ID, publicName: "ade_b" } }),
  notif(2, "like", { postId: "post-1" }),
  notif(3, "comment", { postId: "post-1" }, true, "2026-12-08T16:44:00.000Z"),
  notif(4, "message", { conversationId: "conv-1", otherParticipant: { id: KEMI_ID, publicName: "kemi_gk" } }, true, "2026-12-07T11:34:00.000Z"),
];
const CONTEST_ROWS = [
  notif(1, "contest_week_opens", { cycle: { id: "c1", title: "December Contest" }, week: 2 }),
  notif(2, "contest_votes_closing", { cycle: { id: "c1", title: "December Contest" }, week: 2 }),
  notif(3, "contest_week_result", { cycle: { id: "c1", title: "December Contest" }, week: 2 }),
  notif(4, "contest_finalist", { cycle: { id: "c1", title: "December Contest" } }),
  notif(5, "contest_reveal", { cycle: { id: "c1", title: "December Contest" } }, true),
  notif(6, "contest_final_result", { cycle: { id: "c1", title: "December Contest" }, outcome: "winners" }, true),
  notif(7, "contest_upload_reminder", { cycle: { id: "c1", title: "December Contest" } }, true),
  notif(8, "contest_win", { cycle: { id: "c1", title: "December Contest" } }, true),
];
const GUARDIAN_ROWS = [
  notif(1, "talents_feature_ask", { postId: "post-1" }),
  notif(2, "tournament_player_added", { tournamentPlayer: { tournamentName: "Winter Cup", teamName: "Lagos Lions U16", publicName: "sam_okafor" } }),
  notif(3, "tournament_consent_withdrawn", { tournamentPlayer: { tournamentName: "Winter Cup", teamName: "Lagos Lions U16", publicName: "sam_okafor" } }, true),
  notif(4, "roster_invited", { team: { id: "t1", name: "Lagos Lions" } }, true),
  notif(5, "age_milestone", null, true),
];
const MEDIA_ROWS = [
  notif(1, "profile_image_rejected", { image: "avatar" }),
  notif(2, "profile_image_rejected", { image: "cover" }),
  notif(3, "post_media_rejected", { media: { id: "m1", kind: "image" } }, true),
  notif(4, "post_media_rejected", { media: { id: "m2", kind: "video" } }, true),
];
const clubItem = (n: number, name: string, joined = false, members = 120 + (n - 1) * 37) => ({ id: `club-${n}`, name, league: `Sunday League Division ${n}`, country: "England", logoUrl: null, memberCount: members, joined });
const CLUB_LIST = [clubItem(1, "Riverside FC"), clubItem(2, "Northgate Rovers", true), clubItem(3, "Harbour Town"), clubItem(4, "Eastfield United"), clubItem(5, "St Mary's Athletic")];
const clubsList = (items: unknown[], next: string | null = null) => get("/clubs", ok({ items, nextCursor: next }));
const FAN = "/clubs/club-1";
const NO_CLUB_FEED = get("/clubs/club-1/feed", ok(page([])));
const MEMBERS = get("/clubs/club-1/members", ok({ items: [{ id: ADE_ID, publicName: "ade_b", isFollowing: false }, { id: KEMI_ID, publicName: "kemi_gk", isFollowing: true }], nextCursor: null }));
const SEARCH_BITS = [get(/^\/search/, ok({ users: [], clubs: [], posts: [], items: [] }))];

const discoveryStates: StateDef[] = [
  { state: "notifications-feed", route: NOTIFS, fixture: "4 rows: follow, like (unread), comment, message (read)", ready: "ade_b", mocks: [notifPage(NC_FEED, 2)] },
  { state: "notifications-empty", route: NOTIFS, fixture: "no items", ready: "No notifications yet", mocks: [notifPage([], 0)] },
  { state: "notifications-error", route: NOTIFS, fixture: "GET /notifications 500", ready: /Couldn.t load your notifications/, mocks: [get("/notifications", fail())] },
  { state: "notifications-loading", route: NOTIFS, how: "request held open", fixture: "GET /notifications never answers", ready: "Notifications", mocks: [get("/notifications", { hold: true })], after: /Loading notifications/ },
  { state: "notifications-no-unread", route: NOTIFS, how: "Unread tab opened; every row is read", fixture: "3 read rows, unreadCount 0", ready: "Notifications", mocks: [notifPage(NC_FEED.map((n) => ({ ...n, read: true })), 0)], act: async (pg) => { await pg.getByRole("button", { name: /^Unread/ }).click(); }, after: "No unread notifications." },
  { state: "notifications-load-more", route: NOTIFS, fixture: "4 rows and a next cursor (Load more)", ready: "ade_b", mocks: [notifPage(NC_FEED, 2, "c1")] },
  { state: "notifications-username-review-reinstated", route: NOTIFS, fixture: "username_review_decided, outcome reinstated (unread) + a read follow row", ready: "Your username review was approved.", mocks: [notifPage([notif(1, "username_review_decided", { usernameReview: { outcome: "reinstated" } }), NC_FEED[2]], 1)] },
  { state: "notifications-username-review-declined", route: NOTIFS, fixture: "username_review_decided, outcome declined (unread) + a read follow row", ready: "Your username review was decided.", mocks: [notifPage([notif(1, "username_review_decided", { usernameReview: { outcome: "declined" } }), NC_FEED[2]], 1)] },
  { state: "notifications-media-decisions", route: NOTIFS, fixture: "profile_image_rejected (avatar, cover) and post_media_rejected (image, video): the hold / rejection rows", ready: /wasn.t approved/, mocks: [notifPage(MEDIA_ROWS, 2)] },
  { state: "notifications-guardian-and-tournament", route: NOTIFS, fixture: "talents_feature_ask, tournament_player_added, tournament_consent_withdrawn, roster_invited, age_milestone", ready: /could be featured/, mocks: [notifPage(GUARDIAN_ROWS, 2)] },
  { state: "notifications-contest-rows", route: NOTIFS, fixture: "the eight Contest rows (week opens, votes closing, result, finalist, reveal, final result, upload reminder, win)", ready: /Week 2/, mocks: [notifPage(CONTEST_ROWS, 4)] },
  { state: "clubs-list", route: "/clubs", fixture: "five clubs, one joined", ready: "Riverside FC", mocks: [clubsList(CLUB_LIST)] },
  { state: "clubs-loading", route: "/clubs", how: "request held open", fixture: "GET /clubs never answers", ready: "Clubs", mocks: [get("/clubs", { hold: true })], after: /Loading clubs/ },
  { state: "clubs-error", route: "/clubs", fixture: "GET /clubs 500", ready: "Clubs", mocks: [get("/clubs", fail())], after: /Couldn.t load/ },
  { state: "clubs-empty", route: "/clubs", fixture: "GET /clubs returns no items", ready: "No clubs yet.", mocks: [clubsList([])] },
  { state: "clubs-filter-empty", route: "/clubs", how: "typed a filter that matches nothing", fixture: "GET /clubs?q=zzz returns no items", ready: "Riverside FC", mocks: [get("/clubs", (r) => ok({ items: r.url.searchParams.get("q") ? [] : CLUB_LIST, nextCursor: null }))], act: async (pg) => { await pg.locator("input.clubs-search__input").fill("zzzz"); }, after: "No clubs match that filter." },
  { state: "club-fan-page", route: FAN, fixture: "club-1, empty club feed, two members", ready: "Riverside FC", mocks: [get("/clubs/club-1", ok(CLUB_LIST[0])), NO_CLUB_FEED, MEMBERS] },
  { state: "club-fan-page-not-found", route: FAN, fixture: "GET /clubs/club-1 404", ready: /not found|doesn.t exist|can.t find|isn.t available/i, mocks: [get("/clubs/club-1", fail(404, "Not found")), NO_CLUB_FEED, MEMBERS] },
  { state: "club-fan-page-error", route: FAN, fixture: "GET /clubs/club-1 500", ready: /Couldn.t load this club/, mocks: [get("/clubs/club-1", fail()), NO_CLUB_FEED, MEMBERS] },
  { state: "club-fan-page-feed-error", route: FAN, fixture: "club loads; feed 500", ready: "Riverside FC", mocks: [get("/clubs/club-1", ok(CLUB_LIST[0])), get("/clubs/club-1/feed", fail()), MEMBERS], after: /load this club.s feed/ },
  { state: "club-picker-signup", route: "/signup/clubs", fixture: "five clubs from GET /clubs, none joined", ready: "Join a club", mocks: [clubsList(CLUB_LIST.map((c) => ({ ...c, joined: false })))] },
  { state: "club-picker-signup-error", route: "/signup/clubs", fixture: "GET /clubs 500", ready: "Join a club", mocks: [get("/clubs", fail())], after: /./ },
  { state: "club-picker-signup-loading", route: "/signup/clubs", how: "request held open", fixture: "GET /clubs never answers", ready: "Join a club", mocks: [get("/clubs", { hold: true })] },
  { state: "which-club-do-i-represent", route: "/settings/account/club-representation", fixture: "two joined clubs, represented club set to Lagos Lions", ready: /represent/i, mocks: [clubsList([clubItem(1, "Riverside FC", true), clubItem(2, "Lagos Lions", true)])] },
  { state: "which-club-do-i-represent-none-joined", route: "/settings/account/club-representation", fixture: "no joined clubs", ready: /represent/i, mocks: [clubsList([])] },
  { state: "search-trending", route: "/search", fixture: "empty query, default trending panels", ready: /Search for players, clubs, or posts above|Trends for you/, mocks: SEARCH_BITS },
];

suite("discovery", () => {
  it("captures the Search, Notification Centre and Clubs states", async () => {
    notCaptured("club-picker-profile-picker", "/signup/clubs is the only picker", "route does not exist: ClubPickerStep is mounted only by ClubPickerRoute (/signup/clubs); the profile has no club picker (the settings page is Which club do I represent)");
    await runAll(discoveryStates);
  }, 1800000);
});

// ---------------------------------------------------------------------------------------------------------
// Group 7: Terms, Privacy, Blog, Article (signed in) and removed content.
const art = (n: number, title: string, cover = false) => ({
  id: `art-${n}`,
  title,
  excerpt: "A short read on how grassroots clubs are getting more out of their weekends.",
  publishedAt: "2026-12-02T10:00:00.000Z",
  category: { id: "cat-1", name: "Grassroots", slug: "grassroots" },
  author: "Soccernity Editorial",
  coverImage: cover ? { url: "http://localhost:3000/media/cover.png", type: "image" } : null,
});
const ARTICLES = [art(1, "Five drills for a wet Sunday morning", true), art(2, "How a Sunday league club found its first sponsor", true), art(3, "Referees on the touchline: a short guide"), art(4, "Why your warm-up matters more than you think")];
const BLOG_BASE = [get("/categories", ok({ items: [{ id: "cat-1", name: "Grassroots", slug: "grassroots" }, { id: "cat-2", name: "Fitness", slug: "fitness" }], nextCursor: null }))];
const articlesList = (items: unknown[]) => get("/articles", ok({ items, nextCursor: null }));
const ARTICLE_BODY = "Warm up properly. Start light and build up.\n\nKeep the drills short, keep the groups small, and finish with a game.";
const fullArticle = (n: number, cover: boolean) => ({ ...art(n, ARTICLES[n - 1]?.title ?? "Article", cover), body: ARTICLE_BODY, images: [] });
const POST_COMMENTS = get("/posts/post-rem/comments", ok({
  items: [
    { id: "cm1", postId: "post-rem", authorId: ADE_ID, author: author(ADE_ID, "ade_b"), contentText: "Great drill, trying it on Saturday.", createdAt: POST_AT },
    { id: "cm2", createdAt: POST_AT, removedByModeration: true },
  ],
  nextCursor: null,
}));

const legalStates: StateDef[] = [
  { state: "terms-signed-in", route: "/terms", how: "signed in: the own header (initials, messages) instead of the logged-out one", fixture: "ME", ready: /Terms/, mocks: [] },
  { state: "privacy-signed-in", route: "/privacy", how: "signed in", fixture: "ME", ready: /Privacy/, mocks: [] },
  { state: "blog-results-signed-in", route: "/blog", fixture: "four articles, two with a cover image", ready: "Five drills for a wet Sunday morning", mocks: [...BLOG_BASE, articlesList(ARTICLES)] },
  { state: "blog-empty-signed-in", route: "/blog", fixture: "no articles", how: "the page shows only the hero and the search field: there is no empty-state line in the code", ready: /Enjoy the Game/, mocks: [...BLOG_BASE, articlesList([])] },
  { state: "blog-error-signed-in", route: "/blog", fixture: "GET /articles 500", ready: /Enjoy the Game/, mocks: [...BLOG_BASE, get("/articles", fail())], after: /Couldn.t load articles/ },
  { state: "article-signed-in", route: "/blog/art-3", how: "no cover image: the placeholder hero; related strip below", fixture: "article art-3 (no cover) + the list for the related cards", ready: "Referees on the touchline: a short guide", mocks: [...BLOG_BASE, get("/articles/art-3", ok(fullArticle(3, false))), articlesList(ARTICLES)] },
  { state: "article-hero-and-related-with-image", route: "/blog/art-1", how: "cover image on the hero and on two related cards", fixture: "article art-1 (cover) + related art-2 (cover), art-3, art-4", ready: "Five drills for a wet Sunday morning", mocks: [...BLOG_BASE, get("/articles/art-1", ok(fullArticle(1, true))), articlesList(ARTICLES)], after: "More Trending News" },
  { state: "article-not-found", route: "/blog/art-9", fixture: "GET /articles/art-9 404", ready: "Article not found", mocks: [...BLOG_BASE, get("/articles/art-9", fail(404, "Not found")), articlesList(ARTICLES)] },
  { state: "removed-post-notice", route: "/posts/post-rem", how: "the author opens a post a moderator removed", fixture: "GET /posts/post-rem answers the removedByModeration stub", ready: "Soccernity removed this post.", mocks: [get("/posts/post-rem", ok({ id: "post-rem", removedByModeration: true })), POST_COMMENTS] },
  { state: "removed-comment", route: "/posts/post-rem", how: "a thread where one comment was removed by a moderator", fixture: "post by ade_b with two comments, one a removed stub", ready: "This comment was removed by Soccernity", mocks: [get("/posts/post-rem", ok(mkPost(60, { id: "post-rem", authorId: ADE_ID, author: author(ADE_ID, "ade_b"), contentText: "Cone ladder, ten minutes, no excuses.", commentCount: 1 }))), POST_COMMENTS] },
];

suite("legal-blog", () => {
  it("captures the Terms, Privacy, Blog, Article and removed-content states", () => runAll(legalStates), 1800000);
});

// ---------------------------------------------------------------------------------------------------------
// Group 8: Accessibility, opt-out, Bants, Community narrow (web).
const A11Y = "/settings/display/accessibility";
const savePrefs = (motion: boolean, contrast: boolean) => async (pg: Page) => {
  await pg.addInitScript(([k, v]: string[]) => window.localStorage.setItem(k, v), ["soccernity.accessibility.v1", JSON.stringify({ motion, contrast })]);
};
const SIGNED_OUT = post("/auth/refresh", fail(401, "No session"));
const OPT_OUT_LINK = get("/auth/invitations/opt-out", ok({}));
const room = (n: number, name: string, joined = false) => ({ id: `room-${n}`, name, scopeType: "league", createdBy: KEMI_ID, status: "active", createdAt: POST_AT, memberCount: 18 + n, joined, description: "Match-day chat for the Sunday league.", topics: [] });
const roomList = (items: unknown[]) => get("/banter-rooms", ok({ items, nextCursor: null }));
const bantPost = mkPost(70, { id: "post-b1", authorId: ADE_ID, author: author(ADE_ID, "ade_b"), contentText: "Who is playing left back on Sunday?", banterRoomId: "room-1" });

const a11yStates: StateDef[] = [
  { state: "settings-accessibility-both-off", route: A11Y, how: "device reduced-motion query NOT emulated (with it on, Reduce motion shows as locked)", fixture: "localStorage empty", ready: /Reduce motion/i, widths: [1280], deviceMotionOff: true, mocks: [] },
  { state: "settings-accessibility-reduce-motion-on", route: A11Y, how: "Reduce motion saved on this device; device query not emulated", fixture: "localStorage soccernity.accessibility.v1 = {motion:true,contrast:false}", ready: /Reduce motion/i, widths: [1280], deviceMotionOff: true, init: savePrefs(true, false), mocks: [] },
  { state: "settings-accessibility-increase-contrast-on", route: A11Y, how: "Increase contrast saved on this device; device query not emulated", fixture: "localStorage soccernity.accessibility.v1 = {motion:false,contrast:true}", ready: /Increase contrast/i, widths: [1280], deviceMotionOff: true, init: savePrefs(false, true), mocks: [] },
  { state: "opt-out-done", route: "/invitations/opt-out?token=abc123", how: "Stop invitations pressed; POST answers 200. Signed out (an email recipient)", fixture: "GET opt-out 200, POST opt-out 200, refresh 401", ready: "Stop invitations from Soccernity?", mocks: [SIGNED_OUT, OPT_OUT_LINK, post("/auth/invitations/opt-out", ok({}))], act: async (pg) => { await pg.getByRole("button", { name: /Stop|Yes|Confirm/i }).first().click(); }, after: "You won't get invitations from Soccernity" },
  { state: "opt-out-ask", route: "/invitations/opt-out?token=abc123", how: "signed out", fixture: "GET opt-out 200, refresh 401", ready: "Stop invitations from Soccernity?", mocks: [SIGNED_OUT, OPT_OUT_LINK] },
  { state: "opt-out-invalid", route: "/invitations/opt-out?token=old", how: "signed out; the link is unknown (404)", fixture: "GET opt-out 404", ready: "This link is not valid", mocks: [SIGNED_OUT, get("/auth/invitations/opt-out", fail(404, "no"))] },
  { state: "opt-out-failed", route: "/invitations/opt-out?token=abc123", how: "signed out; Stop pressed, POST answers 500", fixture: "GET 200, POST 500", ready: "Stop invitations from Soccernity?", mocks: [SIGNED_OUT, OPT_OUT_LINK, post("/auth/invitations/opt-out", fail())], act: async (pg) => { await pg.getByRole("button", { name: /Stop|Yes|Confirm/i }).first().click(); }, after: /couldn.t do that just now/ },
  { state: "bants-list", route: "/banter", fixture: "three rooms, one joined; side rails (profile card, Trending News, Fixtures, Suggested) present", ready: "Sunday League Chat", mocks: [roomList([room(1, "Sunday League Chat", true), room(2, "Lagos Lions Fans"), room(3, "Left Backs United")]), get("/banter-rooms/mine", ok({ items: [room(1, "Sunday League Chat", true)], nextCursor: null }))] },
  { state: "bants-no-results", route: "/banter", how: "no rooms match (empty list)", fixture: "GET /banter-rooms empty", ready: /Bants|rooms/i, mocks: [roomList([]), get("/banter-rooms/mine", ok({ items: [], nextCursor: null }))] },
  { state: "bants-room", route: "/banter/room-1", how: "a room page (feed and composer); read as one of the no-rail Bants frames, see the report", fixture: "room-1 + room feed with one post", ready: "Sunday League Chat", mocks: [get("/banter-rooms/room-1", ok(room(1, "Sunday League Chat", true))), get("/banter-rooms/room-1/feed", ok(page([bantPost]))), get("/banter-rooms/room-1/posts", ok(page([bantPost])))] },
  { state: "bants-post-page", route: "/posts/post-b1", how: "a Bants post opened on its own page (the post page has no side rails)", fixture: "post-b1 with banterRoomId, one comment", ready: "Who is playing left back on Sunday?", mocks: [get("/posts/post-b1", ok(bantPost)), get("/posts/post-b1/comments", ok({ items: [{ id: "cm1", postId: "post-b1", authorId: KEMI_ID, author: author(KEMI_ID, "kemi_gk"), contentText: "Tolu, as always.", createdAt: POST_AT }], nextCursor: null }))] },
  { state: "community-narrow-820", route: "/community", how: "viewport 820 wide (one width only)", fixture: "feed with one post; trends and suggestions default", ready: "Midweek five-a-side", widths: [820], mocks: COMMUNITY_BASE },
];

suite("a11y-optout-bants", () => {
  it("captures the web Accessibility, opt-out, Bants and narrow Community states", () => runAll(a11yStates), 1800000);
});

// ---------------------------------------------------------------------------------------------------------
// Admin group (1280 only): needs the admin dev server on ADMIN_URL.
const rowDeactivate = (name: string) => async (pg: Page) => { await pg.getByRole("button", { name: `Deactivate account: ${name}` }).click(); };
const confirmDeactivate = async (pg: Page) => { await pg.getByRole("dialog").getByRole("button", { name: "Deactivate account" }).click(); };
const tinyPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const mediaAsset = (n: number) => ({ id: `m${n}`, uploaderId: ADM_ME, url: `${API_ORIGIN}/media/uploads/m${n}.png`, type: "image", size: 2048, createdAt: "2026-12-01T00:00:00Z" });
const upload = async (pg: Page, n: number) => { await pg.getByLabel("Choose an image file to upload").setInputFiles({ name: `photo-${n}.png`, mimeType: "image/png", buffer: tinyPng }); };
const A = (def: Omit<StateDef, "app" | "widths">): StateDef => ({ ...def, app: "admin", widths: [1280] });

const adminStates: StateDef[] = [
  A({ state: "admin-deactivate-removing", route: "/settings", how: "Deactivate account on Tola Bello's row, confirm pressed, PATCH held", fixture: "3 staff rows; PATCH /admin/staff/:id/status never answers", ready: "Tola Bello", viewportOnly: true, mocks: [patch(/^\/admin\/staff\/[^/]+\/status/, { hold: true })], act: async (pg) => { await rowDeactivate("Tola Bello")(pg); await confirmDeactivate(pg); }, after: "Deactivating…" }),
  A({ state: "admin-deactivate-error", route: "/settings", how: "confirm pressed, PATCH answers 500", fixture: "PATCH status 500", ready: "Tola Bello", viewportOnly: true, mocks: [patch(/^\/admin\/staff\/[^/]+\/status/, fail(500))], act: async (pg) => { await rowDeactivate("Tola Bello")(pg); await confirmDeactivate(pg); }, after: "Couldn’t deactivate the account" }),
  A({ state: "admin-deactivate-blocked-own", route: "/settings", how: "Deactivate account on the signed-in admin's own row (no request is sent)", fixture: "signed-in id equals the row id", ready: "Dayo Founder", viewportOnly: true, act: rowDeactivate("Dayo Founder"), after: "You can’t deactivate your own account" }),
  A({ state: "admin-deactivate-blocked-last-super-admin", route: "/settings", how: "confirm pressed on another super admin, PATCH answers 409", fixture: "PATCH status 409", ready: "Ngozi Eze", viewportOnly: true, mocks: [patch(/^\/admin\/staff\/[^/]+\/status/, fail(409, "last active super admin"))], act: async (pg) => { await rowDeactivate("Ngozi Eze")(pg); await confirmDeactivate(pg); }, after: "This is the last active super admin" }),
  A({ state: "admin-deactivate-done", route: "/settings", how: "confirm pressed, PATCH answers the updated row", fixture: "PATCH status 200 with accountStatus deactivated", ready: "Tola Bello", mocks: [patch(/^\/admin\/staff\/[^/]+\/status/, ok({ ...staffRow(ADM_TOLA, "Tola Bello", "editor"), accountStatus: "deactivated" }))], act: async (pg) => { await rowDeactivate("Tola Bello")(pg); await confirmDeactivate(pg); }, after: "Done" }),
  A({ state: "admin-article-images-no-rows", route: "/articles/new", fixture: "categories: News", ready: "0 of 5" }),
  A({ state: "admin-article-images-uploading", route: "/articles/new", how: "a file chosen, POST /admin/media/upload held", fixture: "upload never answers", ready: "0 of 5", mocks: [post("/admin/media/upload", { hold: true })], act: (pg) => upload(pg, 1), after: /Uploading photo-1/ }),
  A({ state: "admin-article-images-three-placed", route: "/articles/new", how: "three files uploaded, Insert in text pressed on each; no alt text yet so the Before you save line shows", fixture: "upload answers m1..m3", ready: "0 of 5", mocks: [post("/admin/media/upload", (() => { let n = 0; return () => ok(mediaAsset(++n)); })())],
    act: async (pg) => { for (const n of [1, 2, 3]) { await upload(pg, n); await pg.getByText(`Image ${n} of ${n}`).waitFor(); } for (const n of [1, 2, 3]) await pg.getByRole("button", { name: /Insert in text/ }).nth(n - 1).click(); },
    after: /Before you save/ }),
];

suite("admin", () => {
  it("captures the admin Deactivate dialog and Create article Images states", () => runAll(adminStates), 900000);
});

// ---------------------------------------------------------------------------------------------------------
// Group 9 (A20-A): the Competition, Which Club, Club Picker and profile states A19 left without a picture.
const ENTRY_ME = { entryId: "me1", sequence: 1, postId: "cp-mine", submittedAt: POST_AT, removed: false, predictions: [], score: null, rank: null };
const resultRows = (n: number, metric: "votes" | "accuracy" | null = "votes", youAt: number | null = null) =>
  Array.from({ length: n }, (_, i) => ({
    entryId: `r${i + 1}`,
    userId: youAt === i + 1 ? ME_ID : `u-${i + 1}`,
    publicName: youAt === i + 1 ? "sam_okafor" : ["ade_b", "kemi_gk", "tolu_wing", "chi_m", "sam_o", "jo_k"][i % 6],
    club: i % 2 === 0 ? { id: "club-1", name: "Riverside FC" } : null,
    rank: i + 1,
    score: metric === "accuracy" ? 100 - i * 8 : metric === "votes" ? null : 50 - i * 6,
    accuracy: metric === "accuracy" ? 92 - i * 7 : null,
    votes: metric === "votes" ? 40 - i * 7 : null,
  }));
const publishedWith = (results: unknown, over: Record<string, unknown> = {}) =>
  compGet(compDetail({ status: "published", canEnter: false, cannotEnterReason: "closed", publishedAt: POST_AT, results, ...over }));
const R_BASE = { metric: "votes", hasMore: false } as const;
const resultsMore = (n: number) => ({ ...R_BASE, items: resultRows(n), hasMore: true, mine: null });
const LB_RESULTS = "/leaderboard/competition-results";
const myPostsPage = (items: unknown[], next: string | null = null) => get("/competitions/my-posts", ok({ items, nextCursor: next }));
const ownPost = (n: number, text: string, over: Record<string, unknown> = {}) => ({ postId: `mp${n}`, contentText: text, createdAt: POST_AT, mediaUrls: [], media: [], mediaKinds: [], mediaSensitive: false, mediaState: "ready", inCompetition: false, ...over });
const ENTER_POSTS = [ownPost(1, "My commentary clip, take two."), ownPost(2, "Late edit, still checking.", { mediaState: "checking", mediaKinds: ["video"] })];
const pickAndContinue = async (pg: Page) => {
  await pg.getByText("My commentary clip, take two.").first().click();
  await pg.getByRole("button", { name: "Continue" }).click();
};
const confirmEntry = async (pg: Page) => {
  await pickAndContinue(pg);
  await pg.getByRole("button", { name: "Enter this post" }).click();
};
const ENTRY_POST = (reply: Resp | Handler) => post("/competitions/c-open/entries", reply);
const OPEN_ENTER = compGet(compDetail());
const PRED = (over: Record<string, unknown> = {}) => compDetail({ type: "prediction", mechanism: "accuracy", fixtures: compFixtures, ...over });
const predEntry = (preds: { matchId: string; homeGoals: number; awayGoals: number }[]) => ({ ...ENTRY_ME, postId: null, predictions: preds });
const VOTE_OPEN = compGet(compDetail({ status: "closed", votingOpen: true, votingClosesAt: "2026-12-14T18:00:00.000Z" }));
const voteEntry = (n: number, name: string, over: Record<string, unknown> = {}) => ({ ...compEntryItem(n, name), ...over });
const SENSITIVE_FILE = { mediaSensitive: true, mediaKinds: ["image"], media: [{ id: "vm1", kind: "image" }] };
const sensitiveEntry = voteEntry(1, "ade_b", { ...SENSITIVE_FILE, post: { id: "cp1", contentText: "Top bins from thirty yards.", mediaUrls: ["http://localhost:3000/media/uploads/s1.png"] } });
const checkingEntry = voteEntry(1, "sam_okafor", { mediaKinds: ["image"], media: [{ id: "vm2", kind: "image", viewUrl: "http://localhost:3000/media/uploads/own1.png" }], post: { id: "cp1", contentText: "My own take, still being checked.", mediaUrls: ["http://localhost:3000/media/uploads/own1.png"] } });
const showMore = async (pg: Page) => {
  await pg.getByRole("button", { name: "Show more" }).click();
  // The click scrolls the page; the shot is taken from the top so the fixed skip link stays off screen.
  await pg.evaluate(() => window.scrollTo(0, 0));
};
const clickVote = (name: string) => async (pg: Page) => { await pg.getByRole("button", { name: `Vote for ${name}` }).click(); };
const COMP_ERR_409 = { status: 409, json: { message: "Already voted", code: "competition_already_voted", votedEntryId: "ce1" } };

const competitionGapStates: StateDef[] = [
  // Results
  { state: "competition-results-placed", route: COMP, how: "published, the caller entered and placed 4th (commentary, votes); the 'You' row is tagged", fixture: "results with 6 rows, mine rank 4, myEntries one", ready: "December Commentary Challenge", mocks: [publishedWith({ ...R_BASE, items: resultRows(6, "votes", 4), mine: { entryId: "r4", rank: 4, score: null, accuracy: null, votes: 19 } }, { myEntries: [ENTRY_ME] })], after: /placed/i },
  { state: "competition-results-did-not-place", route: COMP, how: "published, the caller entered but has no rank", fixture: "myEntries one, results.mine.rank null", ready: "December Commentary Challenge", mocks: [publishedWith({ ...compResults, mine: { entryId: "r9", rank: null, score: null, accuracy: null, votes: 2 } }, { myEntries: [ENTRY_ME] })], after: "You entered but didn’t place." },
  { state: "competition-results-not-entered", route: COMP, how: "published, the caller has no entry (no own-result panel). Renders the same as competition-detail-published-results", fixture: "myEntries empty, results with 3 rows", ready: "December Commentary Challenge", mocks: [publishedWith(compResults)], after: /Results/ },
  { state: "competition-results-show-more", route: COMP, how: "published with a next page: the Show more button under the table", fixture: "6 rows, hasMore true", ready: "December Commentary Challenge", mocks: [publishedWith(resultsMore(6))], after: "Show more" },
  { state: "competition-results-show-more-loading", route: COMP, how: "Show more pressed, GET /leaderboard/competition-results held", fixture: "second page never answers", ready: "December Commentary Challenge", mocks: [publishedWith(resultsMore(6)), get(LB_RESULTS, { hold: true })], act: showMore, after: "Loading…" },
  { state: "competition-results-show-more-error", route: COMP, how: "Show more pressed, second page answers 500", fixture: "GET /leaderboard/competition-results 500", ready: "December Commentary Challenge", mocks: [publishedWith(resultsMore(6)), get(LB_RESULTS, fail())], act: showMore, after: "Couldn’t load more. Please try again." },
  { state: "competition-results-no-placings", route: COMP, how: "published with no placed entries", fixture: "results.items empty, mine null", ready: "December Commentary Challenge", mocks: [publishedWith({ ...R_BASE, items: [], mine: null })], after: "No placings in this competition." },
  { state: "competition-results-private-leaderboard", route: COMP, how: "published, leaderboardVisible false", fixture: "leaderboardVisible false", ready: "December Commentary Challenge", mocks: [publishedWith(compResults, { leaderboardVisible: false })], after: "Placings for this competition aren’t public." },
  { state: "competition-results-prediction-accuracy", route: COMP, how: "a Prediction competition: the metric column is Accuracy", fixture: "type prediction, metric accuracy, 5 rows, caller 2nd", ready: "December Commentary Challenge", mocks: [publishedWith({ metric: "accuracy", items: resultRows(5, "accuracy", 2), hasMore: false, mine: { entryId: "r2", rank: 2, score: 85, accuracy: 85, votes: null } }, { type: "prediction", mechanism: "accuracy", fixtures: compFixtures, myEntries: [predEntry([])] })], after: /accuracy/i },
  { state: "competition-results-hand-scored", route: COMP, how: "a competition scored by hand: no metric column", fixture: "metric null, 4 rows", ready: "December Commentary Challenge", mocks: [publishedWith({ metric: null, items: resultRows(4, null), hasMore: false, mine: null })], after: /Results/ },
  { state: "notifications-competition-rows", route: NOTIFS, how: "the three competition rows; each links to /competitions/:id", fixture: "competition_opens (unread), competition_results (unread), competition_placed (read)", ready: "October Commentary Cup", mocks: [notifPage([notif(1, "competition_opens", { competition: { id: "c-open", name: "December Commentary Challenge" } }), notif(2, "competition_results", { competition: { id: "c-past", name: "October Commentary Cup" } }), notif(3, "competition_placed", { competition: { id: "c-past", name: "October Commentary Cup" } }, true)], 2)] },
  // Detail
  { state: "competition-detail-prediction-not-entered", route: COMP, fixture: "prediction competition open with two fixtures, no entry yet (Predict now)", ready: "December Commentary Challenge", mocks: [compGet(PRED())] },
  // Predict
  { state: "competition-predict-rows", route: `${COMP}/predict`, how: "one entry, one pick saved (2-1), one match with no pick", fixture: "prediction competition, myEntries one with a pick on m1, limit reached", ready: "1 of 2 picks made", mocks: [compGet(PRED({ canEnter: false, cannotEnterReason: "limit_reached", myEntries: [predEntry([{ matchId: "m1", homeGoals: 2, awayGoals: 1 }])] }))] },
  { state: "competition-predict-rows-locked-voided", route: `${COMP}/predict`, how: "four matches: open with pick, no pick, locked with its saved pick, voided", fixture: "fixtures m1 to m4; m3 locked, m4 voided", ready: /picks made/, mocks: [compGet(PRED({ canEnter: false, cannotEnterReason: "limit_reached", fixtures: [...compFixtures, { ...compFixtures[0], matchId: "m3", homeTeamName: "Spurs", awayTeamName: "Wolves", locked: true }, { ...compFixtures[1], matchId: "m4", homeTeamName: "Brighton", awayTeamName: "Fulham", voided: true }], myEntries: [predEntry([{ matchId: "m1", homeGoals: 2, awayGoals: 1 }, { matchId: "m3", homeGoals: 0, awayGoals: 0 }])] }))] },
  { state: "competition-predict-loading", route: `${COMP}/predict`, how: "request held open", fixture: "GET competition never answers", ready: /Competition|Loading/, mocks: [get("/competitions/c-open", { hold: true })] },
  { state: "competition-predict-error", route: `${COMP}/predict`, fixture: "GET competition 500", ready: /Couldn.t load this page/, mocks: [get("/competitions/c-open", fail())] },
  { state: "competition-predict-not-eligible", route: `${COMP}/predict`, fixture: "notEligibleBecause age", ready: "December Commentary Challenge", mocks: [compGet(PRED({ canEnter: false, cannotEnterReason: "not_eligible", notEligibleBecause: "age" }))], after: /age group/ },
  // Enter
  { state: "competition-enter-confirm", route: `${COMP}/enter`, how: "a ready post chosen, Continue pressed", fixture: "my-posts: one ready, one checking", ready: "Continue", mocks: [OPEN_ENTER, myPostsPage(ENTER_POSTS)], act: pickAndContinue, after: "Enter this post" },
  { state: "competition-enter-youre-in", route: `${COMP}/enter`, how: "Enter this post pressed, POST entries answers 201", fixture: "POST /competitions/c-open/entries 201", ready: "Continue", mocks: [OPEN_ENTER, myPostsPage(ENTER_POSTS), ENTRY_POST({ status: 201, json: { entryId: "me2" } })], act: confirmEntry, after: "You’re in" },
  { state: "competition-enter-empty", route: `${COMP}/enter`, how: "no posts of the caller", fixture: "my-posts empty", ready: "You have no posts to enter yet.", mocks: [OPEN_ENTER, myPostsPage([])] },
  { state: "competition-enter-refused", route: `${COMP}/enter`, how: "Enter this post pressed, the server refuses (post already in a competition)", fixture: "POST entries 409 competition_post_already_entered", ready: "Continue", mocks: [OPEN_ENTER, myPostsPage(ENTER_POSTS), ENTRY_POST({ status: 409, json: { message: "no", code: "competition_post_already_entered" } })], act: confirmEntry, after: "That post is already in a competition." },
  { state: "competition-enter-loading", route: `${COMP}/enter`, how: "GET /competitions/my-posts held open", fixture: "my-posts never answers", ready: "December Commentary Challenge", mocks: [OPEN_ENTER, get("/competitions/my-posts", { hold: true })], after: /Loading/ },
  { state: "competition-enter-error", route: `${COMP}/enter`, fixture: "GET /competitions/my-posts 500", ready: "December Commentary Challenge", mocks: [OPEN_ENTER, get("/competitions/my-posts", fail())], after: "Couldn’t load your posts. Please try again." },
  { state: "competition-enter-closed", route: `${COMP}/enter`, fixture: "status closed, cannotEnterReason closed", ready: "Entries are closed.", mocks: [compGet(compDetail({ status: "closed", canEnter: false, cannotEnterReason: "closed" }))] },
  { state: "competition-enter-limit", route: `${COMP}/enter`, how: "one entry of mine, limit reached: the You’re in card and the limit note", fixture: "cannotEnterReason limit_reached, myEntries one with a post", ready: "You’re in", mocks: [compGet(compDetail({ canEnter: false, cannotEnterReason: "limit_reached", myEntries: [ENTRY_ME] }))], after: "You’ve used all your entries." },
  { state: "competition-enter-not-eligible", route: `${COMP}/enter`, fixture: "notEligibleBecause age", ready: "December Commentary Challenge", mocks: [compGet(compDetail({ canEnter: false, cannotEnterReason: "not_eligible", notEligibleBecause: "age" }))], after: /age group/ },
  // Vote
  { state: "competition-vote-sensitive", route: `${COMP}/vote`, how: "the entrant marks their media sensitive: the file stays blurred behind the cover until the viewer reveals it", fixture: "one entry, mediaSensitive true, an image", ready: "ade_b", mocks: [VOTE_OPEN, compEntries([sensitiveEntry, voteEntry(2, "kemi_gk")])], after: /Sensitive|Tap to view/i },
  { state: "competition-vote-still-checked", route: `${COMP}/vote`, how: "the caller's own entry whose file is not public yet (signed viewUrl)", fixture: "entry with media[0].viewUrl", ready: "sam_okafor", mocks: [VOTE_OPEN, compEntries([checkingEntry, voteEntry(2, "kemi_gk")])], after: "This file is still being checked." },
  { state: "competition-vote-move-offer", route: `${COMP}/vote`, how: "the caller voted ade_b; Vote on kemi_gk answers competition_already_voted: Move my vote here / Keep my vote", fixture: "callerVote ce1, POST votes 409 already voted", ready: "kemi_gk", mocks: [VOTE_OPEN, get("/competitions/c-open/entries", ok({ competitionId: "c-open", votingOpen: true, callerVote: "ce1", items: [compEntryItem(1, "ade_b"), compEntryItem(2, "kemi_gk")], nextCursor: null })), post("/competitions/c-open/votes", COMP_ERR_409)], act: clickVote("kemi_gk"), after: "You’ve already voted for another entry." },
  { state: "competition-vote-error", route: `${COMP}/vote`, how: "Vote pressed, POST votes answers 500: the line under the tile", fixture: "POST votes 500", ready: "kemi_gk", mocks: [VOTE_OPEN, compEntries([compEntryItem(1, "ade_b"), compEntryItem(2, "kemi_gk")]), post("/competitions/c-open/votes", fail())], act: clickVote("kemi_gk"), after: "Couldn’t update your vote. Please try again." },
  { state: "competition-vote-loading", route: `${COMP}/vote`, how: "GET /competitions/c-open/entries held open", fixture: "entries never answers", ready: "December Commentary Challenge", mocks: [VOTE_OPEN, get("/competitions/c-open/entries", { hold: true })], after: /Loading/ },
];

suite("competition-gaps", () => {
  it("captures the Competition Results, Predict, Enter and Vote gap states", () => runAll(competitionGapStates), 1800000);
});

// ---------------------------------------------------------------------------------------------------------
// Group 10 (A20-A): Which club do I represent, the Club Picker and the profile states.
const REP = "/settings/account/club-representation";
const REP_CLUBS = [clubItem(1, "Riverside FC", true), clubItem(2, "Lagos Lions", true)];
const meRepresenting = get(`/users/${ME_ID}`, ok({ ...ME, representedClub: { id: "club-1", name: "Riverside FC" } }));
const repBase = [clubsList(REP_CLUBS), meRepresenting];
const chooseLions = async (pg: Page) => { await pg.getByText("Lagos Lions", { exact: true }).click(); };
const saveRep = async (pg: Page) => { await chooseLions(pg); await pg.getByRole("button", { name: "Save represented club" }).click(); };
const REP_PATCH = `/users/${ME_ID}/represented-club`;
const PICK = "/signup/clubs";
const PICK_LIST = CLUB_LIST.map((c) => ({ ...c, joined: false }));
const pickBase = clubsList(PICK_LIST);
const joinFirst = async (pg: Page) => { await pg.getByRole("button", { name: "Join", exact: true }).first().click(); };
const MINOR_ME = get(`/users/${ME_ID}`, ok({ ...ME, isMinor: true, dateOfBirth: "2012-05-14", guardianContact: { label: "Guardian contact", email: "parent.sam@example.com" } }));
const REVEALED = contestCurrent(openContest({ phase: "final_live", calendarState: { kind: "final_live", revealedAt: "2026-09-25T00:00:00.000Z", endsAt: "2026-10-01T00:00:00.000Z" }, isAcceptingEntries: false }));

const clubProfileStates: StateDef[] = [
  { state: "which-club-changed-selection", route: REP, how: "Lagos Lions chosen while Riverside FC is the saved club: Save is enabled", fixture: "two joined clubs, represented club-1", ready: /represent/i, mocks: repBase, act: chooseLions, after: "Save represented club" },
  { state: "which-club-saving", route: REP, how: "Lagos Lions chosen, Save pressed, PATCH held", fixture: "PATCH represented-club never answers", ready: /represent/i, mocks: [...repBase, patch(REP_PATCH, { hold: true })], act: saveRep, after: "Saving…" },
  { state: "which-club-saved", route: REP, how: "Save pressed, PATCH answers 200", fixture: "PATCH represented-club 200 with Lagos Lions", ready: /represent/i, mocks: [...repBase, patch(REP_PATCH, ok({ representedClub: { id: "club-2", name: "Lagos Lions" } }))], act: saveRep, after: "Saved. You now represent Lagos Lions." },
  { state: "which-club-save-failed", route: REP, how: "Save pressed, PATCH answers 500 with no message in the body", fixture: "PATCH represented-club 500, body {}", ready: /represent/i, mocks: [...repBase, patch(REP_PATCH, { status: 500, json: {} })], act: saveRep, after: "Couldn't update your represented club (500)." },
  { state: "which-club-save-failed-network", route: REP, how: "Save pressed, the connection fails", fixture: "PATCH represented-club aborted", ready: /represent/i, mocks: [...repBase, patch(REP_PATCH, { abort: true })], act: saveRep, after: "Couldn't reach the Soccernity server." },
  { state: "which-club-load-failed", route: REP, fixture: "GET /clubs 500", ready: "Couldn't load your clubs.", mocks: [get("/clubs", fail()), meRepresenting] },
  // Club Picker
  { state: "club-picker-joined", route: PICK, how: "Join pressed on the first club, POST answers 200: the button reads Joined, Skip becomes Continue", fixture: "POST /clubs/club-1/join 200", ready: "Riverside FC", mocks: [pickBase, post("/clubs/club-1/join", ok({ clubId: "club-1", joined: true }))], act: joinFirst, after: "Continue to Soccernity" },
  { state: "club-picker-joining", route: PICK, how: "Join pressed, POST held", fixture: "POST join never answers", ready: "Riverside FC", mocks: [pickBase, post("/clubs/club-1/join", { hold: true })], act: joinFirst, after: "Joining…" },
  { state: "club-picker-join-failed", route: PICK, how: "Join pressed, POST answers 500: the line under the club", fixture: "POST join 500", ready: "Riverside FC", mocks: [pickBase, post("/clubs/club-1/join", fail())], act: joinFirst, after: /Couldn.t join/ },
  { state: "club-picker-verify-email", route: PICK, how: "Join pressed, POST answers 403 email_verification_required", fixture: "POST join 403 code email_verification_required", ready: "Riverside FC", mocks: [pickBase, post("/clubs/club-1/join", { status: 403, json: { message: "Verify your email", code: "email_verification_required" } })], act: joinFirst, after: /Verify your email address/ },
  { state: "club-picker-no-match", route: PICK, how: "a search typed that matches nothing", fixture: "GET /clubs?q=zzzz returns no items", ready: "Riverside FC", mocks: [get("/clubs", (r) => ok({ items: r.url.searchParams.get("q") ? [] : PICK_LIST, nextCursor: null }))], act: async (pg) => { await pg.locator("input.club-picker__search").fill("zzzz"); }, after: "No clubs match that filter." },
  { state: "club-picker-load-more-loading", route: PICK, how: "Load more pressed, the next page held", fixture: "GET /clubs with a cursor never answers", ready: "Load more", mocks: [get("/clubs", (r) => (r.url.searchParams.get("cursor") ? { hold: true } : ok({ items: PICK_LIST, nextCursor: "c1" })))], act: async (pg) => { await pg.getByRole("button", { name: "Load more" }).click(); }, after: "Loading…" },
  { state: "club-picker-no-clubs-yet", route: PICK, how: "the catalogue is empty and no search is typed", fixture: "GET /clubs returns no items", ready: "No clubs available yet.", mocks: [clubsList([])] },
  { state: "club-picker-search-focused", route: PICK, how: "keyboard focus on the search field", fixture: "five clubs, none joined", ready: "Riverside FC", mocks: [pickBase], act: (pg) => keyboardFocus(pg, "input.club-picker__search"), keepFocus: true },
  // Profile
  { state: "profile-own-minor-posts-populated", route: "/profile", how: "the own profile of a minor: the guardian contact line under the name", fixture: "ME isMinor + guardianContact, 3 posts", ready: "Guardian contact", mocks: [MINOR_ME, NO_PIN, ownPosts(THREE)] },
  { state: "profile-own-minor-posts-empty", route: "/profile", fixture: "ME isMinor + guardianContact, no posts", ready: "No posts yet.", mocks: [MINOR_ME, NO_PIN, ownPosts([])] },
  { state: "profile-own-minor-media-populated", route: "/profile", how: "Media tab", fixture: "ME isMinor + guardianContact, 2 media posts", ready: "Guardian contact", mocks: [MINOR_ME, NO_PIN, ownPosts(THREE), ownMedia(MEDIA_POSTS)], act: tabClick("Media"), after: "Goal from the weekend." },
  { state: "profile-own-minor-media-empty", route: "/profile", how: "Media tab", fixture: "ME isMinor + guardianContact, no media", ready: "Guardian contact", mocks: [MINOR_ME, NO_PIN, ownPosts(THREE), ownMedia([])], act: tabClick("Media"), after: "No photos or videos yet." },
  { state: "profile-own-pinned-final-entry-revealed", route: "/profile", how: "after the reveal: the pinned final entry is an ordinary card (counts and buttons on, no locked note)", fixture: "pinned-entry kind final + the post; /contest/current calendarState final_live", ready: "Pinned", mocks: [FINAL_PIN(ME_ID, "post-final"), get("/posts/post-final", ok(finalPost(ME_ID, "sam_okafor"))), REVEALED, ownPosts(THREE)] },
  { state: "profile-other-pinned-final-entry-revealed", route: `/users/${ADE_ID}`, how: "after the reveal: someone else's pinned final entry (calendarState final_live)", fixture: "ade_b + pinned-entry kind final + the post", ready: "Pinned", mocks: [otherProfile(), FINAL_PIN(ADE_ID, "post-final"), get("/posts/post-final", ok(finalPost(ADE_ID, "ade_b"))), REVEALED, adePosts(ADE_POSTS)] },
];

suite("club-profile-gaps", () => {
  it("captures the Which club, Club Picker and profile gap states", async () => {
    notCaptured("club-picker-confirmation", "/signup/clubs", "not rendered: ClubPickerStep has an optional confirmationMessage prop (the 'Account created' text above Join a club), but its only caller, ClubPickerRoute, does not pass it and RegisterStep no longer mounts the picker, so no route shows it (searched: grep -rn confirmationMessage apps/web/src). Open: is this a feature?");
    await runAll(clubProfileStates);
  }, 1800000);
});

// ---------------------------------------------------------------------------------------------------------
// A21-A (Decision Log #910, register Section 451): the three screenshot sets the INDEX lacked. No product code.
// Final week carousel hover / focus / single page, and the narrow Community layout at 1200 wide (the 1080 to 1279
// range, where CommunityPage.css drops the left column), with the Messages window collapsed and open.
const FINAL_LIVE = contestCurrent(openContest({ calendarState: { kind: "final_live", revealedAt: "2026-09-25T00:00:00.000Z", endsAt: "2026-10-01T00:00:00.000Z" }, isAcceptingEntries: false }));
const carouselOf = (names: string[]) => get("/contest/final-week/carousel", ok({ live: true, items: names.map((n, i) => carouselItem(i + 1, n)) }));
const FIVE = ["ade_b", "kemi_gk", "tolu_wing", "chi_m", "sam_o"];
const CONVERSATIONS = get(/^\/conversations/, ok(page([
  { id: "cv1", otherParticipant: { id: ADE_ID, publicName: "ade_b" }, lastMessageAt: POST_AT, createdAt: POST_AT, lastMessage: { contentText: "See you at 9 on Sunday?", senderId: ADE_ID, sentAt: POST_AT }, unreadCount: 1 },
  { id: "cv2", otherParticipant: { id: KEMI_ID, publicName: "kemi_gk" }, lastMessageAt: POST_AT, createdAt: POST_AT, lastMessage: { contentText: "Thanks, I will bring the bibs.", senderId: ME_ID, sentAt: POST_AT }, unreadCount: 0 },
])));
const openMessages = async (pg: Page) => {
  await pg.locator(".msg-bar").click();
};

const leftoverStates: StateDef[] = [
  { state: "final-week-carousel-hover", route: "/community", how: "the mouse over the first tile of the final week carousel (hover rule: thumbnail border and card shadow, name underlined). 390 is a desktop browser at phone width: a real phone has no hover", fixture: "final-week/carousel live true, 5 items; feed with 1 post", ready: "Midweek five-a-side", mocks: [...COMMUNITY_BASE, FINAL_LIVE, carouselOf(FIVE)], after: "ade_b", act: async (pg) => { await pg.locator(".fwc__tile-link").first().hover(); }, keepFocus: true, notes: "the shot is taken with the pointer still over the tile" },
  { state: "final-week-carousel-focus", route: "/community", how: "keyboard focus (Tab) on the first tile of the final week carousel: the focus ring", fixture: "final-week/carousel live true, 5 items; feed with 1 post", ready: "Midweek five-a-side", mocks: [...COMMUNITY_BASE, FINAL_LIVE, carouselOf(FIVE)], after: "ade_b", act: (pg) => keyboardFocus(pg, ".fwc__tile-link"), keepFocus: true },
  { state: "final-week-carousel-single-page", route: "/community", how: "final week live with three finalists or fewer: one page (both arrows disabled, no page dots, 'Showing 1 to 3 of 3 finalists')", fixture: "final-week/carousel live true, 3 items; feed with 1 post", ready: "Midweek five-a-side", mocks: [...COMMUNITY_BASE, FINAL_LIVE, carouselOf(FIVE.slice(0, 3))], after: "Showing 1 to 3 of 3 finalists" },
  { state: "community-narrow-1200", route: "/community", how: "viewport 1200 wide (the 1080 to 1279 range: left column hidden, centre and right rail), signed in, the Messages window collapsed (its default: the Messages bar bottom right). The shot is the viewport, not the full page, so the fixed bar sits where it does on screen", fixture: "feed with one post; trends and suggestions default; two conversations (one unread)", ready: "Midweek five-a-side", widths: [1200], viewportOnly: true, mocks: [...COMMUNITY_BASE, CONVERSATIONS], notes: "the window cannot be absent when signed in: collapsed is the closest to 'without the Messages window'. 390 is not taken: the window is desktop only" },
  { state: "community-narrow-1200-messages-open", route: "/community", how: "viewport 1200 wide, signed in, the Messages bar pressed: the floating Messages window open over the right rail", fixture: "feed with one post; two conversations (one unread)", ready: "Midweek five-a-side", widths: [1200], viewportOnly: true, mocks: [...COMMUNITY_BASE, CONVERSATIONS], act: openMessages, after: "See you at 9 on Sunday?" },
];

suite("a21-leftovers", () => {
  it("captures the final week carousel hover, focus and single page, and the Community 1200 layout", () => runAll(leftoverStates), 1800000);
});

// ---------------------------------------------------------------------------------------------------------
// A22-A (Decision Log #912, register Section 453): the Muted accounts list's second page. No product code.
// "Load more" shows when the server returns a next cursor; the page-two request is the one with ?cursor=.
const MUTED_ROUTE = "/settings/notifications/muted-accounts";
const MUTED_ONE = ["tobi_9", "ada_1", "kemi_gk", "chi_m", "Soccernity member"].map((n, i) => ({ id: `mu-${i + 1}`, publicName: n }));
const mutesPage = (second: (r: Req) => Resp | Promise<Resp>) =>
  get(`/users/${ME_ID}/mutes`, (r) => (r.url.searchParams.get("cursor") ? second(r) : ok(page(MUTED_ONE, "mc1"))));
// Pressing the button scrolls the page a little; back to the top so the fixed top loading bar and skip link are not drawn offset in the full-page shot.
const pressLoadMore = async (pg: Page) => {
  await pg.getByRole("button", { name: "Load more" }).click();
};
const toTop = (pg: Page) => pg.evaluate(() => window.scrollTo(0, 0));

const mutedLoadMoreStates: StateDef[] = [
  { state: "muted-accounts-load-more", route: MUTED_ROUTE, how: "page one of the muted list shown: five rows and Load more (the server returned a next cursor)", fixture: "GET /users/:id/mutes returns 5 people and nextCursor mc1; notification-settings all off", ready: "Load more", mocks: [notifSettings({}), mutesPage(() => ok(page([])))] },
  { state: "muted-accounts-load-more-loading", route: MUTED_ROUTE, how: "Load more pressed, the page-two request held open", fixture: "GET /users/:id/mutes?cursor=mc1 never answers", ready: "Load more", mocks: [notifSettings({}), mutesPage(() => ({ hold: true }))], act: async (pg) => { await pressLoadMore(pg); await pg.getByRole("button", { name: "Load more" }).waitFor({ state: "hidden" }); await toTop(pg); } },
  { state: "muted-accounts-load-more-failed", route: MUTED_ROUTE, how: "Load more pressed, the page-two request answers 500: page one stays, the one-line error and Try again", fixture: "GET /users/:id/mutes?cursor=mc1 answers 500", ready: "Load more", mocks: [notifSettings({}), mutesPage(() => fail())], act: async (pg) => { await pressLoadMore(pg); await waitFor(pg, /Couldn.t load the people/); await toTop(pg); } },
];

suite("a22-muted-load-more", () => {
  it("captures the Muted accounts Load more, loading and failed states", () => runAll(mutedLoadMoreStates), 600000);
});
