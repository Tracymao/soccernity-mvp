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
  /** A25-A: the Figma frame id(s) this state is drawn in, where known. */
  figma?: string;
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
  /** A25-A: the Figma frame id(s) for this state, for the INDEX column. */
  figma?: string;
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
    figma: def.figma,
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

function notCaptured(state: string, route: string, reason: string, figma?: string) {
  rows.set(state, { state, files: [], route, fixture: "—", notes: reason, status: "not-captured", figma });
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
    "Generated by `apps/web/src/pages/pagesSweepStates.test.ts` (A19-A, Decision Log #896; A20-A, Decision Log #903; A21-A, Decision Log #910; A22-A, Decision Log #912; A25-A, Decision Log #921 adds the Figma frame column). One state, one file per width. States that could not be reached are listed with the reason and have no file.",
    "",
    "| State | File(s) | Route or how it was reached | Fixture | Notes | Figma frame |",
    "| --- | --- | --- | --- | --- | --- |",
    ...list.map(
      (r) =>
        `| ${esc(r.state)} | ${r.files.length ? r.files.map((f) => `\`${f}\``).join(", ") : "none"} | ${esc(r.route)} | ${esc(r.fixture)} | ${esc(
          r.status === "not-captured" ? `NOT CAPTURED: ${r.notes}` : r.notes,
        )} | ${r.figma ? esc(r.figma) : ""} |`,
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
      if (process.env.SWEEP_DEBUG) console.log((e as Error).message.slice(0, 1500));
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

// =========================================================================================================
// A25-A (Decision Log #921, register Section 462): the admin Tournaments, Competition manage and the Sports Hub / Match Centre
// states the Figma rounds A24-A and A23-B could not compare against. No product code. Admin states are 1280, plus 640 where the
// brief lists it. The tournament name and the two teams follow the Riverside Community Cup frames so the Figma builder compares
// like with like. Every API answer here is invented in this file; refusal wording in the mocks is a stand-in for the API's own.
// =========================================================================================================
const AW = (def: Omit<StateDef, "app" | "widths">): StateDef => ({ ...def, app: "admin", widths: [1280, 640] });

// ---- Riverside Community Cup fixtures ----
const RT = "t-riverside";
const RT_BASE = `/admin/tournaments/${RT}`;
const rtCounts = (submitted = 0, approved = 0) => ({ submitted, approved, rejected: 0, withdrawn: 0 });
const SET_NONE = { groupCount: null, groupSize: null, qualifiersPerGroup: null, bestRunnersUp: null, qualifiersPerArea: null, legs: null, pointsWin: null, pointsDraw: null, pointsLoss: null, tieBreakers: null, walkoverScore: null, matchLengthMinutes: null, seedingMode: null };
const SET_RESOLVED = { groupCount: null, groupSize: 4, qualifiersPerGroup: 2, bestRunnersUp: 0, qualifiersPerArea: 1, legs: 1, pointsWin: 3, pointsDraw: 1, pointsLoss: 0, tieBreakers: ["goal_difference", "goals_for"], walkoverScore: 3, matchLengthMinutes: null, seedingMode: "random" };
const ALL_TIE = ["goal_difference", "goals_for", "head_to_head_points", "head_to_head_goal_difference", "wins", "fewest_goals_against"];
const rtStage = (over: Record<string, unknown> = {}, settings: Record<string, unknown> = {}) => ({ id: "s-groups", name: "Group stage", scope: "per_area", format: "groups_knockout", status: "pending", position: 0, settings: { ...SET_NONE, ...settings }, resolvedSettings: SET_RESOLVED, ...over });
const rtKnockout = (over: Record<string, unknown> = {}, settings: Record<string, unknown> = {}) => ({ id: "s-ko", name: "Knockout", scope: "overall", format: "knockout", status: "pending", position: 1, settings: { ...SET_NONE, ...settings }, resolvedSettings: { ...SET_RESOLVED, tieBreakers: [] }, ...over });
const rtTournament = (over: Record<string, unknown> = {}) => ({
  id: RT, name: "Riverside Community Cup", country: "GB", regionName: "Riverside State", timezone: "Europe/London", areaLabel: "Area", maxAgeYears: 17,
  status: "open", startDate: "2027-03-14", registrationClosedAt: null, registrationOpen: true, showPlayerNames: false,
  teamSheetMax: null, teamSheetClosesMinutesBefore: null, disputeWindowHours: null, excludeWithdrawnFromTables: false,
  createdAt: "2026-12-01T10:00:00.000Z", updatedAt: "2026-12-01T10:00:00.000Z", cancelledAt: null,
  areas: [{ id: "a-n", name: "North", position: 0, entryCounts: rtCounts(2, 5) }, { id: "a-c", name: "Central", position: 1, entryCounts: rtCounts(1, 4) }, { id: "a-s", name: "South", position: 2, entryCounts: rtCounts(0, 3) }],
  stages: [rtStage(), rtKnockout()],
  entryCounts: rtCounts(3, 12),
  ...over,
});
const rtGet = (t: unknown) => get(RT_BASE, typeof t === "function" ? (t as Handler) : ok(t));
const RT_RUNNING = rtTournament({ status: "running", registrationOpen: false, stages: [rtStage({ status: "running" }), rtKnockout()] });
const RT_FINISHED = rtTournament({ status: "finished", registrationOpen: false, stages: [rtStage({ status: "finished" }), rtKnockout({ status: "finished" })] });
const PATCH_STAGE = (reply: Resp | Handler) => patch(/^\/admin\/tournaments\/t-riverside\/stages\/[^/]+$/, reply);
const ADMIN_AS = (role: string) => [
  post("/admin/auth/refresh", () => ok({ accessToken: admJwt(ADM_ME, role) })),
  get("/admin/profile", ok({ ...ADMIN_ME, role })),
];

// ---- 1a. Stage settings (Detail page, `StageSettingsPanel`) ----
const fillField = (label: string, value: string, nth = 0) => async (pg: Page) => { await pg.getByLabel(label).nth(nth).fill(value); };
const saveStage = async (pg: Page) => { await pg.getByRole("button", { name: "Save stage settings" }).first().click(); };
const STAGE_READY = "Group stage: match settings";
const SETTINGS_ROUTE = `/tournaments/${RT}`;
const stageSet = (settings: Record<string, unknown>) => rtGet(rtTournament({ stages: [rtStage({}, settings), rtKnockout()] }));
const FIG_STAGE = "7853, 7845, 7846, 7848, 7843, 7880 (admin Tournaments frame set; per-state mapping not recorded in the brief)";

const stageSettingsStates: StateDef[] = [
  AW({ state: "admin-stage-settings-editable", route: SETTINGS_ROUTE, how: "Tournament detail, stage cards: a group stage (per area) and an overall knockout stage, nothing set (placeholders show the API's defaults)", fixture: "Riverside Community Cup, open; stage settings all null, resolvedSettings 4 per group, 2 through, 3/1/0", ready: STAGE_READY, mocks: [rtGet(rtTournament())], notes: "Also the Tournament settings OFF state: the Match settings card below shows No limit / Until a result is entered / Managers cannot dispute (same page, so one shot).", figma: FIG_STAGE }),
  AW({ state: "admin-stage-settings-values-set", route: SETTINGS_ROUTE, how: "group stage with values set, a custom tie-break order and 'Set by hand' seeding; knockout with legs 2", fixture: "settings groupCount 4, groupSize 5, qualifiersPerGroup 2, bestRunnersUp 2, points 3/1/0, tieBreakers three codes, seeding manual", ready: STAGE_READY, mocks: [rtGet(rtTournament({ stages: [rtStage({}, { groupCount: 4, groupSize: 5, qualifiersPerGroup: 2, bestRunnersUp: 2, legs: 1, pointsWin: 3, pointsDraw: 1, pointsLoss: 0, walkoverScore: 3, matchLengthMinutes: 40, seedingMode: "manual", tieBreakers: ["head_to_head_points", "goal_difference", "goals_for"] }), rtKnockout({}, { legs: 2, matchLengthMinutes: 60 })] }))], figma: FIG_STAGE }),
  AW({ state: "admin-stage-settings-knockout-per-area", route: SETTINGS_ROUTE, how: "a per-area knockout stage: the 'Go through from each area' field and no tie-break list", fixture: "one stage, scope per_area, format knockout", ready: "Area knockout: match settings", mocks: [rtGet(rtTournament({ stages: [rtKnockout({ id: "s-area-ko", name: "Area knockout", scope: "per_area", position: 0 })] }))], figma: FIG_STAGE }),
  AW({ state: "admin-stage-settings-tiebreak-all-options", route: SETTINGS_ROUTE, how: "all six tie-break codes the code offers, in a custom order, with the move up / move down / Remove controls", fixture: "settings.tieBreakers = goal_difference, goals_for, head_to_head_points, head_to_head_goal_difference, wins, fewest_goals_against", ready: STAGE_READY, mocks: [stageSet({ tieBreakers: ALL_TIE })], figma: FIG_STAGE }),
  AW({ state: "admin-stage-settings-tiebreak-default-off", route: SETTINGS_ROUTE, how: "'Use the default order' unticked: the list starts from the API's resolved order", fixture: "settings.tieBreakers null; the tick box is cleared by hand", ready: STAGE_READY, mocks: [rtGet(rtTournament())], act: async (pg) => { await pg.getByLabel("Use the default order").first().uncheck(); }, after: "Goal difference" }),
  AW({ state: "admin-stage-settings-seeding-options", route: SETTINGS_ROUTE, how: "the Seeding select shown expanded (size=4 set in the page by the runner, because a headless browser does not draw the native drop-down): Default (Random draw), Random draw, Order of entry, Set by hand", fixture: "all stage settings null", ready: STAGE_READY, mocks: [rtGet(rtTournament())], notes: "APPROXIMATION: the native select popup is not captured by headless Chrome, so the list box form (size=4) is shown. The options and their words are the product's; the box chrome is not.", act: async (pg) => { await pg.locator("select").first().evaluate((el: HTMLSelectElement) => { el.size = 4; }); }, figma: FIG_STAGE }),
  AW({ state: "admin-stage-settings-locked", route: SETTINGS_ROUTE, how: "'Number of groups' changed to 4, Save pressed, PATCH answers 409 stage_settings_locked_by_fixtures: the locked note and the API's words", fixture: "PATCH stage 409 with code stage_settings_locked_by_fixtures", ready: STAGE_READY, mocks: [rtGet(rtTournament()), PATCH_STAGE({ status: 409, json: { message: "Matches already exist for this stage, so the number of groups can’t change.", code: "stage_settings_locked_by_fixtures" } })], act: async (pg) => { await fillField("Number of groups", "4")(pg); await saveStage(pg); }, after: "Matches already exist for this stage", figma: FIG_STAGE }),
  AW({ state: "admin-stage-settings-field-error", route: SETTINGS_ROUTE, how: "'Teams per group' set to 'abc' and 'Points for a win' to 99, Save pressed: the inline errors (no request is sent)", fixture: "no PATCH is answered", ready: STAGE_READY, mocks: [rtGet(rtTournament())], act: async (pg) => { await fillField("Teams per group", "abc")(pg); await fillField("Points for a win", "99")(pg); await saveStage(pg); }, after: "Enter a whole number from 2 to 64", figma: FIG_STAGE }),
  AW({ state: "admin-stage-settings-refused", route: SETTINGS_ROUTE, how: "Save pressed, PATCH answers 400 with the API's words (the error callout)", fixture: "PATCH stage 400", ready: STAGE_READY, mocks: [rtGet(rtTournament()), PATCH_STAGE(fail(400, "Qualifiers can’t be more than the teams in a group."))], act: async (pg) => { await fillField("Go through from each group", "6")(pg); await saveStage(pg); }, after: "Qualifiers can’t be more than", figma: FIG_STAGE }),
  AW({ state: "admin-stage-settings-saving", route: SETTINGS_ROUTE, how: "Save pressed, PATCH held: the button reads 'Saving…'", fixture: "PATCH stage never answers", ready: STAGE_READY, mocks: [rtGet(rtTournament()), PATCH_STAGE({ hold: true })], act: async (pg) => { await fillField("Number of groups", "4")(pg); await saveStage(pg); }, after: "Saving…", figma: FIG_STAGE }),
  AW({ state: "admin-stage-settings-saved", route: SETTINGS_ROUTE, how: "Save pressed, PATCH answers, the tournament is read again with the SAME settings (see the report: when the read-back differs the card remounts and the line is lost)", fixture: "PATCH 200; GET tournament returns unchanged settings", ready: STAGE_READY, mocks: [rtGet(rtTournament()), PATCH_STAGE(ok({}))], act: async (pg) => { await fillField("Number of groups", "4")(pg); await saveStage(pg); }, after: "Saved.", notes: "The 'Saved.' line is only visible while the read-back settings equal the old ones (the card's key includes the settings). Shot: read-back unchanged.", figma: FIG_STAGE }),
];

// ---- 1b. Tournament settings (Detail page, `TournamentSettingsPanel`) ----
const TS_READY = "Largest team sheet";
const tsRadio = (title: string, n: number) => async (pg: Page) => { await pg.locator("fieldset", { hasText: title }).getByRole("radio").nth(n).check(); };
const saveTs = async (pg: Page) => { await pg.getByRole("button", { name: "Save settings" }).click(); };
const FIG_TS = "7853 (tournament settings; per-state mapping not recorded in the brief)";
const tournamentSettingsStates: StateDef[] = [
  AW({ state: "admin-tournament-settings-values-set", route: SETTINGS_ROUTE, how: "all three on: 18 players, closes 60 minutes before kick-off, 48 hours to dispute", fixture: "teamSheetMax 18, teamSheetClosesMinutesBefore 60, disputeWindowHours 48", ready: TS_READY, mocks: [rtGet(rtTournament({ teamSheetMax: 18, teamSheetClosesMinutesBefore: 60, disputeWindowHours: 48 }))], figma: FIG_TS }),
  AW({ state: "admin-tournament-settings-field-error", route: SETTINGS_ROUTE, how: "'Limit to' chosen, 150 typed, Save pressed: the inline bound message (no request is sent)", fixture: "no PATCH is answered", ready: TS_READY, mocks: [rtGet(rtTournament())], act: async (pg) => { await tsRadio("Largest team sheet", 1)(pg); await pg.getByLabel("Largest team sheet value").fill("150"); await saveTs(pg); }, after: "Enter a whole number from 1 to 99.", figma: FIG_TS }),
  AW({ state: "admin-tournament-settings-refused", route: SETTINGS_ROUTE, how: "Dispute window set to 48, Save pressed, PATCH answers 400 with the API's words", fixture: "PATCH tournament 400", ready: TS_READY, mocks: [rtGet(rtTournament()), patch(RT_BASE, fail(400, "The dispute window can’t be shorter than the longest match."))], act: async (pg) => { await tsRadio("Dispute window", 1)(pg); await pg.getByLabel("Dispute window value").fill("48"); await saveTs(pg); }, after: "The dispute window can’t be shorter", figma: FIG_TS }),
  AW({ state: "admin-tournament-settings-saving", route: SETTINGS_ROUTE, how: "Save pressed, PATCH held: 'Saving…'", fixture: "PATCH tournament never answers", ready: TS_READY, mocks: [rtGet(rtTournament()), patch(RT_BASE, { hold: true })], act: async (pg) => { await tsRadio("Dispute window", 1)(pg); await pg.getByLabel("Dispute window value").fill("48"); await saveTs(pg); }, after: "Saving…", figma: FIG_TS }),
  AW({ state: "admin-tournament-settings-saved", route: SETTINGS_ROUTE, how: "Save pressed, PATCH answers and the tournament is read again with the new value: 'Saved.'", fixture: "GET tournament answers the old value first and 48 hours after the PATCH", ready: TS_READY, mocks: (() => { let saved = false; return [post("/admin/auth/refresh", () => { saved = false; return ok({ accessToken: admJwt(ADM_ME, "superadmin") }); }), get(RT_BASE, () => ok(rtTournament(saved ? { disputeWindowHours: 48 } : {}))), patch(RT_BASE, () => { saved = true; return ok({}); })]; })(), act: async (pg) => { await tsRadio("Dispute window", 1)(pg); await pg.getByLabel("Dispute window value").fill("48"); await saveTs(pg); }, after: "Saved.", figma: FIG_TS }),
];

// ---- 1c. One match: enter and correct a result, resolve, confirm, reopen, team sheets ----
const RM = "m-northgate-millside";
const MPATH = `${RT_BASE}/matches/${RM}`;
const NORTHGATE = { entryId: "e-ng", teamId: "team-ng", teamName: "Northgate Rovers", areaName: "North", slot: null };
const MILLSIDE = { entryId: "e-ms", teamId: "team-ms", teamName: "Millside United", areaName: "Central", slot: null };
const rmStaff = (over: Record<string, unknown> = {}) => ({
  id: RM, stageId: "s-groups", stageName: "Group stage", areaId: "a-n", areaName: "North", groupLabel: "Group A", round: 1, roundLabel: null, matchNumber: 7, tieNumber: null, leg: null,
  home: NORTHGATE, away: MILLSIDE, scheduledAt: "2027-03-14T10:00:00.000Z", venueName: "Riverside Park", status: "scheduled", published: true, publishedAt: "2026-12-05T10:00:00.000Z",
  mustHaveWinner: false, result: null, resultEnteredAt: null, confirmedAt: null, createdAt: "2026-12-01T10:00:00.000Z", updatedAt: "2026-12-01T10:00:00.000Z", ...over,
});
const sheetP = (id: string, name: string, shirt: number | null, clearance = "cleared") => ({ tournamentPlayerId: id, publicName: name, username: name, shirtNumber: shirt, clearance });
const SHEETS = { home: [sheetP("p1", "Skipper_9", 9), sheetP("p2", "Wing_Back", 3), sheetP("p3", "Late_Joiner", null, "consent_withdrawn")], away: [sheetP("p4", "Keeper_1", 1), sheetP("p5", "Number_Ten", 10)] };
const HIST = [{ action: "tournament.match_created", at: "2026-12-01T10:00:00.000Z", notes: null }, { action: "tournament.match_published", at: "2026-12-05T10:00:00.000Z", notes: null }];
const rmDetail = (over: Record<string, unknown> = {}) => ({ ...rmStaff(), timezone: "Europe/London", reopenImpact: null, teamSheets: SHEETS, goals: [], dispute: null, staffNote: null, history: HIST, ...over });
const PLAYED_21 = { type: "played", homeScore: 2, awayScore: 1, homePenalties: null, awayPenalties: null, winner: "home" };
const ENTERED = (over: Record<string, unknown> = {}) => rmDetail({ status: "result_entered", result: PLAYED_21, resultEnteredAt: "2027-03-14T12:05:00.000Z", history: [...HIST, { action: "tournament.match_result_entered", at: "2027-03-14T12:05:00.000Z", notes: null }], ...over });
const CONFIRMED = rmDetail({ status: "confirmed", result: PLAYED_21, confirmedAt: "2027-03-14T13:00:00.000Z", history: [...HIST, { action: "tournament.match_result_entered", at: "2027-03-14T12:05:00.000Z", notes: null }, { action: "tournament.match_confirmed", at: "2027-03-14T13:00:00.000Z", notes: null }] });
const DEPENDENT = (hasResult: boolean) => rmDetail({ ...CONFIRMED, ...KO, matchNumber: 31, tieNumber: 3, reopenImpact: { matchNumber: 36, roundLabel: "Semi-final", winnerName: "Northgate Rovers", hasResult } });
const DISPUTED = rmDetail({ status: "disputed", result: PLAYED_21, dispute: { disputedAt: "2027-03-14T14:20:00.000Z", note: "Our second goal was an own goal, not Number_Ten’s.", resolvedAt: null, resolutionNote: null } });
const KO = { stageId: "s-ko", stageName: "Knockout", areaId: null, areaName: null, groupLabel: null, round: 1, roundLabel: "Quarter-final", matchNumber: 3, mustHaveWinner: true };
const rmGet = (d: unknown, tournament: unknown = RT_RUNNING) => [rtGet(tournament), get(MPATH, ok(d))];
const RESULT_POST = (reply: Resp | Handler) => post(`${MPATH}/result`, reply);
const MATCH_READY = "Northgate Rovers v Millside United";
const goEnter = async (pg: Page) => { await pg.getByRole("button", { name: "Enter result" }).click(); await pg.getByText("Enter the result").waitFor(); };
const score = (home: string, away: string) => async (pg: Page) => { await pg.getByLabel("Northgate Rovers score").fill(home); await pg.getByLabel("Millside United score").fill(away); };
const pens = (home: string, away: string) => async (pg: Page) => { await pg.getByLabel("Northgate Rovers penalties").fill(home); await pg.getByLabel("Millside United penalties").fill(away); };
const submitResult = (label = "Save result") => async (pg: Page) => { await pg.getByRole("button", { name: label, exact: true }).click(); };
const addScorer = async (pg: Page) => { await pg.getByRole("button", { name: "Add a scorer" }).click(); };
const goalRow = (i: number, o: { side?: "home" | "away"; player?: string; minute?: string; own?: boolean }) => async (pg: Page) => {
  const row = pg.getByTestId("goal-row").nth(i);
  if (o.side) await row.getByLabel("Goal for").selectOption(o.side);
  if (o.player) await row.getByLabel("Scorer").selectOption({ label: o.player });
  if (o.minute) await row.getByLabel("Minute").fill(o.minute);
  if (o.own) await row.getByLabel("Own goal").check();
};
const seq = (...steps: Array<(pg: Page) => Promise<void>>) => async (pg: Page) => { for (const s of steps) await s(pg); };
const addScorers = (n: number) => async (pg: Page) => { for (let i = 0; i < n; i++) await addScorer(pg); };
const FIG_RESULT = "7853, 7845, 7846, 7848, 7843, 7880 (admin Tournaments frame set; per-state mapping not recorded in the brief)";
const enterStart = seq(goEnter);
const R = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma"> & { ready?: string | RegExp }): StateDef => AW({ ready: MATCH_READY, figma: FIG_RESULT, ...def });

const resultStates: StateDef[] = [
  R({ state: "admin-match-scheduled-team-sheets", route: `/tournaments/${RT}/matches/${RM}`, how: "a scheduled match: the action row, the facts and the Team sheets card with both sheets (one player withdrawn); each player has the 'Emergency contact' link", fixture: "match 7, Group A, two sheets (3 and 2 players)", mocks: rmGet(rmDetail()), notes: "Also the Emergency contact link state (every sheet row ends with the link)." }),
  R({ state: "admin-match-team-sheets-none", route: `/tournaments/${RT}/matches/${RM}`, how: "Team sheets card with neither sheet sent", fixture: "teamSheets home [] away []", mocks: rmGet(rmDetail({ teamSheets: { home: [], away: [] } })) }),
  R({ state: "admin-match-team-sheets-one-side", route: `/tournaments/${RT}/matches/${RM}`, how: "Team sheets card with only the away sheet sent: 'No team sheet sent.' under the home team", fixture: "home [] away two players", mocks: rmGet(rmDetail({ teamSheets: { home: [], away: SHEETS.away } })) }),
  R({ state: "admin-result-enter-empty", route: `/tournaments/${RT}/matches/${RM}`, how: "Enter result pressed: the empty form (Played)", fixture: "scheduled match, no result", mocks: rmGet(rmDetail()), act: enterStart, after: "Add a scorer" }),
  R({ state: "admin-result-enter-played", route: `/tournaments/${RT}/matches/${RM}`, how: "Played, 2 – 1 typed", fixture: "scheduled match", mocks: rmGet(rmDetail()), act: seq(goEnter, score("2", "1")), after: "Add a scorer" }),
  R({ state: "admin-result-enter-penalties", route: `/tournaments/${RT}/matches/${RM}`, how: "a knockout match (needs a winner), 1 – 1, then the penalties 4 – 3 and the hint 'This match needs a winner'", fixture: "Quarter-final, mustHaveWinner true", mocks: rmGet(rmDetail(KO)), act: seq(goEnter, score("1", "1"), pens("4", "3")), after: "This match needs a winner. Penalties can’t be level." }),
  R({ state: "admin-result-enter-walkover", route: `/tournaments/${RT}/matches/${RM}`, how: "Walkover chosen, winner Millside United ticked", fixture: "scheduled match", mocks: rmGet(rmDetail()), act: seq(goEnter, async (pg) => { await pg.getByRole("button", { name: "Walkover", exact: true }).click(); await pg.getByLabel("Millside United").check(); }), after: "A walkover takes only the winning team" }),
  R({ state: "admin-result-enter-scorers", route: `/tournaments/${RT}/matches/${RM}`, how: "3 – 2 with five scorer rows: home named, home named, an own goal credited to home (a Millside player), away not named, away named", fixture: "sheets of 3 and 2; goal minutes 12, 40, 63, 78, 88", mocks: rmGet(rmDetail()), act: seq(goEnter, score("3", "2"), addScorers(5), goalRow(0, { side: "home", player: "Skipper_9", minute: "12" }), goalRow(1, { side: "home", player: "Wing_Back", minute: "40" }), goalRow(2, { side: "home", player: "Keeper_1", minute: "63", own: true }), goalRow(3, { side: "away", minute: "78" }), goalRow(4, { side: "away", player: "Number_Ten", minute: "88" })), after: "Own goal" }),
  // Validation: one shot per message the code can show (resultRules.ts).
  R({ state: "admin-result-error-scores-empty", route: `/tournaments/${RT}/matches/${RM}`, how: "Save result pressed with both scores empty: 'Enter a whole number from 0 to 99.' under each", fixture: "scheduled match", mocks: rmGet(rmDetail()), act: seq(goEnter, submitResult()), after: "Enter a whole number from 0 to 99." }),
  R({ state: "admin-result-error-walkover-no-winner", route: `/tournaments/${RT}/matches/${RM}`, how: "Walkover chosen, no winner, Save result pressed: 'Choose the team that wins the walkover.'", fixture: "scheduled match", mocks: rmGet(rmDetail()), act: seq(goEnter, async (pg) => { await pg.getByRole("button", { name: "Walkover", exact: true }).click(); }, submitResult()), after: "Choose the team that wins the walkover." }),
  R({ state: "admin-result-error-penalties-not-a-number", route: `/tournaments/${RT}/matches/${RM}`, how: "knockout 1 – 1, penalties 'x' and 3: the whole-number message under the home penalties", fixture: "Quarter-final, mustHaveWinner", mocks: rmGet(rmDetail(KO)), act: seq(goEnter, score("1", "1"), pens("x", "3"), submitResult()), after: "Enter a whole number from 0 to 99." }),
  R({ state: "admin-result-error-penalties-level", route: `/tournaments/${RT}/matches/${RM}`, how: "knockout 1 – 1, penalties 4 – 4: 'The penalties can’t be level. One team must win.'", fixture: "Quarter-final, mustHaveWinner", mocks: rmGet(rmDetail(KO)), act: seq(goEnter, score("1", "1"), pens("4", "4"), submitResult()), after: "The penalties can’t be level. One team must win." }),
  R({ state: "admin-result-error-drawn-needs-penalties", route: `/tournaments/${RT}/matches/${RM}`, how: "knockout 1 – 1, no penalties: 'This match needs a winner, so a drawn score needs penalties.'", fixture: "Quarter-final, mustHaveWinner", mocks: rmGet(rmDetail(KO)), act: seq(goEnter, score("1", "1"), submitResult()), after: "This match needs a winner, so a drawn score needs penalties." }),
  R({ state: "admin-result-error-goals-home", route: `/tournaments/${RT}/matches/${RM}`, how: "1 – 0 with two goals credited to home: 'More goals are named for the home team (2) than its score (1)…'", fixture: "scheduled match", mocks: rmGet(rmDetail()), act: seq(goEnter, score("1", "0"), addScorers(2), submitResult()), after: "More goals are named for the home team (2) than its score (1)." }),
  R({ state: "admin-result-error-goals-away", route: `/tournaments/${RT}/matches/${RM}`, how: "1 – 0 with one goal for home and two for away: 'More goals are named for the away team (2) than its score (0)…'", fixture: "scheduled match", mocks: rmGet(rmDetail()), act: seq(goEnter, score("1", "0"), addScorers(3), goalRow(1, { side: "away" }), goalRow(2, { side: "away" }), submitResult()), after: "More goals are named for the away team (2) than its score (0)." }),
  R({ state: "admin-result-error-goal-minute", route: `/tournaments/${RT}/matches/${RM}`, how: "1 – 0, one scorer with minute 250: 'A goal minute must be a whole number from 0 to 200.'", fixture: "scheduled match", mocks: rmGet(rmDetail()), act: seq(goEnter, score("1", "0"), addScorer, goalRow(0, { minute: "250" }), submitResult()), after: "A goal minute must be a whole number from 0 to 200." }),
  // Refusals and the save path.
  R({ state: "admin-result-refused-conflict", route: `/tournaments/${RT}/matches/${RM}`, how: "Save result pressed, POST answers 409: 'This match changed since you opened it.' and 'Reload the match'", fixture: "POST result 409", mocks: [...rmGet(rmDetail()), RESULT_POST(fail(409, "The match was updated by someone else."))], act: seq(goEnter, score("2", "1"), submitResult()), after: "Reload the match" }),
  R({ state: "admin-result-refused-no-access", route: `/tournaments/${RT}/matches/${RM}`, how: "Save result pressed, POST answers 403: 'Your role has no access to this action.'", fixture: "POST result 403", mocks: [...rmGet(rmDetail()), RESULT_POST(fail(403, "Your role can’t enter results."))], act: seq(goEnter, score("2", "1"), submitResult()), after: "Your role has no access to this action." }),
  R({ state: "admin-result-refused-other", route: `/tournaments/${RT}/matches/${RM}`, how: "Save result pressed, POST answers 400 with the API's words", fixture: "POST result 400", mocks: [...rmGet(rmDetail()), RESULT_POST(fail(400, "A named scorer is not on this team’s sheet."))], act: seq(goEnter, score("2", "1"), submitResult()), after: "A named scorer is not on this team’s sheet." }),
  R({ state: "admin-result-saving", route: `/tournaments/${RT}/matches/${RM}`, how: "Save result pressed, POST held: 'Saving…'", fixture: "POST result never answers", mocks: [...rmGet(rmDetail()), RESULT_POST({ hold: true })], act: seq(goEnter, score("2", "1"), submitResult()), after: "Saving…" }),
  R({ state: "admin-result-saved", route: `/tournaments/${RT}/matches/${RM}`, how: "Save result pressed, POST answers the match with its result: status 'Result in', Correct result and Confirm result", fixture: "POST result 200 with result_entered 2 – 1, two named goals", mocks: [...rmGet(rmDetail()), RESULT_POST(ok(ENTERED({ goals: [{ id: "g1", entryId: "e-ng", side: "home", ownGoal: false, minute: 12, player: { tournamentPlayerId: "p1", publicName: "Skipper_9", withdrawn: false } }, { id: "g2", entryId: "e-ng", side: "home", ownGoal: false, minute: 40, player: null }, { id: "g3", entryId: "e-ms", side: "away", ownGoal: false, minute: 77, player: { tournamentPlayerId: "p5", publicName: "Number_Ten", withdrawn: false } }] })))], act: seq(goEnter, score("2", "1"), submitResult()), after: "Correct result" }),
  // Correct, resolve, confirm, reopen.
  R({ state: "admin-result-correct-form", route: `/tournaments/${RT}/matches/${RM}`, how: "Correct result pressed on a match with a result: the form starts from 2 – 1", fixture: "status result_entered, 2 – 1", mocks: rmGet(ENTERED()), act: async (pg) => { await pg.getByRole("button", { name: "Correct result" }).click(); }, after: "Save correction" }),
  R({ state: "admin-result-entered-view", route: `/tournaments/${RT}/matches/${RM}`, how: "a match with a result entered, before any action: Correct result and Confirm result", fixture: "status result_entered, 2 – 1", mocks: rmGet(ENTERED()), after: "Confirm result" }),
  R({ state: "admin-result-disputed-view", route: `/tournaments/${RT}/matches/${RM}`, how: "a disputed match: the Disputed card with the manager's note, Keep the result and Correct the result", fixture: "status disputed, dispute note", mocks: rmGet(DISPUTED), after: "Keep the result" }),
  R({ state: "admin-result-resolve-keep", route: `/tournaments/${RT}/matches/${RM}`, how: "Keep the result pressed, a decision typed: 'Keep and confirm' enabled", fixture: "status disputed", mocks: rmGet(DISPUTED), act: async (pg) => { await pg.getByRole("button", { name: "Keep the result" }).click(); await pg.getByLabel(/What you decided/).fill("We checked the match report: the goal stands for Number_Ten."); }, after: "Keep and confirm" }),
  R({ state: "admin-result-resolve-correct", route: `/tournaments/${RT}/matches/${RM}`, how: "Correct the result pressed: the decision box and the result form starting from 2 – 1 ('Save and resolve')", fixture: "status disputed", mocks: rmGet(DISPUTED), act: async (pg) => { await pg.getByRole("button", { name: "Correct the result" }).click(); await pg.getByLabel(/What you decided/).fill("The second goal was an own goal. Score corrected to 2 – 1 with the own goal credited to home."); }, after: "Save and resolve" }),
  R({ state: "admin-result-dispute-resolved", route: `/tournaments/${RT}/matches/${RM}`, how: "a confirmed match whose dispute was resolved: 'Dispute resolved' with the decision", fixture: "status confirmed, dispute resolvedAt + resolutionNote", mocks: rmGet({ ...CONFIRMED, dispute: { disputedAt: "2027-03-14T14:20:00.000Z", note: "Our second goal was an own goal, not Number_Ten’s.", resolvedAt: "2027-03-14T16:00:00.000Z", resolutionNote: "Checked with both managers; the result stands." } }), after: "Dispute resolved" }),
  R({ state: "admin-result-confirm-dialog", route: `/tournaments/${RT}/matches/${RM}`, how: "Confirm result pressed: 'Confirm this result?'", fixture: "status result_entered", mocks: rmGet(ENTERED()), act: async (pg) => { await pg.getByRole("button", { name: "Confirm result" }).click(); }, after: "Confirm this result?", viewportOnly: true }),
  R({ state: "admin-result-confirmed", route: `/tournaments/${RT}/matches/${RM}`, how: "Confirm result pressed and confirmed in the dialog: status 'Confirmed', Reopen offered", fixture: "POST confirm 200 with a confirmed match", mocks: [...rmGet(ENTERED()), post(`${MPATH}/confirm`, ok(CONFIRMED))], act: async (pg) => { await pg.getByRole("button", { name: "Confirm result" }).click(); await pg.getByRole("dialog").getByRole("button", { name: "Confirm result" }).click(); }, after: "Reopen" }),
  R({ state: "admin-result-reopen-dialog-confirmed", route: `/tournaments/${RT}/matches/${RM}`, how: "Reopen pressed on a CONFIRMED match (superadmin): 'The result goes back to “Result in”…'", fixture: "status confirmed, role superadmin", mocks: rmGet(CONFIRMED), act: async (pg) => { await pg.getByRole("button", { name: "Reopen" }).click(); }, after: "Reopen this match?", viewportOnly: true }),
  // A29-A (Decision Log #929): the Reopen dialog says what reopening does to the next match (match 31, a confirmed quarter-final).
  R({ state: "admin-result-reopen-dialog-dependent-set", route: `/tournaments/${RT}/matches/${RM}`, how: "Reopen pressed on a CONFIRMED knockout match 31 (quarter-final, superadmin) whose winner is already in match 36 (semi-final), which has no result: the callout 'Match 36, Semi-final already has Northgate Rovers in it…'; Reopen stays enabled", fixture: "status confirmed, role superadmin, reopenImpact { matchNumber 36, roundLabel Semi-final, winnerName Northgate Rovers, hasResult false }", mocks: rmGet(DEPENDENT(false)), act: async (pg) => { await pg.getByRole("button", { name: "Reopen" }).click(); }, after: "Reopen this match?", viewportOnly: true }),
  R({ state: "admin-result-reopen-dialog-dependent-has-result", route: `/tournaments/${RT}/matches/${RM}`, how: "the same, but match 36 already has a result: the callout 'Match 36, Semi-final already has a result of its own. Reopen that match first.' and Reopen is disabled (navy text on grey)", fixture: "status confirmed, role superadmin, reopenImpact { matchNumber 36, roundLabel Semi-final, winnerName Northgate Rovers, hasResult true }", mocks: rmGet(DEPENDENT(true)), act: async (pg) => { await pg.getByRole("button", { name: "Reopen" }).click(); }, after: "Reopen this match?", viewportOnly: true }),
  R({ state: "admin-result-reopen-dialog-cancelled", route: `/tournaments/${RT}/matches/${RM}`, how: "Reopen pressed on a CANCELLED match (superadmin): 'The match goes back to scheduled.'", fixture: "status cancelled, role superadmin", mocks: rmGet(rmDetail({ status: "cancelled" })), act: async (pg) => { await pg.getByRole("button", { name: "Reopen" }).click(); }, after: "Reopen this match?", viewportOnly: true }),
];

suite("admin-tournaments-settings-and-results", () => {
  it("captures the admin Stage settings and Tournament settings states", () => runAll([...stageSettingsStates, ...tournamentSettingsStates]), 1800000);
  it("captures the admin match Enter / Correct / Resolve / Confirm / Reopen states", async () => {
    await runAll(resultStates);
    notCaptured("admin-result-error-no-winner-needed", "/tournaments/t-riverside/matches/…, Enter result", "not reachable: the message 'This match does not need a winner, so penalties can’t be entered.' guards a state the form cannot be put in: the penalty fields are hidden unless the match is a drawn knockout, so no keystroke reaches it (resultRules.ts is the only caller)", FIG_RESULT);
    notCaptured("admin-result-error-penalties-only-when-drawn", "/tournaments/t-riverside/matches/…, Enter result", "not reachable: the message 'Penalties can only be entered when the match was drawn.' guards a state the form cannot be put in: the penalty fields are hidden and cleared when the scores are not level", FIG_RESULT);
  }, 2400000);
});

// ---- 1d. Matches list (`MatchesPage`) ----
const LIST_PATH = `${RT_BASE}/matches`;
const PAIRS: Array<[string, string]> = [["Northgate Rovers", "Millside United"], ["Eastbrook Athletic", "Harbour Town"], ["Hillcrest Wanderers", "Lakeside FC"], ["Stonebridge Town", "Oakfield Juniors"], ["Riverbank Albion", "Castle Park"], ["Westfield Boys", "Maple Rangers"], ["Dockside FC", "Greenway United"], ["Fernhill Athletic", "Bridgeford Town"], ["Ashford Rangers", "Pinewood Athletic"], ["Corner Lane FC", "Meadow Park"], ["Redbridge Rovers", "Sandhill United"], ["Thornbury Town", "Willow End"]];
const listSide = (n: number, name: string) => ({ entryId: `le${n}`, teamId: `lt${n}`, teamName: name, areaName: ["North", "Central", "South"][n % 3], slot: null });
const listRow = (i: number, status: string, over: Record<string, unknown> = {}) => {
  const [h, a] = PAIRS[i % PAIRS.length];
  const withResult = status === "confirmed" || status === "result_entered" || status === "disputed";
  return rmStaff({ id: `lm${i + 1}`, matchNumber: i + 1, home: listSide(i * 2, h), away: listSide(i * 2 + 1, a), status, scheduledAt: status === "postponed" ? null : `2027-03-${14 + (i % 3)}T${10 + (i % 4)}:00:00.000Z`, venueName: i % 2 === 0 ? "Riverside Park" : "Millside Ground", published: status !== "scheduled", result: withResult ? { type: "played", homeScore: (i * 2) % 4, awayScore: i % 3, homePenalties: null, awayPenalties: null, winner: "home" } : null, ...over });
};
const PAGE1 = ["confirmed", "confirmed", "result_entered", "disputed", "scheduled", "scheduled", "postponed", "cancelled"].map((s, i) => listRow(i, s));
const PAGE2 = ["scheduled", "scheduled", "disputed", "scheduled"].map((s, i) => listRow(i + 8, s));
const listPage = (items: unknown[], next: string | null, disputedCount = 2) => ({ items, nextCursor: next, disputedCount });
const MATCHES_ROUTE = `/tournaments/${RT}/matches`;
const MATCHES_READY = "Riverside Community Cup";
const FIG_LIST = "7853, 7845, 7846, 7848, 7843, 7880 (admin Tournaments frame set; per-state mapping not recorded in the brief)";
const L = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma"> & { ready?: string | RegExp }): StateDef => AW({ ready: MATCHES_READY, figma: FIG_LIST, ...def });
const listMocks = (reply: Resp | Handler, t: unknown = RT_RUNNING) => [rtGet(t), get(LIST_PATH, reply)];
const pagedList: Handler = (req) => (req.url.searchParams.get("cursor") ? ok(listPage(PAGE2, null)) : ok(listPage(PAGE1, "page-2")));
const loadMore = async (pg: Page) => { await pg.getByRole("button", { name: "Load more" }).click(); };

const matchesListStates: StateDef[] = [
  L({ state: "admin-matches-populated-load-more", route: MATCHES_ROUTE, how: "first page of 8 matches in six statuses, a next page, and the '2 disputed' button", fixture: "8 rows, nextCursor page-2, disputedCount 2", mocks: listMocks(pagedList), after: "Load more" }),
  L({ state: "admin-matches-load-more-busy", route: MATCHES_ROUTE, how: "Load more pressed, the second page held: the button is gone while the page loads (the code hides it, there is no spinner)", fixture: "second page never answers", mocks: listMocks((req) => (req.url.searchParams.get("cursor") ? { hold: true } : ok(listPage(PAGE1, "page-2")))), act: loadMore, notes: "While loading, the code removes the Load more button and draws no busy text: the list simply ends. Possible gap to raise with the founder (open: is this a feature?)." }),
  L({ state: "admin-matches-load-more-done", route: MATCHES_ROUTE, how: "Load more pressed, second page answered: 12 rows and no button", fixture: "second page 4 rows, nextCursor null", mocks: listMocks(pagedList), act: loadMore, after: "Thornbury Town" }),
  L({ state: "admin-matches-disputed-filter-on", route: `${MATCHES_ROUTE}?status=disputed`, how: "the Disputed filter on (as the Finish panel links to it): the select reads 'Disputed (2)', the count button is gone", fixture: "status=disputed returns the 2 disputed rows", mocks: listMocks((req) => (req.url.searchParams.get("status") === "disputed" ? ok(listPage(PAGE1.filter((m) => m.status === "disputed").concat(PAGE2.filter((m) => m.status === "disputed")), null)) : ok(listPage(PAGE1, null)))), after: "Stonebridge Town" }),
  L({ state: "admin-matches-empty-writer", route: MATCHES_ROUTE, how: "no matches, not filtered, a coordinator/admin/superadmin: 'Generate fixtures from the entries, or add a match by hand.'", fixture: "items []", mocks: listMocks(ok(listPage([], null, 0))), after: "No matches yet" }),
  L({ state: "admin-matches-empty-read-only-role", route: MATCHES_ROUTE, how: "no matches, not filtered, an editor (does not work matches): 'No match has been set up for this tournament.' and no action buttons", fixture: "items []; role editor", mocks: [...ADMIN_AS("editor"), ...listMocks(ok(listPage([], null, 0)))], after: "No matches yet" }),
  L({ state: "admin-matches-empty-closed-tournament", route: MATCHES_ROUTE, how: "no matches in a finished tournament: the 'This tournament is finished' notice, disabled buttons and the plain empty text", fixture: "tournament finished; items []", mocks: listMocks(ok(listPage([], null, 0)), RT_FINISHED), after: "No matches yet" }),
  L({ state: "admin-matches-empty-filtered", route: `${MATCHES_ROUTE}?status=postponed`, how: "a filter that matches nothing: 'No matches match' / 'Try a different filter.'", fixture: "status=postponed returns []", mocks: listMocks(ok(listPage([], null, 0))), after: "No matches match" }),
  L({ state: "admin-matches-loading", route: MATCHES_ROUTE, how: "GET matches held: 'Loading matches…'", fixture: "list never answers", mocks: listMocks({ hold: true }), after: "Loading matches…" }),
  L({ state: "admin-matches-error", route: MATCHES_ROUTE, how: "GET matches answers 500: the error and 'Try again'", fixture: "list 500", mocks: listMocks(fail(500, "Couldn’t load the matches.")), after: "Try again" }),
  L({ state: "admin-matches-forbidden", route: MATCHES_ROUTE, how: "GET matches answers 403: the API's words, no 'Try again'", fixture: "list 403", mocks: listMocks(fail(403, "Your role can’t see matches.")), after: "Your role can’t see matches." }),
];

// ---- 1e. Emergency contact (`EmergencyContactReveal`, inside the Team sheets card) ----
const EC_PATH = /^\/admin\/tournaments\/t-riverside\/matches\/m-northgate-millside\/players\/[^/]+\/emergency-contact$/;
const EC_POST = (reply: Resp | Handler) => post(EC_PATH, reply);
const CONTACT = { player: "Skipper_9", emergencyContact: { name: "Alex Morgan", relationship: "Parent", phone: "07700 900123" } };
const openForm = async (pg: Page) => { await pg.getByRole("button", { name: "Show emergency contact for Skipper_9" }).click(); await pg.getByText("For a match-day injury only.").waitFor(); };
const typeReason = (text: string) => async (pg: Page) => { await pg.getByLabel("Reason").fill(text); };
const askContact = async (pg: Page) => { await pg.getByRole("button", { name: "Show contact" }).click(); };
const FIG_EC = "emergency-contact frame 20 (TRN-4C2); id not given in the brief";
const E = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma" | "route"> & { ready?: string | RegExp }): StateDef => AW({ ready: MATCH_READY, figma: FIG_EC, route: `/tournaments/${RT}/matches/${RM}`, ...def });
const REASON = "Player went down in the first half, possible head injury.";
const emergencyStates: StateDef[] = [
  E({ state: "admin-emergency-contact-form-empty", how: "Emergency contact pressed on Skipper_9: the inline form, empty, 'Show contact' disabled", fixture: "scheduled match, superadmin", mocks: rmGet(rmDetail()), act: openForm }),
  E({ state: "admin-emergency-contact-reason-too-short", how: "'help' typed (4 characters): the hint '5 to 300 characters.' and 'Show contact' still disabled (the code shows no error line)", fixture: "reason 4 characters", mocks: rmGet(rmDetail()), act: seq(openForm, typeReason("help")), notes: "The code gives no separate 'too short' message: the button stays disabled and the hint stays. A Figma frame that draws an error line here draws something the code does not render (open: is this a feature?)." }),
  E({ state: "admin-emergency-contact-reason-valid", how: "a valid reason typed: 'Show contact' enabled", fixture: "reason 56 characters", mocks: rmGet(rmDetail()), act: seq(openForm, typeReason(REASON)) }),
  E({ state: "admin-emergency-contact-asking", how: "Show contact pressed, POST held: 'Asking…'", fixture: "POST emergency-contact never answers", mocks: [...rmGet(rmDetail()), EC_POST({ hold: true })], act: seq(openForm, typeReason(REASON), askContact), after: "Asking…" }),
  E({ state: "admin-emergency-contact-shown", how: "contact shown with the countdown line and Hide", fixture: "POST 200: Alex Morgan, Parent, 07700 900123 (invented)", mocks: [...rmGet(rmDetail()), EC_POST(ok(CONTACT))], act: seq(openForm, typeReason(REASON), askContact), after: "Your reason was recorded in the action log." }),
  E({ state: "admin-emergency-contact-shown-not-recorded", how: "contact shown with every field 'Not recorded'", fixture: "POST 200 with name, relationship and phone null", mocks: [...rmGet(rmDetail()), EC_POST(ok({ player: "Skipper_9", emergencyContact: { name: null, relationship: null, phone: null } }))], act: seq(openForm, typeReason(REASON), askContact), after: "Your reason was recorded in the action log." }),
  E({ state: "admin-emergency-contact-shown-partly-recorded", how: "contact shown with the name and relationship but 'Not recorded' for the phone", fixture: "POST 200 with phone null", mocks: [...rmGet(rmDetail()), EC_POST(ok({ player: "Skipper_9", emergencyContact: { name: "Alex Morgan", relationship: "Parent", phone: null } }))], act: seq(openForm, typeReason(REASON), askContact), after: "Your reason was recorded in the action log." }),
  E({ state: "admin-emergency-contact-refused-superadmin-only", how: "POST answers 403 with code superadmin_only: the Console's own sentence", fixture: "POST 403 code superadmin_only", mocks: [...rmGet(rmDetail()), EC_POST({ status: 403, json: { message: "forbidden", code: "superadmin_only" } })], act: seq(openForm, typeReason(REASON), askContact), after: "Only a super admin can create, change or deactivate" }),
  E({ state: "admin-emergency-contact-refused-api-message", how: "POST answers 403 with a plain API message: shown as it comes", fixture: "POST 403 message", mocks: [...rmGet(rmDetail()), EC_POST(fail(403, "Your role can’t view emergency contacts."))], act: seq(openForm, typeReason(REASON), askContact), after: "Your role can’t view emergency contacts." }),
  E({ state: "admin-emergency-contact-refused-not-found", how: "POST answers 404 with the API's words", fixture: "POST 404", mocks: [...rmGet(rmDetail()), EC_POST(fail(404, "This player has no emergency contact on file."))], act: seq(openForm, typeReason(REASON), askContact), after: "This player has no emergency contact on file." }),
  E({ state: "admin-emergency-contact-error-server", how: "POST answers 500 without a message: the generic 'Request failed (500)' the client builds", fixture: "POST 500, empty body", mocks: [...rmGet(rmDetail()), EC_POST({ status: 500 })], act: seq(openForm, typeReason(REASON), askContact), after: "Request failed (500)" }),
  E({ state: "admin-emergency-contact-error-network", how: "the request is refused (network down): the fallback line", fixture: "POST aborted", mocks: [...rmGet(rmDetail()), EC_POST({ abort: true })], act: seq(openForm, typeReason(REASON), askContact), after: /Something went wrong|Failed|network/i, notes: "Wording is whatever the client throws for a refused connection; read it in the shot." }),
];

suite("admin-tournaments-lists-and-contact", () => {
  it("captures the admin Matches list states", () => runAll(matchesListStates), 2400000);
  it("captures the admin Emergency contact states", () => runAll(emergencyStates), 2400000);
});

// =========================================================================================================
// 2. Admin Competition manage (`CompetitionManagePage`). 1280 only. Dialog shots are the viewport (an overlay). A write that fails
// closes its dialog and shows the error line on the page, so the "error" shots are the page with that line.
// =========================================================================================================
const CP = "c-dec";
const CP_PATH = `/admin/competitions/${CP}`;
const cpDetail = (over: Record<string, unknown> = {}) => ({
  id: CP, name: "December Commentary Challenge", type: "commentary", mechanism: "community_vote", customScoringText: null,
  entryBrief: "Give us thirty seconds of commentary on your best goal from this month. Keep it clean and keep it yours.",
  status: "draft", opensAt: "2026-12-14T08:00:00.000Z", closesAt: "2026-12-18T17:00:00.000Z", votingClosesAt: "2026-12-21T17:00:00.000Z",
  maxEntriesPerUser: 2, leaderboardVisible: true, createdAt: "2026-12-01T09:00:00.000Z", openedAt: null, closedAt: null, resultsReadyAt: null, publishedAt: null, cancelledAt: null,
  entryCount: 0, fixtures: [], ...over,
});
const CP_OPEN = cpDetail({ status: "open", openedAt: "2026-12-14T08:00:00.000Z", entryCount: 23 });
const CP_CLOSED_VOTE = (votingClosesAt: string) => cpDetail({ status: "closed", openedAt: "2026-12-04T08:00:00.000Z", closedAt: "2026-12-11T17:00:00.000Z", opensAt: "2026-12-04T08:00:00.000Z", closesAt: "2026-12-11T17:00:00.000Z", votingClosesAt, entryCount: 31 });
const CP_CUSTOM = cpDetail({ status: "closed", mechanism: "custom", customScoringText: "A panel scores each entry out of 10 for clarity and energy.", votingClosesAt: null, opensAt: "2026-12-04T08:00:00.000Z", closesAt: "2026-12-11T17:00:00.000Z", openedAt: "2026-12-04T08:00:00.000Z", closedAt: "2026-12-11T17:00:00.000Z", entryCount: 3 });
const cpEntry = (n: number, name: string, score: number | null) => ({ entryId: `ce${n}`, userId: `cu${n}`, publicName: name, club: null, rank: null, overallRank: null, score, accuracy: null, votes: null, medal: null, submittedAt: "2026-12-09T10:00:00.000Z", placementPoints: null });
const CP_RESULTS = ok({ competitionId: CP, status: "closed", mechanism: "custom", metric: null, items: [cpEntry(1, "ade_b", 9), cpEntry(2, "kemi_gk", 8), cpEntry(3, "tolu_wing", 7)], nextCursor: null });
const cpGet = (d: unknown) => get(CP_PATH, ok(d));
const FIG_CP = "admin Competition manage frames (ids not given in the brief)";
const C = (def: Omit<StateDef, "app" | "widths" | "figma" | "ready"> & { ready?: string | RegExp }): StateDef => ({ ready: "December Commentary Challenge", figma: FIG_CP, ...def, app: "admin", widths: [1280] });
const cpDialog = (button: string, title: string) => async (pg: Page) => { await pg.getByRole("button", { name: button, exact: true }).click(); await pg.getByRole("dialog").getByText(title).waitFor(); };
const cpConfirm = (button: string) => async (pg: Page) => { await pg.getByRole("dialog").getByRole("button", { name: button, exact: true }).click(); };
const cpWrite = (path: string, reply: Resp | Handler) => post(`${CP_PATH}/${path}`, reply);
const CP_FAIL = fail(500, "Couldn’t update the competition. Please try again.");

const competitionManageStates: StateDef[] = [
  C({ state: "admin-competition-manage-loading", route: `/competitions/${CP}`, how: "GET competition held: 'Loading the competition…'", fixture: "never answers", ready: "Loading the competition…", mocks: [get(CP_PATH, { hold: true })] }),
  C({ state: "admin-competition-manage-load-error", route: `/competitions/${CP}`, how: "GET competition answers 500: the error and 'Try again'", fixture: "500", ready: "Try again", mocks: [get(CP_PATH, fail(500, "Couldn’t load the competition."))] }),
  C({ state: "admin-competition-manage-not-found", route: `/competitions/${CP}`, how: "GET competition answers 404: 'Competition not found'", fixture: "404", ready: "Competition not found", mocks: [get(CP_PATH, fail(404, "Not found"))] }),
  C({ state: "admin-competition-manage-closed-voting-open", route: `/competitions/${CP}`, how: "Closed, community vote, voting still open: 'Voting is open until …' and the 'Voting closes' row", fixture: "status closed, mechanism community_vote, votingClosesAt 2027-12-20", mocks: [cpGet(CP_CLOSED_VOTE("2027-12-20T17:00:00.000Z"))], after: "Voting is open until" }),
  C({ state: "admin-competition-manage-closed-voting-over", route: `/competitions/${CP}`, how: "Closed, community vote, voting over: 'Waiting for scores'", fixture: "status closed, votingClosesAt 2026-12-05 (already passed)", mocks: [cpGet(CP_CLOSED_VOTE("2026-12-05T17:00:00.000Z"))], after: "Waiting for scores" }),
  // Open this competition?
  C({ state: "admin-competition-manage-open-dialog", route: `/competitions/${CP}`, how: "Open competition pressed on a Draft: 'Open this competition?'", fixture: "status draft", mocks: [cpGet(cpDetail())], act: cpDialog("Open competition", "Open this competition?"), viewportOnly: true }),
  C({ state: "admin-competition-manage-open-busy", route: `/competitions/${CP}`, how: "confirmed, POST open held: the dialog reads 'Working…' and is locked", fixture: "POST open never answers", mocks: [cpGet(cpDetail()), cpWrite("open", { hold: true })], act: async (pg) => { await cpDialog("Open competition", "Open this competition?")(pg); await cpConfirm("Open competition")(pg); }, after: "Working…", viewportOnly: true }),
  C({ state: "admin-competition-manage-open-error", route: `/competitions/${CP}`, how: "confirmed, POST open answers 500: the dialog closes and the error line shows on the page", fixture: "POST open 500", mocks: [cpGet(cpDetail()), cpWrite("open", CP_FAIL)], act: async (pg) => { await cpDialog("Open competition", "Open this competition?")(pg); await cpConfirm("Open competition")(pg); }, after: "Couldn’t update the competition." }),
  // Close entries?
  C({ state: "admin-competition-manage-close-dialog", route: `/competitions/${CP}`, how: "Close entries pressed on an Open competition: 'Close entries?'", fixture: "status open, 23 entries", mocks: [cpGet(CP_OPEN)], act: cpDialog("Close entries", "Close entries?"), viewportOnly: true }),
  C({ state: "admin-competition-manage-close-busy", route: `/competitions/${CP}`, how: "confirmed, POST close held: 'Working…'", fixture: "POST close never answers", mocks: [cpGet(CP_OPEN), cpWrite("close", { hold: true })], act: async (pg) => { await cpDialog("Close entries", "Close entries?")(pg); await cpConfirm("Close entries")(pg); }, after: "Working…", viewportOnly: true }),
  C({ state: "admin-competition-manage-close-error", route: `/competitions/${CP}`, how: "confirmed, POST close answers 500: the error line on the page", fixture: "POST close 500", mocks: [cpGet(CP_OPEN), cpWrite("close", CP_FAIL)], act: async (pg) => { await cpDialog("Close entries", "Close entries?")(pg); await cpConfirm("Close entries")(pg); }, after: "Couldn’t update the competition." }),
  // Mark results ready?
  C({ state: "admin-competition-manage-ready-dialog", route: `/competitions/${CP}`, how: "all three entries scored, 'Mark results ready' pressed: 'Mark results ready?'", fixture: "status closed, mechanism custom, results with scores 9, 8, 7", mocks: [cpGet(CP_CUSTOM), get(`${CP_PATH}/results`, CP_RESULTS)], act: async (pg) => { await pg.getByText("tolu_wing").waitFor(); await cpDialog("Mark results ready", "Mark results ready?")(pg); }, viewportOnly: true }),
  C({ state: "admin-competition-manage-ready-busy", route: `/competitions/${CP}`, how: "confirmed, POST mark-ready held: 'Working…'", fixture: "POST mark-ready never answers", mocks: [cpGet(CP_CUSTOM), get(`${CP_PATH}/results`, CP_RESULTS), cpWrite("mark-ready", { hold: true })], act: async (pg) => { await pg.getByText("tolu_wing").waitFor(); await cpDialog("Mark results ready", "Mark results ready?")(pg); await cpConfirm("Mark results ready")(pg); }, after: "Working…", viewportOnly: true }),
  C({ state: "admin-competition-manage-ready-error", route: `/competitions/${CP}`, how: "confirmed, POST mark-ready answers 500: the error line on the page", fixture: "POST mark-ready 500", mocks: [cpGet(CP_CUSTOM), get(`${CP_PATH}/results`, CP_RESULTS), cpWrite("mark-ready", CP_FAIL)], act: async (pg) => { await pg.getByText("tolu_wing").waitFor(); await cpDialog("Mark results ready", "Mark results ready?")(pg); await cpConfirm("Mark results ready")(pg); }, after: "Couldn’t update the competition." }),
];

suite("admin-competition-manage", () => {
  it("captures the admin Competition manage states", () => runAll(competitionManageStates), 1800000);
});

// =========================================================================================================
// 3. Sports Hub and Match Centre (web, 1280 and 390). Liverpool v Chelsea (a finished match, 2 - 1) is the fixture for every tab and
// sub-tab; a different fixture is used only where the state needs one (live, scheduled, postponed, penalties, the Back link, the
// kickoff-alert states). Tab states are taken SIGNED OUT (the page is public and the header then carries no alert control); the
// kickoff-alert states are signed in. Team crests are the monogram circles (no logo URL is sent). All data is invented here.
// =========================================================================================================
const MC = "m-lfc-che";
const MC_URL = `/sports-hub/matches/${MC}`;
const LIV = { id: "t-liv", name: "Liverpool", logo: null };
const CHE = { id: "t-che", name: "Chelsea", logo: null };
const PL = { id: "l-pl", name: "Premier League", season: "2026", round: "Round 17", rank: 1, country: "England" };
const shMatch = (over: Record<string, unknown> = {}) => ({
  id: MC, competition: "Premier League", league: PL, venue: "Anfield", kickoffTime: "2026-12-06T15:00:00.000Z", status: "finished", statusDetail: null,
  homeTeam: LIV, awayTeam: CHE, homeScore: 2, awayScore: 1, score: "2-1", kickoffAlert: false, ...over,
});
const sumOf = (id: string, kickoff: string, home: { id: string; name: string; logo: null }, away: { id: string; name: string; logo: null }, hs: number, as_: number, comp = "Premier League") => ({
  id, competition: comp, league: { ...PL, name: comp }, venue: null, kickoffTime: kickoff, status: "finished", statusDetail: null, homeTeam: home, awayTeam: away, homeScore: hs, awayScore: as_, score: `${hs}-${as_}`,
});
const ev = (minute: number, type: string, side: "home" | "away" | null, player: string | null, extra: Record<string, unknown> = {}) => ({ minute, addedTime: 0, displayMinute: `${minute}'`, type, side, player, assist: null, detail: null, ...extra });
const EVENTS_FT = [
  ev(90, "Full Time", null, null, { displayMinute: "FT" }),
  ev(78, "Goal", "home", "Luis Díaz", { assist: "Dominik Szoboszlai" }),
  ev(60, "Substitution", "away", "Nicolas Jackson", { detail: "Replaced Christopher Nkunku" }),
  ev(45, "Half Time", null, null, { displayMinute: "HT" }),
  ev(41, "Goal", "away", "Cole Palmer", { assist: "Enzo Fernández" }),
  ev(35, "Yellow Card", "away", "Moisés Caicedo"),
  ev(23, "Goal", "home", "Mohamed Salah", { assist: "Trent Alexander-Arnold" }),
  ev(1, "Kick Off", null, null, { displayMinute: "KO" }),
];
const EVENTS_PEN = [
  ev(90, "Full Time", null, null, { displayMinute: "FT" }),
  ev(88, "Penalty", "away", "Mikel Merino"),
  ev(70, "Missed Penalty", "home", "Bukayo Saka"),
  ev(55, "Penalty", "home", "Bukayo Saka"),
  ev(45, "Half Time", null, null, { displayMinute: "HT" }),
  ev(31, "Goal", "away", "Son Heung-min", { assist: "James Maddison" }),
  ev(12, "Goal", "home", "Gabriel Martinelli", { assist: "Martin Ødegaard" }),
  ev(1, "Kick Off", null, null, { displayMinute: "KO" }),
];
const stat = (label: string, value: number | string) => ({ label, value });
const STATS = {
  home: { team: LIV, statistics: [stat("Ball Possession", "58%"), stat("Total Shots", 14), stat("Shots on Target", 6), stat("Corner Kicks", 7), stat("Fouls", 10), stat("Offsides", 2), stat("Yellow Cards", 1), stat("Total Passes", 512)] },
  away: { team: CHE, statistics: [stat("Ball Possession", "42%"), stat("Total Shots", 9), stat("Shots on Target", 3), stat("Corner Kicks", 4), stat("Fouls", 12), stat("Offsides", 3), stat("Yellow Cards", 2), stat("Total Passes", 401)] },
  updatedAt: "2026-12-06T17:00:00.000Z",
};
const bsPlayer = (id: string, name: string, shirt: number, pos: string, rating: number, xg: number, mins = 90, extra: Record<string, unknown> = {}) => ({ id, name, shirtNumber: shirt, position: pos, isSubstitute: false, minutesPlayed: mins, rating, expectedGoals: xg, expectedAssists: 0.1, goals: 0, assists: 0, shots: 1, shotsOnTarget: 1, passes: 30, passAccuracy: 84, tackles: 2, fouls: 1, ...extra });
const BOX = {
  home: { team: LIV, expectedGoals: 2.14, players: [bsPlayer("p1", "Mohamed Salah", 11, "FW", 8.4, 0.92, 90, { goals: 1, shots: 4, shotsOnTarget: 3 }), bsPlayer("p2", "Luis Díaz", 7, "FW", 7.9, 0.61, 90, { goals: 1 }), bsPlayer("p3", "Dominik Szoboszlai", 8, "MF", 7.6, 0.31, 90, { assists: 1 }), bsPlayer("p4", "Virgil van Dijk", 4, "DF", 7.2, 0.1, 90), bsPlayer("p5", "Alisson", 1, "GK", 6.9, 0, 90)] },
  away: { team: CHE, expectedGoals: 1.38, players: [bsPlayer("q1", "Cole Palmer", 20, "MF", 7.8, 0.74, 90, { goals: 1 }), bsPlayer("q2", "Enzo Fernández", 8, "MF", 7.1, 0.2, 90, { assists: 1 }), bsPlayer("q3", "Moisés Caicedo", 25, "MF", 6.6, 0.05, 90), bsPlayer("q4", "Nicolas Jackson", 15, "FW", 6.4, 0.39, 30, { isSubstitute: true }), bsPlayer("q5", "Robert Sánchez", 1, "GK", 6.2, 0, 90)] },
  updatedAt: "2026-12-06T17:00:00.000Z",
  availability: { playerRatings: "available", expectedGoals: "available" },
};
const STATS_FULL = { ...STATS, availability: { pressureIndex: "not_available_from_provider", shotMaps: "not_available_from_provider" } };
const lp = (id: string, name: string, number: number, position: string) => ({ id, name, number, position });
const LU_HOME = {
  team: LIV, formation: "4-3-3", coach: "Arne Slot",
  rows: [[lp("l1", "Alisson", 1, "GK")], [lp("l2", "Trent Alexander-Arnold", 66, "DF"), lp("l3", "Ibrahima Konaté", 5, "DF"), lp("l4", "Virgil van Dijk", 4, "DF"), lp("l5", "Andrew Robertson", 26, "DF")], [lp("l6", "Dominik Szoboszlai", 8, "MF"), lp("l7", "Alexis Mac Allister", 10, "MF"), lp("l8", "Ryan Gravenberch", 38, "MF")], [lp("l9", "Mohamed Salah", 11, "FW"), lp("l10", "Cody Gakpo", 18, "FW"), lp("l11", "Luis Díaz", 7, "FW")]],
  startingXI: [] as unknown[], substitutes: [lp("l12", "Caoimhín Kelleher", 62, "GK"), lp("l13", "Joe Gomez", 2, "DF"), lp("l14", "Curtis Jones", 17, "MF")], missingPlayers: [lp("l15", "Diogo Jota", 20, "FW")],
};
LU_HOME.startingXI = LU_HOME.rows.flat();
const LU_AWAY = {
  team: CHE, formation: "4-2-3-1", coach: "Enzo Maresca",
  rows: [[lp("c1", "Robert Sánchez", 1, "GK")], [lp("c2", "Malo Gusto", 27, "DF"), lp("c3", "Levi Colwill", 26, "DF"), lp("c4", "Wesley Fofana", 29, "DF"), lp("c5", "Marc Cucurella", 3, "DF")], [lp("c6", "Moisés Caicedo", 25, "MF"), lp("c7", "Enzo Fernández", 8, "MF")], [lp("c8", "Noni Madueke", 11, "FW"), lp("c9", "Cole Palmer", 20, "MF"), lp("c10", "Pedro Neto", 7, "FW")], [lp("c11", "Christopher Nkunku", 18, "FW")]],
  startingXI: [] as unknown[], substitutes: [lp("c12", "Filip Jörgensen", 12, "GK"), lp("c13", "Nicolas Jackson", 15, "FW")], missingPlayers: [],
};
LU_AWAY.startingXI = LU_AWAY.rows.flat();
const LINEUPS = { home: LU_HOME, away: LU_AWAY, substitutions: [{ minute: 60, side: "away", playerOff: "Christopher Nkunku", playerOn: "Nicolas Jackson" }, { minute: 72, side: "home", playerOff: "Cody Gakpo", playerOn: "Curtis Jones" }], expectedLineups: "available", updatedAt: "2026-12-06T17:00:00.000Z" };
const LINEUPS_LIST = { ...LINEUPS, home: { ...LU_HOME, formation: null, rows: [] }, away: { ...LU_AWAY, formation: null, rows: [] } };
const MOMENTUM = {
  bars: Array.from({ length: 90 }, (_, i) => ({ minute: i + 1, home: Math.max(0, Math.round(50 + 40 * Math.sin(i / 7))), away: Math.max(0, Math.round(45 + 35 * Math.cos(i / 9))) })),
  markers: [{ minute: 23, side: "home", type: "Goal", label: "Goal — Salah" }, { minute: 35, side: "away", type: "Yellow Card", label: "Yellow card — Caicedo" }, { minute: 41, side: "away", type: "Goal", label: "Goal — Palmer" }, { minute: 78, side: "home", type: "Goal", label: "Goal — Díaz" }],
  updatedAt: "2026-12-06T17:00:00.000Z",
};
const H2H = {
  meetings: [sumOf("m-prev-1", "2026-04-20T15:30:00.000Z", CHE, LIV, 1, 1), sumOf("m-prev-2", "2025-12-14T15:00:00.000Z", LIV, CHE, 2, 0), sumOf("m-prev-3", "2025-05-04T14:00:00.000Z", CHE, LIV, 3, 1, "FA Cup"), sumOf("m-prev-4", "2024-11-02T17:30:00.000Z", LIV, CHE, 1, 0)],
  aggregate: { played: 4, homeTeamWins: 2, awayTeamWins: 1, draws: 1, homeTeamGoals: 5, awayTeamGoals: 4, bothTeamsScored: 2, cleanSheetsHome: 2, cleanSheetsAway: 1 },
  recentForm: { home: [sumOf("rf1", "2026-12-01T15:00:00.000Z", LIV, { id: "t-eve", name: "Everton", logo: null }, 2, 0), sumOf("rf2", "2026-11-24T20:00:00.000Z", { id: "t-rma", name: "Real Madrid", logo: null }, LIV, 1, 0, "Champions League"), sumOf("rf3", "2026-11-16T15:00:00.000Z", LIV, { id: "t-new", name: "Newcastle", logo: null }, 3, 1)], away: [sumOf("rf4", "2026-12-02T19:45:00.000Z", CHE, { id: "t-ars", name: "Arsenal", logo: null }, 1, 1), sumOf("rf5", "2026-11-23T16:30:00.000Z", { id: "t-bri", name: "Brighton", logo: null }, CHE, 0, 2), sumOf("rf6", "2026-11-09T15:00:00.000Z", CHE, { id: "t-tot", name: "Spurs", logo: null }, 0, 1)] },
  updatedAt: "2026-12-06T17:00:00.000Z",
};
const NAMES20 = ["Liverpool", "Arsenal", "Man City", "Chelsea", "Newcastle", "Aston Villa", "Brighton", "Spurs", "Fulham", "Brentford", "Everton", "West Ham"];
const standRow = (i: number, zone: boolean) => ({
  position: i + 1, team: { id: i === 0 ? "t-liv" : i === 3 ? "t-che" : `t-s${i}`, name: NAMES20[i], logo: null }, points: 38 - i * 2, played: 16, won: 12 - i, drawn: 2 + (i % 3), lost: 2 + Math.floor(i / 2), goalsFor: 38 - i * 2, goalsAgainst: 14 + i, goalDifference: 24 - i * 3,
  ...(zone ? { zone: i < 4 ? "champions-league" : i === 4 ? "europa-league" : i >= 10 ? "relegation" : undefined } : {}),
});
const stand = (zone: boolean) => ({ leagueId: "l-pl", season: "2026", groups: [{ name: null, rows: NAMES20.map((_, i) => standRow(i, zone)) }], updatedAt: "2026-12-06T17:00:00.000Z", ...(zone ? { zones: [{ zone: "champions-league", label: "Champions League" }, { zone: "europa-league", label: "Europa League" }, { zone: "relegation", label: "Relegation" }] } : {}) });
const TOP = { leagueId: "l-pl", season: "2026", availability: "available", items: [{ rank: 1, player: { id: "ts1", name: "Erling Haaland" }, team: { id: "t-mci", name: "Man City", logo: null }, goals: 17, assists: 3 }, { rank: 2, player: { id: "ts2", name: "Mohamed Salah" }, team: LIV, goals: 14, assists: 9 }, { rank: 3, player: { id: "ts3", name: "Cole Palmer" }, team: CHE, goals: 11, assists: 6 }] };
const clip = (n: number, title: string, category: string, type = "UNVERIFIED") => ({ id: `h${n}`, type, title, description: null, thumbnailUrl: `http://localhost:3000/media/uploads/clip${n}.png`, url: `https://example.com/clip${n}`, embedUrl: null, source: "Highlightly", category });
const CLIPS = { items: [clip(1, "Salah opens the scoring at Anfield", "Goal", "VERIFIED"), clip(2, "Palmer levels it before the break", "Goal"), clip(3, "Díaz wins it with twelve minutes left", "Goal", "VERIFIED"), clip(4, "Caicedo booked for a late challenge", "Card"), clip(5, "Full-time reaction", "Other")], updatedAt: "2026-12-06T17:00:00.000Z" };

const shRoute = (suffix: string, reply: Resp | Handler) => get(`/sports/matches/${MC}${suffix}`, reply);
const shBase = (match: Record<string, unknown> = shMatch()) => [SIGNED_OUT, get(`/sports/matches/${match.id}`, ok(match)), get("/sports/leagues", ok({ items: [] }))];
const FIG_MC = "Match Centre frames (A23-B); ids not given in the brief";
const MCS = (def: Omit<StateDef, "figma">): StateDef => ({ figma: FIG_MC, ...def });
const SH_ERR = fail(500, "Server error");

const matchTabStates: StateDef[] = [
  // Match: Summary
  MCS({ state: "mc-summary-populated", route: `${MC_URL}`, how: "Match > Summary, a finished match: the 'FT' label, two half bands, goals, a card, a substitution and the match information", fixture: "Liverpool v Chelsea 2 - 1, 8 events", ready: "Match summary", mocks: [...shBase(), shRoute("/events", ok({ items: EVENTS_FT, updatedAt: null }))], after: "Match information" }),
  MCS({ state: "mc-summary-loading", route: MC_URL, how: "events held: 'Loading match events…'", fixture: "events never answer", ready: "Match summary", mocks: [...shBase(), shRoute("/events", { hold: true })], after: "Loading match events…" }),
  MCS({ state: "mc-summary-error", route: MC_URL, how: "events answer 500", fixture: "GET events 500", ready: "Match summary", mocks: [...shBase(), shRoute("/events", SH_ERR)], after: "Couldn't load this right now" }),
  MCS({ state: "mc-summary-empty", route: MC_URL, how: "events answer with no items", fixture: "items []", ready: "Match summary", mocks: [...shBase(), shRoute("/events", ok({ items: [], updatedAt: null }))], after: "Match information" }),
  // Match: Statistics
  MCS({ state: "mc-stats-populated", route: `${MC_URL}?sub=stats`, how: "Match > Statistics with team bars, the player stats table, Ratings and xG", fixture: "8 team stats; box score with 5 players a side, ratings and xG available", ready: "Match", mocks: [...shBase(), shRoute("/stats", ok(STATS_FULL)), shRoute("/box-score", ok(BOX))], after: "Expected goals (xG)" }),
  MCS({ state: "mc-stats-ratings-xg-unavailable", route: `${MC_URL}?sub=stats`, how: "box score availability 'no_data' for ratings and xG: the 'No data for this match yet' sections", fixture: "box-score availability no_data both", ready: "Match", mocks: [...shBase(), shRoute("/stats", ok(STATS_FULL)), shRoute("/box-score", ok({ home: null, away: null, updatedAt: null, availability: { playerRatings: "no_data", expectedGoals: "no_data" } }))], after: "No data for this match yet" }),
  MCS({ state: "mc-stats-ratings-xg-hidden", route: `${MC_URL}?sub=stats`, how: "box score availability 'not_available_from_provider': Ratings and xG are hidden, not drawn", fixture: "box-score availability not_available_from_provider", ready: "Match", mocks: [...shBase(), shRoute("/stats", ok(STATS_FULL)), shRoute("/box-score", ok({ home: null, away: null, updatedAt: null, availability: { playerRatings: "not_available_from_provider", expectedGoals: "not_available_from_provider" } }))], after: "Ball Possession" }),
  MCS({ state: "mc-stats-box-score-error", route: `${MC_URL}?sub=stats`, how: "team stats load, the box score answers 500: error and Try again under the bars", fixture: "box-score 500", ready: "Match", mocks: [...shBase(), shRoute("/stats", ok(STATS_FULL)), shRoute("/box-score", SH_ERR)], after: "Try again" }),
  MCS({ state: "mc-stats-loading", route: `${MC_URL}?sub=stats`, how: "stats and box score held", fixture: "never answer", ready: "Match", mocks: [...shBase(), shRoute("/stats", { hold: true }), shRoute("/box-score", { hold: true })], after: "Loading team statistics…" }),
  MCS({ state: "mc-stats-error", route: `${MC_URL}?sub=stats`, how: "stats answer 500: error and Try again", fixture: "stats 500", ready: "Match", mocks: [...shBase(), shRoute("/stats", SH_ERR), shRoute("/box-score", SH_ERR)], after: "Try again" }),
  MCS({ state: "mc-stats-empty", route: `${MC_URL}?sub=stats`, how: "stats with neither team: 'Team statistics aren’t available for this match yet.'", fixture: "home null, away null", ready: "Match", mocks: [...shBase(), shRoute("/stats", ok({ home: null, away: null, updatedAt: null, availability: { pressureIndex: "not_available_from_provider", shotMaps: "not_available_from_provider" } })), shRoute("/box-score", ok({ home: null, away: null, updatedAt: null, availability: { playerRatings: "not_available_from_provider", expectedGoals: "not_available_from_provider" } }))], after: "Team statistics aren" }),
  // Match: Lineups
  MCS({ state: "mc-lineups-populated", route: `${MC_URL}?sub=lineups`, how: "Match > Lineups with the pitch (4-3-3 v 4-2-3-1), the paired rows and two substitutions", fixture: "both formations drawable", ready: "Match", mocks: [...shBase(), shRoute("/lineups", ok(LINEUPS))], after: "Substitutions" }),
  MCS({ state: "mc-lineups-list-fallback", route: `${MC_URL}?sub=lineups`, how: "no formation sent: the two team cards (list view) instead of the pitch", fixture: "formation null, rows []", ready: "Match", mocks: [...shBase(), shRoute("/lineups", ok(LINEUPS_LIST))], after: "Starting XI" }),
  MCS({ state: "mc-lineups-loading", route: `${MC_URL}?sub=lineups`, how: "lineups held", fixture: "never answers", ready: "Match", mocks: [...shBase(), shRoute("/lineups", { hold: true })], after: "Loading lineups…" }),
  MCS({ state: "mc-lineups-error", route: `${MC_URL}?sub=lineups`, how: "lineups answer 500", fixture: "500", ready: "Match", mocks: [...shBase(), shRoute("/lineups", SH_ERR)], after: "Try again" }),
  MCS({ state: "mc-lineups-empty", route: `${MC_URL}?sub=lineups`, how: "no starting XI on either side: 'Lineups aren’t available for this match yet.'", fixture: "startingXI [] both", ready: "Match", mocks: [...shBase(), shRoute("/lineups", ok({ home: { ...LU_HOME, formation: null, rows: [], startingXI: [], substitutes: [], missingPlayers: [] }, away: { ...LU_AWAY, formation: null, rows: [], startingXI: [], substitutes: [], missingPlayers: [] }, substitutions: [], expectedLineups: "no_data", updatedAt: null }))], after: "Lineups aren" }),
  // Match: Momentum
  MCS({ state: "mc-momentum-populated", route: `${MC_URL}?sub=momentum`, how: "Match > Momentum with data: bars both sides, goal and card pills, the three summary cards", fixture: "90 minute bars, 4 markers", ready: "Match", mocks: [...shBase(), shRoute("/momentum", ok(MOMENTUM))], after: "Match momentum" }),
  MCS({ state: "mc-momentum-loading", route: `${MC_URL}?sub=momentum`, how: "momentum held", fixture: "never answers", ready: "Match", mocks: [...shBase(), shRoute("/momentum", { hold: true })], after: "Loading match momentum…" }),
  MCS({ state: "mc-momentum-error", route: `${MC_URL}?sub=momentum`, how: "momentum answers 500", fixture: "500", ready: "Match", mocks: [...shBase(), shRoute("/momentum", SH_ERR)], after: "Try again" }),
  MCS({ state: "mc-momentum-empty", route: `${MC_URL}?sub=momentum`, how: "no bars: 'Not enough match event data yet to chart momentum.'", fixture: "bars []", ready: "Match", mocks: [...shBase(), shRoute("/momentum", ok({ bars: [], markers: [], updatedAt: null }))], after: "Not enough match event data" }),
  // Match: Commentary (a fifth sub-tab the brief did not list)
  MCS({ state: "mc-commentary-populated", route: `${MC_URL}?sub=commentary`, how: "Match > Commentary: the event feed with its filter chips", fixture: "8 events", ready: "Match", mocks: [...shBase(), shRoute("/events", ok({ items: EVENTS_FT, updatedAt: null }))], after: "Mohamed Salah" }),
  MCS({ state: "mc-commentary-loading", route: `${MC_URL}?sub=commentary`, how: "events held", fixture: "never answers", ready: "Match", mocks: [...shBase(), shRoute("/events", { hold: true })], after: "Loading match events…" }),
  MCS({ state: "mc-commentary-error", route: `${MC_URL}?sub=commentary`, how: "events answer 500", fixture: "500", ready: "Match", mocks: [...shBase(), shRoute("/events", SH_ERR)], after: "Try again" }),
  MCS({ state: "mc-commentary-empty", route: `${MC_URL}?sub=commentary`, how: "no events: 'No match events yet.'", fixture: "items []", ready: "Match", mocks: [...shBase(), shRoute("/events", ok({ items: [], updatedAt: null }))], after: "No match events yet." }),
  // H2H
  MCS({ state: "mc-h2h-populated", route: `${MC_URL}?tab=h2h`, how: "H2H: the tally, previous meetings and each team's recent form", fixture: "4 meetings, 3 recent matches a side", ready: "H2H", mocks: [...shBase(), shRoute("/h2h", ok(H2H))], after: "FA Cup" }),
  MCS({ state: "mc-h2h-loading", route: `${MC_URL}?tab=h2h`, how: "h2h held", fixture: "never answers", ready: "H2H", mocks: [...shBase(), shRoute("/h2h", { hold: true })], after: "Loading head-to-head record…" }),
  MCS({ state: "mc-h2h-error", route: `${MC_URL}?tab=h2h`, how: "h2h answers 500", fixture: "500", ready: "H2H", mocks: [...shBase(), shRoute("/h2h", SH_ERR)], after: "Try again" }),
  MCS({ state: "mc-h2h-empty", route: `${MC_URL}?tab=h2h`, how: "no previous meetings: 'No previous meetings between these two teams yet.'", fixture: "meetings [], played 0, recentForm null", ready: "H2H", mocks: [...shBase(), shRoute("/h2h", ok({ meetings: [], aggregate: { played: 0, homeTeamWins: 0, awayTeamWins: 0, draws: 0, homeTeamGoals: 0, awayTeamGoals: 0 }, recentForm: null, updatedAt: null }))], after: "No previous meetings" }),
  MCS({ state: "mc-back-link", route: `${MC_URL}?tab=h2h`, how: "a previous meeting opened from the H2H list: the other match shows '← Back' beside '← Sports Hub'", fixture: "meeting m-prev-1 (Chelsea v Liverpool, 1 - 1)", ready: "H2H", mocks: [...shBase(), shRoute("/h2h", ok(H2H)), get("/sports/matches/m-prev-1", ok(shMatch({ id: "m-prev-1", kickoffTime: "2026-04-20T15:30:00.000Z", venue: "Stamford Bridge", homeTeam: CHE, awayTeam: LIV, homeScore: 1, awayScore: 1, score: "1-1", league: { ...PL, round: "Round 33" } }))), get("/sports/matches/m-prev-1/events", ok({ items: [], updatedAt: null }))], act: async (pg) => { await pg.locator("a.mc-h2h-row[href$=\"m-prev-1\"]").first().click(); }, after: "← Back" }),
  // Standings
  MCS({ state: "mc-standings-zones", route: `${MC_URL}?tab=standings`, how: "Standings with qualification zones: the position chips, the legend, the two teams' rows highlighted, and the Top scorers list", fixture: "12 rows, zones champions-league / europa-league / relegation", ready: "Standings", mocks: [...shBase(), get("/sports/standings", ok(stand(true))), get("/sports/top-scorers", ok(TOP))], after: "Top scorers" }),
  MCS({ state: "mc-standings-no-zones", route: `${MC_URL}?tab=standings`, how: "Standings for a league the server has no zone rules for: no chips, no legend", fixture: "12 rows without zone, no zones list", ready: "Standings", mocks: [...shBase(), get("/sports/standings", ok(stand(false))), get("/sports/top-scorers", ok(TOP))], after: "Top scorers" }),
  MCS({ state: "mc-standings-loading", route: `${MC_URL}?tab=standings`, how: "standings and top scorers held", fixture: "never answer", ready: "Standings", mocks: [...shBase(), get("/sports/standings", { hold: true }), get("/sports/top-scorers", { hold: true })], after: "Loading standings…" }),
  MCS({ state: "mc-standings-error", route: `${MC_URL}?tab=standings`, how: "standings answer 500 (and top scorers 500)", fixture: "500", ready: "Standings", mocks: [...shBase(), get("/sports/standings", SH_ERR), get("/sports/top-scorers", SH_ERR)], after: "Try again" }),
  MCS({ state: "mc-standings-empty", route: `${MC_URL}?tab=standings`, how: "no groups: 'Standings aren’t available for this league yet.'", fixture: "groups []", ready: "Standings", mocks: [...shBase(), get("/sports/standings", ok({ leagueId: "l-pl", season: "2026", groups: [], updatedAt: null })), get("/sports/top-scorers", ok({ ...TOP, items: [] }))], after: "Standings aren" }),
  MCS({ state: "mc-standings-top-scorers-error", route: `${MC_URL}?tab=standings`, how: "the table loads, top scorers answer 500: error and Try again under the table", fixture: "top-scorers 500", ready: "Standings", mocks: [...shBase(), get("/sports/standings", ok(stand(true))), get("/sports/top-scorers", SH_ERR)], after: "Try again" }),
  // Video
  MCS({ state: "mc-video-populated", route: `${MC_URL}?tab=video`, how: "Video: the hero clip, the category chips and the clip list", fixture: "5 clips in three categories", ready: "Video", mocks: [...shBase(), get(`/sports/highlights/${MC}`, ok(CLIPS))], after: "Match highlights" }),
  MCS({ state: "mc-video-loading", route: `${MC_URL}?tab=video`, how: "highlights held", fixture: "never answers", ready: "Video", mocks: [...shBase(), get(`/sports/highlights/${MC}`, { hold: true })], after: "Loading video clips…" }),
  MCS({ state: "mc-video-error", route: `${MC_URL}?tab=video`, how: "highlights answer 500", fixture: "500", ready: "Video", mocks: [...shBase(), get(`/sports/highlights/${MC}`, SH_ERR)], after: "Try again" }),
  MCS({ state: "mc-video-empty", route: `${MC_URL}?tab=video`, how: "no clips: 'No video clips for this match yet.'", fixture: "items []", ready: "Video", mocks: [...shBase(), get(`/sports/highlights/${MC}`, ok({ items: [], updatedAt: null }))], after: "No video clips for this match yet." }),
  // The match header itself
  MCS({ state: "mc-header-loading", route: MC_URL, how: "GET match held: 'Loading match…'", fixture: "never answers", ready: "Loading match…", mocks: [SIGNED_OUT, get(`/sports/matches/${MC}`, { hold: true })] }),
  MCS({ state: "mc-header-not-found", route: MC_URL, how: "GET match answers 404: 'Match not found.'", fixture: "404", ready: "Match not found.", mocks: [SIGNED_OUT, get(`/sports/matches/${MC}`, fail(404, "Not found"))] }),
  MCS({ state: "mc-header-error", route: MC_URL, how: "GET match answers 500", fixture: "500", ready: "Couldn't load this right now", mocks: [SIGNED_OUT, get(`/sports/matches/${MC}`, SH_ERR)] }),
];

// Match statuses on a different fixture where the state needs it.
const LIVE = shMatch({ id: "m-live", status: "live", statusDetail: "67'", homeScore: 1, awayScore: 1, score: "1-1", kickoffTime: new Date(Date.now() - 67 * 60000).toISOString() });
const SCHEDULED = shMatch({ id: "m-sched", status: "scheduled", statusDetail: null, homeScore: null, awayScore: null, score: null, kickoffTime: new Date(Date.now() + 26 * 3600000).toISOString() });
const POSTPONED = shMatch({ id: "m-postp", status: "postponed", statusDetail: "Postponed", homeScore: null, awayScore: null, score: null, kickoffTime: "2026-12-13T15:00:00.000Z" });
const PENS = shMatch({ id: "m-pens", competition: "FA Cup", league: { ...PL, id: "l-fac", name: "FA Cup", round: "Quarter-final" }, venue: "Emirates Stadium", homeTeam: { id: "t-ars", name: "Arsenal", logo: null }, awayTeam: { id: "t-tot", name: "Spurs", logo: null }, homeScore: 2, awayScore: 2, score: "2-2" });
const statusStates: StateDef[] = [
  MCS({ state: "mc-status-finished", route: `${MC_URL}`, how: "a finished match header: the 'FT' label (same page as mc-summary-populated, shot of the top)", fixture: "Liverpool v Chelsea, finished", ready: "Match summary", mocks: [...shBase(), shRoute("/events", ok({ items: EVENTS_FT, updatedAt: null }))], after: "FT", viewportOnly: true }),
  MCS({ state: "mc-status-live", route: "/sports-hub/matches/m-live", how: "a live match: the minute label (statusDetail 67') in the live colour", fixture: "1 - 1, live", ready: "Match summary", mocks: [...shBase(LIVE), get("/sports/matches/m-live/events", ok({ items: EVENTS_FT.slice(2), updatedAt: null }))], after: "67'" }),
  MCS({ state: "mc-status-scheduled", route: "/sports-hub/matches/m-sched", how: "a scheduled match: the kickoff time as the label, '-' scores and no events", fixture: "kickoff tomorrow, scores null, events []", ready: "Match summary", mocks: [...shBase(SCHEDULED), get("/sports/matches/m-sched/events", ok({ items: [], updatedAt: null }))] }),
  MCS({ state: "mc-status-postponed", route: "/sports-hub/matches/m-postp", how: "a postponed match: the 'Postponed' label", fixture: "status postponed", ready: "Match summary", mocks: [...shBase(POSTPONED), get("/sports/matches/m-postp/events", ok({ items: [], updatedAt: null }))], after: "Postponed" }),
  MCS({ state: "mc-status-penalties-summary", route: "/sports-hub/matches/m-pens", how: "a match with penalties (Arsenal v Spurs, 2 - 2): a scored penalty '(pen)' in the half band and the missed penalty written out", fixture: "events Penalty 55' and 88', Missed Penalty 70'", ready: "Match summary", mocks: [...shBase(PENS), get("/sports/matches/m-pens/events", ok({ items: EVENTS_PEN, updatedAt: null }))], after: "(pen)", notes: "The data has no shoot-out field; 'penalties' here are penalty events in normal time." }),
  MCS({ state: "mc-status-penalties-filter", route: "/sports-hub/matches/m-pens?sub=commentary", how: "Commentary with the Penalties filter on the same match", fixture: "same events", ready: "Match", mocks: [...shBase(PENS), get("/sports/matches/m-pens/events", ok({ items: EVENTS_PEN, updatedAt: null }))], act: async (pg) => { await pg.getByRole("button", { name: /^Penalties$/ }).click(); }, after: "Mikel Merino" }),
];

// ---- Kickoff alert: header (labelled) and card (icon) placement. Signed in (the default sign-in mock answers). ----
const SUB = (reply: Resp | Handler) => m("PUT", /^\/sports\/matches\/[^/]+\/subscription$/, reply);
const SIGNED_IN_BASE = [get("/sports/leagues", ok({ items: [] }))];
const hdr = (match: Record<string, unknown>, extra: Mock[] = []) => [...SIGNED_IN_BASE, get(`/sports/matches/${match.id}`, ok(match)), get(`/sports/matches/${match.id}/events`, ok({ items: [], updatedAt: null })), ...extra];
const FUT = (over: Record<string, unknown> = {}) => ({ ...SCHEDULED, ...over });
const clickAlert = (name: RegExp | string) => async (pg: Page) => { await pg.getByRole("button", { name }).first().click(); };
const alertHeaderStates: StateDef[] = [
  MCS({ state: "mc-alert-header-off", route: "/sports-hub/matches/m-sched", how: "signed in, a match that has not started: 'Alert me at kickoff'", fixture: "scheduled, kickoffAlert false", ready: "Match summary", mocks: hdr(FUT()), after: "Alert me at kickoff" }),
  MCS({ state: "mc-alert-header-on", route: "/sports-hub/matches/m-sched", how: "kickoffAlert true: 'Alert on'", fixture: "scheduled, kickoffAlert true", ready: "Match summary", mocks: hdr(FUT({ kickoffAlert: true })), after: "Alert on" }),
  MCS({ state: "mc-alert-header-busy", route: "/sports-hub/matches/m-sched", how: "Alert me at kickoff pressed, PUT held: 'Saving…'", fixture: "PUT subscription never answers", ready: "Match summary", mocks: hdr(FUT(), [SUB({ hold: true })]), act: clickAlert("Alert me at kickoff"), after: "Saving…" }),
  MCS({ state: "mc-alert-header-error", route: "/sports-hub/matches/m-sched", how: "PUT answers 500: 'Try again' and the line 'Couldn’t update the alert. Try again.'", fixture: "PUT 500", ready: "Match summary", mocks: hdr(FUT(), [SUB(SH_ERR)]), act: clickAlert("Alert me at kickoff"), after: "Couldn’t update the alert. Try again." }),
  MCS({ state: "mc-alert-header-unavailable-409", route: "/sports-hub/matches/m-sched", how: "PUT answers 409 match_already_started: the control becomes 'Match started'", fixture: "PUT 409 code match_already_started", ready: "Match summary", mocks: hdr(FUT(), [SUB({ status: 409, json: { message: "started", code: "match_already_started" } })]), act: clickAlert("Alert me at kickoff"), after: "Match started" }),
  MCS({ state: "mc-alert-header-started-live", route: "/sports-hub/matches/m-live", how: "a live match: 'Match started', not clickable", fixture: "live", ready: "Match summary", mocks: hdr(LIVE), after: "Match started" }),
  MCS({ state: "mc-alert-header-finished", route: `${MC_URL}`, how: "a finished match: 'Match finished'", fixture: "Liverpool v Chelsea, finished", ready: "Match summary", mocks: hdr(shMatch()), after: "Match finished" }),
];

const dayPlus = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const TOMORROW = dayPlus(1);
const cardMatch = (n: number, home: string, away: string, over: Record<string, unknown> = {}) => shMatch({ id: `cm${n}`, homeTeam: { id: `ch${n}`, name: home, logo: null }, awayTeam: { id: `ca${n}`, name: away, logo: null }, status: "scheduled", homeScore: null, awayScore: null, score: null, kickoffTime: new Date(Date.now() + (24 + n) * 3600000).toISOString(), ...over });
const CARDS = [cardMatch(1, "Liverpool", "Chelsea"), cardMatch(2, "Arsenal", "Spurs", { kickoffAlert: true }), cardMatch(3, "Man City", "Newcastle")];
const listPageOf = (items: unknown[]) => ok({ items, nextCursor: null });
const cardList = (items: unknown[] = CARDS, extra: Mock[] = []) => [get("/sports/leagues", ok({ items: [] })), get("/sports/fixtures", listPageOf(items)), ...extra];
const CARD_ROUTE = `/sports-hub?date=${TOMORROW}`;
const FIG_CARD = "Sports Hub match card frames C1 6992:58498 (desktop), C2 6992:59734 (mobile); component set 6991:57977";
const CARDS_S = (def: Omit<StateDef, "figma" | "route" | "ready"> & { route?: string; ready?: string | RegExp }): StateDef => ({ figma: FIG_CARD, route: CARD_ROUTE, ready: "Liverpool", ...def });
const alertStates: StateDef[] = [
  CARDS_S({ state: "sh-alert-card-off-and-on", how: "the match list for tomorrow, signed in: the bell is Off on the first card and On on the second (Arsenal v Spurs)", fixture: "3 scheduled matches, the second kickoffAlert true", mocks: cardList(), after: "Man City" }),
  CARDS_S({ state: "sh-alert-card-tooltip-off", how: "the bell on the first card hovered: the tooltip 'Alert me at kickoff' (a mouse hover; touch shows none)", fixture: "as above", mocks: cardList(), act: async (pg) => { await pg.locator(".sh-match-row").nth(0).locator(".ka").hover(); }, after: "Alert me at kickoff", notes: "At 390 a headless hover is still a pointer hover; a phone shows no hover." }),
  CARDS_S({ state: "sh-alert-card-tooltip-on", how: "the bell on the second card hovered: 'Alert on' and 'Click to turn off'", fixture: "as above", mocks: cardList(), act: async (pg) => { await pg.locator(".sh-match-row").nth(1).locator(".ka").hover(); }, after: "Click to turn off" }),
  CARDS_S({ state: "sh-alert-card-busy", how: "the first bell pressed, PUT held: the spinner glyph", fixture: "PUT never answers", mocks: cardList(CARDS, [SUB({ hold: true })]), act: async (pg) => { await pg.locator(".sh-match-row").nth(0).locator(".ka").click(); }, after: "Man City", notes: "Icon only: the busy state is the spinning glyph (still, with reduced motion on); the word 'Saving…' is only in the aria-label and the tooltip." }),
  CARDS_S({ state: "sh-alert-card-error", how: "the first bell pressed, PUT answers 500: the line under the card 'Couldn’t update the alert. Try again.'", fixture: "PUT 500", mocks: cardList(CARDS, [SUB(SH_ERR)]), act: async (pg) => { await pg.locator(".sh-match-row").nth(0).locator(".ka").click(); }, after: "Couldn’t update the alert. Try again." }),
  CARDS_S({ state: "sh-alert-card-unavailable-started", how: "a match whose kickoff has passed (live) in the date list: the bell is the 'Match started' (off, struck) glyph, aria-disabled; hovered, its tooltip label shows", fixture: "one live match in the list", mocks: cardList([cardMatch(4, "Liverpool", "Chelsea", { status: "live", statusDetail: "34'", homeScore: 1, awayScore: 0, score: "1-0", kickoffTime: new Date(Date.now() - 34 * 60000).toISOString() }), ...CARDS.slice(1)]), act: async (pg) => { await pg.locator(".sh-match-row").nth(0).locator(".ka").hover(); }, after: "Match started" }),
  CARDS_S({ state: "sh-alert-card-signed-out", how: "signed out for comparison: no bell at all on any card", fixture: "same 3 matches", mocks: [SIGNED_OUT, ...cardList()], after: "Man City" }),
];

suite("sports-hub-match-centre", () => {
  it("captures the Match Centre tab states", async () => {
    await runAll(matchTabStates);
    notCaptured("mc-commentary-filter-empty", `${MC_URL}?sub=commentary`, "not reachable from a fresh load: CommentaryFeed.tsx offers a filter chip only when at least one event matches it (availableFilters), so 'No events of this type yet.' appears only if a chosen filter's events vanish after the feed refreshed, and the page never refetches events by itself", FIG_MC);
  }, 3600000);
  it("captures the Match Centre status and kickoff-alert header states", () => runAll([...statusStates, ...alertHeaderStates]), 3600000);
  it("captures the Sports Hub kickoff-alert card states", () => runAll(alertStates), 3600000);
});
