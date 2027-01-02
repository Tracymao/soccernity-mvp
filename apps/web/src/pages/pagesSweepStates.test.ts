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
  merge?: boolean;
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
  /** A32-A: a narrow retake of a state already in the INDEX: its new files are added to the existing row. */
  merge?: boolean;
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
    } catch (e) {
      // SWEEP_FAILSHOT=<dir>: keep a picture of the page where a state failed (debugging a fixture, never written to docs/).
      if (process.env.SWEEP_FAILSHOT) await pg.screenshot({ path: path.join(process.env.SWEEP_FAILSHOT, `${slug(def.state)}-fail-${width}.png`), fullPage: true }).catch(() => {});
      if (process.env.SWEEP_FAILSHOT) writeFileSync(path.join(process.env.SWEEP_FAILSHOT, `${slug(def.state)}-fail-${width}.html`), await pg.evaluate(() => document.querySelector("main, #root")?.innerHTML ?? "").catch(() => ""));
      throw e;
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
    merge: def.merge,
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
  for (const [k, v] of rows) {
    if (v.merge && all[k]) {
      const old = all[k];
      all[k] = { ...old, files: [...new Set([...old.files, ...v.files])].sort() };
    } else {
      delete v.merge;
      all[k] = v;
    }
  }
  writeFileSync(INDEX_JSON, JSON.stringify(all, null, 2) + "\n");
  const list = Object.values(all).sort((a, b) => a.state.localeCompare(b.state));
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
  const lines = [
    "# Web states sweep 3: index",
    "",
    "Generated by `apps/web/src/pages/pagesSweepStates.test.ts` (A19-A, Decision Log #896; A20-A, Decision Log #903; A21-A, Decision Log #910; A22-A, Decision Log #912; A25-A, Decision Log #921 adds the Figma frame column; A32-A, Decision Log #947 adds the Sports Hub list states and the admin screens, with merged narrow-width files). One state, one file per width. States that could not be reached are listed with the reason and have no file.",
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
  // SWEEP_MATCH=<regexp> re-takes just the states whose name matches (A32-A: a page at a time).
  const match = process.env.SWEEP_MATCH ? new RegExp(process.env.SWEEP_MATCH) : null;
  for (const d of (only ? defs.filter((x) => only.includes(x.state)) : defs).filter((x) => !match || match.test(x.state))) {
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

// =========================================================================================================
// A32-A (Decision Log #TBD, register Section TBD): the Sports Hub LIST states (SportsHubPage.tsx, not the Match Centre). Signed out, 1280
// and 390, reduced motion on. The Figma frames were checked against the CSS only until now, so the INDEX column carries their ids.
// The League sidebar reads GET /sports/leagues; the match list reads GET /sports/fixtures?date= (a chosen day) or /sports/live-scores
// (the Live view, the default with no ?date=). All three states use a chosen day so the request is /sports/fixtures.
// =========================================================================================================
const SHL_LEAGUES = [
  { id: "l-pl", name: "Premier League", country: "England", logo: null, rank: 1 },
  { id: "l-ll", name: "La Liga", country: "Spain", logo: null, rank: 2 },
  { id: "l-ch", name: "Championship", country: "England", logo: null, rank: null },
  { id: "l-sc", name: "Scottish Premiership", country: "Scotland", logo: null, rank: null },
];
const SHL_ROUTE = `/sports-hub?date=${TOMORROW}`;
const SHL_BASE = (fixtures: Resp | Handler): Mock[] => [SIGNED_OUT, get("/sports/leagues", ok({ items: SHL_LEAGUES })), get("/sports/fixtures", fixtures)];
const LL = { ...PL, id: "l-ll", name: "La Liga", country: "Spain", rank: 2 };
const SHL_MATCHES = [
  cardMatch(1, "Liverpool", "Chelsea"),
  cardMatch(2, "Arsenal", "Spurs"),
  cardMatch(3, "Man City", "Newcastle"),
  cardMatch(4, "Real Madrid", "Sevilla", { competition: "La Liga", league: LL }),
  cardMatch(5, "Barcelona", "Valencia", { competition: "La Liga", league: LL }),
  cardMatch(6, "Villarreal", "Real Betis", { competition: "La Liga", league: LL }),
];
const SHL = (def: Omit<StateDef, "route" | "ready"> & { route?: string; ready?: string | RegExp }): StateDef => ({ route: SHL_ROUTE, ready: "Livescores", ...def });
const sportsHubListStates: StateDef[] = [
  SHL({ state: "sh-list-populated", how: "tomorrow's list, signed out: six matches in two leagues (Premier League, La Liga); no bell on any card; no 'Most Recent Stories' column because GET /articles answers an empty list", fixture: "GET /sports/fixtures 6 scheduled matches, 4 leagues in the sidebar, refresh 401", mocks: SHL_BASE(listPageOf(SHL_MATCHES)), after: "Villarreal", figma: "no frame yet", notes: "The card does not print the league, so 'two leagues' shows only in the data, not on the card. The date label is the real tomorrow." }),
  SHL({ state: "sh-list-populated-with-stories", how: "as sh-list-populated, with the blog answering three articles: the 'Most Recent Stories' column shows", fixture: "as above + GET /articles 3 items", mocks: [...SHL_BASE(listPageOf(SHL_MATCHES)), get("/articles", ok({ items: [1, 2, 3].map((n) => ({ id: `art-${n}`, title: ["Grassroots clubs open their doors this weekend", "Five tips for a stronger left foot", "How to run a Sunday league team"][n - 1], coverImage: null, publishedAt: "2026-12-1" + n + "T09:00:00.000Z", categories: [] })), nextCursor: null }))], after: "Villarreal", figma: "no frame yet", notes: "Taken so the Figma column can be compared with the page as it ships when the blog has articles." }),
  SHL({ state: "sh-list-loading", how: "GET /sports/fixtures held: the MatchListSkeleton (six card-shaped placeholders, 'Loading matches…' read aloud only)", fixture: "fixtures never answers", mocks: SHL_BASE({ hold: true }), ready: "Livescores", after: "All matches", figma: "7490:105347 (loading, mobile); desktop: no frame yet", notes: "Reduced motion on, so the shimmer is not running." }),
  SHL({ state: "sh-list-error", how: "GET /sports/fixtures answers 500: the line 'Couldn't load this right now. Please try again.'", fixture: "fixtures 500", mocks: SHL_BASE(fail(500)), after: "Couldn't load this right now. Please try again.", figma: "7490:105790 (error, mobile); desktop: no frame yet", notes: "The code has NO retry control on the list error (a plain role=alert line); the retry is changing the day, league or Live pill, or reloading. Load-more failures use the same line." }),
  SHL({ state: "sh-list-empty", how: "GET /sports/fixtures answers an empty list for tomorrow: 'No matches scheduled for this date.'", fixture: "fixtures items [] nextCursor null", mocks: SHL_BASE(listPageOf([])), after: "No matches scheduled for this date.", figma: "7490:104835 (empty, desktop); 7490:106210 (empty, mobile)" }),
  SHL({ state: "sh-list-empty-date-picker", how: "empty list, the calendar button pressed: the native date input's showPicker() is called", fixture: "as sh-list-empty", mocks: SHL_BASE(listPageOf([])), after: "No matches scheduled for this date.", act: async (pg) => { await pg.getByRole("button", { name: "Open calendar" }).click(); }, viewportOnly: true, figma: "no frame yet", notes: "The calendar is the browser's own native date popup (showPicker on a hidden date input), drawn here by headless desktop Chromium, so its look is the browser's, not Soccernity's. At 390 that desktop popup is clipped by the viewport edge: a phone shows its own system picker instead, which this runner cannot show." }),
];
suite("a32-sports-hub-list", () => {
  it("captures the Sports Hub list states", () => runAll(sportsHubListStates), 900000);
});

// ---------------------------------------------------------------------------------------------------------
// A32-A, Group 2: the admin screens (1280, signed in as the super admin ADMIN_ME, reduced motion, every call mocked).
// State names are `admin-<page>-<state>`; the file is `<state>-after-1280.png`. `A32` fills app, width and the Figma column.
// ---------------------------------------------------------------------------------------------------------
const A32_FIG = "not mapped: the Figma prompt (A32-B) maps this shot to its frame";
const A32 = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma"> & { ready: string | RegExp; figma?: string; widths?: number[] }): StateDef => ({ figma: A32_FIG, app: "admin", widths: [1280], ...def });

// ---- A32-A fragment 1: shell and lists ----
// =========================================================================================================
// A32-A fragment 1: dashboard, articles, users, moderation queue, media library, contest console, competitions list,
// tournaments list, clubs, settings roles list, search results, activity (audit log / my activity), talents weeks.
// Every top-level name starts with f1. Pasted at the end of the runner (uses its helpers).
// =========================================================================================================
const f1Id = (n: number) => `bbbbbbbb-0000-4000-8000-${String(n).padStart(12, "0")}`;
const f1Click = (name: string) => async (pg: Page) => { await pg.getByRole("button", { name, exact: true }).first().click(); };
const f1DialogClick = (name: string) => async (pg: Page) => { await pg.getByRole("dialog").getByRole("button", { name, exact: true }).click(); };
/** Press a tab and wait until text that belongs only to the old list is gone (so the next click hits the new list). */
const f1Tab = (tab: string, goneText: string) => async (pg: Page) => {
  await pg.getByRole("button", { name: tab, exact: true }).first().click();
  await pg.getByText(goneText).first().waitFor({ state: "hidden" });
};
/** Set a select and wait until text that belongs only to the old list is gone. */
const f1Select = (label: string, value: string, goneText: string) => async (pg: Page) => {
  await pg.getByLabel(label).selectOption(value);
  await pg.getByText(goneText).first().waitFor({ state: "hidden" });
};
/** A list handler that answers one thing for the first page and another once a `cursor` is sent. */
const f1Paged = (first: Resp, more: Resp): Handler => (req) => (req.url.searchParams.get("cursor") ? more : first);
/** A list handler keyed on one query parameter's value. */
const f1ByParam = (param: string, byValue: Record<string, Resp>, otherwise: Resp): Handler => (req) => byValue[req.url.searchParams.get(param) ?? ""] ?? otherwise;
const f1Coded = (status: number, message: string, code: string): Resp => ({ status, json: { message, code } });
const f1AgoIso = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

// ---- dashboard ----
const f1DashStats = {
  newUsersThisMonth: 128,
  totalArticlesPublished: 46,
  communityUsersTotal: 3412,
  totalVisits: 58230,
  visitsByMonth: [
    { month: "2026-07", count: 6120 }, { month: "2026-08", count: 7480 }, { month: "2026-09", count: 9310 },
    { month: "2026-10", count: 11840 }, { month: "2026-11", count: 13690 }, { month: "2026-12", count: 9790 },
  ],
};
const f1DashStatsZero = { newUsersThisMonth: 0, totalArticlesPublished: 0, communityUsersTotal: 0, totalVisits: 0, visitsByMonth: ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"].map((month) => ({ month, count: 0 })) };
const f1Post = (n: number, createdAt: string, mediaType: "photo" | "video" | null, excerpt: string, name: string, likes: number, comments: number) => ({
  id: f1Id(900 + n), createdAt, mediaType, excerpt, author: { publicName: name }, likeCount: likes, commentCount: comments,
});
const f1DashPosts = [
  f1Post(1, "2026-12-18T17:40:00.000Z", "video", "Sunday league winner from 25 yards, the keeper never moved.", "ade_b", 42, 9),
  f1Post(2, "2026-12-18T12:05:00.000Z", "photo", "New boots for the cup final on Saturday.", "kemi_gk", 17, 3),
  f1Post(3, "2026-12-17T20:15:00.000Z", null, "Looking for a left back for our Tuesday five-a-side. DM me.", "Soccernity member", 4, 6),
  f1Post(4, "2026-12-17T09:30:00.000Z", "photo", "Frost on the pitch but we played anyway.", "ife_9", 28, 2),
  f1Post(5, "2026-12-16T18:00:00.000Z", null, "Who is up for a charity match in January?", "tunde_a", 11, 14),
];
const f1DashMocks = (stats: Resp, posts: Resp) => [get("/admin/dashboard/stats", stats), get("/admin/dashboard/latest-posts", posts)];

// ---- articles ----
const f1Article = (n: number, title: string, status: "draft" | "published", category: string, createdAt: string) => ({
  id: f1Id(100 + n), title, status, categoryId: f1Id(110 + (category.length % 3)), category: { id: f1Id(110 + (category.length % 3)), name: category },
  authorAdminId: ADM_TOLA, publishedAt: status === "published" ? createdAt : null, createdAt, coverImageId: null, coverImage: null,
});
const F1_ARTICLES = [
  f1Article(1, "Weekend round-up: Riverside Sunday League", "draft", "News", "2026-12-17T09:00:00.000Z"),
  f1Article(2, "How to run a safe youth training session", "published", "Features", "2026-12-15T09:00:00.000Z"),
  f1Article(3, "Five drills for left-footed defenders", "published", "Features", "2026-12-12T09:00:00.000Z"),
  f1Article(4, "Club spotlight: Metro Rovers", "draft", "Club stories", "2026-12-09T09:00:00.000Z"),
  f1Article(5, "Match report: Northgate 3–2 Millside", "published", "Match reports", "2026-12-06T09:00:00.000Z"),
];
const f1ArticleList = (items: unknown[], nextCursor: string | null = null): Resp => ok({ items, nextCursor });
const F1_ARTICLE_PATCH = /^\/admin\/articles\/[^/]+$/;
const F1_ART_READY = "Weekend round-up: Riverside Sunday League";

// ---- users ----
const f1User = (n: number, displayName: string, username: string | null, accountStatus: string, createdAt: string) => ({
  id: f1Id(200 + n), displayName, username, email: `${displayName.split(" ")[0].toLowerCase()}@example.test`, accountStatus, createdAt,
});
const F1_USERS = [
  f1User(1, "Ade Bakare", "ade_b", "active", "2026-12-14T12:00:00.000Z"),
  f1User(2, "Kemi Adeyemi", "kemi_gk", "active", "2026-12-10T12:00:00.000Z"),
  f1User(3, "Tunde Alabi", null, "suspended", "2026-11-28T12:00:00.000Z"),
  f1User(4, "Ife Nwosu", "ife_9", "active", "2026-11-19T12:00:00.000Z"),
  f1User(5, "Chika Obi", "chika_o", "deactivated", "2026-10-30T12:00:00.000Z"),
  f1User(6, "Lola Peters", null, "pending_deletion", "2026-10-02T12:00:00.000Z"),
];
const f1UserList = (items: unknown[], nextCursor: string | null = null): Resp => ok({ items, nextCursor });
const F1_USERS_SUSPENDED = F1_USERS.filter((u) => u.accountStatus === "suspended");
const F1_USERS_BY_TAB = f1ByParam("status", { suspended: f1UserList(F1_USERS_SUSPENDED), active: f1UserList(F1_USERS.filter((u) => u.accountStatus === "active")) }, f1UserList(F1_USERS));
const F1_USER_PATCH = /^\/admin\/users\/[^/]+$/;
const f1UserOk = (u: ReturnType<typeof f1User>, accountStatus: string) => ok({ deleted: false, user: { ...u, accountStatus } });
const f1Block = seq(f1Click("Block"));
const f1BlockPickAndSubmit = seq(
  f1Click("Block"),
  async (pg) => { await pg.getByRole("dialog").getByText("Harassment or bullying", { exact: true }).click(); },
  f1DialogClick("Suspend account"),
);

// ---- moderation queue ----
const f1Report = (n: number, over: Record<string, unknown> = {}) => ({
  id: f1Id(300 + n), reporterId: f1Id(400 + n), reporterContactEmail: null, reporterContactName: null, targetType: "post", targetId: f1Id(500 + n),
  reasonCategory: "harassment_or_bullying", reason: "Abusive replies under my post.", status: "open", createdAt: "2026-12-17T10:00:00.000Z",
  concernsMinor: false, severity: "medium", reviewedByAdminId: null, reviewedAt: null, actionTaken: null, appealStatus: null, appealReason: null,
  appealedAt: null, appealReviewedByAdminId: null, appealReviewedAt: null, escalatedAt: null, escalatedByAdminId: null, escalationNotes: null,
  escalatedToAuthority: false, ...over,
});
const F1_REPORTS = [
  f1Report(1),
  f1Report(2, { targetType: "user", reasonCategory: "child_safety_concern", severity: "high", concernsMinor: true }),
  f1Report(3, { targetType: "comment", reasonCategory: "spam_or_scam", severity: "low", reporterId: null, reporterContactEmail: "reporter@example.test" }),
  f1Report(4, { targetType: "message", reasonCategory: "threats_or_violence", severity: "critical" }),
  f1Report(5, { targetType: "banter_room", reasonCategory: "other", severity: "medium" }),
  f1Report(6, { reasonCategory: null, source: "contact_enquiry", reporterId: null, reporterContactEmail: "parent@example.test", severity: "medium" }),
];
const F1_APPEALS = [
  f1Report(11, { status: "actioned", actionTaken: "content_removed", reviewedByAdminId: ADM_TOLA, reviewedAt: "2026-12-15T12:00:00.000Z", appealStatus: "pending", appealReason: "That was a joke between friends.", appealedAt: "2026-12-16T18:00:00.000Z" }),
  f1Report(12, { targetType: "user", reasonCategory: "impersonation_or_fake_account", status: "actioned", actionTaken: "user_suspended", reviewedByAdminId: ADM_LAST, reviewedAt: "2026-12-14T12:00:00.000Z", appealStatus: "pending", appealReason: "This is my real account.", appealedAt: "2026-12-15T09:00:00.000Z", severity: "high" }),
];
const f1Reports = (items: unknown[], nextCursor: string | null = null): Resp => ok({ items, nextCursor });
const F1_REPORTS_PATH = "/admin/moderation/reports";

// ---- media library ----
const f1Media = (n: number, file: string, type: "image" | "video", size: number, createdAt: string) => ({
  id: f1Id(600 + n), uploaderId: ADM_TOLA, url: `http://localhost:3000/media/uploads/${f1Id(700 + n).slice(0, 8)}-${file}`, type, size, createdAt,
});
const F1_MEDIA = [
  f1Media(1, "sunday-league-highlights.mp4", "video", 48_201_344, "2026-12-17T14:30:00.000Z"),
  f1Media(2, "pitch-at-dawn.png", "image", 2_348_112, "2026-12-16T09:05:00.000Z"),
  f1Media(3, "youth-training-cones.jpg", "image", 884_736, "2026-12-14T16:45:00.000Z"),
  f1Media(4, "cup-final-trailer.mp4", "video", 12_582_912, "2026-12-11T11:10:00.000Z"),
  f1Media(5, "team-photo-metro-rovers.png", "image", 3_145_728, "2026-12-08T08:20:00.000Z"),
];
const f1MediaList = (items: unknown[], nextCursor: string | null = null): Resp => ok({ items, nextCursor });

// ---- contest console ----
const F1_WARN_NONE = { nextMonthMissing: null, sweepStale: null };
const f1Entry = (week: number, n: number, name: string, over: Record<string, unknown> = {}) => ({
  entryId: f1Id(800 + week * 10 + n), kind: "weekly", submittedAt: "2026-12-02T10:00:00.000Z", entrant: { userId: f1Id(850 + week * 10 + n), publicName: name },
  post: { id: f1Id(870 + week * 10 + n), contentText: "My entry for this week.", mediaUrls: [], createdAt: "2026-12-02T10:00:00.000Z", likeCount: 30 - n, commentCount: 5 },
  qualified: true, phase1Tally: 140 - n * 12, phase1Rank: n, voteCount: 20 - n * 3, finalTally: null, finalRank: null, position: null, ...over,
});
const F1_OPENS = ["2026-12-01", "2026-12-08", "2026-12-15"];
const F1_CLOSES = ["2026-12-07", "2026-12-14", "2026-12-21"];
const F1_ENTRY_CLOSES = ["2026-12-04", "2026-12-11", "2026-12-18"];
const f1Round = (week: number, over: Record<string, unknown> = {}) => (week === 4
  ? { id: "r4", weekNumber: 4, status: "scheduled", opensAt: "2026-12-22T08:00:00.000Z", closesAt: "2026-12-31T23:59:00.000Z", judgedAt: null, task: "Final: your best one-touch finish.", entriesCloseAt: null, votesLockAt: null, viewWatchLimitSeconds: null, forfeited: false, forfeitReason: null, entryCount: 0, entries: [], ...over }
  : { id: `r${week}`, weekNumber: week, status: "judged", opensAt: `${F1_OPENS[week - 1]}T08:00:00.000Z`, closesAt: `${F1_CLOSES[week - 1]}T20:00:00.000Z`, judgedAt: `${F1_CLOSES[week - 1]}T20:00:00.000Z`, task: `Week ${week}: show your first touch.`, entriesCloseAt: `${F1_ENTRY_CLOSES[week - 1]}T23:59:00.000Z`, votesLockAt: `${F1_CLOSES[week - 1]}T20:00:00.000Z`, viewWatchLimitSeconds: 10, forfeited: false, forfeitReason: null, entryCount: 0, entries: [], ...over });
const F1_NAMES = ["ade_b", "kemi_gk", "ife_9", "tunde_a"];
const f1Entries = (week: number, count: number) => Array.from({ length: count }, (_, i) => f1Entry(week, i + 1, F1_NAMES[i % F1_NAMES.length], i === count - 1 && count > 3 ? { qualified: false, phase1Rank: null } : {}));
const F1_CONTEST_SETTINGS = { minimumTally: 40, weeklyPoints: [500, 300, 150], monthlyPoints: [2000, 1200, 600], followersExcludedWeek4: false, exposureTolerancePercent: 10, exposureViewerDailyCap: 3 };
const F1_EDITABLE = { beforeLaunch: false, title: false, description: true, minimumTally: false, placementPoints: false, followersExcludedWeek4: true, exposureTolerancePercent: true, exposureViewerDailyCap: true, taskByWeek: { 1: false, 2: false, 3: false, 4: true }, watchLimitByWeek: { 1: false, 2: false, 3: false } };
const F1_CYCLE = { id: "cycle-dec", title: "December Skills Contest", description: "Show us your best first touch, finish and flair.", monthKey: "2026-12", status: "active", startsAt: "2026-12-01T08:00:00.000Z", endsAt: "2027-01-01T00:00:00.000Z", finalOpenedAt: null, crownedAt: null };
const F1_WINNERS = [
  { weekNumber: 1, position: 1, userId: f1Id(851), publicName: "ade_b", entryId: f1Id(811), postId: f1Id(871) },
  { weekNumber: 1, position: 2, userId: f1Id(852), publicName: "kemi_gk", entryId: f1Id(812), postId: f1Id(872) },
  { weekNumber: 1, position: 3, userId: f1Id(853), publicName: "ife_9", entryId: f1Id(813), postId: f1Id(873) },
  { weekNumber: 2, position: 1, userId: f1Id(862), publicName: "kemi_gk", entryId: f1Id(822), postId: f1Id(882) },
  { weekNumber: 2, position: 2, userId: f1Id(861), publicName: "ade_b", entryId: f1Id(821), postId: f1Id(881) },
  { weekNumber: 2, position: 3, userId: f1Id(864), publicName: "tunde_a", entryId: f1Id(824), postId: f1Id(884) },
];
/** The running contest: weeks 1 and 2 decided, week 3 voting open on 19 Dec. */
const f1Running = (over: Record<string, unknown> = {}) => ({
  warnings: F1_WARN_NONE, cycle: F1_CYCLE, settings: F1_CONTEST_SETTINGS, editable: F1_EDITABLE, phase: "weeks_1_2",
  calendarState: { kind: "week_voting", weekNumber: 3, locksAt: "2026-12-21T20:00:00.000Z" },
  rounds: [f1Round(1, { entryCount: 4, entries: f1Entries(1, 4) }), f1Round(2, { entryCount: 4, entries: f1Entries(2, 4) }), f1Round(3, { status: "open", judgedAt: null, entryCount: 3, entries: f1Entries(3, 3) }), f1Round(4)],
  weeklyWinners: F1_WINNERS, finalists: [], forfeitedWeeks: [], notRunWeeks: [], finalRanking: null, monthlyStandings: [], finalOutcome: "pending", ...over,
});
const F1_STANDINGS = [
  { position: 1, userId: f1Id(851), publicName: "ade_b" }, { position: 2, userId: f1Id(852), publicName: "kemi_gk" }, { position: 3, userId: f1Id(853), publicName: "ife_9" },
];
const f1Completed = (over: Record<string, unknown> = {}) => f1Running({
  cycle: { ...F1_CYCLE, status: "completed", finalOpenedAt: "2026-12-28T08:00:00.000Z", crownedAt: "2026-12-31T23:59:00.000Z" },
  phase: "crowned", calendarState: { kind: "completed", endedAt: "2026-12-31T23:59:00.000Z" },
  rounds: [f1Round(1, { entryCount: 4, entries: f1Entries(1, 4) }), f1Round(2, { entryCount: 4, entries: f1Entries(2, 4) }), f1Round(3, { entryCount: 3, entries: f1Entries(3, 3) }), f1Round(4, { status: "judged", judgedAt: "2026-12-31T23:59:00.000Z", entryCount: 3, entries: f1Entries(4, 3) })],
  finalists: F1_STANDINGS.map((s) => ({ userId: s.userId, publicName: s.publicName })), monthlyStandings: F1_STANDINGS, finalOutcome: "winners", ...over,
});
const f1ContestNone = { warnings: F1_WARN_NONE, cycle: null, settings: null, editable: null, phase: null, calendarState: null, rounds: [], weeklyWinners: [], finalists: [], forfeitedWeeks: [], finalRanking: null, monthlyStandings: [], finalOutcome: null };
const F1_CONTEST_PATH = "/admin/contest/current";

// ---- competitions list ----
const f1Comp = (n: number, name: string, type: "prediction" | "commentary", status: string, entryCount: number, opensAt: string, closesAt: string, fixtureCount = 0) => ({
  id: f1Id(1100 + n), name, type, mechanism: type === "prediction" ? "accuracy" : "community_vote", customScoringText: null, entryBrief: "Make your entry before the competition closes.",
  status, opensAt, closesAt, votingClosesAt: type === "commentary" ? closesAt : null, maxEntriesPerUser: 1, leaderboardVisible: true, createdAt: "2026-11-20T10:00:00.000Z",
  openedAt: status === "draft" ? null : opensAt, closedAt: ["closed", "scored", "judged", "published"].includes(status) ? closesAt : null, resultsReadyAt: null, publishedAt: status === "published" ? closesAt : null,
  cancelledAt: status === "cancelled" ? closesAt : null, entryCount, fixtureCount,
});
const F1_COMPS = [
  f1Comp(1, "Boxing Day Predictions", "prediction", "draft", 0, "2026-12-24T08:00:00.000Z", "2026-12-26T11:00:00.000Z", 6),
  f1Comp(2, "December Commentary Challenge", "commentary", "open", 23, "2026-12-14T08:00:00.000Z", "2026-12-21T17:00:00.000Z", 1),
  f1Comp(3, "Matchday Predictor: Round 17", "prediction", "closed", 112, "2026-12-04T08:00:00.000Z", "2026-12-06T14:00:00.000Z", 10),
  f1Comp(4, "Goal of the Month: November", "commentary", "scored", 31, "2026-11-01T08:00:00.000Z", "2026-11-28T17:00:00.000Z"),
  f1Comp(5, "Matchday Predictor: Round 16", "prediction", "published", 98, "2026-11-27T08:00:00.000Z", "2026-11-29T14:00:00.000Z", 10),
  f1Comp(6, "Cup Weekend Commentary", "commentary", "cancelled", 2, "2026-11-13T08:00:00.000Z", "2026-11-15T17:00:00.000Z", 2),
];
const f1CompList = (items: unknown[], nextCursor: string | null = null): Resp => ok({ items, nextCursor });
const F1_COMP_READY = "Boxing Day Predictions";

// ---- tournaments list ----
const f1Tourn = (n: number, name: string, country: string, regionName: string | null, status: string, registrationOpen: boolean, startDate: string | null, areaCount: number, entryCount: number) => ({
  id: f1Id(1200 + n), name, country, regionName, timezone: "Europe/London", areaLabel: "Area", maxAgeYears: 17, status, startDate, registrationClosedAt: status === "open" && !registrationOpen ? "2026-12-10T12:00:00.000Z" : null,
  registrationOpen, showPlayerNames: false, createdAt: "2026-11-01T10:00:00.000Z", updatedAt: "2026-12-01T10:00:00.000Z", cancelledAt: status === "cancelled" ? "2026-12-02T10:00:00.000Z" : null,
  areaCount, stageCount: 2, entryCount,
});
const F1_TOURNS = [
  f1Tourn(1, "Riverside Community Cup", "GB", "Riverside State", "open", true, "2027-03-14", 3, 15),
  f1Tourn(2, "Lakeside Youth Festival", "NG", "Lakeside", "open", false, "2027-02-20", 4, 28),
  f1Tourn(3, "Northgate Winter Series", "GB", null, "running", false, "2026-12-12", 2, 16),
  f1Tourn(4, "Harbour Under-15 Trophy", "KE", "Harbour County", "draft", false, null, 0, 0),
  f1Tourn(5, "Autumn Schools Shield", "GB", "Eastshire", "finished", false, "2026-10-04", 5, 40),
  f1Tourn(6, "Highland Five-a-side", "GB", "Highlands", "cancelled", false, "2026-11-15", 1, 4),
];
const f1TournList = (items: unknown[], nextCursor: string | null = null): Resp => ok({ items, nextCursor });
const F1_TOURN_READY = "Riverside Community Cup";

// ---- clubs ----
const f1Club = (n: number, name: string, league: string, country: string, memberCount: number, disabledAt: string | null = null) => ({ id: f1Id(1300 + n), name, league, country, memberCount, disabledAt });
const F1_CLUBS = [
  f1Club(1, "Riverside Rovers", "Riverside Sunday League", "England", 4812),
  f1Club(2, "Metro Rovers", "Metro Premier League", "England", 1290),
  f1Club(3, "Lagos Lions FC", "Island Amateur League", "Nigeria", 2204),
  f1Club(4, "Highland Harriers", "Highland Community League", "Scotland", 311, "2026-12-10T09:00:00.000Z"),
  f1Club(5, "Northgate Athletic", "Metro Premier League", "England", 87),
  f1Club(6, "Harbour United", "Island Amateur League", "Nigeria", 0),
];
const F1_CLUB_FILTERS = {
  countries: ["England", "Nigeria", "Scotland"],
  leagues: [
    { name: "Riverside Sunday League", country: "England" }, { name: "Metro Premier League", country: "England" },
    { name: "Island Amateur League", country: "Nigeria" }, { name: "Highland Community League", country: "Scotland" },
  ],
};
const f1ClubPage = (items: unknown[], nextCursor: string | null = null): Resp => ok({ items, nextCursor });
const f1ClubMocks = (list: Resp | Handler, extra: Mock[] = []): Mock[] => [get("/admin/clubs/filters", ok(F1_CLUB_FILTERS)), get("/admin/clubs", list), ...extra];
const F1_CLUB_READY = "Riverside Rovers";
const F1_CLUB_DISABLE = /^\/admin\/clubs\/[^/]+\/disable$/;
const F1_CLUB_ENABLE = /^\/admin\/clubs\/[^/]+\/enable$/;
const F1_CLUB_ONE = /^\/admin\/clubs\/[^/]+$/;
const f1AddFill = async (pg: Page) => {
  const d = pg.getByRole("dialog");
  await d.getByLabel("Name", { exact: true }).fill("Eastgate Wanderers");
  await d.getByLabel("League", { exact: true }).fill("Metro Premier League");
  await d.getByLabel("Country", { exact: true }).fill("England");
};
const f1OpenAdd = seq(f1Click("Add club"), async (pg) => { await pg.getByRole("dialog").getByText("Add a club").waitFor(); });
const f1AddSubmit = seq(f1OpenAdd, f1AddFill, f1DialogClick("Add club"));
const f1OpenEdit = seq(f1Click("Edit Riverside Rovers"), async (pg) => { await pg.getByRole("dialog").getByText("Edit club").waitFor(); });
const f1OpenDisable = seq(f1Click("Disable Riverside Rovers"), async (pg) => { await pg.getByRole("dialog").getByText("Disable this club?").waitFor(); });

// ---- settings roles list ----
const f1Staff = (n: number, fullName: string, role: string, over: Record<string, unknown> = {}) => ({
  id: f1Id(1400 + n), email: `${fullName.split(" ")[0].toLowerCase()}@example.test`, fullName, role, accountStatus: "active", createdAt: "2026-06-01T09:00:00.000Z",
  childSafetyVetted: false, vettedAt: null, vettedByAdminId: null, twoFactorEnabled: true,
  actionsAllowed: { changeRole: true, assignableRoles: ["editor", "moderator"], deactivate: true, resetTwoFactor: true, sendPasswordReset: true }, removeBlockedReason: null, ...over,
});
const F1_STAFF = [
  { ...STAFF[0] },
  f1Staff(1, "Tola Bello", "editor"),
  f1Staff(2, "Amara Okoye", "moderator", { twoFactorEnabled: false, childSafetyVetted: true }),
  f1Staff(3, "Bisi Daniel", "tournament_coordinator"),
  f1Staff(4, "Chidi Eze", "admin"),
  f1Staff(5, "Kunle Ajayi", "editor", { accountStatus: "deactivated", actionsAllowed: { changeRole: true, assignableRoles: ["editor", "moderator"], deactivate: false, resetTwoFactor: true, sendPasswordReset: false } }),
  { ...STAFF[2] },
];
const f1StaffPage = (items: unknown[], nextCursor: string | null = null): Resp => ok({ items, nextCursor });
const F1_RESET_PATH = /^\/admin\/staff\/[^/]+\/password-reset$/;
const f1OpenReset = seq(f1Click("Send password reset link: Tola Bello"), async (pg) => { await pg.getByRole("dialog").getByText("Send a password reset link to Tola Bello?").waitFor(); });
const f1SendReset = seq(f1OpenReset, f1DialogClick("Send link"));

// ---- search results ----
const f1SearchUser = (n: number, displayName: string, username: string | null, accountStatus: string) => ({
  matchedOn: "username", id: f1Id(1500 + n), displayName, username, email: `${displayName.split(" ")[0].toLowerCase()}@example.test`, accountStatus, createdAt: "2026-11-20T12:00:00.000Z",
});
const f1SearchResult = {
  groups: {
    users: { truncated: false, items: [f1SearchUser(1, "Ade Bakare", "ade_b", "active"), f1SearchUser(2, "Adewale Cole", "adewale_c", "suspended"), f1SearchUser(3, "Adeline Ross", null, "deactivated")] },
    reports: { truncated: false, items: [
      { matchedOn: "target_username", id: f1Id(1600), targetType: "user", targetId: f1Id(1501), status: "open", severity: "high", concernsMinor: true, reasonCategory: "child_safety_concern", createdAt: "2026-12-17T10:00:00.000Z", source: null },
      { matchedOn: "reason_category", id: f1Id(1601), targetType: "post", targetId: f1Id(1502), status: "actioned", severity: "medium", concernsMinor: false, reasonCategory: null, createdAt: "2026-12-12T10:00:00.000Z", source: "contact_enquiry" },
    ] },
    contactEnquiries: { truncated: false, items: [
      { matchedOn: "email", id: f1Id(1700), name: "Adeola Parent", email: "adeola@example.test", category: "technical_issues", subject: "Cannot upload a clip", status: "new", createdAt: "2026-12-16T09:00:00.000Z", lastMessageAt: "2026-12-16T09:00:00.000Z", handledAt: null, handledByAdminId: null, submitter: "signed_in", hasEscalation: true },
    ] },
    articles: { truncated: false, items: [
      { matchedOn: "title", id: f1Id(1800), title: "Adding a safe-play policy to your club", status: "published", category: { id: f1Id(110), name: "Features" }, publishedAt: "2026-12-05T09:00:00.000Z", createdAt: "2026-12-05T09:00:00.000Z" },
    ] },
    staff: { truncated: false, items: [
      { matchedOn: "name", id: f1Id(1401), email: "adebayo@example.test", fullName: "Adebayo Lawal", role: "moderator", accountStatus: "active", twoFactorEnabled: false },
    ] },
    media: { truncated: false, items: [
      { matchedOn: "item_id", id: f1Id(1900), kind: "video", status: "pending", reportCount: 2, createdAt: f1AgoIso(5), sources: ["auto_check", "user_report"], uploader: { id: f1Id(1501), publicName: "ade_b" } },
    ] },
  },
};
const F1_SEARCH_20 = Array.from({ length: 20 }, (_, i) => f1SearchUser(100 + i, `Ade Person ${String(i + 1).padStart(2, "0")}`, `ade_p${i + 1}`, i % 7 === 3 ? "suspended" : "active"));
const F1_SEARCH_PATH = "/admin/search";
const f1Search = (reply: Resp | Handler) => get(F1_SEARCH_PATH, reply);

// ---- activity (audit log / my activity) ----
const f1Act = (n: number, createdAt: string, actor: string, action: string, targetType: string, notes: string | null) => ({
  id: f1Id(2000 + n), createdAt, actor: { id: actor === "Dayo Founder" ? ADM_ME : ADM_TOLA, displayName: actor }, action, targetType, targetId: f1Id(2100 + n), notes,
});
const F1_ACT_ITEMS = [
  f1Act(1, "2026-12-18T16:42:00.000Z", "Dayo Founder", "report.actioned", "report", "content_removed"),
  f1Act(2, "2026-12-18T15:10:00.000Z", "Tola Bello", "user.status_updated", "user", "suspended"),
  f1Act(3, "2026-12-18T11:25:00.000Z", "Amara Okoye", "media.rejected", "profile_image", "avatar: Not a clear photo of the player"),
  f1Act(4, "2026-12-17T17:00:00.000Z", "Dayo Founder", "user.username_review_decided", "user", "decision=reinstate; username=ade_b; reason=Removed by mistake."),
  f1Act(5, "2026-12-17T09:35:00.000Z", "Tola Bello", "report.appeal_recorded", "report", "pending"),
  f1Act(6, "2026-12-16T13:20:00.000Z", "Dayo Founder", "admin.search_performed", "search", "email"),
  f1Act(7, "2026-12-15T10:05:00.000Z", "Dayo Founder", "competition.created", "competition", null),
  f1Act(8, "2026-12-14T08:50:00.000Z", "Dayo Founder", "admin_user.role_changed", "admin_user", "editor to moderator"),
];
const F1_ACT_MINE = F1_ACT_ITEMS.filter((_, idx) => [2, 3, 4].includes(idx)).map((row) => ({ ...row, actor: { id: ADM_ME, displayName: "Tola Bello" } }));
const f1ActPage = (items: unknown[], nextCursor: string | null = null): Resp => ok({ items, nextCursor });
const F1_ACT_PATH = "/admin/action-log";
const F1_ACT_READY = "Not a clear photo of the player";
const f1PickAction = async (pg: Page) => { await pg.locator("#al-action").selectOption("report.actioned"); await pg.getByRole("button", { name: "Apply filter", exact: true }).click(); };
const f1DateRange = (from: string, to: string) => async (pg: Page) => { await pg.locator("#al-from").fill(from); await pg.locator("#al-to").fill(to); await pg.getByRole("button", { name: "Apply filter", exact: true }).click(); };

// ---- talents weeks ----
const f1Week = (weekStart: string, weekEnd: string, weekNumber: number, source: "community" | "contest", status: string, filled: number) => ({
  weekStart, weekEnd, weekNumber, source, status, published: status === "live" || status === "ended", slots: 10, filled,
});
const F1_WEEKS = [
  f1Week("2026-12-28", "2027-01-04", 53, "community", "draft", 3),
  f1Week("2026-12-21", "2026-12-28", 52, "contest", "scheduled", 10),
  f1Week("2026-12-14", "2026-12-21", 51, "community", "live", 10),
  f1Week("2026-12-07", "2026-12-14", 50, "contest", "ended", 10),
];

const a32Frag1: StateDef[] = [
  // ---- dashboard ----
  A32({ state: "admin-dashboard-populated", route: "/dashboard", how: "stats and latest posts answer", fixture: "4 stat tiles, 6 months of visits, 5 latest posts (photo, video, none)", ready: "Newest first", mocks: f1DashMocks(ok(f1DashStats), ok(f1DashPosts)) }),
  A32({ state: "admin-dashboard-stats-zero", route: "/dashboard", how: "a fresh install: every figure 0, every month 0", fixture: "all stats 0, visitsByMonth six zeros, posts empty", ready: "No posts yet", mocks: f1DashMocks(ok(f1DashStatsZero), ok([])), notes: "The chart draws six 0-height bars with a 0 above each." }),
  A32({ state: "admin-dashboard-loading", route: "/dashboard", how: "both requests held: tiles show an ellipsis, 'Loading…' in the chart card, skeleton rows in Latest posts", fixture: "stats and latest-posts never answer", ready: "Visitor statistics", mocks: f1DashMocks({ hold: true }, { hold: true }) }),
  A32({ state: "admin-dashboard-stats-error", route: "/dashboard", how: "GET stats answers 500: the server's words and Retry above the tiles; tiles show a dash, chart card 'No data yet.'", fixture: "stats 500; latest posts fine", ready: "Try again", mocks: f1DashMocks(fail(500, "Couldn’t load dashboard stats."), ok(f1DashPosts)) }),
  A32({ state: "admin-dashboard-posts-loading", route: "/dashboard", how: "latest-posts held while stats are loaded", fixture: "latest posts never answers", ready: "Latest posts", after: "58230", mocks: f1DashMocks(ok(f1DashStats), { hold: true }) }),
  A32({ state: "admin-dashboard-posts-empty", route: "/dashboard", how: "latest-posts answers []", fixture: "posts []", ready: "No posts yet", mocks: f1DashMocks(ok(f1DashStats), ok([])) }),
  A32({ state: "admin-dashboard-posts-error", route: "/dashboard", how: "latest-posts answers 500: the fixed banner and 'Try again'", fixture: "latest posts 500", ready: "Couldn’t load the latest posts", mocks: f1DashMocks(ok(f1DashStats), fail(500)) }),

  // ---- articles list ----
  A32({ state: "admin-articles-populated", route: "/articles", how: "list answers 5 articles (2 draft, 3 published), no next page", fixture: "5 articles, nextCursor null", ready: F1_ART_READY, mocks: [get("/admin/articles", f1ArticleList(F1_ARTICLES))] }),
  A32({ state: "admin-articles-populated-load-more", route: "/articles", how: "list answers a first page with a next cursor: 'Load more' under the table", fixture: "5 articles, nextCursor c2", ready: F1_ART_READY, mocks: [get("/admin/articles", f1ArticleList(F1_ARTICLES, "c2"))], after: "Load more" }),
  A32({ state: "admin-articles-load-more-busy", route: "/articles", how: "'Load more' pressed, the second page held: the button reads 'Loading…'", fixture: "page 2 never answers", ready: F1_ART_READY, mocks: [get("/admin/articles", f1Paged(f1ArticleList(F1_ARTICLES, "c2"), { hold: true }))], act: f1Click("Load more"), after: "Loading…", notes: "A failed Load more has no visible error: the code has no catch (the button just comes back). So no load-more-error state is drawn." }),
  A32({ state: "admin-articles-empty", route: "/articles", how: "list answers []", fixture: "items []", ready: "No articles yet", mocks: [get("/admin/articles", f1ArticleList([]))] }),
  A32({ state: "admin-articles-loading", route: "/articles", how: "list held: 'Loading articles…' under the tabs", fixture: "never answers", ready: "Loading articles…", mocks: [get("/admin/articles", { hold: true })] }),
  A32({ state: "admin-articles-error", route: "/articles", how: "list answers 500: the server's words and Retry", fixture: "500", ready: "Try again", mocks: [get("/admin/articles", fail(500, "Couldn’t load articles."))] }),
  A32({ state: "admin-articles-forbidden", route: "/articles", how: "signed in as a moderator, the API answers 403 (the page has no role gate of its own)", fixture: "role moderator; list 403 'Forbidden resource'", ready: "Forbidden resource", mocks: [...ADMIN_AS("moderator"), get("/admin/articles", fail(403, "Forbidden resource"))], notes: "The API's own words are shown inline with Retry; there is no dedicated no-access card on this page." }),
  A32({ state: "admin-articles-filter-draft", route: "/articles", how: "the Draft tab pressed: only drafts", fixture: "status=draft answers the 2 drafts", ready: F1_ART_READY, mocks: [get("/admin/articles", f1ByParam("status", { draft: f1ArticleList(F1_ARTICLES.filter((a) => a.status === "draft")) }, f1ArticleList(F1_ARTICLES)))], act: f1Tab("Draft", "Five drills for left-footed defenders") }),
  A32({ state: "admin-articles-filter-empty", route: "/articles", how: "the Published tab pressed, nothing published", fixture: "status=published answers []", ready: F1_ART_READY, mocks: [get("/admin/articles", f1ByParam("status", { published: f1ArticleList([]) }, f1ArticleList(F1_ARTICLES)))], act: f1Click("Published"), after: "No articles yet", notes: "A filtered empty list says 'No articles yet / Create the first one', the same as an unfiltered one." }),
  A32({ state: "admin-articles-publish-busy", route: "/articles", how: "Publish pressed on the first (draft) row, PATCH held: 'Updating…'", fixture: "PATCH /admin/articles/:id never answers", ready: F1_ART_READY, mocks: [get("/admin/articles", f1ArticleList(F1_ARTICLES)), patch(F1_ARTICLE_PATCH, { hold: true })], act: f1Click("Publish"), after: "Updating…" }),
  A32({ state: "admin-articles-publish-error", route: "/articles", how: "Publish pressed, PATCH answers 500: the row's error line", fixture: "PATCH 500", ready: F1_ART_READY, mocks: [get("/admin/articles", f1ArticleList(F1_ARTICLES)), patch(F1_ARTICLE_PATCH, fail(500, "Couldn’t update this article."))], act: f1Click("Publish"), after: "Couldn’t update this article." }),

  // ---- users list ----
  A32({ state: "admin-users-populated", route: "/users", how: "list answers 6 users (active, suspended, deactivated, pending deletion)", fixture: "6 users, nextCursor null", ready: "Ade Bakare", mocks: [get("/admin/users", f1UserList(F1_USERS))] }),
  A32({ state: "admin-users-load-more-busy", route: "/users", how: "first page with a cursor, 'Load more' pressed, page 2 held", fixture: "page 2 never answers", ready: "Ade Bakare", mocks: [get("/admin/users", f1Paged(f1UserList(F1_USERS, "c2"), { hold: true }))], act: f1Click("Load more"), after: "Loading…" }),
  A32({ state: "admin-users-empty", route: "/users", how: "list answers []", fixture: "items []", ready: "Nothing matches this filter.", mocks: [get("/admin/users", f1UserList([]))], notes: "The empty card says 'No users / Nothing matches this filter.' even with the All tab and no filter." }),
  A32({ state: "admin-users-loading", route: "/users", how: "list held: 'Loading users…'", fixture: "never answers", ready: "Loading users…", mocks: [get("/admin/users", { hold: true })] }),
  A32({ state: "admin-users-error", route: "/users", how: "list answers 500: the server's words and Retry", fixture: "500", ready: "Try again", mocks: [get("/admin/users", fail(500, "Couldn’t load users."))] }),
  A32({ state: "admin-users-forbidden", route: "/users", how: "signed in as an editor, the API answers 403", fixture: "role editor; list 403 'Forbidden resource'", ready: "Forbidden resource", mocks: [...ADMIN_AS("editor"), get("/admin/users", fail(403, "Forbidden resource"))], notes: "No dedicated no-access card; the API's words show inline with Retry." }),
  A32({ state: "admin-users-tab-suspended", route: "/users", how: "the Suspended tab pressed", fixture: "status=suspended answers the one suspended user", ready: "Ade Bakare", mocks: [get("/admin/users", F1_USERS_BY_TAB)], act: f1Tab("Suspended", "Ade Bakare") }),
  A32({ state: "admin-users-block-dialog", route: "/users", how: "Block pressed on the first row: 'Suspend this account?' with the nine reason categories (none chosen)", fixture: "first row Ade Bakare, active", ready: "Ade Bakare", mocks: [get("/admin/users", f1UserList(F1_USERS))], act: f1Block, after: "Suspend this account?", viewportOnly: true }),
  A32({ state: "admin-users-block-dialog-category-missing", route: "/users", how: "Block, then 'Suspend account' pressed with no category: 'Choose a reason category.' (no request is sent)", fixture: "no PATCH answered", ready: "Ade Bakare", mocks: [get("/admin/users", f1UserList(F1_USERS))], act: seq(f1Block, f1DialogClick("Suspend account")), after: "Choose a reason category.", viewportOnly: true }),
  A32({ state: "admin-users-block-dialog-busy", route: "/users", how: "a category chosen, 'Suspend account' pressed, PATCH held: 'Suspending…'", fixture: "PATCH /admin/users/:id never answers", ready: "Ade Bakare", mocks: [get("/admin/users", f1UserList(F1_USERS)), patch(F1_USER_PATCH, { hold: true })], act: f1BlockPickAndSubmit, after: "Suspending…", viewportOnly: true }),
  A32({ state: "admin-users-block-dialog-error", route: "/users", how: "a category chosen, PATCH answers 500: the dialog stays open with the fixed error line", fixture: "PATCH 500", ready: "Ade Bakare", mocks: [get("/admin/users", f1UserList(F1_USERS)), patch(F1_USER_PATCH, fail(500))], act: f1BlockPickAndSubmit, after: "Couldn’t suspend this account. Please try again.", viewportOnly: true }),
  A32({ state: "admin-users-block-dialog-refused", route: "/users", how: "a category chosen, PATCH answers 400: the API's own words in the dialog", fixture: "PATCH 400 'This account is already suspended.'", ready: "Ade Bakare", mocks: [get("/admin/users", f1UserList(F1_USERS)), patch(F1_USER_PATCH, fail(400, "This account is already suspended."))], act: f1BlockPickAndSubmit, after: "This account is already suspended.", viewportOnly: true }),
  A32({ state: "admin-users-block-done", route: "/users", how: "a category chosen, PATCH answers 200: the dialog closes and the row shows 'suspended' with an Unblock button", fixture: "PATCH answers the user with accountStatus suspended", ready: "Ade Bakare", mocks: [get("/admin/users", f1UserList(F1_USERS)), patch(F1_USER_PATCH, f1UserOk(F1_USERS[0], "suspended"))], act: seq(f1BlockPickAndSubmit, async (pg) => { await pg.getByRole("dialog").waitFor({ state: "hidden" }); }) }),
  A32({ state: "admin-users-delete-confirm", route: "/users", how: "Delete pressed on the first row: the inline 'Delete this user? This cannot be undone.' with Confirm delete and Cancel", fixture: "first row Ade Bakare", ready: "Ade Bakare", mocks: [get("/admin/users", f1UserList(F1_USERS))], act: f1Click("Delete"), after: "Delete this user? This cannot be undone." }),
  A32({ state: "admin-users-delete-busy", route: "/users", how: "Confirm delete pressed, PATCH held: 'Deleting…'", fixture: "PATCH never answers", ready: "Ade Bakare", mocks: [get("/admin/users", f1UserList(F1_USERS)), patch(F1_USER_PATCH, { hold: true })], act: seq(f1Click("Delete"), f1Click("Confirm delete")), after: "Deleting…" }),
  A32({ state: "admin-users-delete-error", route: "/users", how: "Confirm delete pressed, PATCH answers 500: the row error (the inline confirm closes)", fixture: "PATCH 500", ready: "Ade Bakare", mocks: [get("/admin/users", f1UserList(F1_USERS)), patch(F1_USER_PATCH, fail(500, "Couldn’t delete this user."))], act: seq(f1Click("Delete"), f1Click("Confirm delete")), after: "Couldn’t delete this user." }),
  A32({ state: "admin-users-unblock-busy", route: "/users", how: "Suspended tab, Unblock pressed, PATCH held: the button reads 'Updating…'", fixture: "PATCH never answers", ready: "Ade Bakare", mocks: [get("/admin/users", F1_USERS_BY_TAB), patch(F1_USER_PATCH, { hold: true })], act: seq(f1Tab("Suspended", "Ade Bakare"), f1Click("Unblock")), after: "Updating…" }),
  A32({ state: "admin-users-unblock-error", route: "/users", how: "Suspended tab, Unblock pressed, PATCH answers 500: the row error", fixture: "PATCH 500", ready: "Ade Bakare", mocks: [get("/admin/users", F1_USERS_BY_TAB), patch(F1_USER_PATCH, fail(500, "Couldn’t update this user."))], act: seq(f1Tab("Suspended", "Ade Bakare"), f1Click("Unblock")), after: "Couldn’t update this user." }),

  // ---- moderation queue (Open Reports and Appeals tabs) ----
  A32({ state: "admin-moderation-open-populated", route: "/moderation", how: "Open Reports tab: 6 reports (a minor flag, a public reporter, a Contact Us report, a null category) and a next cursor", fixture: "6 open reports, nextCursor c2", ready: "Harassment or bullying", mocks: [get(F1_REPORTS_PATH, f1Reports(F1_REPORTS, "c2"))] }),
  A32({ state: "admin-moderation-open-load-more-busy", route: "/moderation", how: "'Load more' pressed, page 2 held", fixture: "page 2 never answers", ready: "Harassment or bullying", mocks: [get(F1_REPORTS_PATH, f1Paged(f1Reports(F1_REPORTS, "c2"), { hold: true }))], act: f1Click("Load more"), after: "Loading…" }),
  A32({ state: "admin-moderation-open-empty", route: "/moderation", how: "Open Reports: list answers []", fixture: "items []", ready: "No open reports", mocks: [get(F1_REPORTS_PATH, f1Reports([]))] }),
  A32({ state: "admin-moderation-open-loading", route: "/moderation", how: "list held: 'Loading the moderation queue…'", fixture: "never answers", ready: "Loading the moderation queue…", mocks: [get(F1_REPORTS_PATH, { hold: true })] }),
  A32({ state: "admin-moderation-open-error", route: "/moderation", how: "list answers 500: the server's words and Retry", fixture: "500", ready: "Try again", mocks: [get(F1_REPORTS_PATH, fail(500, "Couldn’t load the reports."))] }),
  A32({ state: "admin-moderation-appeals-populated", route: "/moderation?tab=appeals", how: "Appeals tab (opened with ?tab=appeals, the link the Contact enquiries tab uses): 2 actioned reports with a pending appeal", fixture: "status=actioned answers 2 reports, appealStatus pending", ready: "Impersonation or fake account", mocks: [get(F1_REPORTS_PATH, f1Reports(F1_APPEALS))] }),
  A32({ state: "admin-moderation-appeals-empty", route: "/moderation?tab=appeals", how: "Appeals tab, nothing actioned", fixture: "status=actioned answers []", ready: "No pending appeals", mocks: [get(F1_REPORTS_PATH, f1Reports([]))] }),
  A32({ state: "admin-moderation-appeals-loading", route: "/moderation?tab=appeals", how: "Appeals tab, list held", fixture: "never answers", ready: "Loading the moderation queue…", mocks: [get(F1_REPORTS_PATH, { hold: true })] }),
  A32({ state: "admin-moderation-appeals-error", route: "/moderation?tab=appeals", how: "Appeals tab, list answers 500", fixture: "500", ready: "Try again", mocks: [get(F1_REPORTS_PATH, fail(500, "Couldn’t load the reports."))] }),

  // ---- media library ----
  A32({ state: "admin-media-populated", route: "/media", how: "list answers 5 files (images and videos), no next page", fixture: "5 media assets", ready: "sunday-league-highlights.mp4", mocks: [get("/admin/media", f1MediaList(F1_MEDIA))] }),
  A32({ state: "admin-media-populated-load-more", route: "/media", how: "list answers a first page with a cursor: 'Load more' under the table", fixture: "5 media assets, nextCursor c2", ready: "sunday-league-highlights.mp4", mocks: [get("/admin/media", f1MediaList(F1_MEDIA, "c2"))], after: "Load more" }),
  A32({ state: "admin-media-load-more-busy", route: "/media", how: "'Load more' pressed, page 2 held", fixture: "page 2 never answers", ready: "sunday-league-highlights.mp4", mocks: [get("/admin/media", f1Paged(f1MediaList(F1_MEDIA, "c2"), { hold: true }))], act: f1Click("Load more"), after: "Loading…" }),
  A32({ state: "admin-media-empty", route: "/media", how: "list answers []", fixture: "items []", ready: "No media yet", mocks: [get("/admin/media", f1MediaList([]))] }),
  A32({ state: "admin-media-loading", route: "/media", how: "list held: 'Loading media…'", fixture: "never answers", ready: "Loading media…", mocks: [get("/admin/media", { hold: true })] }),
  A32({ state: "admin-media-error", route: "/media", how: "list answers 500: the server's words and Retry", fixture: "500", ready: "Try again", mocks: [get("/admin/media", fail(500, "Couldn’t load media."))] }),
  A32({ state: "admin-media-forbidden", route: "/media", how: "signed in as a moderator, the API answers 403", fixture: "role moderator; list 403 'Forbidden resource'", ready: "Forbidden resource", mocks: [...ADMIN_AS("moderator"), get("/admin/media", fail(403, "Forbidden resource"))] }),
  A32({ state: "admin-media-filter-videos", route: "/media", how: "the Videos tab pressed", fixture: "type=video answers the 2 videos", ready: "pitch-at-dawn.png", mocks: [get("/admin/media", f1ByParam("type", { video: f1MediaList(F1_MEDIA.filter((x) => x.type === "video")) }, f1MediaList(F1_MEDIA)))], act: f1Tab("Videos", "pitch-at-dawn.png") }),

  // ---- contest console ----
  A32({ state: "admin-contest-running", route: "/contest", how: "a running contest: weeks 1 and 2 decided with winners, week 3 voting open, week 4 scheduled; no warning", fixture: "December Skills Contest, active, calendarState week_voting 3", ready: "Weekly placement points", mocks: [get(F1_CONTEST_PATH, ok(f1Running()))] }),
  A32({ state: "admin-contest-running-entries-expanded", route: "/contest", how: "'Show 3' pressed on week 3: the entries with tally, rank and votes", fixture: "week 3 has 3 entries", ready: "Weekly placement points", mocks: [get(F1_CONTEST_PATH, ok(f1Running()))], act: f1Click("Show 3"), after: "Phase 1 rank 1" }),
  A32({ state: "admin-contest-completed", route: "/contest", how: "a finished contest (the console falls back to the most recent one): all four weeks judged, monthly top 3", fixture: "status completed, finalOutcome winners, 3 standings", ready: "Weekly placement points", mocks: [get(F1_CONTEST_PATH, ok(f1Completed()))] }),
  A32({ state: "admin-contest-final-no-winner", route: "/contest", how: "a contest where week 2 was forfeited and nobody reached the minimum tally: 'No winner this month'", fixture: "finalOutcome no_winner; week 2 forfeited 'No entries by the close'", ready: "No winner this month", mocks: [get(F1_CONTEST_PATH, ok(f1Completed({ finalOutcome: "no_winner", monthlyStandings: [], finalists: [], calendarState: { kind: "completed", endedAt: "2026-12-31T23:59:00.000Z" }, forfeitedWeeks: [{ weekNumber: 2, reason: "No entries by the close" }], rounds: [f1Round(1, { entryCount: 4, entries: f1Entries(1, 4) }), f1Round(2, { forfeited: true, forfeitReason: "No entries by the close" }), f1Round(3, { entryCount: 3, entries: f1Entries(3, 3) }), f1Round(4, { status: "judged", entryCount: 0 })] })))] }),
  A32({ state: "admin-contest-late-start", route: "/contest", how: "a contest created late: weeks 1 and 2 'Did not run' (dashes), week 3 entries open", fixture: "rounds 1 and 2 notRun true, notRunWeeks [1,2]", ready: "Did not run", mocks: [get(F1_CONTEST_PATH, ok(f1Running({ calendarState: { kind: "week_entries", weekNumber: 3, entriesCloseAt: "2026-12-18T23:59:00.000Z" }, notRunWeeks: [1, 2], weeklyWinners: [], rounds: [f1Round(1, { notRun: true, status: "not_run" }), f1Round(2, { notRun: true, status: "not_run" }), f1Round(3, { status: "open", judgedAt: null, entryCount: 3, entries: f1Entries(3, 3) }), f1Round(4)] })))] }),
  A32({ state: "admin-contest-warning-next-month", route: "/contest", how: "the API reports next month's contest is missing: the amber 'Create the January 2027 contest' callout", fixture: "warnings.nextMonthMissing 2027-01", ready: /Next month.s contest has not been created yet/, mocks: [get(F1_CONTEST_PATH, ok(f1Running({ warnings: { nextMonthMissing: { monthKey: "2027-01" }, sweepStale: null } })))] }),
  A32({ state: "admin-contest-warning-sweep-stale", route: "/contest", how: "the API reports the sweep is overdue: the red alert with the London time of the last sweep", fixture: "warnings.sweepStale lastSweepAt 2026-12-19 06:40", ready: "The contest sweep has not run for more than 10 minutes", mocks: [get(F1_CONTEST_PATH, ok(f1Running({ warnings: { nextMonthMissing: null, sweepStale: { lastSweepAt: "2026-12-19T06:40:00.000Z" } } })))] }),
  A32({ state: "admin-contest-warning-current-month-missing", route: "/contest", how: "the current month has no contest and the 08:00 day-15 cutoff has not passed: 'This month has no contest yet…' above the last contest", fixture: "completed December contest; warnings.currentMonthMissing 2027-01, cutoffPassed false, firstWeek 2", ready: "This month has no contest yet", mocks: [get(F1_CONTEST_PATH, ok(f1Completed({ warnings: { nextMonthMissing: null, sweepStale: null, currentMonthMissing: { monthKey: "2027-01", cutoffPassed: false, firstWeek: 2, cutoffAt: "2027-01-15T08:00:00.000Z" } } })))] }),
  A32({ state: "admin-contest-warning-cutoff-passed", route: "/contest", how: "the current month has no contest and the cutoff has passed: 'This month has no contest. The cutoff for starting it has passed.'", fixture: "warnings.currentMonthMissing cutoffPassed true", ready: "The cutoff for starting it has passed", mocks: [get(F1_CONTEST_PATH, ok(f1Completed({ warnings: { nextMonthMissing: null, sweepStale: null, currentMonthMissing: { monthKey: "2027-01", cutoffPassed: true, cutoffAt: "2027-01-15T08:00:00.000Z" } } })))] }),
  A32({ state: "admin-contest-all-warnings", route: "/contest", how: "next-month, current-month and sweep warnings together (the worst case stacking)", fixture: "all three warnings", ready: "The contest sweep has not run for more than 10 minutes", mocks: [get(F1_CONTEST_PATH, ok(f1Completed({ warnings: { nextMonthMissing: { monthKey: "2027-02" }, sweepStale: { lastSweepAt: null }, currentMonthMissing: { monthKey: "2027-01", cutoffPassed: false, firstWeek: 3, cutoffAt: "2027-01-15T08:00:00.000Z" } } })))] }),
  A32({ state: "admin-contest-none", route: "/contest", how: "no contest has ever been created: 'No contest yet' card", fixture: "cycle null", ready: "No contest yet", mocks: [get(F1_CONTEST_PATH, ok(f1ContestNone))], notes: "The page title 'Contest' appears three times in the header area (header, h1) with no contest; Edit contest and Finalist impressions are hidden." }),
  A32({ state: "admin-contest-loading", route: "/contest", how: "GET current held: 'Loading the Contest…'", fixture: "never answers", ready: "Loading the Contest…", mocks: [get(F1_CONTEST_PATH, { hold: true })] }),
  A32({ state: "admin-contest-error", route: "/contest", how: "GET current answers 500: the alert callout with 'Try again'", fixture: "500", ready: "Try again", mocks: [get(F1_CONTEST_PATH, fail(500, "Couldn’t load the Contest."))] }),

  // ---- competitions list ----
  A32({ state: "admin-competitions-populated", route: "/competitions", how: "list answers 6 competitions in every status (draft, open, closed, scored, published, cancelled) and a next cursor", fixture: "6 competitions, nextCursor c2", ready: F1_COMP_READY, mocks: [get("/admin/competitions", f1CompList(F1_COMPS, "c2"))] }),
  A32({ state: "admin-competitions-load-more-busy", route: "/competitions", how: "'Load more' pressed, page 2 held: the table stays and 'Loading competitions…' shows under it", fixture: "page 2 never answers", ready: F1_COMP_READY, mocks: [get("/admin/competitions", f1Paged(f1CompList(F1_COMPS, "c2"), { hold: true }))], act: f1Click("Load more"), after: "Loading competitions…" }),
  A32({ state: "admin-competitions-filter-open", route: "/competitions", how: "Status select set to Open", fixture: "status=open answers the one open competition", ready: F1_COMP_READY, mocks: [get("/admin/competitions", f1ByParam("status", { open: f1CompList([F1_COMPS[1]]) }, f1CompList(F1_COMPS)))], act: f1Select("Status", "open", "Boxing Day Predictions"), after: "December Commentary Challenge" }),
  A32({ state: "admin-competitions-empty", route: "/competitions", how: "list answers []", fixture: "items []", ready: "No competitions yet", mocks: [get("/admin/competitions", f1CompList([]))] }),
  A32({ state: "admin-competitions-empty-filtered", route: "/competitions", how: "Status select set to Judged, nothing matches", fixture: "status=judged answers []", ready: F1_COMP_READY, mocks: [get("/admin/competitions", f1ByParam("status", { judged: f1CompList([]) }, f1CompList(F1_COMPS)))], act: async (pg) => { await pg.getByLabel("Status").selectOption("judged"); }, after: "No competitions match" }),
  A32({ state: "admin-competitions-loading", route: "/competitions", how: "list held: 'Loading competitions…'", fixture: "never answers", ready: "Loading competitions…", mocks: [get("/admin/competitions", { hold: true })] }),
  A32({ state: "admin-competitions-error", route: "/competitions", how: "list answers 500: the alert callout and 'Try again'", fixture: "500", ready: "Try again", mocks: [get("/admin/competitions", fail(500, "Couldn’t load competitions."))] }),
  A32({ state: "admin-competitions-moderator", route: "/competitions", how: "signed in as a moderator: the list without 'Create competition'", fixture: "role moderator; 6 competitions", ready: F1_COMP_READY, mocks: [...ADMIN_AS("moderator"), get("/admin/competitions", f1CompList(F1_COMPS))] }),

  // ---- tournaments list ----
  A32({ state: "admin-tournaments-populated", route: "/tournaments", how: "superadmin: list answers 6 tournaments in every status (open with registration open and closed, running, draft with no date, finished, cancelled) and a next cursor; the Tournaments / Age proofs tabs and 'Create tournament' show", fixture: "6 tournaments, nextCursor c2", ready: F1_TOURN_READY, mocks: [get("/admin/tournaments", f1TournList(F1_TOURNS, "c2"))] }),
  A32({ state: "admin-tournaments-load-more-busy", route: "/tournaments", how: "'Load more' pressed, page 2 held", fixture: "page 2 never answers", ready: F1_TOURN_READY, mocks: [get("/admin/tournaments", f1Paged(f1TournList(F1_TOURNS, "c2"), { hold: true }))], act: f1Click("Load more"), after: "Loading tournaments…" }),
  A32({ state: "admin-tournaments-filter-running", route: "/tournaments", how: "Status select set to Running", fixture: "status=running answers the one running tournament", ready: F1_TOURN_READY, mocks: [get("/admin/tournaments", f1ByParam("status", { running: f1TournList([F1_TOURNS[2]]) }, f1TournList(F1_TOURNS)))], act: f1Select("Status", "running", "Riverside Community Cup"), after: "Northgate Winter Series" }),
  A32({ state: "admin-tournaments-empty", route: "/tournaments", how: "superadmin: list answers []: 'No tournaments yet / Create one to get started.'", fixture: "items []", ready: "No tournaments yet", mocks: [get("/admin/tournaments", f1TournList([]))] }),
  A32({ state: "admin-tournaments-empty-filtered", route: "/tournaments", how: "Status select set to Finished, nothing matches", fixture: "status=finished answers []", ready: F1_TOURN_READY, mocks: [get("/admin/tournaments", f1ByParam("status", { finished: f1TournList([]) }, f1TournList(F1_TOURNS)))], act: async (pg) => { await pg.getByLabel("Status").selectOption("finished"); }, after: "No tournaments match" }),
  A32({ state: "admin-tournaments-loading", route: "/tournaments", how: "list held: 'Loading tournaments…'", fixture: "never answers", ready: "Loading tournaments…", mocks: [get("/admin/tournaments", { hold: true })] }),
  A32({ state: "admin-tournaments-error", route: "/tournaments", how: "list answers 500: the alert callout and 'Try again'", fixture: "500", ready: "Try again", mocks: [get("/admin/tournaments", fail(500, "Couldn’t load tournaments."))] }),
  A32({ state: "admin-tournaments-moderator", route: "/tournaments", how: "moderator: the tabs show (a moderator reviews age proofs) but there is no 'Create tournament'", fixture: "role moderator; 6 tournaments", ready: F1_TOURN_READY, mocks: [...ADMIN_AS("moderator"), get("/admin/tournaments", f1TournList(F1_TOURNS))] }),
  A32({ state: "admin-tournaments-editor", route: "/tournaments", how: "editor: 'Create tournament' shows but there are no Tournaments / Age proofs tabs", fixture: "role editor; 6 tournaments", ready: F1_TOURN_READY, mocks: [...ADMIN_AS("editor"), get("/admin/tournaments", f1TournList(F1_TOURNS))] }),
  A32({ state: "admin-tournaments-empty-moderator", route: "/tournaments", how: "moderator, list answers []: 'No tournaments yet / No tournament has been created.' (no 'Create one' hint)", fixture: "role moderator; items []", ready: "No tournament has been created.", mocks: [...ADMIN_AS("moderator"), get("/admin/tournaments", f1TournList([]))] }),

  // ---- clubs ----
  A32({ state: "admin-clubs-populated", route: "/clubs", how: "list answers 6 clubs (one disabled, one with 0 members) and a next cursor; filters answer 3 countries and 4 leagues", fixture: "6 clubs, nextCursor c2", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS, "c2")) }),
  A32({ state: "admin-clubs-load-more-busy", route: "/clubs", how: "'Load more' pressed, page 2 held: the button reads 'Loading…'", fixture: "page 2 never answers", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1Paged(f1ClubPage(F1_CLUBS, "c2"), { hold: true })), act: f1Click("Load more"), after: "Loading…" }),
  A32({ state: "admin-clubs-load-more-error", route: "/clubs", how: "'Load more' pressed, page 2 answers 500: the inline error and 'Try again' above the button", fixture: "page 2 500", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1Paged(f1ClubPage(F1_CLUBS, "c2"), fail(500))), act: f1Click("Load more"), after: "Couldn't load this right now. Please try again." }),
  A32({ state: "admin-clubs-empty", route: "/clubs", how: "list answers []: 'No clubs yet. Add the first club.' (the toolbar is shown once the first load is done)", fixture: "items []", ready: "No clubs yet. Add the first club.", mocks: f1ClubMocks(f1ClubPage([])) }),
  A32({ state: "admin-clubs-empty-filtered", route: "/clubs", how: "Country select set to Scotland, nothing matches", fixture: "country=Scotland answers []", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ByParam("country", { Scotland: f1ClubPage([]) }, f1ClubPage(F1_CLUBS))), act: async (pg) => { await pg.getByLabel("Country").selectOption("Scotland"); }, after: "No clubs match those filters." }),
  A32({ state: "admin-clubs-filter-disabled", route: "/clubs", how: "Status select set to Disabled: only the disabled club, with an 'Enable' button", fixture: "status=disabled answers the one disabled club", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ByParam("status", { disabled: f1ClubPage([F1_CLUBS[3]]) }, f1ClubPage(F1_CLUBS))), act: f1Select("Status", "disabled", "Riverside Rovers"), after: "Highland Harriers" }),
  A32({ state: "admin-clubs-loading", route: "/clubs", how: "list held: only 'Loading…' (the toolbar is not drawn until the first load finishes)", fixture: "never answers", ready: "Loading…", mocks: f1ClubMocks({ hold: true }), notes: "The Country, League and Status filters and 'Add club' are hidden on the first load." }),
  A32({ state: "admin-clubs-load-error", route: "/clubs", how: "list answers 500: 'Couldn't load this right now. Please try again.' and 'Try again'", fixture: "500", ready: "Try again", mocks: f1ClubMocks(fail(500)), notes: "No toolbar and no Add club when the first load fails." }),
  A32({ state: "admin-clubs-moderator", route: "/clubs", how: "moderator: list without Add club, Edit and Disable", fixture: "role moderator; 6 clubs", ready: F1_CLUB_READY, mocks: [...ADMIN_AS("moderator"), ...f1ClubMocks(f1ClubPage(F1_CLUBS))] }),
  A32({ state: "admin-clubs-add-dialog", route: "/clubs", how: "'Add club' pressed: 'Add a club' with Name, League and Country empty and 'Add club' disabled", fixture: "filters give the League and Country suggestions", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS)), act: f1OpenAdd, viewportOnly: true }),
  A32({ state: "admin-clubs-add-dialog-filled", route: "/clubs", how: "the three fields filled: 'Add club' enabled", fixture: "Eastgate Wanderers, Metro Premier League, England", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS)), act: seq(f1OpenAdd, f1AddFill), viewportOnly: true }),
  A32({ state: "admin-clubs-add-dialog-busy", route: "/clubs", how: "filled, 'Add club' pressed, POST held: Cancel and Add club are disabled (the labels do not change)", fixture: "POST /admin/clubs never answers", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS), [post("/admin/clubs", { hold: true })]), act: f1AddSubmit, viewportOnly: true, notes: "There is no 'Saving…' label: the busy state is two greyed buttons only." }),
  A32({ state: "admin-clubs-add-dialog-name-taken", route: "/clubs", how: "POST answers 409: the API's sentence in the dialog", fixture: "POST 409 'A club with that name already exists in Metro Premier League, England.'", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS), [post("/admin/clubs", fail(409, "A club with that name already exists in Metro Premier League, England."))]), act: f1AddSubmit, after: "A club with that name already exists", viewportOnly: true }),
  A32({ state: "admin-clubs-add-dialog-error", route: "/clubs", how: "POST answers 500: 'Something went wrong. Please try again.'", fixture: "POST 500", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS), [post("/admin/clubs", fail(500))]), act: f1AddSubmit, after: "Something went wrong. Please try again.", viewportOnly: true }),
  A32({ state: "admin-clubs-add-done", route: "/clubs", how: "POST answers 201: the dialog closes and the status line reads 'Club added.'; the list is read again", fixture: "POST answers the new club", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS), [post("/admin/clubs", ok(f1Club(7, "Eastgate Wanderers", "Metro Premier League", "England", 0)))]), act: f1AddSubmit, after: "Club added." }),
  A32({ state: "admin-clubs-edit-dialog", route: "/clubs", how: "Edit pressed on Riverside Rovers: 'Edit club' with the three values, 'Members: 4,812' and 'Save changes' disabled until something changes", fixture: "Riverside Rovers, Riverside Sunday League, England, 4812 members", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS)), act: f1OpenEdit, viewportOnly: true }),
  A32({ state: "admin-clubs-edit-dialog-changed", route: "/clubs", how: "the name changed: 'Save changes' enabled", fixture: "name typed over", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS)), act: seq(f1OpenEdit, async (pg) => { await pg.getByRole("dialog").getByLabel("Name", { exact: true }).fill("Riverside Rovers FC"); }), viewportOnly: true }),
  A32({ state: "admin-clubs-edit-done", route: "/clubs", how: "name changed and saved, PATCH answers: the dialog closes, status line 'Club saved.'", fixture: "PATCH answers the club with the new name", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS), [patch(F1_CLUB_ONE, ok({ ...F1_CLUBS[0], name: "Riverside Rovers FC" }))]), act: seq(f1OpenEdit, async (pg) => { await pg.getByRole("dialog").getByLabel("Name", { exact: true }).fill("Riverside Rovers FC"); }, f1DialogClick("Save changes")), after: "Club saved." }),
  A32({ state: "admin-clubs-disable-dialog", route: "/clubs", how: "Disable pressed on Riverside Rovers: 'Disable this club?' with Cancel (focused) and 'Disable club'", fixture: "Riverside Rovers", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS)), act: f1OpenDisable, viewportOnly: true }),
  A32({ state: "admin-clubs-disable-dialog-busy", route: "/clubs", how: "'Disable club' pressed, PATCH held: both buttons disabled (labels unchanged)", fixture: "PATCH disable never answers", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS), [patch(F1_CLUB_DISABLE, { hold: true })]), act: seq(f1OpenDisable, f1DialogClick("Disable club")), viewportOnly: true, notes: "No 'Disabling…' label." }),
  A32({ state: "admin-clubs-disable-dialog-error", route: "/clubs", how: "PATCH answers 500: the page's load-error sentence in the dialog", fixture: "PATCH disable 500", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS), [patch(F1_CLUB_DISABLE, fail(500))]), act: seq(f1OpenDisable, f1DialogClick("Disable club")), after: "Couldn't load this right now. Please try again.", viewportOnly: true, notes: "A failed disable shows the generic LOAD error sentence ('Couldn't load this right now'), which reads wrongly for a write." }),
  A32({ state: "admin-clubs-disable-done", route: "/clubs", how: "PATCH answers: the dialog closes, the row shows a 'Disabled' tag and 'Enable', status line 'Club disabled.'", fixture: "PATCH answers the club with disabledAt set", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS), [patch(F1_CLUB_DISABLE, ok({ ...F1_CLUBS[0], disabledAt: "2026-12-19T09:00:00.000Z" }))]), act: seq(f1OpenDisable, f1DialogClick("Disable club")), after: "Club disabled." }),
  A32({ state: "admin-clubs-enable-done", route: "/clubs", how: "Enable pressed on the disabled club (no dialog), PATCH answers: status line 'Club enabled.'", fixture: "PATCH enable answers the club with disabledAt null", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS), [patch(F1_CLUB_ENABLE, ok({ ...F1_CLUBS[3], disabledAt: null }))]), act: f1Click("Enable Highland Harriers"), after: "Club enabled." }),
  A32({ state: "admin-clubs-enable-error", route: "/clubs", how: "Enable pressed, PATCH answers 500: the status line shows the load-error sentence", fixture: "PATCH enable 500", ready: F1_CLUB_READY, mocks: f1ClubMocks(f1ClubPage(F1_CLUBS), [patch(F1_CLUB_ENABLE, fail(500))]), act: f1Click("Enable Highland Harriers"), after: "Couldn't load this right now. Please try again.", notes: "The error is a small grey status line (role=status) between the toolbar and the table, not an alert." }),

  // ---- settings roles list ----
  A32({ state: "admin-settings-roles-populated", route: "/settings", how: "superadmin: staff list of 7 (every role, one deactivated, one with two-factor Off, own row, last superadmin)", fixture: "7 staff rows, nextCursor null", ready: "Tola Bello", mocks: [get("/admin/staff", f1StaffPage(F1_STAFF))] }),
  A32({ state: "admin-settings-roles-load-more-busy", route: "/settings", how: "a first page with a cursor, 'Load more' pressed, page 2 held", fixture: "page 2 never answers", ready: "Tola Bello", mocks: [get("/admin/staff", f1Paged(f1StaffPage(F1_STAFF, "c2"), { hold: true }))], act: f1Click("Load more"), after: "Loading…" }),
  A32({ state: "admin-settings-roles-empty", route: "/settings", how: "list answers []", fixture: "items []", ready: "No staff accounts", mocks: [get("/admin/staff", f1StaffPage([]))] }),
  A32({ state: "admin-settings-roles-loading", route: "/settings", how: "list held: 'Loading staff accounts…'", fixture: "never answers", ready: "Loading staff accounts…", mocks: [get("/admin/staff", { hold: true })] }),
  A32({ state: "admin-settings-roles-error", route: "/settings", how: "list answers 500: the server's words and Retry", fixture: "500", ready: "Try again", mocks: [get("/admin/staff", fail(500, "Couldn’t load staff accounts."))] }),
  A32({ state: "admin-settings-roles-forbidden", route: "/settings", how: "signed in as an editor, the API answers 403", fixture: "role editor; list 403 'Forbidden resource'", ready: "Forbidden resource", mocks: [...ADMIN_AS("editor"), get("/admin/staff", fail(403, "Forbidden resource"))], notes: "No dedicated no-access card; the 'Add Role' button and 'Daily point caps' link still show above the error." }),
  A32({ state: "admin-settings-roles-reset-dialog", route: "/settings", how: "'Send password reset link' pressed on Tola Bello's row: 'Send a password reset link to Tola Bello?'", fixture: "7 staff rows", ready: "Tola Bello", mocks: [get("/admin/staff", f1StaffPage(F1_STAFF))], act: f1OpenReset, viewportOnly: true }),
  A32({ state: "admin-settings-roles-reset-sending", route: "/settings", how: "'Send link' pressed, POST held: 'Sending…', every control disabled", fixture: "POST password-reset never answers", ready: "Tola Bello", mocks: [get("/admin/staff", f1StaffPage(F1_STAFF)), post(F1_RESET_PATH, { hold: true })], act: f1SendReset, after: "Sending…", viewportOnly: true }),
  A32({ state: "admin-settings-roles-reset-sent", route: "/settings", how: "POST answers 200: the dialog closes and the line above the table reads \"We've emailed a link to Tola Bello.\"", fixture: "POST answers {sent:true}", ready: "Tola Bello", mocks: [get("/admin/staff", f1StaffPage(F1_STAFF)), post(F1_RESET_PATH, ok({ sent: true }))], act: f1SendReset, after: "emailed a link to Tola Bello" }),
  A32({ state: "admin-settings-roles-reset-could-not-send", route: "/settings", how: "POST answers 503: the dialog closes and the red line reads 'We couldn't send the email. Try again later.'", fixture: "POST 503", ready: "Tola Bello", mocks: [get("/admin/staff", f1StaffPage(F1_STAFF)), post(F1_RESET_PATH, fail(503, "Reset email failed."))], act: f1SendReset, after: "We couldn't send the email. Try again later." }),
  A32({ state: "admin-settings-roles-reset-refused-suspended", route: "/settings", how: "POST answers 409 staff_account_not_active: the red line 'This account is suspended, so a reset link can't be sent.'", fixture: "POST 409 with code staff_account_not_active", ready: "Tola Bello", mocks: [get("/admin/staff", f1StaffPage(F1_STAFF)), post(F1_RESET_PATH, f1Coded(409, "The account is not active.", "staff_account_not_active"))], act: f1SendReset, after: "This account is suspended" }),

  // ---- search results ----
  A32({ state: "admin-search-idle", route: "/search", how: "no query: 'What you can search' intro", fixture: "no request", ready: "What you can search", mocks: [] }),
  A32({ state: "admin-search-too-short", route: "/search?q=ab", how: "a 2-character query: 'Keep typing' (no request is sent)", fixture: "q=ab", ready: "Keep typing", mocks: [] }),
  A32({ state: "admin-search-loading", route: "/search?q=ade", how: "GET search held: 'Searching for “ade”…' with two skeleton cards; the bar shows 'Searching…'", fixture: "never answers", ready: /Searching for/, mocks: [f1Search({ hold: true })] }),
  A32({ state: "admin-search-results-all-groups", route: "/search?q=ade", how: "superadmin: all six groups have matches (users, reports, contact enquiries, articles, staff, media review)", fixture: "10 hits in 6 groups; no group truncated", ready: /Results for/, mocks: [f1Search(ok(f1SearchResult))], after: "Media review", notes: "The media row's Age column is built from now(): the fixture uses 5 h ago so it reads '5 h'." }),
  A32({ state: "admin-search-results-one", route: "/search?q=ade_b", how: "one hit in one group: '1 result in 1 group'", fixture: "users: 1 hit", ready: "1 result in 1 group", mocks: [f1Search(ok({ groups: { users: { truncated: false, items: [f1SearchUser(1, "Ade Bakare", "ade_b", "active")] }, reports: { truncated: false, items: [] } } }))] }),
  A32({ state: "admin-search-results-capped", route: "/search?q=ade", how: "a group at its cap (20 users, truncated): '20+ results', 'Showing the first 20…' and the refine line", fixture: "users: 20 hits, truncated true", ready: "Refine your search to narrow it down.", mocks: [f1Search(ok({ groups: { users: { truncated: true, items: F1_SEARCH_20 } } }))] }),
  A32({ state: "admin-search-results-editor", route: "/search?q=ade", how: "signed in as an editor: the server returns only articles (the other groups are absent and not drawn)", fixture: "role editor; articles: 1 hit", ready: /Results for/, mocks: [...ADMIN_AS("editor"), f1Search(ok({ groups: { articles: f1SearchResult.groups.articles } }))] }),
  A32({ state: "admin-search-no-results", route: "/search?q=zzzzz", how: "every group empty: '0 results' and the 'No results' banner", fixture: "groups with empty items", ready: "No results", mocks: [f1Search(ok({ groups: { users: { truncated: false, items: [] }, reports: { truncated: false, items: [] }, articles: { truncated: false, items: [] } } }))] }),
  A32({ state: "admin-search-error", route: "/search?q=ade", how: "GET search answers 500: the red banner and 'Try again'", fixture: "500", ready: "Couldn’t run the search", mocks: [f1Search(fail(500))] }),
  A32({ state: "admin-search-too-long", route: "/search?q=ade", how: "the API answers 400 admin_search_query_too_long: 'That search is too long'", fixture: "400 with code", ready: "That search is too long", mocks: [f1Search(f1Coded(400, "The query is too long.", "admin_search_query_too_long"))] }),
  A32({ state: "admin-search-invalid", route: "/search?q=ade", how: "the API answers 400 admin_search_query_invalid: 'That search can’t be used'", fixture: "400 with code", ready: "That search can’t be used", mocks: [f1Search(f1Coded(400, "The query has invalid characters.", "admin_search_query_invalid"))] }),

  // ---- activity: Audit log (superadmin) ----
  A32({ state: "admin-activity-audit-populated", route: "/activity", how: "superadmin: the Audit log, 8 rows (a profile-picture decision, a readable username-review note, a search row with no link, a link-less competition row) and a next cursor", fixture: "8 rows, nextCursor c2; staff list feeds the Actor filter", ready: F1_ACT_READY, mocks: [get(F1_ACT_PATH, f1ActPage(F1_ACT_ITEMS, "c2"))] }),
  A32({ state: "admin-activity-audit-load-more-busy", route: "/activity", how: "'Load more' pressed, page 2 held", fixture: "page 2 never answers", ready: F1_ACT_READY, mocks: [get(F1_ACT_PATH, f1Paged(f1ActPage(F1_ACT_ITEMS, "c2"), { hold: true }))], act: f1Click("Load more"), after: "Loading…" }),
  A32({ state: "admin-activity-audit-load-more-error", route: "/activity", how: "'Load more' pressed, page 2 answers 500: 'Couldn’t load more activity. Try again.'", fixture: "page 2 500", ready: F1_ACT_READY, mocks: [get(F1_ACT_PATH, f1Paged(f1ActPage(F1_ACT_ITEMS, "c2"), fail(500)))], act: f1Click("Load more"), after: "Couldn’t load more activity. Try again.", notes: "The text says 'Try again' but has no retry control of its own; the Load more button is the retry." }),
  A32({ state: "admin-activity-audit-empty", route: "/activity", how: "list answers []: 'No activity yet / Actions taken by admins will appear here.'", fixture: "items []", ready: "No activity yet", mocks: [get(F1_ACT_PATH, f1ActPage([]))] }),
  A32({ state: "admin-activity-audit-loading", route: "/activity", how: "list held: the skeleton table with the Actor column", fixture: "never answers", ready: "Apply filter", mocks: [get(F1_ACT_PATH, { hold: true })] }),
  A32({ state: "admin-activity-audit-error", route: "/activity", how: "list answers 500: 'Couldn’t load the audit log' with Retry", fixture: "500", ready: "Couldn’t load the audit log", mocks: [get(F1_ACT_PATH, fail(500))] }),
  A32({ state: "admin-activity-audit-filter-applied", route: "/activity", how: "Action kind set to 'Report actioned' and Apply filter pressed: the filtered rows", fixture: "action=report.actioned answers 1 row", ready: F1_ACT_READY, mocks: [get(F1_ACT_PATH, f1ByParam("action", { "report.actioned": f1ActPage([F1_ACT_ITEMS[0]]) }, f1ActPage(F1_ACT_ITEMS)))], act: f1PickAction, after: "content_removed" }),
  A32({ state: "admin-activity-audit-filter-empty", route: "/activity", how: "Action kind filter applied, no rows: 'No matching activity / Try a different filter.'", fixture: "action=report.actioned answers []", ready: F1_ACT_READY, mocks: [get(F1_ACT_PATH, f1ByParam("action", { "report.actioned": f1ActPage([]) }, f1ActPage(F1_ACT_ITEMS)))], act: f1PickAction, after: "No matching activity" }),
  A32({ state: "admin-activity-audit-date-order-error", route: "/activity", how: "From 10 Dec and To 1 Dec, Apply filter pressed: 'The end date can’t be before the start date.' (no request is sent)", fixture: "no second request", ready: F1_ACT_READY, mocks: [get(F1_ACT_PATH, f1ActPage(F1_ACT_ITEMS))], act: f1DateRange("2026-12-10", "2026-12-01"), after: "The end date can’t be before the start date." }),
  A32({ state: "admin-activity-audit-date-refused", route: "/activity", how: "a date range the API refuses (400 admin_action_log_range_invalid): 'Check the dates and try again.'", fixture: "from=... answers 400 with code", ready: F1_ACT_READY, mocks: [get(F1_ACT_PATH, (req) => (req.url.searchParams.get("from") ? f1Coded(400, "Range invalid.", "admin_action_log_range_invalid") : f1ActPage(F1_ACT_ITEMS)))], act: f1DateRange("2026-12-01", "2026-12-10"), after: "Check the dates and try again.", notes: "While the date error shows, the table is gone (the first page was cleared when the filter was applied) and there is no empty state." }),

  // ---- activity: My activity (any other admin) ----
  A32({ state: "admin-activity-mine-populated", route: "/activity", how: "signed in as a moderator: 'My activity', no Actor column and no Actor filter", fixture: "role moderator; 3 own rows", ready: F1_ACT_READY, mocks: [...ADMIN_AS("moderator"), get(F1_ACT_PATH, f1ActPage(F1_ACT_MINE))] }),
  A32({ state: "admin-activity-mine-empty", route: "/activity", how: "moderator, list answers []: 'No activity yet / Your actions will appear here.'", fixture: "role moderator; items []", ready: "No activity yet", mocks: [...ADMIN_AS("moderator"), get(F1_ACT_PATH, f1ActPage([]))] }),
  A32({ state: "admin-activity-mine-loading", route: "/activity", how: "moderator, list held: the skeleton table without the Actor column", fixture: "never answers", ready: "Apply filter", mocks: [...ADMIN_AS("moderator"), get(F1_ACT_PATH, { hold: true })] }),
  A32({ state: "admin-activity-mine-error", route: "/activity", how: "moderator, list answers 500: 'Couldn’t load your activity' with Retry", fixture: "500", ready: "Couldn’t load your activity", mocks: [...ADMIN_AS("moderator"), get(F1_ACT_PATH, fail(500))] }),

  // ---- talents weeks ----
  A32({ state: "admin-talents-weeks-populated", route: "/talents", how: "list answers 4 weeks: draft, scheduled, live, ended (one week crosses the new year)", fixture: "4 weeks, slots 10, filled 3/10/10/10", ready: /Week 51/, mocks: [get("/admin/talents/weeks", ok({ weeks: F1_WEEKS }))], notes: "The week label shows the first day with no month, so the year-end week reads '28–3 Jan 2027'." }),
  A32({ state: "admin-talents-weeks-empty", route: "/talents", how: "list answers {weeks: []}: the intro line and the table header only", fixture: "weeks []", ready: "Slots filled", mocks: [get("/admin/talents/weeks", ok({ weeks: [] }))], notes: "No empty message at all: the code draws the header row and nothing under it." }),
  A32({ state: "admin-talents-weeks-loading", route: "/talents", how: "list held: 'Loading…'", fixture: "never answers", ready: "Loading…", mocks: [get("/admin/talents/weeks", { hold: true })] }),
  A32({ state: "admin-talents-weeks-error", route: "/talents", how: "list answers 500: the callout 'Couldn’t load this right now. Please try again.' and 'Try again'", fixture: "500", ready: "Try again", mocks: [get("/admin/talents/weeks", fail(500))] }),
];

suite("a32-admin-shell-lists", () => {
  it("captures the admin shell and list states", () => runAll(a32Frag1), 7200000);
});

// ---- A32-A fragment 2: detail and review pages ----
// ---------------------------------------------------------------------------------------------------------
// A32-A fragment 2 (draft): admin user detail and its dialogs, DOB correction, DOB correction requests, incorrect-details
// reports, report detail, appeal review, contact enquiries, held investigations, media review, suspected illegal imagery,
// username reviews, talents week, contest history / impressions / cycle detail, categories list.
// Every top-level name starts with f2. No imports. Invented data only.
// ---------------------------------------------------------------------------------------------------------
const f2Uuid = (pfx: string, n: number) => `${pfx}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const f2Vet = (message = "This action requires a child-safety-vetted admin."): Resp => ({ status: 403, json: { message, code: "child_safety_vetting_required" } });
const f2Coded = (status: number, message: string, code: string): Resp => ({ status, json: { message, code } });
const f2Q = (url: URL, key: string) => url.searchParams.get(key);
const f2Btn = (name: string) => async (pg: Page) => { await pg.getByRole("button", { name, exact: true }).first().click(); };
const f2Open = (button: string) => async (pg: Page) => { await pg.getByRole("button", { name: button, exact: true }).first().click(); await pg.getByRole("dialog").waitFor(); };
const f2DlgBtn = (name: string) => async (pg: Page) => { await pg.getByRole("dialog").getByRole("button", { name, exact: true }).click(); };
const f2DlgFill = (label: string, value: string) => async (pg: Page) => { await pg.getByRole("dialog").getByLabel(label).fill(value); };
const f2Fill = (label: string, value: string) => async (pg: Page) => { await pg.getByLabel(label).first().fill(value); };
const f2Add = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86400000).toISOString();
const f2NotVetted: Mock = get("/admin/profile", ok({ ...ADMIN_ME, childSafetyVetted: false }));
const f2REASON = "Support ticket confirmed this is the right call for the account.";

// ---- 1. User detail (/users/:id) and its dialogs ----
const f2_U = f2Uuid("cccccccc", 1);
const f2_UP = `/users/${f2_U}`;
const f2Guardian = (over: Record<string, unknown> = {}) => ({
  name: "Sarah Adeyemi", email: "sarah.adeyemi@example.test", relationship: "Parent", consentStatus: "confirmed", consentDeclineSource: null,
  consentTimestamp: "2026-09-14T11:00:00.000Z", consentTokenExpiresAt: "2026-10-01T00:00:00.000Z", incorrectDetailsReportedAt: null,
  cardVerificationRequired: false, cardVerifiedAt: null, consentVerificationMethod: null, ...over,
});
const f2Summary = (over: Record<string, unknown> = {}) => ({
  id: f2_U, email: "ife.adeyemi@example.test", displayName: "Ife Adeyemi", username: "ife_a", role: "player", accountStatus: "active",
  verificationStatus: "verified", isMinor: false, isUnder16: false, createdAt: "2026-03-12T10:00:00.000Z", pendingDeletionAt: null,
  childDetailsRestricted: false, safeguardingCountry: { declared: "GB", derived: "GB", method: "geoip", derivedAt: "2026-03-12T10:00:00.000Z" },
  guardian: null, usernameRevocations: [], ...over,
});
const f2UserGet = (over: Record<string, unknown> = {}) => get(`/admin/users/${f2_U}/summary`, ok(f2Summary(over)));
const f2_MINOR = { displayName: "Tolu Adeyemi", username: "tolu_a", isMinor: true, isUnder16: true, guardian: f2Guardian() };
const f2_NPATH = `/admin/users/${f2_U}/guardian-notices`;
const f2NoticesGet = (state: unknown) => get(f2_NPATH, ok(state));
const f2Withheld = (over: Record<string, unknown> = {}) => ({
  withheld: true, setAt: "2026-12-02T09:00:00.000Z", setBy: { id: ADM_LAST, displayName: "Ngozi Eze" },
  reason: "Safeguarding concern about the home. Staff are supporting the child directly.", lastReviewedAt: null, lastReviewNote: null,
  reviewDueAt: "2027-01-01T09:00:00.000Z", reviewDue: false, ...over,
});
const f2_NOT_WITHHELD = { withheld: false };
const f2Notices = (over: Record<string, unknown> = {}) => [f2UserGet(f2_MINOR), f2NoticesGet(f2Withheld(over))];
const f2NoticesOff = [f2UserGet(f2_MINOR), f2NoticesGet(f2_NOT_WITHHELD)];
const f2NoticesWrite = (verb: "withhold" | "review" | "clear", reply: Resp | Handler) => post(`${f2_NPATH}/${verb}`, reply);
const f2WithholdDialog = f2Open("Withhold guardian notices");
const f2WithholdFilled = async (pg: Page) => { await f2WithholdDialog(pg); await f2DlgFill("Reason (required)", "Safeguarding concern. Staff are supporting the child.")(pg); await f2DlgBtn("Withhold notices")(pg); };
const f2RevokeFilled = async (pg: Page) => { await f2Open("Revoke username")(pg); await f2DlgFill("Reason (required)", f2REASON)(pg); await f2DlgBtn("Revoke username")(pg); };
const f2SuspendFilled = async (pg: Page) => { await f2Open("Suspend account")(pg); await pg.getByRole("dialog").getByLabel("Spam or scam").check(); await f2DlgBtn("Suspend account")(pg); };
const f2_UPATH = `/admin/users/${f2_U}`;
/** GET summary answers the active account until the write has happened, then the changed one. */
const f2AfterWrite = (write: Mock, after: Record<string, unknown>): Mock[] => {
  let done = false;
  return [m(write.method, write.path, (req) => { done = true; return typeof write.reply === "function" ? write.reply(req) : write.reply; }), get(`/admin/users/${f2_U}/summary`, () => ok(f2Summary(done ? after : {})))];
};

const f2U = (def: Omit<Parameters<typeof A32>[0], "route"> & { route?: string }) => A32({ route: f2_UP, ...def });
const f2UserDetailStates: StateDef[] = [
  f2U({ state: "admin-user-detail-populated", how: "adult account, active, with a username: Account card and the three Support actions", fixture: "summary: Ife Adeyemi, active, adult, username ife_a, no guardian", mocks: [f2UserGet()], ready: "Support actions" }),
  f2U({ state: "admin-user-detail-loading", how: "GET summary held: 'Loading user…'", fixture: "never answers", mocks: [get(`/admin/users/${f2_U}/summary`, { hold: true })], ready: "Loading user…" }),
  f2U({ state: "admin-user-detail-load-error", how: "GET summary answers 500: the server's message and a Retry link", fixture: "500", mocks: [get(`/admin/users/${f2_U}/summary`, fail(500, "Couldn’t load this user."))], ready: "Couldn’t load this user." }),
  f2U({ state: "admin-user-detail-not-found", how: "GET summary answers 404: the server's words, shown as the same inline error with Retry (the page has no separate not-found card)", fixture: "404", mocks: [get(`/admin/users/${f2_U}/summary`, fail(404, "User not found."))], ready: "User not found.", notes: "No dedicated not-found state: a 404 is the generic error line plus Retry, and the header reads 'User' with no pill." }),
  f2U({ state: "admin-user-detail-no-username", how: "account with no username: 'No username' and the Revoke username button disabled", fixture: "username null", mocks: [f2UserGet({ username: null })], ready: "This account has no username." }),
  f2U({ state: "admin-user-detail-suspended", how: "account already suspended: 'This account is suspended.' and no Suspend account button", fixture: "accountStatus suspended", mocks: [f2UserGet({ accountStatus: "suspended" })], ready: "This account is suspended." }),
  f2U({ state: "admin-user-detail-minor-details-restricted", how: "a minor's account read by an admin who is not child-safety vetted: Guardian row says 'Needs child-safety vetting', no Guardian notices section", fixture: "isMinor, childDetailsRestricted true, guardian null; admin profile childSafetyVetted false", mocks: [f2NotVetted, f2UserGet({ ...f2_MINOR, guardian: null, childDetailsRestricted: true })], ready: "Needs child-safety vetting" }),
  // Guardian notices section (vetted admin, minor's live account)
  f2U({ state: "admin-user-detail-notices-off", how: "vetted admin, minor with a confirmed guardian: Guardian notices card, 'Sending normally', Withhold guardian notices button", fixture: "notices {withheld:false}", mocks: f2NoticesOff, ready: "Withhold guardian notices" }),
  f2U({ state: "admin-user-detail-notices-off-no-guardian", how: "as above, no confirmed guardian: the 'No guardian to notify' pill and the hint line", fixture: "guardian consentStatus pending", mocks: [f2UserGet({ ...f2_MINOR, guardian: f2Guardian({ consentStatus: "pending" }) }), f2NoticesGet(f2_NOT_WITHHELD)], ready: "no confirmed guardian yet" }),
  f2U({ state: "admin-user-detail-notices-on", how: "notices withheld: alert block, Set by / Set on / Last reviewed, the reason, Record review and Clear", fixture: "withheld true, not due for review", mocks: f2Notices(), ready: "Guardian notices are being withheld" }),
  f2U({ state: "admin-user-detail-notices-review-due", how: "withheld for more than 30 days: 'Review due' pill, the info note and the last review note", fixture: "withheld, reviewDue true, lastReviewedAt and lastReviewNote set", mocks: f2Notices({ setAt: "2026-10-20T09:00:00.000Z", reviewDue: true, reviewDueAt: "2026-11-19T09:00:00.000Z", lastReviewedAt: "2026-11-10T09:00:00.000Z", lastReviewNote: "Reviewed with the safeguarding lead. Keep it on." }), ready: "This has been on for more than 30 days" }),
  f2U({ state: "admin-user-detail-notices-loading", how: "GET guardian-notices held: 'Loading guardian notices…' inside the card", fixture: "notices never answers", mocks: [f2UserGet(f2_MINOR), get(f2_NPATH, { hold: true })], ready: "Loading guardian notices…" }),
  f2U({ state: "admin-user-detail-notices-load-error", how: "GET guardian-notices answers 500: the card's own error line and Retry", fixture: "notices 500", mocks: [f2UserGet(f2_MINOR), get(f2_NPATH, fail(500))], ready: "Couldn’t load the guardian notices for this account. Try again." }),
  f2U({ state: "admin-user-detail-notices-withhold-dialog", how: "Withhold guardian notices pressed: the dialog with its three consequence lines", fixture: "notices off", mocks: f2NoticesOff, ready: "Withhold guardian notices", act: f2WithholdDialog, after: "Withhold guardian notices?", viewportOnly: true }),
  f2U({ state: "admin-user-detail-notices-withhold-empty", how: "confirm pressed with no reason: 'A reason is required.'", fixture: "notices off", mocks: f2NoticesOff, ready: "Withhold guardian notices", act: seq(f2WithholdDialog, f2DlgBtn("Withhold notices")), after: "A reason is required.", viewportOnly: true }),
  f2U({ state: "admin-user-detail-notices-withhold-busy", how: "reason typed, confirm pressed, POST withhold held: the button reads 'Withholding…'", fixture: "POST withhold never answers", mocks: [...f2NoticesOff, f2NoticesWrite("withhold", { hold: true })], ready: "Withhold guardian notices", act: f2WithholdFilled, after: "Withholding…", viewportOnly: true }),
  f2U({ state: "admin-user-detail-notices-withhold-error", how: "POST withhold answers 500: the dialog stays open with the fixed line", fixture: "POST withhold 500", mocks: [...f2NoticesOff, f2NoticesWrite("withhold", fail(500))], ready: "Withhold guardian notices", act: f2WithholdFilled, after: "Couldn’t save that. Nothing was changed. Try again.", viewportOnly: true }),
  f2U({ state: "admin-user-detail-notices-withhold-text-invalid", how: "POST withhold answers 400 guardian_notices_text_invalid: 'Enter between 10 and 1000 characters.' in the dialog", fixture: "POST withhold 400 coded", mocks: [...f2NoticesOff, f2NoticesWrite("withhold", f2Coded(400, "Invalid", "guardian_notices_text_invalid"))], ready: "Withhold guardian notices", act: f2WithholdFilled, after: "Enter between 10 and 1000 characters.", viewportOnly: true }),
  f2U({ state: "admin-user-detail-notices-withhold-restricted", how: "POST withhold answers the child-safety-vetting 403: the restricted dialog replaces the form", fixture: "POST withhold 403 child_safety_vetting_required", mocks: [...f2NoticesOff, f2NoticesWrite("withhold", f2Vet())], ready: "Withhold guardian notices", act: f2WithholdFilled, after: "Restricted: child-safety vetting required", viewportOnly: true }),
  f2U({ state: "admin-user-detail-notices-stale", how: "POST withhold answers 409 already_withheld: the page re-reads and shows the 'Another admin changed…' line", fixture: "POST withhold 409 coded; GET still answers off", mocks: [...f2NoticesOff, f2NoticesWrite("withhold", f2Coded(409, "Already withheld", "guardian_notices_already_withheld"))], ready: "Withhold guardian notices", act: f2WithholdFilled, after: "Another admin changed guardian notices" }),
  f2U({ state: "admin-user-detail-notices-review-dialog", how: "Record review pressed on a withheld account", fixture: "withheld", mocks: f2Notices(), ready: "Guardian notices are being withheld", act: f2Open("Record review"), after: "Record a review", viewportOnly: true }),
  f2U({ state: "admin-user-detail-notices-clear-dialog", how: "Clear pressed on a withheld account", fixture: "withheld", mocks: f2Notices(), ready: "Guardian notices are being withheld", act: f2Open("Clear"), after: "Clear guardian-notice withholding?", viewportOnly: true }),
  f2U({ state: "admin-user-detail-notices-cleared", how: "Clear confirmed, POST clear answers: the 'Guardian notices cleared' banner above the cards and the card back to off", fixture: "POST clear 200 {withheld:false}", mocks: f2Notices().concat([f2NoticesWrite("clear", ok(f2_NOT_WITHHELD))]), ready: "Guardian notices are being withheld", act: seq(f2Open("Clear"), f2DlgFill("Reason (required)", "The concern was resolved with the family."), f2DlgBtn("Clear")), after: "Guardian notices cleared" }),
  // Suspend account (user mode)
  f2U({ state: "admin-user-detail-suspend-dialog", how: "Suspend account pressed: the dialog with the five consequence lines and the nine reason-category radios", fixture: "active account", mocks: [f2UserGet()], ready: "Support actions", act: f2Open("Suspend account"), after: "Suspend this account?", viewportOnly: true }),
  f2U({ state: "admin-user-detail-suspend-category-error", how: "confirm pressed with no category: 'Choose a reason category.'", fixture: "active account", mocks: [f2UserGet()], ready: "Support actions", act: seq(f2Open("Suspend account"), f2DlgBtn("Suspend account")), after: "Choose a reason category.", viewportOnly: true }),
  f2U({ state: "admin-user-detail-suspend-busy", how: "category chosen, confirm pressed, PATCH held: 'Suspending…'", fixture: "PATCH user never answers", mocks: [f2UserGet(), patch(f2_UPATH, { hold: true })], ready: "Support actions", act: f2SuspendFilled, after: "Suspending…", viewportOnly: true }),
  f2U({ state: "admin-user-detail-suspend-error", how: "PATCH answers 500: the fixed line in the dialog", fixture: "PATCH user 500", mocks: [f2UserGet(), patch(f2_UPATH, fail(500))], ready: "Support actions", act: f2SuspendFilled, after: "Couldn’t suspend this account. Please try again.", viewportOnly: true }),
  f2U({ state: "admin-user-detail-suspended-banner", how: "suspension confirmed: 'Account suspended…' banner, status pill and the Account row now say suspended", fixture: "PATCH ok; the next GET summary answers accountStatus suspended", mocks: f2AfterWrite(patch(f2_UPATH, ok({ deleted: false, user: { id: f2_U, displayName: "Ife Adeyemi", username: "ife_a", email: "ife.adeyemi@example.test", accountStatus: "suspended", createdAt: "2026-03-12T10:00:00.000Z" } })), { accountStatus: "suspended" }), ready: "Support actions", act: f2SuspendFilled, after: "Account suspended. The account can no longer sign in and has been emailed." }),
  // Revoke username
  f2U({ state: "admin-user-detail-revoke-dialog", how: "Revoke username pressed: the dialog with the 30-day hold line and a required reason", fixture: "active account with username", mocks: [f2UserGet()], ready: "Support actions", act: f2Open("Revoke username"), after: "Recorded with the revoke in the audit log.", viewportOnly: true }),
  f2U({ state: "admin-user-detail-revoke-reason-error", how: "confirm pressed with no reason", fixture: "as above", mocks: [f2UserGet()], ready: "Support actions", act: seq(f2Open("Revoke username"), f2DlgBtn("Revoke username")), after: "Give a reason of at least 10 characters.", viewportOnly: true }),
  f2U({ state: "admin-user-detail-revoke-busy", how: "reason typed, confirm pressed, POST held: 'Revoking…'", fixture: "POST username-revoke never answers", mocks: [f2UserGet(), post(`${f2_UPATH}/username-revoke`, { hold: true })], ready: "Support actions", act: f2RevokeFilled, after: "Revoking…", viewportOnly: true }),
  f2U({ state: "admin-user-detail-revoke-error", how: "POST answers 500: the fixed line in the dialog", fixture: "POST username-revoke 500", mocks: [f2UserGet(), post(`${f2_UPATH}/username-revoke`, fail(500))], ready: "Support actions", act: f2RevokeFilled, after: "The username could not be revoked. Nothing was changed. Try again.", viewportOnly: true }),
  f2U({ state: "admin-user-detail-revoked", how: "revoke confirmed: the 'Username revoked…' banner, 'No username' and the button disabled", fixture: "POST ok; the next GET summary answers username null", mocks: f2AfterWrite(post(`${f2_UPATH}/username-revoke`, ok({ userId: f2_U, revokedUsername: "ife_a", heldUntil: "2027-01-18T10:00:00.000Z" })), { username: null }), ready: "Support actions", act: f2RevokeFilled, after: "Username revoked. The action was recorded." }),
];

// ---- 2. Correct date of birth (/users/:id/dob-correction) ----
const f2_DOBP = `/users/${f2_U}/dob-correction`;
const f2Detail = (over: Record<string, unknown> = {}) => ({
  id: f2_U, email: "ife.adeyemi@example.test", displayName: "Ife Adeyemi", username: "ife_a", role: "player", accountStatus: "active", verificationStatus: "verified",
  isMinor: false, isUnder16: false, dateOfBirth: "1990-03-15", ageTier: "adult", childDetailsRestricted: false, createdAt: "2026-03-12T10:00:00.000Z", pendingDeletionAt: null, guardian: null, ...over,
});
const f2DobGet = (over: Record<string, unknown> = {}) => get(f2_UPATH, ok(f2Detail(over)));
const f2DobPost = (reply: Resp | Handler) => post(`${f2_UPATH}/dob-correction`, reply);
const f2DobFill = (dob: string, reason = "Support ticket confirmed the year was mistyped at sign-up.") => async (pg: Page) => { await pg.getByLabel("New date of birth (required)").fill(dob); await pg.getByLabel("Reason (required)").fill(reason); };
const f2DobReview = seq(f2DobFill("1989-03-15"), f2Btn("Review correction"));
const f2DobConfirm = seq(f2DobReview, async (pg) => { await pg.getByRole("dialog").waitFor(); }, f2DlgBtn("Confirm correction"));
const f2DobApplied = { status: "applied", userId: f2_U, ageTierBefore: "adult", ageTierAfter: "adult", guardianRequest: "unchanged", declineCounterReset: false, incorrectDetailsFlagCleared: false, childDetailsRestricted: false };
const f2D = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: f2_DOBP, ...def });
const f2DobStates: StateDef[] = [
  f2D({ state: "admin-dob-correction-form", how: "adult account: current date shown read-only, new date and reason empty, the do-not-enter-a-date warning", fixture: "GET full detail, dateOfBirth 1990-03-15, guardian null", mocks: [f2DobGet()], ready: "Review correction" }),
  f2D({ state: "admin-dob-correction-loading", how: "GET /admin/users/:id held: 'Loading user…'", fixture: "never answers", mocks: [get(f2_UPATH, { hold: true })], ready: "Loading user…" }),
  f2D({ state: "admin-dob-correction-load-error", how: "GET answers 500: the server's message and Retry; no form", fixture: "500", mocks: [get(f2_UPATH, fail(500, "Couldn’t load this user."))], ready: "Couldn’t load this user." }),
  f2D({ state: "admin-dob-correction-restricted-account", how: "a minor's account read by a non-vetted admin: current date reads 'Needs child-safety vetting' (the field is an input, so the word shows as its value)", fixture: "isMinor, childDetailsRestricted true, dateOfBirth null", mocks: [f2NotVetted, f2DobGet({ isMinor: true, isUnder16: true, dateOfBirth: null, ageTier: null, childDetailsRestricted: true })], ready: "Review correction" }),
  f2D({ state: "admin-dob-correction-field-errors", how: "Review correction pressed on an empty form: the date and reason errors", fixture: "empty form", mocks: [f2DobGet()], ready: "Review correction", act: f2Btn("Review correction"), after: "Enter the new date of birth." }),
  f2D({ state: "admin-dob-correction-reason-has-date", how: "a date typed into the reason: refused client-side with its own message", fixture: "reason contains a date-shaped string", mocks: [f2DobGet()], ready: "Review correction", act: seq(f2DobFill("1989-03-15", "Caller said it is 04/09/2005 on the phone."), f2Btn("Review correction")), after: "The reason can't contain a date." }),
  f2D({ state: "admin-dob-correction-guardian-block", how: "new date makes an adult account a minor with no guardian on file: the Guardian details block appears", fixture: "guardian null; new date 2012-06-01", mocks: [f2DobGet()], ready: "Review correction", act: f2Fill("New date of birth (required)", "2012-06-01"), after: "Guardian details" }),
  f2D({ state: "admin-dob-correction-guardian-missing", how: "Review correction pressed with the guardian block empty: 'Enter the guardian’s name, email and relationship.'", fixture: "as above", mocks: [f2DobGet()], ready: "Review correction", act: seq(f2DobFill("2012-06-01"), f2Btn("Review correction")), after: "Enter the guardian’s name, email and relationship." }),
  f2D({ state: "admin-dob-correction-confirm-dialog", how: "valid form, Review correction pressed: 'Confirm date of birth correction' with the what-happens-next list", fixture: "valid form", mocks: [f2DobGet()], ready: "Review correction", act: f2DobReview, after: "Confirm date of birth correction", viewportOnly: true }),
  f2D({ state: "admin-dob-correction-confirm-busy", how: "Confirm correction pressed, POST held: 'Applying…'", fixture: "POST dob-correction never answers", mocks: [f2DobGet(), f2DobPost({ hold: true })], ready: "Review correction", act: f2DobConfirm, after: "Applying…", viewportOnly: true }),
  f2D({ state: "admin-dob-correction-confirm-error", how: "POST answers 500: the server's message inside the dialog", fixture: "POST 500", mocks: [f2DobGet(), f2DobPost(fail(500, "Couldn't apply the correction."))], ready: "Review correction", act: f2DobConfirm, after: "Couldn't apply the correction.", viewportOnly: true }),
  f2D({ state: "admin-dob-correction-vetting-refused", how: "POST answers the child-safety-vetting 403: back on the form with the restricted notice", fixture: "POST 403 child_safety_vetting_required", mocks: [f2DobGet(), f2DobPost(f2Vet())], ready: "Review correction", act: f2DobConfirm, after: "Restricted: child-safety vetting required" }),
  f2D({ state: "admin-dob-correction-applied", how: "POST answers applied: 'Correction applied' summary", fixture: "POST 200 status applied", mocks: [f2DobGet(), f2DobPost(ok(f2DobApplied))], ready: "Review correction", act: f2DobConfirm, after: "Correction applied" }),
  f2D({ state: "admin-dob-correction-waiting-approval", how: "POST answers approval_required: 'Waiting for a second approver' and the Pending pill", fixture: "POST 200 status approval_required", mocks: [f2DobGet(), f2DobPost(ok({ status: "approval_required", requestId: f2Uuid("eeeeeeee", 1), expiresAt: "2026-12-26T10:00:00.000Z", approverRole: "superadmin" }))], ready: "Review correction", act: f2DobConfirm, after: "Waiting for a second approver" }),
];

// ---- 3. DOB correction requests (/users/dob-correction-requests) ----
const f2_DRP = "/users/dob-correction-requests";
const f2DobReq = (n: number, name: string, over: Record<string, unknown> = {}) => ({
  id: f2Uuid("eeeeeeee", n), userId: f2Uuid("cccccccc", 10 + n), userDisplayName: name, requestedBy: { id: ADM_LAST, fullName: "Ngozi Eze" }, requestedByYou: false,
  reason: "Parent sent a copy of the birth record to support.", ageTierBefore: "under_16", ageTierAfter: "under_18", createdAt: "2026-12-15T10:00:00.000Z", expiresAt: "2026-12-22T10:00:00.000Z", ...over,
});
const f2_DOBREQS = [f2DobReq(1, "Femi Sule"), f2DobReq(2, "Zara Kolade", { ageTierBefore: "under_13", ageTierAfter: "under_16", reason: "Date was entered in the wrong order." }), f2DobReq(3, "Amaka Obi", { requestedByYou: true, requestedBy: { id: ADM_ME, fullName: "Dayo Founder" }, ageTierBefore: "adult", ageTierAfter: "under_18", reason: "Adult account was created by a parent for a 16 year old." })];
const f2DrGet = (reply: Resp | Handler) => get(/^\/admin\/users\/dob-correction-requests(\?.*)?$/, reply);
const f2DrPost = (verb: "approve" | "decline", n: number, reply: Resp | Handler) => post(`/admin/users/dob-correction-requests/${f2Uuid("eeeeeeee", n)}/${verb}`, reply);
const f2R = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: f2_DRP, ...def });
const f2DobReqStates: StateDef[] = [
  f2R({ state: "admin-dob-requests-populated", how: "three waiting requests: one asked by someone else with Approve and Decline, one by you with only Withdraw", fixture: "items: Femi Sule, Zara Kolade, Amaka Obi (requestedByYou)", mocks: [f2DrGet(ok(page(f2_DOBREQS)))], ready: "Femi Sule" }),
  f2R({ state: "admin-dob-requests-loading", how: "GET held: 'Loading the requests.' under the table header", fixture: "never answers", mocks: [f2DrGet({ hold: true })], ready: "Loading the requests." }),
  f2R({ state: "admin-dob-requests-empty", how: "no requests: 'No corrections are waiting for approval.'", fixture: "items []", mocks: [f2DrGet(ok(page([])))], ready: "No corrections are waiting for approval." }),
  f2R({ state: "admin-dob-requests-error", how: "GET answers 500: the red error line above an empty table", fixture: "500", mocks: [f2DrGet(fail(500, "Couldn’t load the requests. Please try again."))], ready: "Couldn’t load the requests. Please try again.", notes: "The page has NO Retry control on a load error and draws the table header with no body and no empty message." }),
  f2R({ state: "admin-dob-requests-restricted", how: "GET answers the child-safety-vetting 403: 'Needs child-safety vetting' card in place of the list", fixture: "403 child_safety_vetting_required", mocks: [f2DrGet(f2Vet())], ready: "These requests are about a child's account" }),
  f2R({ state: "admin-dob-requests-load-more", how: "20-row page flag: a next cursor, so the Load more button shows under the table", fixture: "items 3, nextCursor page-2", mocks: [f2DrGet(ok(page(f2_DOBREQS, "page-2")))], ready: "Femi Sule", after: "Load more" }),
  f2R({ state: "admin-dob-requests-load-more-busy", how: "Load more pressed, the second GET held: the button reads 'Loading…'", fixture: "second page never answers", mocks: [f2DrGet(({ url }) => (f2Q(url, "cursor") ? { hold: true } : ok(page(f2_DOBREQS, "page-2"))))], ready: "Femi Sule", act: f2Btn("Load more"), after: "Loading…" }),
  f2R({ state: "admin-dob-requests-load-more-error", how: "Load more pressed, the second GET answers 500: the red line shows, the rows stay", fixture: "second page 500", mocks: [f2DrGet(({ url }) => (f2Q(url, "cursor") ? fail(500, "Couldn’t load the requests. Please try again.") : ok(page(f2_DOBREQS, "page-2"))))], ready: "Femi Sule", act: f2Btn("Load more"), after: "Couldn’t load the requests. Please try again." }),
  f2R({ state: "admin-dob-requests-approved", how: "Approve pressed on the first row: the row leaves and 'Correction approved and applied…' shows", fixture: "POST approve 200", mocks: [f2DrGet(ok(page(f2_DOBREQS))), f2DrPost("approve", 1, ok(f2DobApplied))], ready: "Femi Sule", act: async (pg) => { await pg.getByRole("button", { name: "Approve" }).first().click(); }, after: "Correction approved and applied. The guardian has been told." }),
  f2R({ state: "admin-dob-requests-declined", how: "Decline pressed on the second row: 'Request closed. Nothing was changed.'", fixture: "POST decline 200", mocks: [f2DrGet(ok(page(f2_DOBREQS))), f2DrPost("decline", 2, ok({ requestId: f2Uuid("eeeeeeee", 2), status: "declined" }))], ready: "Zara Kolade", act: async (pg) => { await pg.getByRole("button", { name: "Decline" }).nth(1).click(); }, after: "Request closed. Nothing was changed." }),
  f2R({ state: "admin-dob-requests-action-error", how: "Approve pressed, POST answers 409: the server's message in the red line, the row stays", fixture: "POST approve 409", mocks: [f2DrGet(ok(page(f2_DOBREQS))), f2DrPost("approve", 1, fail(409, "A request you asked for cannot be approved by you."))], ready: "Femi Sule", act: async (pg) => { await pg.getByRole("button", { name: "Approve" }).first().click(); }, after: "A request you asked for cannot be approved by you." }),
];

// ---- 4. Incorrect-details reports (/users/incorrect-details-reports) ----
const f2_IRP = "/users/incorrect-details-reports";
const f2Ir = (n: number, minor: string, guardian: string, over: Record<string, unknown> = {}) => ({
  userId: f2Uuid("cccccccc", 20 + n), minorDisplayName: minor, minorAccountStatus: "active", guardianName: guardian, guardianEmail: `${guardian.split(" ")[0].toLowerCase()}@example.test`,
  consentStatus: "pending", reportedAt: `2026-12-0${n}T09:00:00.000Z`, ...over,
});
const f2_IRS = [f2Ir(1, "Chidi Nwosu", "Ada Nwosu"), f2Ir(2, "Bisi Lawal", "Tunde Lawal", { minorAccountStatus: "suspended", consentStatus: "confirmed" }), f2Ir(3, "Kayode Bello", "Funmi Bello")];
const f2IrGet = (reply: Resp | Handler) => get("/admin/users/incorrect-details-reports", reply);
const f2IrResolve = (n: number, reply: Resp | Handler) => post(`/admin/users/${f2Uuid("cccccccc", 20 + n)}/incorrect-details-report/resolve`, reply);
const f2IrOpen = async (pg: Page) => { await pg.getByRole("button", { name: "Resolve", exact: true }).first().click(); await pg.getByRole("dialog").waitFor(); };
const f2I = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: f2_IRP, ...def });
const f2IncorrectStates: StateDef[] = [
  f2I({ state: "admin-incorrect-details-populated", how: "three open reports, oldest first, with account and consent pills and a Resolve button on each", fixture: "items Chidi Nwosu, Bisi Lawal, Kayode Bello; truncated false", mocks: [f2IrGet(ok({ items: f2_IRS, truncated: false }))], ready: "Chidi Nwosu" }),
  f2I({ state: "admin-incorrect-details-loading", how: "GET held: 'Loading the open reports.'", fixture: "never answers", mocks: [f2IrGet({ hold: true })], ready: "Loading the open reports." }),
  f2I({ state: "admin-incorrect-details-empty", how: "no open reports", fixture: "items []", mocks: [f2IrGet(ok({ items: [], truncated: false }))], ready: "No open incorrect-details reports" }),
  f2I({ state: "admin-incorrect-details-truncated", how: "the server says more exist than it returned: the 'Showing the first 200 open reports.' note", fixture: "truncated true", mocks: [f2IrGet(ok({ items: f2_IRS, truncated: true }))], ready: "Showing the first 200 open reports." }),
  f2I({ state: "admin-incorrect-details-error", how: "GET answers 500: the red line with Retry and no table", fixture: "500", mocks: [f2IrGet(fail(500))], ready: "The incorrect-details reports could not be loaded." }),
  f2I({ state: "admin-incorrect-details-restricted", how: "GET answers the child-safety-vetting 403: 'Needs child-safety vetting' card", fixture: "403 child_safety_vetting_required", mocks: [f2IrGet(f2Vet())], ready: "These reports show a child's guardian details" }),
  f2I({ state: "admin-incorrect-details-resolve-dialog", how: "Resolve pressed on the first row: the confirmation dialog", fixture: "three rows", mocks: [f2IrGet(ok({ items: f2_IRS, truncated: false }))], ready: "Chidi Nwosu", act: f2IrOpen, after: "Resolving clears the report, and the guardian can approve the request again.", viewportOnly: true }),
  f2I({ state: "admin-incorrect-details-resolve-busy", how: "Resolve report pressed, POST held: the button reads 'Resolving…'", fixture: "POST resolve never answers", mocks: [f2IrGet(ok({ items: f2_IRS, truncated: false })), f2IrResolve(1, { hold: true })], ready: "Chidi Nwosu", act: seq(f2IrOpen, f2DlgBtn("Resolve report")), after: "Resolving…", viewportOnly: true }),
  f2I({ state: "admin-incorrect-details-resolve-gone", how: "POST answers 404 (another admin got there first): the 'No open incorrect-details report for this user…' note and the refreshed list", fixture: "POST resolve 404", mocks: [f2IrGet(ok({ items: f2_IRS, truncated: false })), f2IrResolve(1, fail(404, "Not found"))], ready: "Chidi Nwosu", act: seq(f2IrOpen, f2DlgBtn("Resolve report")), after: "No open incorrect-details report for this user." }),
  f2I({ state: "admin-incorrect-details-resolve-failed", how: "POST answers 500: 'The report could not be resolved. It is still open. Try again.'", fixture: "POST resolve 500", mocks: [f2IrGet(ok({ items: f2_IRS, truncated: false })), f2IrResolve(1, fail(500))], ready: "Chidi Nwosu", act: seq(f2IrOpen, f2DlgBtn("Resolve report")), after: "The report could not be resolved. It is still open. Try again." }),
];

// ---- 5. Report detail (/moderation/reports/:id) and its dialogs ----
const f2_R = f2Uuid("dddddddd", 1);
const f2_RP = `/moderation/reports/${f2_R}`;
const f2_RPATH = `/admin/moderation/reports/${f2_R}`;
const f2Report = (over: Record<string, unknown> = {}) => ({
  id: f2_R, reporterId: f2Uuid("dddddddd", 90), reporterContactEmail: null, reporterContactName: null, targetType: "post", targetId: f2Uuid("dddddddd", 50),
  reasonCategory: "harassment_or_bullying", reason: "Repeated rude replies under my match clip.", status: "open", createdAt: "2026-12-10T09:30:00.000Z",
  concernsMinor: false, severity: "medium", reviewedByAdminId: null, reviewedAt: null, actionTaken: null, appealStatus: null, appealRecordedByStaff: false,
  appealReason: null, appealedAt: null, appealReviewedByAdminId: null, appealReviewedAt: null, escalatedAt: null, escalatedByAdminId: null, escalationNotes: null,
  escalatedToAuthority: false, holds: [], ...over,
});
const f2RGet = (over: Record<string, unknown> = {}) => get(f2_RPATH, ok(f2Report(over)));
const f2RPatch = (reply: Resp | Handler) => patch(f2_RPATH, reply);
const f2RPost = (suffix: string, reply: Resp | Handler) => post(`${f2_RPATH}/${suffix}`, reply);
const f2Hold = (over: Record<string, unknown> = {}) => ({ id: f2Uuid("ffffffff", 1), userId: f2Uuid("dddddddd", 91), type: "legal_hold", reportId: f2_R, placedBy: ADM_LAST, placedAt: "2026-12-12T10:00:00.000Z", expiresAt: null, liftedAt: null, ...over });
const f2Msg = (n: number, name: string, text: string, over: Record<string, unknown> = {}) => ({
  id: f2Uuid("dddddddd", 60 + n), sentAt: `2026-12-09T18:${String(10 + n).padStart(2, "0")}:00.000Z`, sender: { publicName: name }, contentText: text, originalContentText: null, editedAt: null, deletedForEveryone: false, removedByModerationAt: null, ...over,
});
const f2Ctx = (n: number, name: string, text: string, byReporter: boolean) => ({ ...f2Msg(n, name, text), sentByReporter: byReporter });
const f2_MSG_REPORT = { targetType: "message", reasonCategory: "hate_or_abusive_language", reportedMessage: f2Msg(4, "ade_b", "Don’t bother turning up on Sunday, nobody wants you in the team."), contextMessages: [f2Ctx(2, "kemi_gk", "Are you playing on Sunday?", true), f2Ctx(3, "ade_b", "Not if you are in goal.", false), f2Ctx(5, "kemi_gk", "That is not fair.", true)], contextHidden: false };
const f2_ROOM = f2Uuid("dddddddd", 70);
const f2Esc = async (pg: Page) => { await pg.getByPlaceholder("What did you do, and who did you escalate this to?").fill("Passed to the club safeguarding lead by phone."); await pg.getByRole("button", { name: "Record escalation" }).click(); };
const f2SuspendReport = f2Open("Suspend User");
const f2Hold1 = [f2Hold()];
const f2Reviewed = { status: "actioned", actionTaken: "user_suspended", reviewedByAdminId: ADM_LAST, reviewedAt: "2026-12-11T12:00:00.000Z" };
const f2Rp = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: f2_RP, ...def });
const f2ReportStates: StateDef[] = [
  f2Rp({ state: "admin-report-detail-loading", how: "GET report held: 'Loading the report…'", fixture: "never answers", mocks: [get(f2_RPATH, { hold: true })], ready: "Loading the report…" }),
  f2Rp({ state: "admin-report-detail-load-error", how: "GET answers 500: the 'Report not found' card with the could-not-load line", fixture: "500", mocks: [get(f2_RPATH, fail(500))], ready: "Couldn’t load this report. Please try again from the queue.", notes: "A 500 uses the title 'Report not found' (same card as 404); the only control is Back to Moderation Queue, there is no retry." }),
  f2Rp({ state: "admin-report-detail-not-found", how: "GET answers 404: 'Report not found' with the bookmarked-link line", fixture: "404", mocks: [get(f2_RPATH, fail(404, "Not found"))], ready: "No report exists with this id." }),
  f2Rp({ state: "admin-report-detail-restricted", how: "GET answers the child-safety-vetting 403: the restricted notice in place of the report", fixture: "403 child_safety_vetting_required", mocks: [get(f2_RPATH, f2Vet())], ready: "Restricted: child-safety vetting required" }),
  f2Rp({ state: "admin-report-detail-open-post", how: "open post report: Reported content, Report details, Take action buttons (Remove Content, Warn User, Suspend User, Dismiss Report) and the two hold buttons, Escalate card", fixture: "post, harassment, severity medium, no holds", mocks: [f2RGet()], ready: "Take action" }),
  f2Rp({ state: "admin-report-detail-open-user", how: "open report on a user account: the Suspend User helper line for a user", fixture: "targetType user", mocks: [f2RGet({ targetType: "user", reasonCategory: "impersonation_or_fake_account", reason: "" })], ready: "Suspend User suspends the reported account.", notes: "reason '' so the Description row is not drawn." }),
  f2Rp({ state: "admin-report-detail-open-fixture", how: "open report on a Grassroots fixture: Suspend User not offered, the helper line says so", fixture: "targetType fixture", mocks: [f2RGet({ targetType: "fixture", reasonCategory: null })], ready: "Suspend User is not offered on a fixture report." }),
  f2Rp({ state: "admin-report-detail-concerns-minor", how: "report that concerns a minor: severity High, the Concerns a minor badge and the vetting note", fixture: "concernsMinor true, severity high, category child_safety_concern", mocks: [f2RGet({ concernsMinor: true, severity: "high", reasonCategory: "child_safety_concern" })], ready: "This report concerns a minor." }),
  f2Rp({ state: "admin-report-detail-public-reporter", how: "report from the public form (no account): reporter shown as 'Public report: <email>'", fixture: "reporterId null, reporterContactEmail set", mocks: [f2RGet({ reporterId: null, reporterContactEmail: "visitor@example.test", reporterContactName: "A visitor" })], ready: "Public report: visitor@example.test" }),
  f2Rp({ state: "admin-report-detail-banter-room-inactive", how: "Bants room report, room inactive and staff may reactivate: Room status Inactive and the Reactivate Room button", fixture: "targetType banter_room; reportedRoom inactive, staffMayReactivate true", mocks: [f2RGet({ targetType: "banter_room", reportedRoom: { id: f2_ROOM, status: "inactive", staffMayReactivate: true } })], ready: "Reactivate Room" }),
  f2Rp({ state: "admin-report-detail-banter-room-active", how: "Bants room report, room already active: Active pill, no button", fixture: "reportedRoom active, staffMayReactivate false", mocks: [f2RGet({ targetType: "banter_room", reportedRoom: { id: f2_ROOM, status: "active", staffMayReactivate: false } })], ready: "Room status" }),
  f2Rp({ state: "admin-report-detail-banter-room-gone", how: "Bants room report, the room row is gone: 'This room no longer exists.'", fixture: "reportedRoom null", mocks: [f2RGet({ targetType: "banter_room", reportedRoom: null })], ready: "This room no longer exists." }),
  f2Rp({ state: "admin-report-detail-room-reactivate-busy", how: "Reactivate Room pressed, POST held: 'Saving…'", fixture: "POST reactivate never answers", mocks: [f2RGet({ targetType: "banter_room", reportedRoom: { id: f2_ROOM, status: "inactive", staffMayReactivate: true } }), post(`/admin/banter-rooms/${f2_ROOM}/reactivate`, { hold: true })], ready: "Reactivate Room", act: f2Btn("Reactivate Room"), after: "Saving…" }),
  f2Rp({ state: "admin-report-detail-room-reactivate-error", how: "POST answers 500: 'Couldn’t reactivate the room. Please try again.'", fixture: "POST reactivate 500", mocks: [f2RGet({ targetType: "banter_room", reportedRoom: { id: f2_ROOM, status: "inactive", staffMayReactivate: true } }), post(`/admin/banter-rooms/${f2_ROOM}/reactivate`, fail(500))], ready: "Reactivate Room", act: f2Btn("Reactivate Room"), after: "Couldn’t reactivate the room. Please try again." }),
  f2Rp({ state: "admin-report-detail-message", how: "message report with the reporter's three context messages: Message fields, 'Messages around the reported one' list with the reported row highlighted", fixture: "message report, three context messages", mocks: [f2RGet(f2_MSG_REPORT)], ready: "Messages around the reported one", after: "Reported message" }),
  f2Rp({ state: "admin-report-detail-message-edited-deleted", how: "edited message deleted by the sender, no context added: Edited, Message status, current and original text, 'did not add any messages'", fixture: "reportedMessage editedAt set, originalContentText set, deletedForEveryone true; contextMessages []", mocks: [f2RGet({ ...f2_MSG_REPORT, reportedMessage: f2Msg(4, "ade_b", "Better luck next time, keeper.", { originalContentText: "You are rubbish, keeper.", editedAt: "2026-12-09T18:20:00.000Z", deletedForEveryone: true }), contextMessages: [] })], ready: "The reporter did not add any messages from the chat." }),
  f2Rp({ state: "admin-report-detail-message-context-hidden", how: "message report whose chat involves a child, read by a non-vetted admin: 'Context hidden: this involves a child.' and the hold-controls-restricted line", fixture: "contextHidden true, contextMessages []; admin not vetted", mocks: [f2NotVetted, f2RGet({ ...f2_MSG_REPORT, contextMessages: [], contextHidden: true })], ready: "Context hidden: this involves a child." }),
  f2Rp({ state: "admin-report-detail-message-unavailable", how: "message report where the message is gone: 'The reported message is no longer available.'", fixture: "reportedMessage null", mocks: [f2RGet({ targetType: "message", reportedMessage: null, contextMessages: [] })], ready: "The reported message is no longer available." }),
  f2Rp({ state: "admin-report-detail-reviewed-dismissed", how: "already dismissed: the Already reviewed card and the case-level actions", fixture: "status reviewed, actionTaken dismissed", mocks: [f2RGet({ status: "reviewed", actionTaken: "dismissed", reviewedByAdminId: ADM_LAST, reviewedAt: "2026-12-11T12:00:00.000Z" })], ready: "Already reviewed" }),
  f2Rp({ state: "admin-report-detail-content-removed", how: "post removed by a moderator: the 'Content removed' pill in Reported content", fixture: "status actioned, actionTaken content_removed", mocks: [f2RGet({ status: "actioned", actionTaken: "content_removed", reviewedByAdminId: ADM_LAST, reviewedAt: "2026-12-11T12:00:00.000Z" })], ready: "Content removed", after: "Already reviewed" }),
  f2Rp({ state: "admin-report-detail-account-suspended", how: "post author suspended through this report: 'Account suspended' pill and callout, Record an appeal button", fixture: "status actioned, actionTaken user_suspended, no appeal", mocks: [f2RGet(f2Reviewed)], ready: "Record an appeal" }),
  f2Rp({ state: "admin-report-detail-appeal-recorded-by-staff", how: "staff recorded an appeal for the suspended person: pending pill 'Pending, recorded by staff', the callout and a link to Review its pending appeal", fixture: "appealStatus pending, appealRecordedByStaff true", mocks: [f2RGet({ ...f2Reviewed, appealStatus: "pending", appealRecordedByStaff: true, appealReason: "The person cannot sign in and asked us to record it.", appealedAt: "2026-12-13T10:00:00.000Z" })], ready: "Pending, recorded by staff" }),
  f2Rp({ state: "admin-report-detail-hold-legal", how: "an active legal hold: the HOLD row with 'Active since' and Lift hold", fixture: "holds [legal_hold]", mocks: [f2RGet({ holds: f2Hold1 })], ready: "Active since" }),
  f2Rp({ state: "admin-report-detail-hold-bad-faith", how: "an active bad-faith hold: the 6-month hold shows its end date", fixture: "holds [bad_faith with expiresAt]", mocks: [f2RGet({ holds: [f2Hold({ type: "bad_faith", expiresAt: "2027-06-12T10:00:00.000Z" })] })], ready: "Ends" }),
  f2Rp({ state: "admin-report-detail-escalated", how: "escalation already recorded: the Last recorded line and 'Update escalation record'", fixture: "escalatedAt set, escalatedToAuthority true, notes set", mocks: [f2RGet({ escalatedAt: "2026-12-12T15:00:00.000Z", escalatedByAdminId: ADM_LAST, escalationNotes: "Passed to the club safeguarding lead.", escalatedToAuthority: true })], ready: "Update escalation record" }),
  // Take action outcomes
  f2Rp({ state: "admin-report-detail-action-saving", how: "Warn User pressed, PATCH held: the button reads 'Saving…' and the others lock", fixture: "PATCH report never answers", mocks: [f2RGet(), f2RPatch({ hold: true })], ready: "Take action", act: f2Btn("Warn User"), after: "Saving…" }),
  f2Rp({ state: "admin-report-detail-action-error", how: "Warn User pressed, PATCH answers 500: the red line above the buttons", fixture: "PATCH 500", mocks: [f2RGet(), f2RPatch(fail(500, "Couldn’t record that action. Please try again."))], ready: "Take action", act: f2Btn("Warn User"), after: "Couldn’t record that action. Please try again." }),
  f2Rp({ state: "admin-report-detail-action-restricted", how: "Warn User pressed, PATCH answers the vetting 403: the restricted notice replaces Take action", fixture: "PATCH 403 child_safety_vetting_required", mocks: [f2RGet(), f2RPatch(f2Vet())], ready: "Take action", act: f2Btn("Warn User"), after: "Restricted: child-safety vetting required" }),
  // Suspend dialog (report mode)
  f2Rp({ state: "admin-report-detail-suspend-dialog", how: "Suspend User pressed: 'Suspend this account?' with the five lines (no category list in report mode)", fixture: "open post report", mocks: [f2RGet()], ready: "Take action", act: f2SuspendReport, after: "Suspend this account?", viewportOnly: true }),
  f2Rp({ state: "admin-report-detail-suspend-busy", how: "confirm pressed, PATCH held: 'Suspending…'", fixture: "PATCH never answers", mocks: [f2RGet(), f2RPatch({ hold: true })], ready: "Take action", act: seq(f2SuspendReport, f2DlgBtn("Suspend account")), after: "Suspending…", viewportOnly: true }),
  f2Rp({ state: "admin-report-detail-suspend-error", how: "PATCH answers 500: the fixed line in the dialog", fixture: "PATCH 500", mocks: [f2RGet(), f2RPatch(fail(500))], ready: "Take action", act: seq(f2SuspendReport, f2DlgBtn("Suspend account")), after: "Couldn’t suspend this account. Please try again.", viewportOnly: true }),
  f2Rp({ state: "admin-report-detail-suspend-done", how: "PATCH answers the actioned report: the page stays and shows Account suspended", fixture: "PATCH 200 with status actioned, actionTaken user_suspended", mocks: [f2RGet(), f2RPatch(ok(f2Report(f2Reviewed)))], ready: "Take action", act: seq(f2SuspendReport, f2DlgBtn("Suspend account")), after: "Account suspended. The account can no longer sign in and has been emailed." }),
  // Record an appeal
  f2Rp({ state: "admin-report-detail-appeal-dialog", how: "Record an appeal pressed: the dialog with the two paragraphs and the reason field", fixture: "actioned suspension, no appeal", mocks: [f2RGet(f2Reviewed)], ready: "Record an appeal", act: f2Open("Record an appeal"), after: "The reason is saved to the audit record.", viewportOnly: true }),
  f2Rp({ state: "admin-report-detail-appeal-reason-error", how: "Record appeal pressed with no reason: 'Enter a reason for the appeal.'", fixture: "as above", mocks: [f2RGet(f2Reviewed)], ready: "Record an appeal", act: seq(f2Open("Record an appeal"), f2DlgBtn("Record appeal")), after: "Enter a reason for the appeal.", viewportOnly: true }),
  f2Rp({ state: "admin-report-detail-appeal-busy", how: "reason typed, Record appeal pressed, POST held: 'Recording…'", fixture: "POST appeal never answers", mocks: [f2RGet(f2Reviewed), f2RPost("appeal", { hold: true })], ready: "Record an appeal", act: seq(f2Open("Record an appeal"), f2DlgFill("Reason (required)", "The person cannot sign in and asked us to record it."), f2DlgBtn("Record appeal")), after: "Recording…", viewportOnly: true }),
  f2Rp({ state: "admin-report-detail-appeal-window-closed", how: "POST answers 403 appeal_window_closed: the server's own line in the dialog", fixture: "POST appeal 403 coded", mocks: [f2RGet(f2Reviewed), f2RPost("appeal", f2Coded(403, "The window for appealing this decision has closed.", "appeal_window_closed"))], ready: "Record an appeal", act: seq(f2Open("Record an appeal"), f2DlgFill("Reason (required)", "The person cannot sign in and asked us to record it."), f2DlgBtn("Record appeal")), after: "The window for appealing this decision has closed.", viewportOnly: true }),
  f2Rp({ state: "admin-report-detail-appeal-recorded", how: "POST answers the report with a pending staff-recorded appeal: the page shows the recorded-appeal callout", fixture: "POST appeal 200", mocks: [f2RGet(f2Reviewed), f2RPost("appeal", ok(f2Report({ ...f2Reviewed, appealStatus: "pending", appealRecordedByStaff: true, appealReason: "The person cannot sign in and asked us to record it.", appealedAt: "2026-12-19T10:00:00.000Z" })))], ready: "Record an appeal", act: seq(f2Open("Record an appeal"), f2DlgFill("Reason (required)", "The person cannot sign in and asked us to record it."), f2DlgBtn("Record appeal")), after: "Appeal recorded for the account." }),
  // Holds
  f2Rp({ state: "admin-report-detail-bad-faith-dialog", how: "Reporter acted in bad faith pressed: the confirmation dialog", fixture: "open post report", mocks: [f2RGet()], ready: "Take action", act: f2Open("Reporter acted in bad faith"), after: "This holds the reporter’s account in full for 6 months.", viewportOnly: true }),
  f2Rp({ state: "admin-report-detail-bad-faith-reason-error", how: "Confirm bad faith pressed with no reason", fixture: "as above", mocks: [f2RGet()], ready: "Take action", act: seq(f2Open("Reporter acted in bad faith"), f2DlgBtn("Confirm bad faith")), after: "Give a reason of at least 10 characters.", viewportOnly: true }),
  f2Rp({ state: "admin-report-detail-bad-faith-busy", how: "reason typed, Confirm bad faith pressed, POST held: 'Saving…'", fixture: "POST holds/bad-faith never answers", mocks: [f2RGet(), f2RPost("holds/bad-faith", { hold: true })], ready: "Take action", act: seq(f2Open("Reporter acted in bad faith"), f2DlgFill("Reason (required)", f2REASON), f2DlgBtn("Confirm bad faith")), after: "Saving…", viewportOnly: true }),
  f2Rp({ state: "admin-report-detail-bad-faith-error", how: "POST answers 409 reporter_has_no_account: the server's line in the dialog", fixture: "POST 409 coded", mocks: [f2RGet(), f2RPost("holds/bad-faith", f2Coded(409, "This report was not made by a signed-in account, so there is no account to hold.", "reporter_has_no_account"))], ready: "Take action", act: seq(f2Open("Reporter acted in bad faith"), f2DlgFill("Reason (required)", f2REASON), f2DlgBtn("Confirm bad faith")), after: "This report was not made by a signed-in account", viewportOnly: true }),
  f2Rp({ state: "admin-report-detail-legal-hold-dialog", how: "Legal hold pressed: the confirmation dialog ('both accounts')", fixture: "open post report", mocks: [f2RGet()], ready: "Take action", act: f2Open("Legal hold"), after: "This holds both accounts in full until an admin lifts it.", viewportOnly: true }),
  f2Rp({ state: "admin-report-detail-lift-hold-dialog", how: "Lift hold pressed on an active legal hold: the Lift hold dialog", fixture: "holds [legal_hold]", mocks: [f2RGet({ holds: f2Hold1 })], ready: "Active since", act: f2Open("Lift hold: Legal hold"), after: "The reason is saved to the audit record.", viewportOnly: true }),
  f2Rp({ state: "admin-report-detail-lift-hold-error", how: "Lift hold confirmed, PATCH answers 409 hold_already_lifted: the server's line in the dialog", fixture: "PATCH lift 409 coded", mocks: [f2RGet({ holds: f2Hold1 }), patch(`/admin/moderation/holds/${f2Uuid("ffffffff", 1)}/lift`, f2Coded(409, "This hold has already been lifted.", "hold_already_lifted"))], ready: "Active since", act: seq(f2Open("Lift hold: Legal hold"), f2DlgFill("Reason (required)", f2REASON), f2DlgBtn("Lift hold")), after: "This hold has already been lifted.", viewportOnly: true }),
  // Escalate card
  f2Rp({ state: "admin-report-detail-escalate-saving", how: "escalation notes typed, Record escalation pressed, PATCH held: 'Recording…'", fixture: "PATCH escalate never answers", mocks: [f2RGet(), patch(`${f2_RPATH}/escalate`, { hold: true })], ready: "Take action", act: f2Esc, after: "Recording…" }),
  f2Rp({ state: "admin-report-detail-escalate-error", how: "PATCH escalate answers 500: the red line in the Escalate card", fixture: "PATCH escalate 500", mocks: [f2RGet(), patch(`${f2_RPATH}/escalate`, fail(500, "Couldn’t record the escalation. Please try again."))], ready: "Take action", act: f2Esc, after: "Couldn’t record the escalation. Please try again." }),
  f2Rp({ state: "admin-report-detail-escalate-restricted", how: "PATCH escalate answers the vetting 403: the card is replaced by the restricted notice", fixture: "PATCH escalate 403 child_safety_vetting_required", mocks: [f2RGet(), patch(`${f2_RPATH}/escalate`, f2Vet())], ready: "Take action", act: f2Esc, after: "Restricted: child-safety vetting required" }),
  // A report made from a Contact Us enquiry
  f2Rp({ state: "admin-report-detail-from-enquiry", how: "report escalated from a Contact Us enquiry: its own view (Reported enquiry, Report details, Dismiss Report, View enquiry)", fixture: "source contact_enquiry with the enquiry attached", mocks: [f2RGet({ source: "contact_enquiry", targetType: "enquiry", targetId: f2Uuid("abababab", 1), reporterId: null, reporterContactEmail: "supporter@example.test", contactEnquiry: { id: f2Uuid("abababab", 1), name: "Remi Coker", email: "supporter@example.test", category: "feedback", subject: "A coach in the comments", message: "A coach keeps messaging my son after training. Please look into it.", status: "new", createdAt: "2026-12-09T08:00:00.000Z", userId: null } })], ready: "Reported enquiry", after: "A coach in the comments" }),
  f2Rp({ state: "admin-report-detail-from-enquiry-gone", how: "enquiry report whose enquiry has been deleted: 'The enquiry this report came from couldn’t be loaded.'", fixture: "contactEnquiry null", mocks: [f2RGet({ source: "contact_enquiry", targetType: "enquiry", targetId: f2Uuid("abababab", 1), reporterId: null, contactEnquiry: null })], ready: "The enquiry this report came from couldn’t be loaded." }),
  f2Rp({ state: "admin-report-detail-from-enquiry-dismiss-error", how: "Dismiss Report pressed on an enquiry report, PATCH answers 500", fixture: "PATCH 500", mocks: [f2RGet({ source: "contact_enquiry", targetType: "enquiry", targetId: f2Uuid("abababab", 1), reporterId: null, contactEnquiry: null }), f2RPatch(fail(500, "Couldn’t record that action. Please try again."))], ready: "Dismiss Report", act: f2Btn("Dismiss Report"), after: "Couldn’t record that action. Please try again." }),
];

// ---- 6. Appeal review (/moderation/appeals/:id) ----
const f2_AP = `/moderation/appeals/${f2_R}`;
const f2AppealRep = (over: Record<string, unknown> = {}) => ({ ...f2Reviewed, appealStatus: "pending", appealReason: "I did not write that comment. Someone used my phone.", appealedAt: "2026-12-12T08:00:00.000Z", ...over });
const f2Decide = (reply: Resp | Handler) => patch(`${f2_RPATH}/appeal`, reply);
const f2Ap = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: f2_AP, ...def });
const f2AppealStates: StateDef[] = [
  f2Ap({ state: "admin-appeal-review-loading", how: "GET report held: 'Loading the appeal…'", fixture: "never answers", mocks: [get(f2_RPATH, { hold: true })], ready: "Loading the appeal…" }),
  f2Ap({ state: "admin-appeal-review-load-error", how: "GET answers 500: the 'Appeal not found' card with the could-not-load line", fixture: "500", mocks: [get(f2_RPATH, fail(500))], ready: "Couldn’t load this appeal. Please try again from the queue." }),
  f2Ap({ state: "admin-appeal-review-not-found", how: "GET answers 404", fixture: "404", mocks: [get(f2_RPATH, fail(404, "Not found"))], ready: "No report exists with this id." }),
  f2Ap({ state: "admin-appeal-review-restricted", how: "GET answers the child-safety-vetting 403", fixture: "403 child_safety_vetting_required", mocks: [get(f2_RPATH, f2Vet())], ready: "Restricted: child-safety vetting required" }),
  f2Ap({ state: "admin-appeal-review-pending", how: "an appeal the reported person filed: Original decision (read-only), Appeal submitted, Decide the appeal, Case-level actions, Escalate", fixture: "actioned user_suspended, appealStatus pending", mocks: [f2RGet(f2AppealRep())], ready: "Decide the appeal" }),
  f2Ap({ state: "admin-appeal-review-pending-staff", how: "an appeal staff recorded for the person: the staff note, the pill and 'Appeal recorded by staff'", fixture: "appealRecordedByStaff true", mocks: [f2RGet(f2AppealRep({ appealRecordedByStaff: true }))], ready: "Appeal recorded by staff" }),
  f2Ap({ state: "admin-appeal-review-concerns-minor", how: "appeal on a report that concerns a minor: the vetting note", fixture: "concernsMinor true, severity high", mocks: [f2RGet(f2AppealRep({ concernsMinor: true, severity: "high" }))], ready: "This report concerns a minor." }),
  f2Ap({ state: "admin-appeal-review-hold-active", how: "a legal hold active on the report: the HOLD row above the note", fixture: "holds [legal_hold]", mocks: [f2RGet(f2AppealRep({ holds: f2Hold1 }))], ready: "Active since" }),
  f2Ap({ state: "admin-appeal-review-no-appeal", how: "report with no appeal filed: 'No pending appeal' card", fixture: "appealStatus null", mocks: [f2RGet()], ready: "This report has no appeal filed against it." }),
  f2Ap({ state: "admin-appeal-review-already-decided", how: "appeal already decided: 'already decided (upheld)'", fixture: "appealStatus upheld", mocks: [f2RGet(f2AppealRep({ appealStatus: "upheld", appealReviewedAt: "2026-12-14T09:00:00.000Z" }))], ready: "This report's appeal was already decided (upheld)." }),
  f2Ap({ state: "admin-appeal-review-saving", how: "Uphold Original Decision pressed, PATCH held: 'Saving…'", fixture: "PATCH appeal never answers", mocks: [f2RGet(f2AppealRep()), f2Decide({ hold: true })], ready: "Decide the appeal", act: f2Btn("Uphold Original Decision"), after: "Saving…" }),
  f2Ap({ state: "admin-appeal-review-decide-refused", how: "Overturn Decision pressed, PATCH answers 403: the server's message in the red line (the admin who acted cannot decide)", fixture: "PATCH appeal 403", mocks: [f2RGet(f2AppealRep()), f2Decide(f2Coded(403, "You actioned the original report, so you cannot decide its appeal.", "appeal_recorder_cannot_decide"))], ready: "Decide the appeal", act: f2Btn("Overturn Decision"), after: "You actioned the original report, so you cannot decide its appeal." }),
  f2Ap({ state: "admin-appeal-review-decide-restricted", how: "PATCH answers the vetting 403: the restricted notice replaces the decision card and the case-level actions", fixture: "PATCH appeal 403 child_safety_vetting_required", mocks: [f2RGet(f2AppealRep()), f2Decide(f2Vet())], ready: "Decide the appeal", act: f2Btn("Overturn Decision"), after: "Restricted: child-safety vetting required" }),
  f2Ap({ state: "admin-appeal-review-legal-hold-dialog", how: "Legal hold pressed on the appeal screen: the same confirmation dialog", fixture: "pending appeal", mocks: [f2RGet(f2AppealRep())], ready: "Decide the appeal", act: f2Open("Legal hold"), after: "This holds both accounts in full until an admin lifts it.", viewportOnly: true }),
];

// ---- 7. Contact enquiries (/moderation/contact-enquiries[/:id]) ----
const f2_E = f2Uuid("abababab", 1);
const f2Enq = (n: number, name: string, subject: string, over: Record<string, unknown> = {}) => ({
  id: f2Uuid("abababab", n), name, email: `${name.split(" ")[0].toLowerCase()}@example.test`, category: "technical_issues", subject, status: "new",
  createdAt: `2026-12-1${n}T08:30:00.000Z`, lastMessageAt: `2026-12-1${n}T08:30:00.000Z`, handledAt: null, handledByAdminId: null, submitter: "signed_in", hasEscalation: false, ...over,
});
const f2_ENQS = [
  f2Enq(1, "Remi Coker", "I cannot upload a clip"), f2Enq(2, "Gift Okoro", "Appeal against my suspension", { category: "suspension_appeal", submitter: "guest" }),
  f2Enq(3, "Lara Ogun", "Wrong score on a fixture", { category: "data", status: "handled", handledAt: "2026-12-14T09:00:00.000Z", handledByAdminId: ADM_LAST }),
  f2Enq(4, "Sade Bakare", "A coach messaging my son", { category: "enquiries", hasEscalation: true }),
];
const f2EnqList = (reply: Resp | Handler) => get(/^\/admin\/contact-enquiries(\?.*)?$/, reply);
const f2EnqDetail = (over: Record<string, unknown> = {}) => get(`/admin/contact-enquiries/${f2_E}`, ok({ ...f2_ENQS[0], message: "Every time I choose a video it spins for a minute and then says the file is too large. It is 20 seconds long.", userId: f2Uuid("cccccccc", 31), escalatedReportId: null, ...over }));
const f2EnqPatch = (reply: Resp | Handler) => patch(`/admin/contact-enquiries/${f2_E}/handled`, reply);
const f2EnqEscalate = (reply: Resp | Handler) => post(`/admin/contact-enquiries/${f2_E}/escalate`, reply);
const f2EscFilled = seq(f2Open("Escalate to a report"), f2DlgFill("Reason (required)", "The message describes contact with a child that needs a safeguarding check."), f2DlgBtn("Escalate to a report"));
const f2CL = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: "/moderation/contact-enquiries", ...def });
const f2CD = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: `/moderation/contact-enquiries/${f2_E}`, ...def });
const f2EnquiryStates: StateDef[] = [
  f2CL({ state: "admin-contact-enquiries-populated", how: "four enquiries: new, handled, a guest, one with an Escalated pill", fixture: "items Remi Coker, Gift Okoro, Lara Ogun, Sade Bakare", mocks: [f2EnqList(ok(page(f2_ENQS)))], ready: "Remi Coker" }),
  f2CL({ state: "admin-contact-enquiries-loading", how: "GET held: 'Loading the contact enquiries…'", fixture: "never answers", mocks: [f2EnqList({ hold: true })], ready: "Loading the contact enquiries…" }),
  f2CL({ state: "admin-contact-enquiries-empty", how: "no enquiries: 'No contact enquiries'", fixture: "items []", mocks: [f2EnqList(ok(page([])))], ready: "No contact enquiries" }),
  f2CL({ state: "admin-contact-enquiries-error", how: "GET answers 500: the alert callout with Retry", fixture: "500", mocks: [f2EnqList(fail(500))], ready: "Couldn’t load the contact enquiries" }),
  f2CL({ state: "admin-contact-enquiries-filtered", how: "Status set to New and Apply filter pressed: only the new enquiries", fixture: "GET with status=new returns two rows", mocks: [f2EnqList(({ url }) => ok(page(f2Q(url, "status") === "new" ? [f2_ENQS[0], f2_ENQS[1]] : f2_ENQS)))], ready: "Lara Ogun", act: async (pg) => { await pg.locator("#ce-status").selectOption("new"); await pg.getByRole("button", { name: "Apply filter" }).click(); await pg.getByText("Lara Ogun").waitFor({ state: "detached" }); }, after: "Gift Okoro" }),
  f2CL({ state: "admin-contact-enquiries-filtered-empty", how: "a filter with no match: the same 'No contact enquiries' empty card (the empty copy does not mention the filter)", fixture: "GET with category=data&status=new returns []", mocks: [f2EnqList(({ url }) => ok(page(f2Q(url, "status") ? [] : f2_ENQS)))], ready: "Lara Ogun", act: async (pg) => { await pg.locator("#ce-status").selectOption("new"); await pg.getByRole("button", { name: "Apply filter" }).click(); }, after: "No contact enquiries", notes: "Empty text says 'Messages sent through the Contact Us form will appear here.' even when a filter caused it." }),
  f2CL({ state: "admin-contact-enquiries-load-more", how: "a next cursor: the Load more button", fixture: "nextCursor p2", mocks: [f2EnqList(ok(page(f2_ENQS, "p2")))], ready: "Remi Coker", after: "Load more" }),
  f2CL({ state: "admin-contact-enquiries-load-more-busy", how: "Load more pressed, the second GET held: 'Loading…'", fixture: "second page never answers", mocks: [f2EnqList(({ url }) => (f2Q(url, "cursor") ? { hold: true } : ok(page(f2_ENQS, "p2"))))], ready: "Remi Coker", act: f2Btn("Load more"), after: "Loading…" }),
  f2CL({ state: "admin-contact-enquiries-load-more-error", how: "Load more pressed, the second GET answers 500: the red line under the table", fixture: "second page 500", mocks: [f2EnqList(({ url }) => (f2Q(url, "cursor") ? fail(500) : ok(page(f2_ENQS, "p2"))))], ready: "Remi Coker", act: f2Btn("Load more"), after: "Couldn’t load more enquiries. Try again." }),
  f2CD({ state: "admin-contact-enquiry-detail-new", how: "a new enquiry from a signed-in person: Enquiry and Message cards, Reply by email, Mark handled, Escalate to a report", fixture: "status new, signed_in, no escalation", mocks: [f2EnqDetail()], ready: "Reply by email" }),
  f2CD({ state: "admin-contact-enquiry-detail-handled", how: "a handled enquiry: the Handled pill and a Reopen button", fixture: "status handled", mocks: [f2EnqDetail({ status: "handled", handledAt: "2026-12-14T09:00:00.000Z", handledByAdminId: ADM_LAST })], ready: "Reopen" }),
  f2CD({ state: "admin-contact-enquiry-detail-escalated", how: "an enquiry already escalated: Escalated pill, Report row, View report link and the retention callout", fixture: "escalatedReportId set", mocks: [f2EnqDetail({ hasEscalation: true, escalatedReportId: f2_R })], ready: "Escalated to report #" }),
  f2CD({ state: "admin-contact-enquiry-detail-loading", how: "GET held: 'Loading the enquiry…'", fixture: "never answers", mocks: [get(`/admin/contact-enquiries/${f2_E}`, { hold: true })], ready: "Loading the enquiry…" }),
  f2CD({ state: "admin-contact-enquiry-detail-not-found", how: "GET answers 404: 'Enquiry not found' with the 12-month note", fixture: "404", mocks: [get(`/admin/contact-enquiries/${f2_E}`, fail(404, "Not found"))], ready: "No enquiry exists with this id." }),
  f2CD({ state: "admin-contact-enquiry-detail-load-error", how: "GET answers 500: 'Enquiry not found' title with the could-not-load line and no retry", fixture: "500", mocks: [get(`/admin/contact-enquiries/${f2_E}`, fail(500))], ready: "Couldn’t load this enquiry. Please try again from the list.", notes: "A 500 reuses the title 'Enquiry not found'; no retry control." }),
  f2CD({ state: "admin-contact-enquiry-detail-restricted", how: "GET answers the vetting 403: 'Needs child-safety vetting' card", fixture: "403 child_safety_vetting_required", mocks: [get(`/admin/contact-enquiries/${f2_E}`, f2Vet())], ready: "This enquiry is about a child" }),
  f2CD({ state: "admin-contact-enquiry-detail-handled-saving", how: "Mark handled pressed, PATCH held: 'Saving…'", fixture: "PATCH handled never answers", mocks: [f2EnqDetail(), f2EnqPatch({ hold: true })], ready: "Reply by email", act: f2Btn("Mark handled"), after: "Saving…" }),
  f2CD({ state: "admin-contact-enquiry-detail-handled-error", how: "Mark handled pressed, PATCH answers 500: the red line above the buttons", fixture: "PATCH handled 500", mocks: [f2EnqDetail(), f2EnqPatch(fail(500, "Couldn’t save that change. Please try again."))], ready: "Reply by email", act: f2Btn("Mark handled"), after: "Couldn’t save that change. Please try again." }),
  f2CD({ state: "admin-contact-enquiry-detail-handled-restricted", how: "Mark handled pressed, PATCH answers the vetting 403: the restricted notice above the buttons", fixture: "PATCH handled 403 child_safety_vetting_required", mocks: [f2EnqDetail(), f2EnqPatch(f2Vet())], ready: "Reply by email", act: f2Btn("Mark handled"), after: "Restricted: child-safety vetting required" }),
  f2CD({ state: "admin-contact-enquiry-detail-escalate-dialog", how: "Escalate to a report pressed: severity select, 'This concerns a minor' box and a required reason", fixture: "new enquiry", mocks: [f2EnqDetail()], ready: "Reply by email", act: f2Open("Escalate to a report"), after: "This creates a report in the Moderation Queue", viewportOnly: true }),
  f2CD({ state: "admin-contact-enquiry-detail-escalate-reason-error", how: "confirm pressed with no reason", fixture: "as above", mocks: [f2EnqDetail()], ready: "Reply by email", act: seq(f2Open("Escalate to a report"), f2DlgBtn("Escalate to a report")), after: "Give a reason of at least 10 characters.", viewportOnly: true }),
  f2CD({ state: "admin-contact-enquiry-detail-escalate-busy", how: "reason typed, confirm pressed, POST held: 'Escalating…'", fixture: "POST escalate never answers", mocks: [f2EnqDetail(), f2EnqEscalate({ hold: true })], ready: "Reply by email", act: f2EscFilled, after: "Escalating…", viewportOnly: true }),
  f2CD({ state: "admin-contact-enquiry-detail-escalate-error", how: "POST answers 500: the fixed line in the dialog", fixture: "POST escalate 500", mocks: [f2EnqDetail(), f2EnqEscalate(fail(500))], ready: "Reply by email", act: f2EscFilled, after: "Couldn’t record that action. Please try again.", viewportOnly: true }),
  f2CD({ state: "admin-contact-enquiry-detail-escalate-restricted", how: "POST answers the vetting 403: the dialog becomes the restricted notice with a Close button", fixture: "POST escalate 403 child_safety_vetting_required", mocks: [f2EnqDetail(), f2EnqEscalate(f2Vet())], ready: "Reply by email", act: f2EscFilled, after: "Restricted: child-safety vetting required", viewportOnly: true }),
];

// ---- 8. Held investigations (/moderation/held-investigations) ----
const f2_HP = "/moderation/held-investigations";
const f2Held = (n: number, name: string, over: Record<string, unknown> = {}) => ({
  userId: f2Uuid("cccccccc", 40 + n), displayName: name, email: `${name.split(" ")[0].toLowerCase()}@example.test`, heldSince: "2026-08-20T10:00:00.000Z", daysHeld: 121,
  holdType: "open_report", isAdminHold: false, holdId: null, reportId: null, ...over,
});
const f2_HELD = [
  f2Held(1, "Chidi Nwosu", { holdType: "legal_hold", isAdminHold: true, holdId: f2Uuid("ffffffff", 5), reportId: f2_R }),
  f2Held(2, "Bisi Lawal", { holdType: "bad_faith", isAdminHold: true, holdId: f2Uuid("ffffffff", 6), reportId: f2_R, daysHeld: 140, heldSince: "2026-07-31T10:00:00.000Z" }),
  f2Held(3, "Kayode Bello", { daysHeld: 95, heldSince: "2026-09-15T10:00:00.000Z" }), f2Held(4, "Amaka Obi", { holdType: "appeal_window", daysHeld: 102 }),
];
const f2HeldGet = (reply: Resp | Handler) => get("/admin/users/held-investigations", reply);
const f2HeldOk = ok({ thresholdDays: 90, items: f2_HELD });
const f2HeldLift = (reply: Resp | Handler) => patch(`/admin/moderation/holds/${f2Uuid("ffffffff", 5)}/lift`, reply);
const f2LiftHeld = seq(f2Open("Lift hold for Chidi Nwosu"), f2DlgFill("Reason (required)", f2REASON), f2DlgBtn("Lift hold"));
const f2H = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: f2_HP, ...def });
const f2HeldStates: StateDef[] = [
  f2H({ state: "admin-held-investigations-populated", how: "four held accounts: a legal hold and a bad-faith hold with Lift hold, two report-derived holds with a dash", fixture: "thresholdDays 90, four items", mocks: [f2HeldGet(f2HeldOk)], ready: "Chidi Nwosu", after: "Held more than 90 days" }),
  f2H({ state: "admin-held-investigations-loading", how: "GET held: 'Loading the held investigations…'", fixture: "never answers", mocks: [f2HeldGet({ hold: true })], ready: "Loading the held investigations…" }),
  f2H({ state: "admin-held-investigations-empty", how: "no held accounts: the empty card names the threshold", fixture: "items []", mocks: [f2HeldGet(ok({ thresholdDays: 90, items: [] }))], ready: "No held investigations" }),
  f2H({ state: "admin-held-investigations-error", how: "GET answers 500: the red line with Retry", fixture: "500", mocks: [f2HeldGet(fail(500))], ready: "Couldn’t load the held investigations." }),
  f2H({ state: "admin-held-investigations-filter-invalid", how: "'abc' typed in the days field and Apply filter pressed: the field error", fixture: "no second request is made", mocks: [f2HeldGet(f2HeldOk)], ready: "Chidi Nwosu", act: seq(f2Fill("Held for more than", "abc"), f2Btn("Apply filter")), after: "Enter a whole number from 0 to 3650." }),
  f2H({ state: "admin-held-investigations-filter-applied", how: "30 typed and Apply filter pressed: the pill reads 'Held more than 30 days'", fixture: "GET with olderThanDays=30", mocks: [f2HeldGet(({ url }) => ok({ thresholdDays: Number(f2Q(url, "olderThanDays") ?? 90), items: f2_HELD }))], ready: "Chidi Nwosu", act: seq(f2Fill("Held for more than", "30"), f2Btn("Apply filter")), after: "Held more than 30 days" }),
  f2H({ state: "admin-held-investigations-lift-dialog", how: "Lift hold pressed on the legal-hold row: the confirmation dialog", fixture: "four rows", mocks: [f2HeldGet(f2HeldOk)], ready: "Chidi Nwosu", act: f2Open("Lift hold for Chidi Nwosu"), after: "The reason is saved to the audit record.", viewportOnly: true }),
  f2H({ state: "admin-held-investigations-lift-busy", how: "reason typed, Lift hold pressed, PATCH held: 'Saving…'", fixture: "PATCH lift never answers", mocks: [f2HeldGet(f2HeldOk), f2HeldLift({ hold: true })], ready: "Chidi Nwosu", act: f2LiftHeld, after: "Saving…", viewportOnly: true }),
  f2H({ state: "admin-held-investigations-lift-error", how: "PATCH answers 409 hold_already_lifted: the server's line in the dialog", fixture: "PATCH lift 409 coded", mocks: [f2HeldGet(f2HeldOk), f2HeldLift(f2Coded(409, "This hold has already been lifted.", "hold_already_lifted"))], ready: "Chidi Nwosu", act: f2LiftHeld, after: "This hold has already been lifted.", viewportOnly: true }),
  f2H({ state: "admin-held-investigations-lift-restricted", how: "PATCH answers the vetting 403: the restricted notice above the table", fixture: "PATCH lift 403 child_safety_vetting_required", mocks: [f2HeldGet(f2HeldOk), f2HeldLift(f2Vet())], ready: "Chidi Nwosu", act: f2LiftHeld, after: "Restricted: child-safety vetting required" }),
];

// ---- 9. Media review queue and item (/moderation/media[/:id]) ----
const f2Media = (n: number, over: Record<string, unknown> = {}) => ({
  id: f2Uuid("12121212", n), type: "post_media", kind: "image", contentType: "image/jpeg", sizeBytes: 482113, durationSeconds: null, status: "pending", awaitingDecision: true,
  sources: ["auto_check"], reportCount: 0, hiddenPendingReview: false, checkLabels: ["Suggestive"], uploader: { id: f2Uuid("cccccccc", 50 + n), publicName: "kemi_gk" },
  postId: f2Uuid("13131313", n), uploadedAt: "2026-12-18T14:00:00.000Z", ageSeconds: 5400, enteredQueueAt: "2026-12-18T14:01:00.000Z", decidedAt: null, decisionSource: null,
  rejectionReason: null, viewUrl: "http://localhost:3000/media/uploads/review-1.png", viewUrlExpiresAt: "2026-12-19T12:00:00.000Z", ...over,
});
const f2_MI = f2Media(1);
const f2_AVATAR_ID = `avatar:${f2Uuid("cccccccc", 61)}:file-1`; // no extension: the Vite dev server would treat ".jpg" as a static file
const f2_MEDIAQ = [
  f2Media(1), f2Media(2, { sources: ["user_report"], reportCount: 2, hiddenPendingReview: true, uploader: { id: f2Uuid("cccccccc", 62), publicName: "ade_b" }, ageSeconds: 40, checkLabels: [] }),
  f2Media(3, { kind: "video", sources: ["auto_check", "user_report"], reportCount: 1, uploader: { id: f2Uuid("cccccccc", 63), publicName: "tolu_wing" }, ageSeconds: 86400, durationSeconds: 14 }),
  f2Media(4, { id: f2_AVATAR_ID, type: "profile_avatar", uploader: { id: f2Uuid("cccccccc", 61), publicName: "femi_s" }, postId: null, ageSeconds: 200000 }),
];
const f2MediaStats = ok({ windowDays: 7, from: "2026-12-12T00:00:00.000Z", to: "2026-12-19T00:00:00.000Z", autoApproved: 412, autoRejected: 9, sentToReview: 17, reported: 6, decidedByModerator: 14 });
const f2MqStats = get(/^\/admin\/media-review\/stats(\?.*)?$/, f2MediaStats);
const f2MqList = (reply: Resp | Handler) => get(/^\/admin\/media-review(\?.*)?$/, reply);
const f2MQ = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: "/moderation/media", ...def });
const f2MediaQueueStates: StateDef[] = [
  f2MQ({ state: "admin-media-review-queue-populated", how: "four pending items (auto-check, reported and hidden, video, profile picture), stats card and filters", fixture: "stats 412/9/17/6; items Picture, Picture hidden, Video, Profile picture", mocks: [f2MqStats, f2MqList(ok(page(f2_MEDIAQ)))], ready: "femi_s", after: "Last 7 days" }),
  f2MQ({ state: "admin-media-review-queue-loading", how: "list GET held: 'Loading the review queue…' (stats answered)", fixture: "list never answers", mocks: [f2MqStats, f2MqList({ hold: true })], ready: "Loading the review queue…" }),
  f2MQ({ state: "admin-media-review-queue-empty", how: "nothing pending: 'Nothing to review'", fixture: "items []", mocks: [f2MqStats, f2MqList(ok(page([])))], ready: "Nothing to review" }),
  f2MQ({ state: "admin-media-review-queue-error", how: "list GET answers 500: the 'Couldn’t load the review queue' card with Try again", fixture: "500", mocks: [f2MqStats, f2MqList(fail(500))], ready: "Couldn’t load the review queue" }),
  f2MQ({ state: "admin-media-review-queue-stats-error", how: "stats GET answers 500: the Last 7 days card shows the error with Try again; the list is fine", fixture: "stats 500", mocks: [get(/^\/admin\/media-review\/stats(\?.*)?$/, fail(500, "Couldn’t load the statistics.")), f2MqList(ok(page(f2_MEDIAQ)))], ready: "Couldn’t load the statistics." }),
  f2MQ({ state: "admin-media-review-queue-approved-empty", how: "Show set to Approved: 'No items match this view.'", fixture: "status=approved returns []", mocks: [f2MqStats, f2MqList(({ url }) => ok(page(f2Q(url, "status") === "pending" ? f2_MEDIAQ : [])))], ready: "femi_s", act: async (pg) => { await pg.getByLabel("Show").selectOption("approved"); }, after: "No items match this view." }),
  f2MQ({ state: "admin-media-review-queue-not-vetted", how: "admin who is not child-safety vetted: the 'Suspected illegal imagery' link is not drawn", fixture: "profile childSafetyVetted false", mocks: [f2NotVetted, f2MqStats, f2MqList(ok(page(f2_MEDIAQ)))], ready: "femi_s" }),
  f2MQ({ state: "admin-media-review-queue-load-more", how: "a next cursor: '4+ pending' pill and the Load more button", fixture: "nextCursor p2", mocks: [f2MqStats, f2MqList(ok(page(f2_MEDIAQ, "p2")))], ready: "femi_s", after: "Load more" }),
  f2MQ({ state: "admin-media-review-queue-load-more-busy", how: "Load more pressed, second GET held: 'Loading…'", fixture: "second page never answers", mocks: [f2MqStats, f2MqList(({ url }) => (f2Q(url, "cursor") ? { hold: true } : ok(page(f2_MEDIAQ, "p2"))))], ready: "femi_s", act: f2Btn("Load more"), after: "Loading…", notes: "The page has no error state for a failed Load more: the rejection is not caught (not drawn here)." }),
];
const f2MiGet = (item: Record<string, unknown> | Resp | Handler) => get(/^\/admin\/media-review\/(?!stats)[^/?]+$/, typeof item === "function" || typeof (item as Resp).status === "number" || (item as Resp).hold ? (item as Resp | Handler) : ok(item));
const f2MiPost = (verb: string, reply: Resp | Handler) => post(/^\/admin\/media-review\/(?!stats)[^/?]+\/(approve|reject|suspected-illegal)$/, (req: Req) => (req.url.pathname.endsWith(`/${verb}`) ? (typeof reply === "function" ? reply(req) : reply) : fail(404, "not mocked")));
const f2RejectFilled = seq(f2Open("Reject"), async (pg) => { await pg.getByRole("dialog").locator("textarea").fill("This picture shows a child’s face without any permission."); }, f2DlgBtn("Reject picture"));
const f2AsideFilled = seq(f2Open("Suspected illegal imagery"), f2DlgFill("Reason (required)", "Possible illegal imagery, kept for the set-aside period."), f2DlgBtn("Confirm"));
const f2MI = (def: Omit<Parameters<typeof A32>[0], "route"> & { route?: string }) => A32({ route: `/moderation/media/${f2_MI.id}`, ...def });
const f2SiRec = (n: number, over: Record<string, unknown> = {}) => ({
  id: f2Uuid("14141414", n), mediaId: f2Uuid("12121212", n), uploaderId: f2Uuid("cccccccc", 50 + n), postId: f2Uuid("13131313", n), reportId: null, kind: "image", reason: "Possible illegal imagery of a child; set aside for the filing decision.",
  uploaderCountry: "GB", uploaderIsMinor: false, status: "set_aside", setAsideByAdminId: ADM_ME, setAsideAt: "2026-12-14T10:00:00.000Z", preserveUntil: "2027-06-14T10:00:00.000Z",
  decidedByAdminId: null, decidedAt: null, bodyKey: null, bodyOther: null, reference: null, filedAt: null, note: null, notFiledReason: null,
  suggestedBodies: [{ key: "iwf", label: "Internet Watch Foundation (IWF)", pendingCounsel: true }, { key: "nca", label: "National Crime Agency (NCA)", pendingCounsel: true }], ...over,
});
const f2MediaItemStates: StateDef[] = [
  f2MI({ state: "admin-media-review-item-picture", how: "a picture the automatic check was unsure about: viewer, Details, check labels, Approve, Reject, Suspected illegal imagery", fixture: "post_media image, sources auto_check, label Suggestive", mocks: [f2MiGet(f2Media(1))], ready: "Automatic check", after: "Suggestive" }),
  f2MI({ state: "admin-media-review-item-reported", how: "a reported, hidden picture: the 'Reported by 2 people… hidden from everyone but its author' callout", fixture: "sources user_report, reportCount 2, hiddenPendingReview true, no labels", mocks: [f2MiGet(f2Media(1, { sources: ["user_report"], reportCount: 2, hiddenPendingReview: true, checkLabels: [] }))], ready: "Reported by 2 people." }),
  f2MI({ state: "admin-media-review-item-video", how: "a video (the player is a <video> with the signed link; the runner answers media with a PNG, so it shows its error/empty frame)", fixture: "kind video, durationSeconds 14", mocks: [f2MiGet(f2Media(1, { kind: "video", durationSeconds: 14 }))], ready: "Automatic check", notes: "APPROXIMATION: no real video is served, so the player frame is empty." }),
  f2MI({ state: "admin-media-review-item-profile-avatar", how: "a profile picture (id avatar:…): square viewer showing the whole upload (not a round crop), 'Used in Profile', Approve, Reject, Suspected illegal imagery", fixture: "type profile_avatar", route: `/moderation/media/${encodeURIComponent(f2_AVATAR_ID)}`, mocks: [f2MiGet(f2Media(4, { id: f2_AVATAR_ID, type: "profile_avatar", postId: null }))], ready: "The automatic check was unsure about this picture" }),
  f2MI({ state: "admin-media-review-item-profile-cover", how: "a cover photo (id cover:…): wide viewer", fixture: "type profile_cover", route: `/moderation/media/${encodeURIComponent(`cover:${f2Uuid("cccccccc", 61)}:file-2`)}`, mocks: [f2MiGet(f2Media(5, { id: `cover:${f2Uuid("cccccccc", 61)}:file-2`, type: "profile_cover", postId: null }))], ready: "The automatic check was unsure about this picture" }),
  f2MI({ state: "admin-media-review-item-decided-approved", how: "already approved: 'Already decided.' callout and the buttons disabled", fixture: "status approved, awaitingDecision false, decidedAt set", mocks: [f2MiGet(f2Media(1, { status: "approved", awaitingDecision: false, decidedAt: "2026-12-18T16:00:00.000Z", decisionSource: "moderator" }))], ready: "Already decided." }),
  f2MI({ state: "admin-media-review-item-decided-rejected", how: "already rejected: the callout carries the reason given to the uploader", fixture: "status rejected with rejectionReason", mocks: [f2MiGet(f2Media(1, { status: "rejected", awaitingDecision: false, decidedAt: "2026-12-18T16:00:00.000Z", decisionSource: "moderator", rejectionReason: "It shows a child without permission." }))], ready: "Already decided.", after: "Reason given to the uploader" }),
  f2MI({ state: "admin-media-review-item-set-aside-record", how: "a file already set aside: the 'Set aside as suspected illegal imagery' callout with Open the record, no set-aside button", fixture: "suspectedIllegalRecord {status set_aside}", mocks: [f2MiGet(f2Media(1, { suspectedIllegalRecord: { id: f2Uuid("14141414", 1), status: "set_aside" } }))], ready: "Set aside as suspected illegal imagery." }),
  f2MI({ state: "admin-media-review-item-preview-unavailable", how: "no signed link: 'The preview link isn’t available right now.'", fixture: "viewUrl null", mocks: [f2MiGet(f2Media(1, { viewUrl: null, viewUrlExpiresAt: null }))], ready: "The preview link isn’t available right now." }),
  f2MI({ state: "admin-media-review-item-not-vetted", how: "admin not child-safety vetted: no 'Suspected illegal imagery' button", fixture: "profile childSafetyVetted false", mocks: [f2NotVetted, f2MiGet(f2Media(1))], ready: "Automatic check" }),
  f2MI({ state: "admin-media-review-item-loading", how: "GET item held: 'Loading the item…'", fixture: "never answers", mocks: [f2MiGet({ hold: true })], ready: "Loading the item…" }),
  f2MI({ state: "admin-media-review-item-not-found", how: "GET answers 404 for a post file: 'Item not found'", fixture: "404", mocks: [f2MiGet(fail(404, "Not found"))], ready: "It is not in the review queue" }),
  f2MI({ state: "admin-media-review-item-not-found-profile", how: "GET answers 404 for a profile picture: the decided-or-replaced wording", fixture: "404 on an avatar id", route: `/moderation/media/${encodeURIComponent(f2_AVATAR_ID)}`, mocks: [f2MiGet(fail(404, "Not found"))], ready: "It is not waiting for review." }),
  f2MI({ state: "admin-media-review-item-load-error", how: "GET answers 500: 'Couldn’t load this item' and Try again", fixture: "500", mocks: [f2MiGet(fail(500))], ready: "Couldn’t load this item" }),
  f2MI({ state: "admin-media-review-item-approve-busy", how: "Approve pressed, POST held: 'Approving…'", fixture: "POST approve never answers", mocks: [f2MiGet(f2Media(1)), f2MiPost("approve", { hold: true })], ready: "Automatic check", act: f2Btn("Approve"), after: "Approving…" }),
  f2MI({ state: "admin-media-review-item-approve-error", how: "Approve pressed, POST answers 500: the red line above the buttons", fixture: "POST approve 500", mocks: [f2MiGet(f2Media(1)), f2MiPost("approve", fail(500, "Couldn’t approve that. Please try again."))], ready: "Automatic check", act: f2Btn("Approve"), after: "Couldn’t approve that. Please try again." }),
  f2MI({ state: "admin-media-review-item-reject-dialog", how: "Reject pressed: 'Reject this picture?' with a required reason the uploader sees", fixture: "pending picture", mocks: [f2MiGet(f2Media(1))], ready: "Automatic check", act: f2Open("Reject"), after: "Reject this picture?", viewportOnly: true }),
  f2MI({ state: "admin-media-review-item-reject-reason-missing", how: "the reason box focused then left empty: 'Enter a reason to continue.' (the submit stays disabled until text exists)", fixture: "as above", mocks: [f2MiGet(f2Media(1))], ready: "Automatic check", act: seq(f2Open("Reject"), async (pg) => { const t = pg.getByRole("dialog").locator("textarea"); await t.focus(); await t.blur(); }), after: "Enter a reason to continue.", viewportOnly: true }),
  f2MI({ state: "admin-media-review-item-reject-busy", how: "reason typed, Reject picture pressed, POST held: 'Rejecting…'", fixture: "POST reject never answers", mocks: [f2MiGet(f2Media(1)), f2MiPost("reject", { hold: true })], ready: "Automatic check", act: f2RejectFilled, after: "Rejecting…", viewportOnly: true }),
  f2MI({ state: "admin-media-review-item-reject-error", how: "POST answers 500: the red line in the dialog", fixture: "POST reject 500", mocks: [f2MiGet(f2Media(1)), f2MiPost("reject", fail(500, "Couldn’t reject that. Please try again."))], ready: "Automatic check", act: f2RejectFilled, after: "Couldn’t reject that. Please try again.", viewportOnly: true }),
  f2MI({ state: "admin-media-review-item-set-aside-dialog", how: "Suspected illegal imagery pressed: the set-aside dialog with its three consequence lines", fixture: "pending picture, vetted admin", mocks: [f2MiGet(f2Media(1))], ready: "Automatic check", act: f2Open("Suspected illegal imagery"), after: "Set this picture aside as suspected illegal imagery?", viewportOnly: true }),
  f2MI({ state: "admin-media-review-item-set-aside-reason-error", how: "Confirm pressed with no reason", fixture: "as above", mocks: [f2MiGet(f2Media(1))], ready: "Automatic check", act: seq(f2Open("Suspected illegal imagery"), f2DlgBtn("Confirm")), after: "Enter a reason to continue.", viewportOnly: true }),
  f2MI({ state: "admin-media-review-item-set-aside-busy", how: "reason typed, Confirm pressed, POST held: 'Setting aside…'", fixture: "POST suspected-illegal never answers", mocks: [f2MiGet(f2Media(1)), f2MiPost("suspected-illegal", { hold: true })], ready: "Automatic check", act: f2AsideFilled, after: "Setting aside…", viewportOnly: true }),
  f2MI({ state: "admin-media-review-item-set-aside-error", how: "POST answers 409 suspected_illegal_already_recorded: 'This file has already been set aside.'", fixture: "POST 409 coded", mocks: [f2MiGet(f2Media(1)), f2MiPost("suspected-illegal", f2Coded(409, "Already recorded", "suspected_illegal_already_recorded"))], ready: "Automatic check", act: f2AsideFilled, after: "This file has already been set aside.", viewportOnly: true }),
  f2MI({ state: "admin-media-review-item-set-aside-restricted", how: "POST answers the vetting 403: the dialog closes and the restricted notice shows above Details", fixture: "POST 403 child_safety_vetting_required", mocks: [f2MiGet(f2Media(1)), f2MiPost("suspected-illegal", f2Vet())], ready: "Automatic check", act: f2AsideFilled, after: "Restricted: child-safety vetting required" }),
];

// ---- 10. Suspected illegal imagery (/moderation/suspected-illegal[/:id]) ----
const f2_SI = f2SiRec(1);
const f2_SIS = [f2SiRec(1), f2SiRec(2, { kind: "video", uploaderIsMinor: true }), f2SiRec(3, { status: "filed", decidedAt: "2026-12-15T10:00:00.000Z", bodyKey: "iwf", reference: "IWF-2026-004411", filedAt: "2026-12-15T09:30:00.000Z" }), f2SiRec(4, { kind: "profile_avatar", status: "not_filed", decidedAt: "2026-12-16T10:00:00.000Z", notFiledReason: "Reviewed with counsel: not illegal." })];
const f2SiList = (reply: Resp | Handler) => get("/admin/suspected-illegal-media", reply);
const f2SL = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: "/moderation/suspected-illegal", ...def });
const f2SiPath = `/admin/suspected-illegal-media/${f2_SI.id}`;
const f2SiGet = (rec: Record<string, unknown> | Resp = f2_SI) => get(f2SiPath, typeof (rec as Resp).status === "number" || (rec as Resp).hold ? (rec as Resp) : ok({ ...rec, viewUrl: "http://localhost:3000/media/uploads/review-1.png", viewUrlExpiresAt: "2026-12-19T12:00:00.000Z" }));
const f2SD = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: `/moderation/suspected-illegal/${f2_SI.id}`, ...def });
const f2FiledFill = async (pg: Page) => { await pg.getByLabel("Receiving body").selectOption("iwf"); await pg.getByLabel("Reference you were given").fill("IWF-2026-004411"); await pg.getByRole("button", { name: "Record that this was filed" }).click(); };
const f2SiStates: StateDef[] = [
  f2SL({ state: "admin-suspected-illegal-list-populated", how: "four records: one waiting for a filing decision (highlighted), one video, one filed, one decided-not-to-file", fixture: "items four statuses and kinds", mocks: [f2SiList(ok(page(f2_SIS)))], ready: "Profile picture" }),
  f2SL({ state: "admin-suspected-illegal-list-loading", how: "GET held: 'Loading the records…'", fixture: "never answers", mocks: [f2SiList({ hold: true })], ready: "Loading the records…" }),
  f2SL({ state: "admin-suspected-illegal-list-empty", how: "no records: 'No records.'", fixture: "items []", mocks: [f2SiList(ok(page([])))], ready: "No records." }),
  f2SL({ state: "admin-suspected-illegal-list-filtered-empty", how: "Status set to Not filed and Apply filter pressed: 'No records are waiting for a filing decision.'", fixture: "status=set_aside returns []", mocks: [f2SiList(({ url }) => ok(page(f2Q(url, "status") ? [] : f2_SIS)))], ready: "Profile picture", act: async (pg) => { await pg.locator("#si-status").selectOption("set_aside"); await pg.getByRole("button", { name: "Apply filter" }).click(); }, after: "No records are waiting for a filing decision." }),
  f2SL({ state: "admin-suspected-illegal-list-error", how: "GET answers 500: the alert callout and a Retry button", fixture: "500", mocks: [f2SiList(fail(500))], ready: "Couldn’t load the records" }),
  f2SL({ state: "admin-suspected-illegal-list-vetting", how: "GET answers the vetting 403: the restricted notice", fixture: "403 child_safety_vetting_required", mocks: [f2SiList(f2Vet())], ready: "Restricted: child-safety vetting required" }),
  f2SL({ state: "admin-suspected-illegal-list-no-access", how: "GET answers a plain 403 (editor): 'You don’t have access to these records'", fixture: "403 without a code", mocks: [f2SiList(fail(403, "Forbidden"))], ready: "You don’t have access to these records" }),
  f2SL({ state: "admin-suspected-illegal-list-load-more", how: "a next cursor: Load more", fixture: "nextCursor p2", mocks: [f2SiList(ok(page(f2_SIS, "p2")))], ready: "Profile picture", after: "Load more" }),
  f2SL({ state: "admin-suspected-illegal-list-load-more-error", how: "Load more pressed, second GET answers 500: 'Couldn’t load more records. Try again.'", fixture: "second page 500", mocks: [f2SiList(({ url }) => (f2Q(url, "cursor") ? fail(500) : ok(page(f2_SIS, "p2"))))], ready: "Profile picture", act: f2Btn("Load more"), after: "Couldn’t load more records. Try again." }),
  f2SD({ state: "admin-suspected-illegal-detail-open", how: "a record waiting for a filing decision: The file, suggested bodies (pending counsel), the two forms", fixture: "status set_aside, uploader in GB, two suggested bodies", mocks: [f2SiGet()], ready: "Record that this was filed", after: "Suggested receiving bodies" }),
  f2SD({ state: "admin-suspected-illegal-detail-no-suggested-body", how: "uploader country unknown: 'No body is suggested for this uploader’s country.' and the minor flag", fixture: "uploaderCountry null, suggestedBodies [], uploaderIsMinor true", mocks: [f2SiGet(f2SiRec(1, { uploaderCountry: null, suggestedBodies: [], uploaderIsMinor: true }))], ready: "No body is suggested for this uploader’s country." }),
  f2SD({ state: "admin-suspected-illegal-detail-age-proof", how: "a tournament age proof: Tournament and Team rows, no 'Open the review item' link", fixture: "kind tournament_age_proof, tournamentName and teamName", mocks: [f2SiGet(f2SiRec(1, { kind: "tournament_age_proof", tournamentName: "Riverside Community Cup", teamName: "Lagos Lions U15" }))], ready: "Riverside Community Cup" }),
  f2SD({ state: "admin-suspected-illegal-detail-filed", how: "a filed record: Decision card with the body, reference, time and note", fixture: "status filed, bodyKey iwf, reference, note", mocks: [f2SiGet(f2SiRec(1, { status: "filed", decidedAt: "2026-12-15T10:00:00.000Z", bodyKey: "iwf", reference: "IWF-2026-004411", filedAt: "2026-12-15T09:30:00.000Z", note: "Filed by phone with the duty analyst." }))], ready: "IWF-2026-004411" }),
  f2SD({ state: "admin-suspected-illegal-detail-not-filed", how: "a decided-not-to-file record: Decision card with the reason", fixture: "status not_filed with notFiledReason", mocks: [f2SiGet(f2SiRec(1, { status: "not_filed", decidedAt: "2026-12-16T10:00:00.000Z", notFiledReason: "Reviewed with counsel: not illegal." }))], ready: "Reviewed with counsel: not illegal." }),
  f2SD({ state: "admin-suspected-illegal-detail-loading", how: "GET held: 'Loading the record…'", fixture: "never answers", mocks: [f2SiGet({ hold: true })], ready: "Loading the record…" }),
  f2SD({ state: "admin-suspected-illegal-detail-not-found", how: "GET answers 404: 'Record not found'", fixture: "404", mocks: [f2SiGet(fail(404, "Not found"))], ready: "This record does not exist, or you cannot open it." }),
  f2SD({ state: "admin-suspected-illegal-detail-load-error", how: "GET answers 500: 'Couldn’t load the record' with Try again", fixture: "500", mocks: [f2SiGet(fail(500))], ready: "Check your connection and try again." }),
  f2SD({ state: "admin-suspected-illegal-detail-no-access", how: "GET answers a plain 403: 'You don’t have access to this record'", fixture: "403 without a code", mocks: [f2SiGet(fail(403, "Forbidden"))], ready: "You don’t have access to this record" }),
  f2SD({ state: "admin-suspected-illegal-detail-restricted", how: "GET answers the vetting 403", fixture: "403 child_safety_vetting_required", mocks: [f2SiGet(f2Vet())], ready: "Restricted: child-safety vetting required" }),
  f2SD({ state: "admin-suspected-illegal-detail-filed-errors", how: "Record that this was filed pressed with an empty form: field errors", fixture: "empty form", mocks: [f2SiGet()], ready: "Record that this was filed", act: f2Btn("Record that this was filed"), after: "Choose a receiving body." }),
  f2SD({ state: "admin-suspected-illegal-detail-other-body", how: "'Other' chosen as the body and the form submitted empty: 'Name the body.'", fixture: "bodyKey other", mocks: [f2SiGet()], ready: "Record that this was filed", act: async (pg) => { await pg.getByLabel("Receiving body").selectOption("other"); await pg.getByRole("button", { name: "Record that this was filed" }).click(); }, after: "Name the body." }),
  f2SD({ state: "admin-suspected-illegal-detail-filed-saving", how: "form filled, submit pressed, POST held: 'Saving…'", fixture: "POST filed never answers", mocks: [f2SiGet(), post(`${f2SiPath}/filed`, { hold: true })], ready: "Record that this was filed", act: f2FiledFill, after: "Saving…" }),
  f2SD({ state: "admin-suspected-illegal-detail-filed-error", how: "POST answers 500: the fixed line above the form", fixture: "POST filed 500", mocks: [f2SiGet(), post(`${f2SiPath}/filed`, fail(500))], ready: "Record that this was filed", act: f2FiledFill, after: "Couldn’t save this. Nothing was changed. Please try again." }),
  f2SD({ state: "admin-suspected-illegal-detail-filed-saved", how: "POST answers the filed record: the 'Recorded' banner and the Decision card", fixture: "POST filed 200", mocks: [f2SiGet(), post(`${f2SiPath}/filed`, ok(f2SiRec(1, { status: "filed", decidedAt: "2026-12-19T10:00:00.000Z", bodyKey: "iwf", reference: "IWF-2026-004411", filedAt: "2026-12-19T09:30:00.000Z" })))], ready: "Record that this was filed", act: f2FiledFill, after: "This record now shows as filed." }),
  f2SD({ state: "admin-suspected-illegal-detail-not-filed-error", how: "Record a decision not to file pressed with no reason: 'Enter a reason to continue.'", fixture: "empty reason", mocks: [f2SiGet()], ready: "Record a decision not to file", act: f2Btn("Record a decision not to file"), after: "Enter a reason to continue." }),
];

// ---- 11. Username reviews (/username-reviews[/:id]) ----
const f2_UR = f2Uuid("15151515", 1);
const f2Ur = (n: number, name: string, handle: string, over: Record<string, unknown> = {}) => ({
  id: f2Uuid("15151515", n), status: "pending", createdAt: "2026-12-1" + n + "T10:00:00.000Z", message: "I chose that name for my late grandfather. Please reconsider.", removedUsername: handle,
  revokedAt: "2026-12-05T09:00:00.000Z", userId: f2Uuid("cccccccc", 70 + n), userDisplayName: name, revokedBy: { displayName: "Tola Bello" }, ...over,
});
const f2_URS = [f2Ur(1, "Nonso Eze", "nonso_goat"), f2Ur(2, "Halima Yusuf", "halima_10", { message: null }), f2Ur(3, "Obi Chukwu", "obi_no9", { status: "declined", revokedBy: null })];
const f2UrList = (reply: Resp | Handler) => get(/^\/admin\/username-reviews(\?.*)?$/, reply);
const f2UrDecide = (reply: Resp | Handler) => post(`/admin/username-reviews/${f2_UR}/decide`, reply);
const f2UrFill = (verb: string, reason = "The handle was removed under the naming rules and still breaches them.") => seq(f2Open(verb), f2DlgFill("Reason (internal, required)", reason), f2DlgBtn(verb));
const f2UL = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: "/username-reviews", ...def });
const f2UD = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: `/username-reviews/${f2_UR}`, ...def });
const f2UrErr = (state: string, how: string, reply: Resp, after: string) => f2UD({ state, how, fixture: "POST decide " + reply.status, mocks: [f2UrList(ok(page(f2_URS))), f2UrDecide(reply)], ready: "Reinstate username", act: f2UrFill("Reinstate username"), after, viewportOnly: true });
const f2UsernameStates: StateDef[] = [
  f2UL({ state: "admin-username-reviews-populated", how: "pending requests (default filter): two pending, status filter shows Pending", fixture: "items Nonso Eze, Halima Yusuf, Obi Chukwu (declined)", mocks: [f2UrList(ok(page(f2_URS)))], ready: "Nonso Eze", notes: "The mock ignores the status query, so the declined row shows under the default Pending filter." }),
  f2UL({ state: "admin-username-reviews-loading", how: "GET held: 'Loading the review requests…'", fixture: "never answers", mocks: [f2UrList({ hold: true })], ready: "Loading the review requests…" }),
  f2UL({ state: "admin-username-reviews-empty", how: "no pending requests: 'No pending requests.'", fixture: "items []", mocks: [f2UrList(ok(page([])))], ready: "No pending requests." }),
  f2UL({ state: "admin-username-reviews-empty-declined", how: "Status set to Declined with no rows: 'No declined requests.'", fixture: "status=declined returns []", mocks: [f2UrList(({ url }) => ok(page(f2Q(url, "status") === "declined" ? [] : f2_URS)))], ready: "Nonso Eze", act: async (pg) => { await pg.locator("#ur-status").selectOption("declined"); await pg.getByRole("button", { name: "Apply filter" }).click(); }, after: "No declined requests." }),
  f2UL({ state: "admin-username-reviews-error", how: "GET answers 500: the alert callout and Retry", fixture: "500", mocks: [f2UrList(fail(500))], ready: "Couldn’t load the review requests" }),
  f2UL({ state: "admin-username-reviews-load-more", how: "a next cursor: Load more", fixture: "nextCursor p2", mocks: [f2UrList(ok(page(f2_URS, "p2")))], ready: "Nonso Eze", after: "Load more" }),
  f2UL({ state: "admin-username-reviews-load-more-error", how: "Load more pressed, second GET answers 500", fixture: "second page 500", mocks: [f2UrList(({ url }) => (f2Q(url, "cursor") ? fail(500) : ok(page(f2_URS, "p2"))))], ready: "Nonso Eze", act: f2Btn("Load more"), after: "Couldn’t load more requests. Try again." }),
  f2UD({ state: "admin-username-review-detail-pending", how: "a pending request: Removal and Request cards, the person's message, Reinstate username and Decline request", fixture: "status pending, message set", mocks: [f2UrList(ok(page(f2_URS)))], ready: "Reinstate username", after: "I chose that name for my late grandfather." }),
  f2UD({ state: "admin-username-review-detail-declined", how: "an already declined request: Decision card, no actions", fixture: "status declined", mocks: [f2UrList(ok(page([f2Ur(1, "Nonso Eze", "nonso_goat", { status: "declined" })])))], ready: "Decision" }),
  f2UD({ state: "admin-username-review-detail-loading", how: "list GET held: 'Loading the review request…'", fixture: "never answers", mocks: [f2UrList({ hold: true })], ready: "Loading the review request…" }),
  f2UD({ state: "admin-username-review-detail-not-found", how: "the request is not in the list: 'Request not found'", fixture: "items []", mocks: [f2UrList(ok(page([])))], ready: "This request is not in the list." }),
  f2UD({ state: "admin-username-review-detail-load-error", how: "list GET answers 500: 'Request not found' title with the could-not-load line", fixture: "500", mocks: [f2UrList(fail(500))], ready: "Couldn’t load this request. Please try again from the list." }),
  f2UD({ state: "admin-username-review-detail-reinstate-dialog", how: "Reinstate username pressed: 'Decide on this request' with Reinstate selected", fixture: "pending", mocks: [f2UrList(ok(page(f2_URS)))], ready: "Reinstate username", act: f2Open("Reinstate username"), after: "Decide on this request", viewportOnly: true }),
  f2UD({ state: "admin-username-review-detail-decline-dialog", how: "Decline request pressed: the same dialog with Decline selected", fixture: "pending", mocks: [f2UrList(ok(page(f2_URS)))], ready: "Reinstate username", act: f2Open("Decline request"), after: "Decide on this request", viewportOnly: true }),
  f2UD({ state: "admin-username-review-detail-reason-error", how: "confirm pressed with no reason: 'Enter at least 10 characters.'", fixture: "empty reason", mocks: [f2UrList(ok(page(f2_URS)))], ready: "Reinstate username", act: seq(f2Open("Reinstate username"), f2DlgBtn("Reinstate username")), after: "Enter at least 10 characters.", viewportOnly: true }),
  f2UD({ state: "admin-username-review-detail-busy", how: "reason typed, confirm pressed, POST held: 'Saving…'", fixture: "POST decide never answers", mocks: [f2UrList(ok(page(f2_URS))), f2UrDecide({ hold: true })], ready: "Reinstate username", act: f2UrFill("Reinstate username"), after: "Saving…", viewportOnly: true }),
  f2UrErr("admin-username-review-detail-error-own-revocation", "POST answers 403 username_review_own_revocation: 'You can’t decide this request'", f2Coded(403, "own", "username_review_own_revocation"), "You can’t decide this request"),
  f2UrErr("admin-username-review-detail-error-not-pending", "POST answers 409 username_review_not_pending: 'This request was already decided'", f2Coded(409, "x", "username_review_not_pending"), "This request was already decided"),
  f2UrErr("admin-username-review-detail-error-has-username", "POST answers 409 username_review_user_has_username: 'This request can’t be decided any more'", f2Coded(409, "x", "username_review_user_has_username"), "This request can’t be decided any more"),
  f2UrErr("admin-username-review-detail-error-handle-unavailable", "POST answers 409 username_review_handle_unavailable: 'This username can’t be restored'", f2Coded(409, "x", "username_review_handle_unavailable"), "This username can’t be restored"),
  f2UrErr("admin-username-review-detail-error-user-unavailable", "POST answers 409 username_review_user_unavailable: 'This account has been deleted'", f2Coded(409, "x", "username_review_user_unavailable"), "This account has been deleted"),
  f2UrErr("admin-username-review-detail-error-generic", "POST answers 500: 'Couldn’t save the decision'", fail(500), "Couldn’t save the decision"),
  f2UD({ state: "admin-username-review-detail-decided-reinstated", how: "Reinstate confirmed: 'Decision recorded' banner, the pill Reinstated and a Decision card", fixture: "POST decide 200 reinstated", mocks: [f2UrList(ok(page(f2_URS))), f2UrDecide(ok({ id: f2_UR, status: "reinstated", decidedAt: "2026-12-19T10:00:00.000Z" }))], ready: "Reinstate username", act: f2UrFill("Reinstate username"), after: "Decision recorded" }),
  f2UD({ state: "admin-username-review-detail-decided-declined", how: "Decline confirmed: the banner says the username stays removed", fixture: "POST decide 200 declined", mocks: [f2UrList(ok(page(f2_URS))), f2UrDecide(ok({ id: f2_UR, status: "declined", decidedAt: "2026-12-19T10:00:00.000Z" }))], ready: "Reinstate username", act: f2UrFill("Decline request"), after: "This decision is final." }),
];

// ---- 12. Talents week (/talents/:weekStart) ----
const f2_WK = "2026-12-14";
const f2_WKP = `/admin/talents/weeks/${f2_WK}`;
const f2Slot = (n: number, user: string, headline: string, over: Record<string, unknown> = {}) => ({
  id: f2Uuid("16161616", n), postId: f2Uuid("17171717", n), position: n, headline, slotType: "organic", sponsorName: null, username: user, mediaUrl: null, qualifies: true, guardianApproved: false, contestName: null, ...over,
});
const f2Week = (over: Record<string, unknown> = {}) => ({
  weekStart: f2_WK, weekEnd: "2026-12-21", weekNumber: 51, source: "community", status: "draft", published: false, slots: 5,
  items: [f2Slot(1, "ade_b", "Top corner from the halfway line"), f2Slot(2, "kemi_gk", "A save you have to see", { guardianApproved: true })], ...over,
});
const f2Short = (n: number, user: string, over: Record<string, unknown> = {}) => ({ postId: f2Uuid("17171717", 20 + n), username: user, mediaUrl: `http://localhost:3000/media/uploads/clip-${n}.mp4`, score: 82 - n, why: ["Likes rising", "Under 60 seconds"], suggested: null, velocitySpike: false, guardianApproved: false, contestName: null, ...over });
const f2Shortlist = (entries: unknown[], source = "community") => get(`${f2_WKP}/shortlist`, ok({ source, entries }));
const f2_SHORT = [f2Short(1, "tolu_wing", { suggested: "score" }), f2Short(2, "femi_s", { suggested: "rising", velocitySpike: true }), f2Short(3, "zara_k", { guardianApproved: true })];
const f2WkGet = (over: Record<string, unknown> = {}) => get(f2_WKP, ok(f2Week(over)));
const f2TW = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: `/talents/${f2_WK}`, ...def });
const f2TalentStates: StateDef[] = [
  f2TW({ state: "admin-talent-week-draft", how: "a draft week, 2 of 5 slots filled, shortlist beside it with Suggested / Rising / spike / Guardian approved pills", fixture: "week 51 draft, two slots; three shortlist clips (mediaUrl is a video link the runner cannot play)", mocks: [f2WkGet(), f2Shortlist(f2_SHORT)], ready: "2 of 5 slots filled", after: "Only 2 of 5 slots are filled.", notes: "The slot thumbnails are empty boxes (mediaUrl null) and the shortlist videos show an empty frame: no real video is served." }),
  f2TW({ state: "admin-talent-week-draft-empty", how: "a draft week with no slots and no qualifying clips: Publish week disabled, 'No clips qualify this week yet.'", fixture: "items [], shortlist []", mocks: [f2WkGet({ items: [] }), f2Shortlist([])], ready: "0 of 5 slots filled", after: "No clips qualify this week yet." }),
  f2TW({ state: "admin-talent-week-full-draft", how: "a draft with all 5 slots, one sponsored: the sponsor field and the Sponsored pill", fixture: "five slots, slot 4 sponsored", mocks: [f2WkGet({ items: [f2Slot(1, "ade_b", "Top corner"), f2Slot(2, "kemi_gk", "A save you have to see"), f2Slot(3, "femi_s", "Nutmeg of the week"), f2Slot(4, "zara_k", "Free kick from nowhere", { slotType: "sponsored", sponsorName: "Riverside Sports" }), f2Slot(5, "tolu_wing", "Long throw, long way")] }), f2Shortlist([])], ready: "5 of 5 slots filled" }),
  f2TW({ state: "admin-talent-week-not-qualifying", how: "a slot whose clip no longer qualifies: the 'hidden from the homepage' callout with 'Remove it and add a replacement.'", fixture: "slot qualifies false, draft", mocks: [f2WkGet({ items: [f2Slot(1, "ade_b", "Top corner", { qualifies: false })] }), f2Shortlist([])], ready: "This clip no longer qualifies and is hidden from the homepage. Remove it and add a replacement." }),
  f2TW({ state: "admin-talent-week-live", how: "a published, live week: Live pill, End week, Pull clip on each slot", fixture: "status live, published true", mocks: [f2WkGet({ status: "live", published: true }), f2Shortlist(f2_SHORT)], ready: "Pull clip" }),
  f2TW({ state: "admin-talent-week-ended", how: "an ended week: read-only slots, no shortlist, no End week", fixture: "status ended, published true", mocks: [f2WkGet({ status: "ended", published: true }), f2Shortlist([])], ready: "2 of 5 slots filled" }),
  f2TW({ state: "admin-talent-week-contest-source", how: "a draft week using the Contest source: 'Stage 2 entries from past contests' and Ask entrants for permission", fixture: "source contest; a slot with contestName", mocks: [f2WkGet({ source: "contest", items: [f2Slot(1, "ade_b", "Top corner", { contestName: "November Skills Challenge" })] }), f2Shortlist([f2Short(1, "tolu_wing", { contestName: "November Skills Challenge" })], "contest")], ready: "Ask entrants for permission" }),
  f2TW({ state: "admin-talent-week-moderator-readonly", how: "a moderator: controls locked, no shortlist card, no Publish", fixture: "role moderator", mocks: [...ADMIN_AS("moderator"), f2WkGet()], ready: "2 of 5 slots filled" }),
  f2TW({ state: "admin-talent-week-loading", how: "GET week held: 'Loading…'", fixture: "never answers", mocks: [get(f2_WKP, { hold: true })], ready: "Loading…" }),
  f2TW({ state: "admin-talent-week-load-error", how: "GET answers 500: the alert callout 'Couldn't load this right now. Please try again.' and Try again", fixture: "500", mocks: [get(f2_WKP, fail(500))], ready: "Couldn't load this right now. Please try again." }),
  f2TW({ state: "admin-talent-week-publish-dialog", how: "Publish week pressed: the list of headlines and the 'I have checked every clip' box (Publish disabled until ticked)", fixture: "draft with two slots", mocks: [f2WkGet(), f2Shortlist([])], ready: "2 of 5 slots filled", act: async (pg) => { await pg.getByRole("button", { name: "Publish week", exact: true }).first().click(); await pg.getByRole("dialog").waitFor(); }, after: "I have checked every", viewportOnly: true }),
  f2TW({ state: "admin-talent-week-publish-error", how: "box ticked and Publish week pressed, POST answers 500: the dialog closes and the red callout shows", fixture: "POST publish 500", mocks: [f2WkGet(), f2Shortlist([]), post(`${f2_WKP}/publish`, fail(500, "Couldn’t publish this week. Please try again."))], ready: "2 of 5 slots filled", act: async (pg) => { await pg.getByRole("button", { name: "Publish week", exact: true }).first().click(); await pg.getByRole("dialog").getByRole("checkbox").check(); await pg.getByRole("dialog").getByRole("button", { name: "Publish week", exact: true }).click(); }, after: "Couldn’t publish this week. Please try again." }),
  f2TW({ state: "admin-talent-week-discard-dialog", how: "Discard draft pressed: 'Discard this draft?'", fixture: "draft with slots", mocks: [f2WkGet(), f2Shortlist([])], ready: "2 of 5 slots filled", act: f2Open("Discard draft"), after: "Discard this draft?", viewportOnly: true }),
  f2TW({ state: "admin-talent-week-pull-dialog", how: "Pull clip pressed on a live week: 'Pull this clip?'", fixture: "live week", mocks: [f2WkGet({ status: "live", published: true }), f2Shortlist([])], ready: "Pull clip", act: async (pg) => { await pg.getByRole("button", { name: "Pull clip" }).first().click(); await pg.getByRole("dialog").waitFor(); }, after: "Pull this clip?", viewportOnly: true }),
  f2TW({ state: "admin-talent-week-end-dialog", how: "End week pressed: 'End this week?'", fixture: "live week", mocks: [f2WkGet({ status: "live", published: true }), f2Shortlist([])], ready: "Pull clip", act: f2Open("End week"), after: "End this week?", viewportOnly: true }),
  f2TW({ state: "admin-talent-week-action-error", how: "Remove pressed on a slot, DELETE answers 500: the red callout above the columns", fixture: "DELETE item 500", mocks: [f2WkGet(), f2Shortlist([]), m("DELETE", `${f2_WKP}/items/${f2Uuid("16161616", 1)}`, fail(500, "Couldn’t remove that clip. Please try again."))], ready: "2 of 5 slots filled", act: async (pg) => { await pg.getByRole("button", { name: "Remove", exact: true }).first().click(); }, after: "Couldn’t remove that clip. Please try again." }),
];

// ---- 13. Contest history, impressions and cycle detail ----
const f2_CY = f2Uuid("99999999", 1);
const f2_CY_NOV = f2Uuid("99999999", 2);
const f2_CY_OCT = f2Uuid("99999999", 3);
const f2_CY_SEP = f2Uuid("99999999", 4);
const f2_SET = { minimumTally: 40, weeklyPoints: [500, 300, 150], monthlyPoints: [2000, 1200, 600], followersExcludedWeek4: false, exposureTolerancePercent: 10, exposureViewerDailyCap: 3 };
const f2_EDIT = { beforeLaunch: false, title: false, description: true, minimumTally: false, placementPoints: false, followersExcludedWeek4: true, exposureTolerancePercent: true, exposureViewerDailyCap: true, taskByWeek: { 1: false, 2: false, 3: true, 4: true }, watchLimitByWeek: { 1: false, 2: false, 3: true } };
const f2Cycle = (id: string, title: string, monthKey: string, over: Record<string, unknown> = {}) => ({ id, title, description: "Show us your best weak-foot finish.", monthKey, status: "active", startsAt: `${monthKey}-01T08:00:00.000Z`, endsAt: f2Add(`${monthKey}-01T00:00:00.000Z`, 31), finalOpenedAt: null, crownedAt: null, ...over });
const f2CEntry = (n: number, name: string, over: Record<string, unknown> = {}) => ({
  entryId: f2Uuid("98989898", n), kind: "weekly", submittedAt: "2026-12-02T10:00:00.000Z", entrant: { userId: f2Uuid("97979797", n), publicName: name },
  post: { id: f2Uuid("96969696", n), contentText: "Weak foot challenge", mediaUrls: [], createdAt: "2026-12-02T10:00:00.000Z", likeCount: 40, commentCount: 6 },
  qualified: true, phase1Tally: 120 - n * 10, phase1Rank: n, voteCount: 12 - n, finalTally: null, finalRank: null, position: null, ...over,
});
const f2CRound = (monthStart: string, week: number, over: Record<string, unknown> = {}) => {
  const opens = f2Add(`${monthStart}T08:00:00.000Z`, (week - 1) * 7);
  return { id: `r-${monthStart}-${week}`, weekNumber: week, status: "scheduled", opensAt: opens, closesAt: f2Add(opens, week === 4 ? 9 : 7), judgedAt: null, task: week < 4 ? `Task for week ${week}: weak-foot finish.` : "Final task: your best goal of the month.", entriesCloseAt: f2Add(opens, 4), votesLockAt: f2Add(opens, 6.5), viewWatchLimitSeconds: week < 4 ? 10 : null, forfeited: false, forfeitReason: null, entryCount: 0, entries: [], ...over };
};
const f2Detail2 = (over: Record<string, unknown> = {}) => ({
  cycle: f2Cycle(f2_CY, "December Skills Challenge", "2026-12"), settings: f2_SET, editable: f2_EDIT, phase: "weeks_1_2", calendarState: { kind: "week_voting", weekNumber: 3, locksAt: "2026-12-21T20:00:00.000Z" },
  rounds: [
    f2CRound("2026-12-01", 1, { status: "judged", entryCount: 3, entries: [f2CEntry(1, "Ada B.", { position: 1 }), f2CEntry(2, "Ben C.", { position: 2 }), f2CEntry(3, "Cid D.", { position: 3, qualified: false, phase1Rank: null })] }),
    f2CRound("2026-12-01", 2, { status: "judged", entryCount: 2, entries: [f2CEntry(4, "Ken O.", { position: 1 }), f2CEntry(5, "Bola A.", { position: 2 })] }),
    f2CRound("2026-12-01", 3, { status: "open", entryCount: 2, entries: [f2CEntry(6, "Tolu M."), f2CEntry(7, "Femi S.")] }), f2CRound("2026-12-01", 4),
  ],
  weeklyWinners: [{ weekNumber: 1, position: 1, userId: f2Uuid("97979797", 1), publicName: "Ada B.", entryId: f2Uuid("98989898", 1), postId: f2Uuid("96969696", 1) }, { weekNumber: 2, position: 1, userId: f2Uuid("97979797", 4), publicName: "Ken O.", entryId: f2Uuid("98989898", 4), postId: f2Uuid("96969696", 4) }],
  finalists: [], forfeitedWeeks: [], notRunWeeks: [], finalRanking: null, monthlyStandings: [], finalOutcome: "pending", ...over,
});
const f2CyclePath = (id = f2_CY) => `/admin/contest/cycles/${id}`;
const f2CyGet = (over: Record<string, unknown> = {}, id = f2_CY) => get(f2CyclePath(id), ok(f2Detail2(over)));
const f2CyItem = (d: Record<string, any>) => ({ cycle: d.cycle, settings: d.settings, phase: d.phase, calendarState: d.calendarState, rounds: d.rounds.map((r: Record<string, unknown>) => { const s = { ...r }; delete s.entries; return s; }), weeklyWinners: d.weeklyWinners, monthlyStandings: d.monthlyStandings, finalOutcome: d.finalOutcome });
const f2_NOV = f2Detail2({ cycle: f2Cycle(f2_CY_NOV, "November Skills Challenge", "2026-11", { status: "completed", crownedAt: "2026-12-01T00:00:00.000Z", finalOpenedAt: "2026-11-23T08:00:00.000Z" }), phase: "crowned", calendarState: { kind: "completed", endedAt: "2026-12-01T00:00:00.000Z" }, rounds: [1, 2, 3, 4].map((w) => f2CRound("2026-11-01", w, { status: "judged", entryCount: 14 + w * 3 })), finalists: [{ userId: f2Uuid("97979797", 1), publicName: "Ada B." }], monthlyStandings: [{ position: 1, userId: f2Uuid("97979797", 1), publicName: "Ada B." }, { position: 2, userId: f2Uuid("97979797", 4), publicName: "Ken O." }, { position: 3, userId: f2Uuid("97979797", 2), publicName: "Ben C." }], finalOutcome: "winners" });
const f2_OCT = f2Detail2({ cycle: f2Cycle(f2_CY_OCT, "October Skills Challenge", "2026-10", { status: "completed", crownedAt: "2026-11-01T00:00:00.000Z" }), phase: "crowned", calendarState: { kind: "completed", endedAt: "2026-11-01T00:00:00.000Z" }, rounds: [1, 2, 3, 4].map((w) => f2CRound("2026-10-01", w, { status: "judged", entryCount: w * 2 })), finalOutcome: "no_winner" });
const f2_SEP = f2Detail2({ cycle: f2Cycle(f2_CY_SEP, "September Skills Challenge", "2026-09", { status: "completed", crownedAt: "2026-10-01T00:00:00.000Z" }), phase: "crowned", calendarState: { kind: "completed", endedAt: "2026-10-01T00:00:00.000Z" }, rounds: [f2CRound("2026-09-01", 1, { notRun: true, status: "not_run" }), f2CRound("2026-09-01", 2, { forfeited: true, forfeitReason: "Fewer than three qualifying entries.", status: "judged", entryCount: 1 }), f2CRound("2026-09-01", 3, { status: "judged", entryCount: 6 }), f2CRound("2026-09-01", 4, { status: "judged" })], finalOutcome: "no_final", notRunWeeks: [1], forfeitedWeeks: [{ weekNumber: 2, reason: "Fewer than three qualifying entries." }] });
const f2HistList = (items: unknown[]) => get("/admin/contest/cycles", ok({ items, serverNowIso: "2026-12-19T10:00:00.000Z" }));
const f2CH = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: "/contest/history", ...def });
const f2CY = ({ id, ...def }: Omit<Parameters<typeof A32>[0], "route"> & { id?: string }) => A32({ route: f2CyclePath(id).replace("/admin", ""), ...def });
const f2ExpoNames = ["Ada B.", "Ben C.", "Cid D.", "Ken O.", "Bola A.", "Tolu M.", "Femi S.", "Zara K.", "Nia P."];
const f2ExpoCounts = [1262, 1198, 1305, 1241, 1176, 1339, 1290, 1122, 1087];
const f2Expo = (over: Record<string, unknown> = {}) => ({
  cycleId: f2_CY, title: "December Skills Challenge", monthKey: "2026-12", settings: { tolerancePercent: 10, viewerDailyCap: 3 }, live: true, revealed: true, source: "live", finalistCount: 9, mean: 1224.44, lowerBound: 1102, upperBound: 1346.89, min: 1087, max: 1339, outsideTolerance: 1,
  entries: f2ExpoNames.map((n, i) => ({ entryId: f2Uuid("95959595", i), finalist: { userId: f2Uuid("97979797", i), publicName: n }, inRotation: true, impressions: f2ExpoCounts[i], status: n === "Nia P." ? "below" : "within", deviationPercent: n === "Nia P." ? -11.2 : 3.1 })), ...over,
});
const f2Current = (over: Record<string, unknown> = {}) => get("/admin/contest/current", ok({ ...f2Detail2({ phase: "final_live", calendarState: { kind: "final_live", revealedAt: "2026-12-22T08:00:00.000Z", endsAt: "2027-01-01T00:00:00.000Z" } }), warnings: { nextMonthMissing: null, sweepStale: null }, ...over }));
const f2Expo2 = (reply: Resp | Handler) => get(`${f2CyclePath()}/exposure`, reply);
const f2IM = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: "/contest/impressions", ...def });
const f2ContestStates: StateDef[] = [
  f2CH({ state: "admin-contest-history-populated", how: "four contests, newest first: active, completed with a winner, no winner, no final (with a week that did not run and one forfeited)", fixture: "December active; November won by Ada B.; October no_winner; September no_final", mocks: [f2HistList([f2CyItem(f2Detail2()), f2CyItem(f2_NOV), f2CyItem(f2_OCT), f2CyItem(f2_SEP)])], ready: "November Skills Challenge" }),
  f2CH({ state: "admin-contest-history-loading", how: "GET held: 'Loading cycle history…'", fixture: "never answers", mocks: [get("/admin/contest/cycles", { hold: true })], ready: "Loading cycle history…" }),
  f2CH({ state: "admin-contest-history-empty", how: "no contest ever: 'No contests yet' with the Create a contest link", fixture: "items []", mocks: [f2HistList([])], ready: "No contests yet" }),
  f2CH({ state: "admin-contest-history-error", how: "GET answers 500: the alert callout with the server's message and Try again", fixture: "500", mocks: [get("/admin/contest/cycles", fail(500, "Couldn’t load contest data."))], ready: "Couldn’t load contest data." }),
  f2IM({ state: "admin-contest-impressions-live", how: "final week live and revealed: nine finalists, one below the band, the bar chart and the method footnote, settings card", fixture: "exposure live, mean 1224.44, Nia P. below", mocks: [f2Current(), f2Expo2(ok(f2Expo()))], ready: "Ada B." }),
  f2IM({ state: "admin-contest-impressions-before-reveal", how: "final uploads open, not revealed yet: figures show a dash and 'Finalist videos are hidden until the reveal'", fixture: "exposure revealed false, impressions 0, calendar final_upload", mocks: [f2Current({ phase: "weeks_1_3", calendarState: { kind: "final_upload", opensAt: "2026-12-22T08:00:00.000Z", revealsAt: "2026-12-26T08:00:00.000Z" } }), f2Expo2(ok(f2Expo({ live: false, revealed: false, mean: 0, lowerBound: 0, upperBound: 0, min: 0, max: 0, outsideTolerance: 0, entries: f2ExpoNames.slice(0, 5).map((n, i) => ({ entryId: f2Uuid("95959595", i), finalist: { userId: f2Uuid("97979797", i), publicName: n }, inRotation: true, impressions: 0, status: null, deviationPercent: null })), finalistCount: 5 })))], ready: "Finalist videos are hidden until the reveal" }),
  f2IM({ state: "admin-contest-impressions-final-totals", how: "contest crowned: 'Final totals' pill and the crowned footnote", fixture: "exposure source final_totals, live false", mocks: [f2Current({ phase: "crowned", calendarState: { kind: "completed", endedAt: "2026-12-01T00:00:00.000Z" } }), f2Expo2(ok(f2Expo({ live: false, source: "final_totals" })))], ready: "The contest has been crowned" }),
  f2IM({ state: "admin-contest-impressions-locked", how: "week 4 started: 'Distribution settings · locked' with the lock note and no Edit settings button", fixture: "editable.exposureTolerancePercent false", mocks: [f2Current({ editable: { ...f2_EDIT, exposureTolerancePercent: false, exposureViewerDailyCap: false } }), f2Expo2(ok(f2Expo()))], ready: "Locked since 08:00 on day 22." }),
  f2IM({ state: "admin-contest-impressions-no-finalists", how: "no weekly winner went through: 'No finalists this month'", fixture: "finalistCount 0", mocks: [f2Current(), f2Expo2(ok(f2Expo({ finalistCount: 0, entries: [], revealed: false, live: false })))], ready: "No finalists this month" }),
  f2IM({ state: "admin-contest-impressions-no-contest", how: "no current contest: 'No contest yet'", fixture: "current cycle null", mocks: [get("/admin/contest/current", ok({ cycle: null, settings: null, editable: null, phase: null, calendarState: null, rounds: [], weeklyWinners: [], finalists: [], forfeitedWeeks: [], finalRanking: null, monthlyStandings: [], finalOutcome: null }))], ready: "There is no contest to show impressions for." }),
  f2IM({ state: "admin-contest-impressions-loading", how: "GET current held: 'Loading…'", fixture: "never answers", mocks: [get("/admin/contest/current", { hold: true })], ready: "Loading…" }),
  f2IM({ state: "admin-contest-impressions-error", how: "GET exposure answers 500: the alert callout with Try again", fixture: "exposure 500", mocks: [f2Current(), f2Expo2(fail(500, "Couldn’t load contest data."))], ready: "Couldn’t load contest data." }),
  f2CY({ state: "admin-contest-cycle-detail-active", how: "an active contest mid-month: header with Edit contest and Cycle history, settings card, four week rows, winners and week-4 panels", fixture: "December, week 3 voting, weeks 1-2 judged with winners", mocks: [f2CyGet()], ready: "Weekly winners" }),
  f2CY({ state: "admin-contest-cycle-detail-entries-open", how: "the 'Show 3' control on week 1 pressed: the entry rows expand", fixture: "week 1 entries Ada B., Ben C., Cid D. (not qualified)", mocks: [f2CyGet()], ready: "Weekly winners", act: async (pg) => { await pg.getByRole("button", { name: "Show 3" }).click(); }, after: "Not qualified" }),
  f2CY({ state: "admin-contest-cycle-detail-completed", id: f2_CY_NOV, how: "a crowned contest: Completed pill, final placings 1st to 3rd", fixture: "November, finalOutcome winners, three standings", mocks: [get(f2CyclePath(f2_CY_NOV), ok(f2_NOV))], ready: "Ada B." }),
  f2CY({ state: "admin-contest-cycle-detail-no-winner", id: f2_CY_OCT, how: "a month where nobody reached the minimum tally: 'No winner this month'", fixture: "finalOutcome no_winner", mocks: [get(f2CyclePath(f2_CY_OCT), ok(f2_OCT))], ready: "No winner this month" }),
  f2CY({ state: "admin-contest-cycle-detail-no-final-forfeit-not-run", id: f2_CY_SEP, how: "a month with a week that did not run, a forfeited week and no final: 'Did not run', 'Forfeited' and 'No final this month'", fixture: "week 1 notRun, week 2 forfeited, finalOutcome no_final", mocks: [get(f2CyclePath(f2_CY_SEP), ok(f2_SEP))], ready: "No final this month" }),
  f2CY({ state: "admin-contest-cycle-detail-before-launch", how: "a contest that has not started: 'Starts soon' and every week 'Scheduled'", fixture: "calendarState upcoming, all rounds scheduled, editable beforeLaunch", mocks: [f2CyGet({ phase: "vacant", calendarState: { kind: "upcoming", opensAt: "2027-01-01T08:00:00.000Z" }, cycle: f2Cycle(f2_CY, "January Skills Challenge", "2027-01"), rounds: [1, 2, 3, 4].map((w) => f2CRound("2027-01-01", w)), weeklyWinners: [], editable: { ...f2_EDIT, beforeLaunch: true } })], ready: "Starts soon" }),
  f2CY({ state: "admin-contest-cycle-detail-loading", how: "GET held: 'Loading the contest…'", fixture: "never answers", mocks: [get(f2CyclePath(), { hold: true })], ready: "Loading the contest…" }),
  f2CY({ state: "admin-contest-cycle-detail-not-found", how: "GET answers 404: 'Contest not found' card", fixture: "404", mocks: [get(f2CyclePath(), fail(404, "Not found"))], ready: "No contest matches that id." }),
  f2CY({ state: "admin-contest-cycle-detail-error", how: "GET answers 500: the red line (no retry control on this screen)", fixture: "500", mocks: [get(f2CyclePath(), fail(500, "Couldn’t load contest data."))], ready: "Couldn’t load contest data.", notes: "There is no Try again on this screen (the history and impressions screens have one)." }),
];

// ---- 14. Categories list (/categories) ----
const f2Cat = (n: number, name: string, status: string, count: number) => ({ id: f2Uuid("18181818", n), name, slug: name.toLowerCase().replace(/ /g, "-"), status, createdAt: "2026-02-01T09:00:00.000Z", articleCount: count });
const f2_CATS = [f2Cat(1, "Match reports", "active", 12), f2Cat(2, "Coaching tips", "active", 7), f2Cat(3, "Club news", "inactive", 0), f2Cat(4, "Transfers", "active", 3)];
const f2CatList = (reply: Resp | Handler) => get("/admin/categories", reply);
const f2CT = (def: Omit<Parameters<typeof A32>[0], "route">) => A32({ route: "/categories", ...def });
const f2CategoryStates: StateDef[] = [
  f2CT({ state: "admin-categories-populated", how: "four categories, mixed active and inactive, post counts and a Deactivate / Activate button on each", fixture: "Match reports, Coaching tips, Club news (inactive), Transfers", mocks: [f2CatList(ok(page(f2_CATS)))], ready: "Match reports" }),
  f2CT({ state: "admin-categories-loading", how: "GET held: 'Loading categories…'", fixture: "never answers", mocks: [f2CatList({ hold: true })], ready: "Loading categories…" }),
  f2CT({ state: "admin-categories-empty", how: "no categories: 'No categories yet'", fixture: "items []", mocks: [f2CatList(ok(page([])))], ready: "No categories yet" }),
  f2CT({ state: "admin-categories-error", how: "GET answers 500: the red line with Retry", fixture: "500", mocks: [f2CatList(fail(500, "Couldn’t load the categories."))], ready: "Couldn’t load the categories." }),
  f2CT({ state: "admin-categories-inactive-tab", how: "the Inactive tab pressed: only inactive categories, with an Activate button", fixture: "status=inactive returns Club news", mocks: [f2CatList(({ url }) => ok(page(f2Q(url, "status") === "inactive" ? [f2_CATS[2]] : f2_CATS)))], ready: "Match reports", act: f2Btn("Inactive"), after: "Activate" }),
  f2CT({ state: "admin-categories-inactive-tab-empty", how: "the Inactive tab with no inactive categories: the 'No categories yet' card (it does not say it is filtered)", fixture: "status=inactive returns []", mocks: [f2CatList(({ url }) => ok(page(f2Q(url, "status") === "inactive" ? [] : f2_CATS)))], ready: "Match reports", act: f2Btn("Inactive"), after: "No categories yet", notes: "The empty text 'Add the first one to get started.' is shown even when the filter caused the empty list." }),
  f2CT({ state: "admin-categories-load-more", how: "a next cursor: Load more", fixture: "nextCursor p2", mocks: [f2CatList(ok(page(f2_CATS, "p2")))], ready: "Match reports", after: "Load more" }),
  f2CT({ state: "admin-categories-load-more-busy", how: "Load more pressed, second GET held: 'Loading…'", fixture: "second page never answers", mocks: [f2CatList(({ url }) => (f2Q(url, "cursor") ? { hold: true } : ok(page(f2_CATS, "p2"))))], ready: "Match reports", act: f2Btn("Load more"), after: "Loading…", notes: "A failed Load more has no error line (the rejection is not caught)." }),
  f2CT({ state: "admin-categories-toggle-busy", how: "Deactivate pressed on the first row, PATCH held: 'Updating…'", fixture: "PATCH category never answers", mocks: [f2CatList(ok(page(f2_CATS))), patch(`/admin/categories/${f2_CATS[0].id}`, { hold: true })], ready: "Match reports", act: async (pg) => { await pg.getByRole("button", { name: "Deactivate", exact: true }).first().click(); }, after: "Updating…" }),
  f2CT({ state: "admin-categories-toggle-error", how: "Deactivate pressed, PATCH answers 500: the server's message under the button", fixture: "PATCH category 500", mocks: [f2CatList(ok(page(f2_CATS))), patch(`/admin/categories/${f2_CATS[0].id}`, fail(500, "Couldn't update this category."))], ready: "Match reports", act: async (pg) => { await pg.getByRole("button", { name: "Deactivate", exact: true }).first().click(); }, after: "Couldn't update this category." }),
];

const a32Frag2: StateDef[] = [
  ...f2UserDetailStates, ...f2DobStates, ...f2DobReqStates, ...f2IncorrectStates, ...f2ReportStates, ...f2AppealStates, ...f2EnquiryStates, ...f2HeldStates,
  ...f2MediaQueueStates, ...f2MediaItemStates, ...f2SiStates, ...f2UsernameStates, ...f2TalentStates, ...f2ContestStates, ...f2CategoryStates,
];

suite("a32-admin-frag2", () => {
  it("captures the admin detail and review pages states", () => runAll(a32Frag2), 7200000);
});

// ---- A32-A fragment 3: forms and tools ----
// =====================================================================================================================
// A32-A fragment 3 (agent N=3): create article, add category, roles (add / edit / delete), points and caps, contest form,
// create competition, create tournament, invite members, invitations, media upload and preview, admin profile (view, edit,
// change password, two-factor card), login (incl. two-factor) and reset password.
// Pasted at the end of pagesSweepStates.test.ts. Every top-level name starts with f3.
// =====================================================================================================================

// ---- shared helpers (f3) ----
const f3Btn = (name: string | RegExp, exact = false) => async (pg: Page) => { await pg.getByRole("button", { name, exact }).click(); };
const f3Fill = (label: string | RegExp, value: string, exact = false) => async (pg: Page) => { await pg.getByLabel(label, { exact }).fill(value); };
const f3Out = post("/admin/auth/refresh", fail(401, "No session")); // signed OUT (login, reset password)
const f3Origin = "http://localhost:3000";
const f3Media = (n: number, over: Record<string, unknown> = {}) => ({
  id: `aaaaaaaa-0000-4000-8000-0000000005${String(n).padStart(2, "0")}`,
  uploaderId: ADM_ME,
  url: `${f3Origin}/media/uploads/9f2c1e4${n}-lagos-lions-training-${n}.png`,
  type: "image",
  size: 184_320 + n * 41_000,
  createdAt: "2026-12-01T09:30:00.000Z",
  ...over,
});
const f3Photos = (n: number) => Array.from({ length: n }, (_, i) => f3Media(i + 1));

// =====================================================================================================================
// ---- Create article (/articles/new) ----
// (The Images editor states, admin-article-images-*, already exist and are skipped. The empty form with no rows is
// admin-article-images-no-rows.)
// =====================================================================================================================
const f3Cat = (id: string, name: string, status = "active") => ({ id, name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), status, createdAt: "2026-11-01T09:00:00.000Z", articleCount: 3 });
const f3Cats = [f3Cat("c1", "News"), f3Cat("c2", "Match reports"), f3Cat("c3", "Community")];
const f3CatList = (items: unknown[]) => get("/admin/categories", ok({ items, nextCursor: null }));
const f3ArtBody = "The draw for the Riverside Community Cup took place on Saturday morning. Sixteen teams were split into four groups.\n\nGroup matches start on the first weekend of February.";
const f3ArtFill = async (pg: Page) => {
  await pg.getByLabel("Title", { exact: true }).fill("Riverside Cup draw announced");
  await pg.getByLabel("Article body", { exact: true }).fill(f3ArtBody);
  await pg.getByLabel("Excerpt (optional)").fill("Sixteen teams, four groups, kick-off in February.");
  await pg.locator(".ac-create select").selectOption("c1");
};
const f3Article = (over: Record<string, unknown> = {}) => ({
  id: "aaaaaaaa-0000-4000-8000-000000000201", title: "Riverside Cup draw announced", status: "draft", categoryId: "c1", category: { id: "c1", name: "News" },
  authorAdminId: ADM_ME, publishedAt: null, createdAt: "2026-12-19T09:00:00.000Z", coverImageId: null, coverImage: null, body: f3ArtBody, excerpt: null, ...over,
});
const f3Cover = async (pg: Page) => { await pg.getByRole("button", { name: "Choose cover image" }).click(); };
const f3ArtMocks = [f3CatList(f3Cats)];

const f3ArticleStates: StateDef[] = [
  A32({ state: "admin-article-create-filled", route: "/articles/new", how: "title, body, excerpt and category filled: Save as Draft and Publish are enabled", fixture: "3 active categories", ready: "Create New Post", mocks: f3ArtMocks, act: f3ArtFill, after: "Save as Draft", notes: "Both buttons stay disabled until title, body and category are set, so the 'Title, article body, and category are all required.' message cannot be reached by a click (see report)." }),
  A32({ state: "admin-article-create-categories-loading", route: "/articles/new", how: "GET categories held: the select reads 'Loading categories…' and is disabled", fixture: "never answers", ready: "Create New Post", mocks: [get("/admin/categories", { hold: true })] }),
  A32({ state: "admin-article-create-categories-error", route: "/articles/new", how: "GET categories answers 500: 'Couldn't load categories: …' under the select (no retry control)", fixture: "500", ready: "Create New Post", mocks: [get("/admin/categories", fail(500, "Server error"))], after: "load categories" }),
  A32({ state: "admin-article-create-categories-none", route: "/articles/new", how: "no active categories: hint 'No active categories exist yet' with a link to Add category", fixture: "items []", ready: "Create New Post", mocks: [f3CatList([])], after: "No active categories exist yet." }),
  A32({ state: "admin-article-create-saving-draft", route: "/articles/new", how: "filled, Save as Draft pressed, POST held: the button reads 'Saving…', everything is disabled", fixture: "POST /admin/articles never answers", ready: "Create New Post", mocks: [...f3ArtMocks, post("/admin/articles", { hold: true })], act: async (pg) => { await f3ArtFill(pg); await f3Btn("Save as Draft")(pg); }, after: "Saving…" }),
  A32({ state: "admin-article-create-saving-publish", route: "/articles/new", how: "filled, Publish pressed, POST held: the button reads 'Publishing…'", fixture: "POST /admin/articles never answers", ready: "Create New Post", mocks: [...f3ArtMocks, post("/admin/articles", { hold: true })], act: async (pg) => { await f3ArtFill(pg); await f3Btn("Publish", true)(pg); }, after: "Publishing…" }),
  A32({ state: "admin-article-create-save-error", route: "/articles/new", how: "Publish pressed, POST answers 400 with the API's message: the red line at the top, form kept", fixture: "POST 400 'An article with this title already exists.'", ready: "Create New Post", mocks: [...f3ArtMocks, post("/admin/articles", fail(400, "An article with this title already exists."))], act: async (pg) => { await f3ArtFill(pg); await f3Btn("Publish", true)(pg); }, after: "An article with this title already exists." }),
  A32({ state: "admin-article-create-save-error-server", route: "/articles/new", how: "Save as Draft pressed, POST answers 500", fixture: "POST 500", ready: "Create New Post", mocks: [...f3ArtMocks, post("/admin/articles", fail(500, "Server error"))], act: async (pg) => { await f3ArtFill(pg); await f3Btn("Save as Draft")(pg); }, after: "Server error" }),
  A32({ state: "admin-article-create-cover-picker-loading", route: "/articles/new", how: "Choose cover image pressed, GET /admin/media held: 'Loading images…'", fixture: "media list never answers", ready: "Create New Post", mocks: [...f3ArtMocks, get("/admin/media", { hold: true })], act: f3Cover, after: "Loading images…" }),
  A32({ state: "admin-article-create-cover-picker-images", route: "/articles/new", how: "Choose cover image pressed: a grid of 6 library images with sizes", fixture: "6 image assets", ready: "Create New Post", mocks: [...f3ArtMocks, get("/admin/media", ok({ items: f3Photos(6), nextCursor: null }))], act: f3Cover, after: "KB" }),
  A32({ state: "admin-article-create-cover-picker-load-more", route: "/articles/new", how: "picker open with a next page: the 'Load more' button under the grid", fixture: "6 image assets, nextCursor set", ready: "Create New Post", mocks: [...f3ArtMocks, get("/admin/media", ok({ items: f3Photos(6), nextCursor: "next-1" }))], act: f3Cover, after: "Load more" }),
  A32({ state: "admin-article-create-cover-picker-empty", route: "/articles/new", how: "picker open, library has no images", fixture: "items []", ready: "Create New Post", mocks: [...f3ArtMocks, get("/admin/media", ok({ items: [], nextCursor: null }))], act: f3Cover, after: "No images in the Media library yet." }),
  A32({ state: "admin-article-create-cover-picker-error", route: "/articles/new", how: "picker open, GET /admin/media answers 500 (no retry control, the button reads 'Close')", fixture: "500", ready: "Create New Post", mocks: [...f3ArtMocks, get("/admin/media", fail(500, "Couldn't load the media library."))], act: f3Cover, after: "Couldn't load the media library." }),
  A32({ state: "admin-article-create-cover-chosen", route: "/articles/new", how: "first library image picked: thumbnail, file name, Change and Remove", fixture: "6 image assets", ready: "Create New Post", mocks: [...f3ArtMocks, get("/admin/media", ok({ items: f3Photos(6), nextCursor: null }))], act: async (pg) => { await f3Cover(pg); await pg.locator(".ac-cover-picker__item").first().click(); }, after: "Remove" }),
  A32({ state: "admin-article-create-done", route: "/articles/new", how: "Save as Draft pressed, POST answers the article: the page goes to the Articles list, which shows the new draft", fixture: "POST 200; list has the new draft", ready: "Create New Post", mocks: [...f3ArtMocks, post("/admin/articles", ok(f3Article())), get("/admin/articles", ok({ items: [f3Article()], nextCursor: null }))], act: async (pg) => { await f3ArtFill(pg); await f3Btn("Save as Draft")(pg); }, after: "Create Article", notes: "Lands on /articles: no 'created' banner is drawn (the router state createdArticleId is passed but nothing reads it)." }),
];

// =====================================================================================================================
// ---- Add category (/categories/new) ----
// =====================================================================================================================
const f3CatName = f3Fill("Category name", "Under-12s");
const f3CategoryStates: StateDef[] = [
  A32({ state: "admin-category-add-empty", route: "/categories/new", how: "empty form: Submit disabled", fixture: "default", ready: "Add a new category" }),
  A32({ state: "admin-category-add-filled", route: "/categories/new", how: "name typed: Submit enabled", fixture: "name 'Under-12s'", ready: "Add a new category", act: f3CatName, after: "Submit", notes: "'Category name is required.' cannot be reached: Submit stays disabled while the name is empty." }),
  A32({ state: "admin-category-add-saving", route: "/categories/new", how: "Submit pressed, POST held: 'Submitting…'", fixture: "POST /admin/categories never answers", ready: "Add a new category", mocks: [post("/admin/categories", { hold: true })], act: async (pg) => { await f3CatName(pg); await f3Btn("Submit")(pg); }, after: "Submitting…" }),
  A32({ state: "admin-category-add-duplicate", route: "/categories/new", how: "Submit pressed, POST answers 409: 'A category with this name already exists.'", fixture: "POST 409", ready: "Add a new category", mocks: [post("/admin/categories", fail(409, "Conflict"))], act: async (pg) => { await f3CatName(pg); await f3Btn("Submit")(pg); }, after: "A category with this name already exists." }),
  A32({ state: "admin-category-add-error", route: "/categories/new", how: "Submit pressed, POST answers 500", fixture: "POST 500", ready: "Add a new category", mocks: [post("/admin/categories", fail(500, "Server error"))], act: async (pg) => { await f3CatName(pg); await f3Btn("Submit")(pg); }, after: "Server error" }),
  A32({ state: "admin-category-add-done", route: "/categories/new", how: "Submit pressed, POST answers the category: the page goes to the Categories list, which shows it", fixture: "POST 200; list has Under-12s", ready: "Add a new category", mocks: [post("/admin/categories", ok(f3Cat("c9", "Under-12s"))), f3CatList([...f3Cats, f3Cat("c9", "Under-12s")])], act: async (pg) => { await f3CatName(pg); await f3Btn("Submit")(pg); }, after: "Under-12s" }),
];

// =====================================================================================================================
// ---- Roles: add role (/settings/roles/new), edit role (/settings/roles/edit/:id), delete role (/settings/roles/delete/:id) ----
// =====================================================================================================================
const f3Staff = (id: string, fullName: string, role: string, over: Record<string, unknown> = {}) => ({
  id, email: `${fullName.split(" ")[0].toLowerCase()}@example.test`, fullName, role, accountStatus: "active", createdAt: "2026-06-01T09:00:00.000Z",
  childSafetyVetted: false, vettedAt: null, vettedByAdminId: null, twoFactorEnabled: true,
  actionsAllowed: { changeRole: true, assignableRoles: ["editor", "moderator"], deactivate: true, resetTwoFactor: true, sendPasswordReset: true },
  removeBlockedReason: null, ...over,
});
const f3Me = f3Staff(ADM_ME, "Dayo Founder", "superadmin", { removeBlockedReason: "self", actionsAllowed: { changeRole: true, assignableRoles: ["editor", "moderator", "superadmin"], deactivate: true, resetTwoFactor: true, sendPasswordReset: true } });
const f3Tola = f3Staff(ADM_TOLA, "Tola Bello", "editor");
const f3Last = f3Staff(ADM_LAST, "Ngozi Eze", "superadmin", { removeBlockedReason: "last_superadmin", actionsAllowed: { changeRole: true, assignableRoles: ["editor", "moderator", "superadmin"], deactivate: true, resetTwoFactor: true, sendPasswordReset: true } });
const f3StaffList = (...rows: unknown[]) => get("/admin/staff", ok({ items: rows, nextCursor: null }));
const f3Edit = `/settings/roles/edit/${ADM_TOLA}`;
const f3Del = `/settings/roles/delete/${ADM_TOLA}`;
const f3EditReady = "Account status";
const f3RolePatch = (r: Resp | Handler) => patch(/^\/admin\/staff\/[^/]+\/role$/, r);
const f3StatusPatch = (r: Resp | Handler) => patch(/^\/admin\/staff\/[^/]+\/status$/, r);
const f3VetPatch = (r: Resp | Handler) => patch(/^\/admin\/users\/[^/]+\/child-safety-vetting$/, r);
const f3ResetPost = (r: Resp | Handler) => post(/^\/admin\/staff\/[^/]+\/two-factor\/reset$/, r);
const f3PickModerator = async (pg: Page) => { await pg.locator(".rl-field select").selectOption("moderator"); };
const f3OpenReset = async (pg: Page) => { await pg.getByRole("button", { name: "Reset two-factor", exact: true }).click(); await pg.getByRole("dialog").waitFor(); };
const f3ConfirmReset = async (pg: Page) => { await pg.getByRole("dialog").getByRole("button", { name: "Reset two-factor", exact: true }).click(); };
const f3VettedTola = f3Staff(ADM_TOLA, "Tola Bello", "editor", { childSafetyVetted: true, vettedAt: "2026-11-20T10:30:00.000Z", vettedByAdminId: ADM_ME });

// -- Add role --
const f3AddFill = async (pg: Page) => {
  await pg.getByLabel("Email", { exact: true }).fill("amara.obi@example.test");
  await pg.getByLabel("Name", { exact: true }).fill("Amara Obi");
  await pg.getByLabel("Role", { exact: true }).selectOption("editor");
};
const f3AddSubmit = f3Btn("Submit", true);
const f3AddCreated = (over: Record<string, unknown> = {}) => ({ ...f3Staff("aaaaaaaa-0000-4000-8000-000000000401", "Amara Obi", "editor"), email: "amara.obi@example.test", ...over });

const f3AddRoleStates: StateDef[] = [
  A32({ state: "admin-add-role-empty", route: "/settings/roles/new", how: "empty 'Add a New Role' form", fixture: "super admin viewer", ready: "Add a New Role" }),
  A32({ state: "admin-add-role-errors", route: "/settings/roles/new", how: "Submit pressed on the empty form: email, name and role errors", fixture: "none", ready: "Add a New Role", act: f3AddSubmit, after: "Enter an email address." }),
  A32({ state: "admin-add-role-filled", route: "/settings/roles/new", how: "email, name and Editor chosen: the role sentence shows under the select", fixture: "none", ready: "Add a New Role", act: f3AddFill, after: "As an editor you can write" }),
  A32({ state: "admin-add-role-password-errors", route: "/settings/roles/new", how: "valid details, a 5-character password and no confirmation, Submit pressed", fixture: "none", ready: "Add a New Role", act: async (pg) => { await f3AddFill(pg); await pg.getByLabel("Create Password", { exact: true }).fill("short"); await f3AddSubmit(pg); }, after: "Use at least 12 characters." }),
  A32({ state: "admin-add-role-password-mismatch", route: "/settings/roles/new", how: "valid details, a 14-character password and a different confirmation, Submit pressed", fixture: "none", ready: "Add a New Role", act: async (pg) => { await f3AddFill(pg); await pg.getByLabel("Create Password", { exact: true }).fill("correct-horse-14"); await pg.getByLabel("Confirm Password", { exact: true }).fill("correct-horse-41"); await f3AddSubmit(pg); }, after: "The passwords don't match." }),
  A32({ state: "admin-add-role-saving", route: "/settings/roles/new", how: "filled, Submit pressed, POST held: 'Saving…'", fixture: "POST /admin/staff never answers", ready: "Add a New Role", mocks: [post("/admin/staff", { hold: true })], act: async (pg) => { await f3AddFill(pg); await f3AddSubmit(pg); }, after: "Saving…" }),
  A32({ state: "admin-add-role-created-generated-password", route: "/settings/roles/new", how: "filled with no password, POST answers with a generated temporary password (shown once, Copy password)", fixture: "POST 200 with temporaryPassword", ready: "Add a New Role", mocks: [post("/admin/staff", ok(f3AddCreated({ temporaryPassword: "Q7mZ-4tRk-9wLe-2xVa" })))], act: async (pg) => { await f3AddFill(pg); await f3AddSubmit(pg); }, after: "Account created" }),
  A32({ state: "admin-add-role-created-own-password", route: "/settings/roles/new", how: "filled with a password and its confirmation, POST answers without temporaryPassword", fixture: "POST 200", ready: "Add a New Role", mocks: [post("/admin/staff", ok(f3AddCreated()))], act: async (pg) => { await f3AddFill(pg); await pg.getByLabel("Create Password", { exact: true }).fill("correct-horse-14"); await pg.getByLabel("Confirm Password", { exact: true }).fill("correct-horse-14"); await f3AddSubmit(pg); }, after: "Account created" }),
  A32({ state: "admin-add-role-email-taken", route: "/settings/roles/new", how: "Submit pressed, POST answers 409: the email field error", fixture: "POST 409", ready: "Add a New Role", mocks: [post("/admin/staff", fail(409, "Conflict"))], act: async (pg) => { await f3AddFill(pg); await f3AddSubmit(pg); }, after: "An admin account with this email already exists." }),
  A32({ state: "admin-add-role-rejected-400", route: "/settings/roles/new", how: "Submit pressed, POST answers 400: 'Some of these details weren't accepted…'", fixture: "POST 400", ready: "Add a New Role", mocks: [post("/admin/staff", fail(400, "Bad request"))], act: async (pg) => { await f3AddFill(pg); await f3AddSubmit(pg); }, after: "Some of these details weren't accepted." }),
  A32({ state: "admin-add-role-forbidden", route: "/settings/roles/new", how: "Submit pressed, POST answers 403 without a code: 'You aren't allowed to add accounts…'", fixture: "POST 403", ready: "Add a New Role", mocks: [post("/admin/staff", fail(403, "Forbidden"))], act: async (pg) => { await f3AddFill(pg); await f3AddSubmit(pg); }, after: "You aren't allowed to add accounts." }),
  A32({ state: "admin-add-role-error", route: "/settings/roles/new", how: "Submit pressed, POST answers 500: 'Couldn't create the account…'", fixture: "POST 500", ready: "Add a New Role", mocks: [post("/admin/staff", fail(500, "Server error"))], act: async (pg) => { await f3AddFill(pg); await f3AddSubmit(pg); }, after: "Couldn't create the account." }),
  A32({ state: "admin-add-role-not-allowed", route: "/settings/roles/new", how: "signed in as an editor: a card 'You aren't allowed to add accounts', no form", fixture: "role editor", ready: "You aren't allowed to add accounts.", mocks: [...ADMIN_AS("editor")] }),
  A32({ state: "admin-add-role-admin-viewer", route: "/settings/roles/new", how: "signed in as an admin: the role list offers only editor, moderator and tournament coordinator; Tournament coordinator chosen", fixture: "role admin", ready: "Add a New Role", mocks: [...ADMIN_AS("admin")], act: async (pg) => { await pg.getByLabel("Role", { exact: true }).selectOption("tournament_coordinator"); }, after: "As a tournament coordinator you can" }),
];

// -- Edit role --
const f3EditStates: StateDef[] = [
  A32({ state: "admin-edit-role-loaded", route: f3Edit, how: "direct visit (no router state): the staff list is read and Tola Bello's row found; every card drawn", fixture: "editor row, active, two-factor on, not vetted", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Tola, f3Last)] }),
  A32({ state: "admin-edit-role-vetted", route: f3Edit, how: "row with a child-safety vetting record: 'Vetted', 'Recorded … by Dayo Founder' and 'Clear vetting record'", fixture: "childSafetyVetted true, vettedByAdminId = the super admin", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3VettedTola, f3Last)], after: /by Dayo Founder/ }),
  A32({ state: "admin-edit-role-deactivated", route: f3Edit, how: "deactivated account: 'deactivated' pill and 'Reactivate account'", fixture: "accountStatus deactivated", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Staff(ADM_TOLA, "Tola Bello", "editor", { accountStatus: "deactivated" }), f3Last)], after: "Reactivate account" }),
  A32({ state: "admin-edit-role-two-factor-off", route: f3Edit, how: "admin with no two-factor: pill 'Off', reset disabled with the reason", fixture: "twoFactorEnabled false", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Staff(ADM_TOLA, "Tola Bello", "editor", { twoFactorEnabled: false }), f3Last)], after: "Reset is not available" }),
  A32({ state: "admin-edit-role-loading", route: f3Edit, how: "GET /admin/staff held: 'Loading this admin account…'", fixture: "never answers", ready: "Loading this admin account…", mocks: [get("/admin/staff", { hold: true })] }),
  A32({ state: "admin-edit-role-load-error", route: f3Edit, how: "GET /admin/staff answers 500: card 'Admin account not found' with the load-failed sentence and 'Back to Roles'", fixture: "500", ready: "Admin account not found", mocks: [get("/admin/staff", fail(500, "Server error"))], after: "Couldn't load this admin account." }),
  A32({ state: "admin-edit-role-not-found", route: f3Edit, how: "the list does not hold this id: card 'Admin account not found' with the 'first 250 staff records' sentence", fixture: "list without Tola Bello", ready: "Admin account not found", mocks: [f3StaffList(f3Me, f3Last)], after: "first 250 staff records", notes: "Same heading for 'not found' and 'load failed'; there is no Try again, only Back to Roles." }),
  A32({ state: "admin-edit-role-saving", route: f3Edit, how: "Moderator chosen, Submit pressed, PATCH role held: 'Saving…'", fixture: "PATCH role never answers", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Tola, f3Last), f3RolePatch({ hold: true })], act: async (pg) => { await f3PickModerator(pg); await f3Btn("Submit", true)(pg); }, after: "Saving…" }),
  A32({ state: "admin-edit-role-saved", route: f3Edit, how: "Moderator chosen, Submit pressed, PATCH answers the row: 'Role updated. It applies at … next sign-in.'", fixture: "PATCH 200 role moderator", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Tola, f3Last), f3RolePatch(ok({ ...f3Tola, role: "moderator" }))], act: async (pg) => { await f3PickModerator(pg); await f3Btn("Submit", true)(pg); }, after: "Role updated." }),
  A32({ state: "admin-edit-role-save-error", route: f3Edit, how: "Submit pressed, PATCH answers 409 with the API's sentence (last active super admin)", fixture: "PATCH role 409", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Tola, f3Last), f3RolePatch(fail(409, "This is the last active super admin, so the role can't be changed."))], act: async (pg) => { await f3PickModerator(pg); await f3Btn("Submit", true)(pg); }, after: "last active super admin" }),
  A32({ state: "admin-edit-role-status-busy", route: f3Edit, how: "Deactivate account pressed, PATCH status held: 'Updating…'", fixture: "PATCH status never answers", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Tola, f3Last), f3StatusPatch({ hold: true })], act: f3Btn("Deactivate account", true), after: "Updating…", notes: "No confirmation step: Deactivate account acts at once on this page (the list page has a dialog)." }),
  A32({ state: "admin-edit-role-status-error", route: f3Edit, how: "Deactivate account pressed, PATCH status answers 409", fixture: "PATCH status 409", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Tola, f3Last), f3StatusPatch(fail(409, "This is the last active super admin."))], act: f3Btn("Deactivate account", true), after: "This is the last active super admin." }),
  A32({ state: "admin-edit-role-vetting-busy", route: f3Edit, how: "Mark as vetted pressed, PATCH vetting held: 'Updating…'", fixture: "PATCH child-safety-vetting never answers", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Tola, f3Last), f3VetPatch({ hold: true })], act: f3Btn("Mark as vetted", true), after: "Updating…" }),
  A32({ state: "admin-edit-role-vetting-error", route: f3Edit, how: "Mark as vetted pressed, PATCH vetting answers 500", fixture: "PATCH vetting 500", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Tola, f3Last), f3VetPatch(fail(500, "Server error"))], act: f3Btn("Mark as vetted", true), after: "Server error" }),
  A32({ state: "admin-edit-role-own-account", route: `/settings/roles/edit/${ADM_ME}`, how: "the signed-in super admin's own row: Remove account replaced by 'You can't remove your own account', reset two-factor shows the own-account banner and is disabled", fixture: "row = signed-in admin", ready: "You cannot reset your own two-factor", mocks: [f3StaffList(f3Me, f3Tola, f3Last)], after: "You can't remove your own account." }),
  A32({ state: "admin-edit-role-last-super-admin", route: `/settings/roles/edit/${ADM_LAST}`, how: "the last active super admin: Remove account replaced by 'This is the last active super admin account…'", fixture: "removeBlockedReason last_superadmin", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Tola, f3Last)], after: "last active super admin account" }),
  A32({ state: "admin-edit-role-admin-viewer-read-only", route: `/settings/roles/edit/${ADM_LAST}`, how: "signed in as an admin looking at a super admin: role select and Deactivate disabled, the 'Only a super admin…' note; no Two-factor, Remove or Child safety vetting cards", fixture: "role admin; row actionsAllowed all false", ready: f3EditReady, mocks: [...ADMIN_AS("admin"), f3StaffList(f3Me, f3Tola, f3Staff(ADM_LAST, "Ngozi Eze", "superadmin", { actionsAllowed: { changeRole: false, assignableRoles: [], deactivate: false, resetTwoFactor: false, sendPasswordReset: false } }))], after: "Only a super admin can create, change or deactivate" }),
  A32({ state: "admin-edit-role-reset-dialog", route: f3Edit, how: "Reset two-factor pressed: 'Reset two-factor for Tola Bello?' with the can't-be-undone banner", fixture: "two-factor on", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Tola, f3Last)], act: f3OpenReset, after: "This can’t be undone", viewportOnly: true }),
  A32({ state: "admin-edit-role-reset-busy", route: f3Edit, how: "reset confirmed, POST held: the confirm button reads 'Working…' and the dialog is locked", fixture: "POST two-factor/reset never answers", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Tola, f3Last), f3ResetPost({ hold: true })], act: async (pg) => { await f3OpenReset(pg); await f3ConfirmReset(pg); }, after: "Working…", viewportOnly: true }),
  A32({ state: "admin-edit-role-reset-error", route: f3Edit, how: "reset confirmed, POST answers 500: the error stays inside the dialog", fixture: "POST 500", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Tola, f3Last), f3ResetPost(fail(500, "Server error"))], act: async (pg) => { await f3OpenReset(pg); await f3ConfirmReset(pg); }, after: "Couldn’t reset two-factor. Please try again.", viewportOnly: true }),
  A32({ state: "admin-edit-role-reset-done", route: f3Edit, how: "reset confirmed, POST answers: card shows 'Two-factor reset' and the pill flips to Off", fixture: "POST 200", ready: f3EditReady, mocks: [f3StaffList(f3Me, f3Tola, f3Last), f3ResetPost(ok({ id: ADM_TOLA, twoFactorEnabled: false }))], act: async (pg) => { await f3OpenReset(pg); await f3ConfirmReset(pg); }, after: "Two-factor reset" }),
];

// -- Delete role (Remove this staff account?) --
const f3DelStates: StateDef[] = [
  A32({ state: "admin-delete-role-confirm", route: f3Del, how: "direct visit: the staff list is read; 'Remove this staff account?' with Remove account and Cancel", fixture: "editor row", ready: "will be signed out everywhere", mocks: [f3StaffList(f3Me, f3Tola, f3Last)] }),
  A32({ state: "admin-delete-role-loading", route: f3Del, how: "GET /admin/staff held: 'Loading this account…'", fixture: "never answers", ready: "Loading this account…", mocks: [get("/admin/staff", { hold: true })] }),
  A32({ state: "admin-delete-role-load-error", route: f3Del, how: "GET /admin/staff answers 500: 'Couldn't load this account.' and Back to Roles", fixture: "500", ready: "Couldn't load this account.", mocks: [get("/admin/staff", fail(500, "Server error"))] }),
  A32({ state: "admin-delete-role-not-found", route: f3Del, how: "the list does not hold this id: 'This account isn't in the Roles list. It may already have been removed.'", fixture: "list without Tola Bello", ready: "It may already have been removed.", mocks: [f3StaffList(f3Me, f3Last)] }),
  A32({ state: "admin-delete-role-busy", route: f3Del, how: "Remove account pressed, DELETE held: 'Removing…'", fixture: "DELETE never answers", ready: "will be signed out everywhere", mocks: [f3StaffList(f3Me, f3Tola, f3Last), m("DELETE", `/admin/staff/${ADM_TOLA}`, { hold: true })], act: f3Btn("Remove account", true), after: "Removing…" }),
  A32({ state: "admin-delete-role-error", route: f3Del, how: "Remove account pressed, DELETE answers 409: the message with a 'Try again' link inside the red line", fixture: "DELETE 409", ready: "will be signed out everywhere", mocks: [f3StaffList(f3Me, f3Tola, f3Last), m("DELETE", `/admin/staff/${ADM_TOLA}`, fail(409, "This account has already been removed."))], act: f3Btn("Remove account", true), after: "This account has already been removed." }),
  A32({ state: "admin-delete-role-done", route: f3Del, how: "Remove account pressed, DELETE answers: back on the Roles list with 'Account removed.'", fixture: "DELETE 200", ready: "will be signed out everywhere", mocks: [f3StaffList(f3Me, f3Tola, f3Last), m("DELETE", `/admin/staff/${ADM_TOLA}`, ok({ id: ADM_TOLA, removed: true }))], act: f3Btn("Remove account", true), after: "Account removed." }),
];

// =====================================================================================================================
// ---- Points and caps (/settings/points-caps) ----
// =====================================================================================================================
const F3_CAPS = { given: 30, received: 60, defaultGiven: 25, defaultReceived: 50, min: 1, max: 1000 };
const f3CapsGet = (r: Resp | Handler) => get("/admin/settings/points-caps", r);
const f3GivenLabel = "Points a person can give per day";
const f3CapsChange = async (pg: Page) => { await pg.getByLabel(f3GivenLabel).fill("40"); await f3Btn("Save", true)(pg); };
const f3CapsConfirm = async (pg: Page) => { await f3CapsChange(pg); await f3Btn("Confirm", true)(pg); };

const f3CapsStates: StateDef[] = [
  A32({ state: "admin-points-caps-loaded", route: "/settings/points-caps", how: "GET answers the two caps", fixture: "given 30, received 60, defaults 25 / 50, range 1 to 1000", ready: f3GivenLabel, mocks: [f3CapsGet(ok(F3_CAPS))] }),
  A32({ state: "admin-points-caps-loading", route: "/settings/points-caps", how: "GET held: 'Loading…'", fixture: "never answers", ready: "Loading…", mocks: [f3CapsGet({ hold: true })] }),
  A32({ state: "admin-points-caps-load-error", route: "/settings/points-caps", how: "GET answers 500: the red line (no retry control)", fixture: "500", ready: "Server error", mocks: [f3CapsGet(fail(500, "Server error"))] }),
  A32({ state: "admin-points-caps-forbidden-editor", route: "/settings/points-caps", how: "signed in as an editor, GET answers 403: the API's message as the red line", fixture: "role editor; 403 'Forbidden resource'", ready: "Forbidden resource", mocks: [...ADMIN_AS("editor"), f3CapsGet(fail(403, "Forbidden resource"))] }),
  A32({ state: "admin-points-caps-invalid", route: "/settings/points-caps", how: "'abc' typed in the give field, Save pressed: 'Enter whole numbers from 1 to 1000 in both fields.'", fixture: "none", ready: f3GivenLabel, mocks: [f3CapsGet(ok(F3_CAPS))], act: async (pg) => { await pg.getByLabel(f3GivenLabel).fill("abc"); await f3Btn("Save", true)(pg); }, after: "Enter whole numbers from 1 to 1000" }),
  A32({ state: "admin-points-caps-unchanged", route: "/settings/points-caps", how: "Save pressed with nothing changed: 'Nothing has changed.'", fixture: "none", ready: f3GivenLabel, mocks: [f3CapsGet(ok(F3_CAPS))], act: f3Btn("Save", true), after: "Nothing has changed." }),
  A32({ state: "admin-points-caps-confirm", route: "/settings/points-caps", how: "give cap changed to 40, Save pressed: the 'Change the daily caps?' callout with Confirm and Cancel", fixture: "none", ready: f3GivenLabel, mocks: [f3CapsGet(ok(F3_CAPS))], act: f3CapsChange, after: "Change the daily caps?" }),
  A32({ state: "admin-points-caps-saving", route: "/settings/points-caps", how: "confirmed, PUT held: the button reads 'Saving…'", fixture: "PUT never answers", ready: f3GivenLabel, mocks: [f3CapsGet(ok(F3_CAPS)), m("PUT", "/admin/settings/points-caps", { hold: true })], act: f3CapsConfirm, after: "Saving…" }),
  A32({ state: "admin-points-caps-saved", route: "/settings/points-caps", how: "confirmed, PUT answers the new caps: 'Caps saved' callout", fixture: "PUT 200 given 40", ready: f3GivenLabel, mocks: [f3CapsGet(ok(F3_CAPS)), m("PUT", "/admin/settings/points-caps", ok({ ...F3_CAPS, given: 40 }))], act: f3CapsConfirm, after: "Caps saved" }),
  A32({ state: "admin-points-caps-save-error", route: "/settings/points-caps", how: "confirmed, PUT answers 400 with a message: the red line above the Save button", fixture: "PUT 400", ready: f3GivenLabel, mocks: [f3CapsGet(ok(F3_CAPS)), m("PUT", "/admin/settings/points-caps", fail(400, "The give cap can't be higher than 1000."))], act: f3CapsConfirm, after: "The give cap can't be higher than 1000." }),
];

// =====================================================================================================================
// ---- Contest form: create (/contest/cycles/new) and edit (/contest/cycles/:id/edit) ----
// =====================================================================================================================
const F3_CYC = "aaaaaaaa-0000-4000-8000-000000000301";
const F3_CYC_PATH = `/admin/contest/cycles/${F3_CYC}`;
const F3_EDIT_OPEN = { beforeLaunch: true, title: true, description: true, minimumTally: true, placementPoints: true, followersExcludedWeek4: true, exposureTolerancePercent: true, exposureViewerDailyCap: true, taskByWeek: { 1: true, 2: true, 3: true, 4: true }, watchLimitByWeek: { 1: true, 2: true, 3: true } };
const F3_EDIT_LOCKED = { ...F3_EDIT_OPEN, beforeLaunch: false, title: false, minimumTally: false, placementPoints: false, taskByWeek: { 1: false, 2: true, 3: true, 4: true }, watchLimitByWeek: { 1: false, 2: true, 3: true } };
const f3Round = (n: number, over: Record<string, unknown> = {}) => ({
  id: `aaaaaaaa-0000-4000-8000-00000000031${n}`, weekNumber: n, status: "open", opensAt: `2027-01-${["01", "08", "15", "22"][n - 1]}T08:00:00.000Z`, closesAt: `2027-01-${["07", "14", "21", "31"][n - 1]}T20:00:00.000Z`,
  judgedAt: null, task: n < 4 ? `Week ${n}: film your best first touch and post it with the contest tag.` : "Final: show the skill you are proudest of, in one take.",
  entriesCloseAt: `2027-01-${["06", "13", "20", "30"][n - 1]}T23:59:00.000Z`, votesLockAt: `2027-01-${["07", "14", "21", "31"][n - 1]}T20:00:00.000Z`, viewWatchLimitSeconds: n < 4 ? 10 + n * 5 : null,
  forfeited: false, forfeitReason: null, entryCount: 0, entries: [], ...over,
});
const f3CycleDetail = (over: Record<string, unknown> = {}) => ({
  cycle: { id: F3_CYC, title: "January Challenge", description: "Show us your best skill of the month.", monthKey: "2027-01", status: "active", startsAt: "2027-01-01T08:00:00.000Z", endsAt: "2027-02-01T00:00:00.000Z", finalOpenedAt: null, crownedAt: null },
  settings: { minimumTally: 40, weeklyPoints: [500, 300, 150], monthlyPoints: [2000, 1200, 600], followersExcludedWeek4: false, exposureTolerancePercent: 10, exposureViewerDailyCap: 3 },
  editable: F3_EDIT_OPEN, phase: "vacant", calendarState: { kind: "upcoming", opensAt: "2027-01-01T08:00:00.000Z" },
  rounds: [f3Round(1), f3Round(2), f3Round(3), f3Round(4)], weeklyWinners: [], finalists: [], forfeitedWeeks: [], finalRanking: null, monthlyStandings: [], finalOutcome: "pending", ...over,
});
const f3CycleList = (serverNowIso: string) => get("/admin/contest/cycles", ok({ items: [], serverNowIso }));
const F3_NOW_NORMAL = "2026-12-19T10:00:00.000Z"; // after the 15 Dec cutoff: the form offers Jan 2027 on, all three weeks run
const F3_NOW_LATE_WK3 = "2026-12-10T10:00:00.000Z"; // 8 to 14 Dec: only week 3 runs (weeks 1 and 2 will not run)
const F3_NOW_LATE_WK23 = "2026-12-03T10:00:00.000Z"; // 1 to 7 Dec: weeks 2 and 3 run (week 1 will not run)
const f3ContestFill = async (pg: Page) => {
  await pg.getByLabel("Contest title (required)").fill("January Challenge");
  await pg.getByLabel("Contest description").fill("Show us your best skill of the month.");
  await pg.getByLabel("Minimum tally (required)").fill("40");
  for (const n of [1, 2, 3]) {
    await pg.getByLabel(`Weekly task (week ${n})`).fill(`Week ${n}: film your best first touch and post it with the contest tag.`);
    await pg.getByLabel(new RegExp(`View-qualifying watch limit, week ${n}`)).fill(String(10 + n * 5));
  }
  await pg.getByLabel("Final task").fill("Final: show the skill you are proudest of, in one take.");
};
const f3ContestCreate = f3Btn("Create contest", true);
const f3EditReadyText = "Minimum tally and placement points";
const f3CycleGet = (r: Resp | Handler) => get(F3_CYC_PATH, r);
const f3EditRoute = `/contest/cycles/${F3_CYC}/edit`;
const f3EditSave = async (pg: Page) => { await pg.getByLabel("Contest description").fill("Show us your best skill of the month. New: videos up to 30 seconds."); await f3Btn("Save changes", true)(pg); };
const f3LockedDetail = f3CycleDetail({
  cycle: { id: F3_CYC, title: "November Challenge", description: "Show us your best skill of the month.", monthKey: "2026-11", status: "active", startsAt: "2026-11-01T08:00:00.000Z", endsAt: "2026-12-01T00:00:00.000Z", finalOpenedAt: null, crownedAt: null },
  editable: F3_EDIT_LOCKED, phase: "weeks_1_2", calendarState: { kind: "week_entries", weekNumber: 2, entriesCloseAt: "2026-11-13T23:59:00.000Z" },
  rounds: [f3Round(1, { status: "judged", entryCount: 14 }), f3Round(2, { entryCount: 6 }), f3Round(3), f3Round(4)],
});
const f3LateDetail = f3CycleDetail({
  notRunWeeks: [1, 2],
  rounds: [f3Round(1, { notRun: true, status: "not_run", task: null, viewWatchLimitSeconds: null }), f3Round(2, { notRun: true, status: "not_run", task: null, viewWatchLimitSeconds: null }), f3Round(3), f3Round(4)],
});

const f3ContestStates: StateDef[] = [
  A32({ state: "admin-contest-form-create-empty", route: "/contest/cycles/new", how: "empty Create a Contest form (month Jan 2027, placement points prefilled): Create contest disabled with 'Create is blocked until these are set: …'", fixture: "GET cycles: no contests, server time 19 Dec 2026", ready: f3EditReadyText, mocks: [f3CycleList(F3_NOW_NORMAL)] }),
  A32({ state: "admin-contest-form-create-validation", route: "/contest/cycles/new", how: "a title typed then cleared: every per-field message shows (title, tally, tasks, watch limits)", fixture: "none", ready: f3EditReadyText, mocks: [f3CycleList(F3_NOW_NORMAL)], act: async (pg) => { const t = pg.getByLabel("Contest title (required)"); await t.fill("x"); await t.fill(""); }, after: "A contest title is required." }),
  A32({ state: "admin-contest-form-create-filled", route: "/contest/cycles/new", how: "every required field filled: Create contest enabled, no 'blocked' hint", fixture: "none", ready: f3EditReadyText, mocks: [f3CycleList(F3_NOW_NORMAL)], act: f3ContestFill, after: "Create contest" }),
  A32({ state: "admin-contest-form-create-late-start-weeks-1-2", route: "/contest/cycles/new", how: "server clock says 10 Dec: December is offered and chosen, 'Weeks 1 to 2 will not run', two week boxes read 'Will not run', tally hint shown", fixture: "GET cycles serverNowIso 2026-12-10", ready: f3EditReadyText, mocks: [f3CycleList(F3_NOW_LATE_WK3)], after: /will not run/, notes: "Reached by answering the server's clock in GET /admin/contest/cycles (the form adds the offset to the browser clock)." }),
  A32({ state: "admin-contest-form-create-late-start-week-1", route: "/contest/cycles/new", how: "server clock says 3 Dec: 'Week 1 will not run'", fixture: "GET cycles serverNowIso 2026-12-03", ready: f3EditReadyText, mocks: [f3CycleList(F3_NOW_LATE_WK23)], after: /will not run/ }),
  A32({ state: "admin-contest-form-create-saving", route: "/contest/cycles/new", how: "filled, Create contest pressed, POST held: 'Saving…'", fixture: "POST /admin/contest/cycles never answers", ready: f3EditReadyText, mocks: [f3CycleList(F3_NOW_NORMAL), post("/admin/contest/cycles", { hold: true })], act: async (pg) => { await f3ContestFill(pg); await f3ContestCreate(pg); }, after: "Saving…" }),
  A32({ state: "admin-contest-form-create-error", route: "/contest/cycles/new", how: "Create contest pressed, POST answers 409: the red callout at the top of the form", fixture: "POST 409 'A contest already exists for that month.'", ready: f3EditReadyText, mocks: [f3CycleList(F3_NOW_NORMAL), post("/admin/contest/cycles", fail(409, "A contest already exists for that month."))], act: async (pg) => { await f3ContestFill(pg); await f3ContestCreate(pg); }, after: "A contest already exists for that month." }),
  A32({ state: "admin-contest-form-edit-open", route: f3EditRoute, how: "edit before launch: every field filled and editable except the month", fixture: "January 2027 contest, editable all true", ready: f3EditReadyText, mocks: [f3CycleGet(ok(f3CycleDetail()))] }),
  A32({ state: "admin-contest-form-edit-locked", route: f3EditRoute, how: "edit after launch: the 'This contest has started' note, title, tally, points and week 1 fields disabled, weeks 2 and 3 editable", fixture: "November 2026 contest, editable locked", ready: f3EditReadyText, mocks: [f3CycleGet(ok(f3LockedDetail))], after: "This contest has started." }),
  A32({ state: "admin-contest-form-edit-late-start", route: f3EditRoute, how: "contest created late: weeks 1 and 2 read 'Did not run' with no fields, tally hint shown", fixture: "notRunWeeks [1, 2]", ready: f3EditReadyText, mocks: [f3CycleGet(ok(f3LateDetail))], after: "Did not run." }),
  A32({ state: "admin-contest-form-edit-loading", route: f3EditRoute, how: "GET cycle held: 'Loading the contest…'", fixture: "never answers", ready: "Loading the contest…", mocks: [f3CycleGet({ hold: true })] }),
  A32({ state: "admin-contest-form-edit-not-found", route: f3EditRoute, how: "GET cycle answers 404: the red line 'Contest not found' and no form", fixture: "404", ready: "Contest not found", mocks: [f3CycleGet(fail(404, "Contest not found"))] }),
  A32({ state: "admin-contest-form-edit-saving", route: f3EditRoute, how: "description changed, Save changes pressed, PATCH held: 'Saving…'", fixture: "PATCH never answers", ready: f3EditReadyText, mocks: [f3CycleGet(ok(f3CycleDetail())), m("PATCH", F3_CYC_PATH, { hold: true })], act: f3EditSave, after: "Saving…" }),
  A32({ state: "admin-contest-form-edit-saved", route: f3EditRoute, how: "description changed, Save changes pressed, PATCH answers: 'Saved.'", fixture: "PATCH 200", ready: f3EditReadyText, mocks: [f3CycleGet(ok(f3CycleDetail())), m("PATCH", F3_CYC_PATH, ok(f3CycleDetail({ cycle: { ...f3CycleDetail().cycle, description: "Show us your best skill of the month. New: videos up to 30 seconds." } })))], act: f3EditSave, after: "Saved." }),
  A32({ state: "admin-contest-form-edit-save-error", route: f3EditRoute, how: "Save changes pressed, PATCH answers 409: the red callout 'That field is locked now.'", fixture: "PATCH 409", ready: f3EditReadyText, mocks: [f3CycleGet(ok(f3CycleDetail())), m("PATCH", F3_CYC_PATH, fail(409, "That field is locked now."))], act: f3EditSave, after: "That field is locked now." }),
];

// =====================================================================================================================
// ---- Create competition (/competitions/new) ----
// =====================================================================================================================
const f3CompFill = (over: { type?: string; mechanism?: string; opens?: string; closes?: string } = {}) => async (pg: Page) => {
  await pg.getByLabel("Competition name").fill("Match of the Week predictor");
  if (over.type) await pg.getByLabel("Competition type").selectOption(over.type);
  if (over.mechanism) await f4Field(pg, "Mechanism").selectOption(over.mechanism);
  if (over.mechanism === "custom") await pg.getByLabel("Custom scoring method").fill("Judges score the best skill clip out of ten.");
  await pg.getByLabel("Entry brief").fill("Predict the score of the featured fixture before kick-off.");
  await pg.getByLabel("Opens", { exact: true }).fill(over.opens ?? "2027-01-09T10:00");
  await pg.getByLabel("Closes", { exact: true }).fill(over.closes ?? "2027-01-16T14:00");
};
const f3CompCreate = f3Btn("Create Competition", true);
const f3CompReady = "Competition name";

const f3CompStates: StateDef[] = [
  A32({ state: "admin-competition-create-empty", route: "/competitions/new", how: "empty form: Prediction type, Accuracy-scored mechanism, 1 entry, leaderboard visible", fixture: "super admin viewer", ready: f3CompReady }),
  A32({ state: "admin-competition-create-errors", route: "/competitions/new", how: "Create Competition pressed on the empty form: name, brief and both dates flagged, plus 'Check the fields marked above.'", fixture: "none", ready: f3CompReady, act: f3CompCreate, after: "Check the fields marked above." }),
  A32({ state: "admin-competition-create-filled-prediction", route: "/competitions/new", how: "a Prediction / Accuracy-scored competition filled in", fixture: "none", ready: f3CompReady, act: f3CompFill(), after: "Leaderboard visibility" }),
  A32({ state: "admin-competition-create-filled-community-vote", route: "/competitions/new", how: "Commentary type (Community vote mechanism): the extra 'Voting closes' field shows its default (72 hours after closing)", fixture: "none", ready: f3CompReady, act: f3CompFill({ type: "commentary" }), after: "Voting closes" }),
  A32({ state: "admin-competition-create-custom-mechanism", route: "/competitions/new", how: "Custom mechanism chosen: the 'Custom scoring method' text area is enabled and filled", fixture: "none", ready: f3CompReady, act: f3CompFill({ mechanism: "custom" }), after: "Custom scoring method" }),
  A32({ state: "admin-competition-create-closes-before-opens", route: "/competitions/new", how: "closing date before the opening date, Create Competition pressed: 'Closing must be after opening.'", fixture: "none", ready: f3CompReady, act: async (pg) => { await f3CompFill({ opens: "2027-01-16T14:00", closes: "2027-01-09T10:00" })(pg); await f3CompCreate(pg); }, after: "Closing must be after opening." }),
  A32({ state: "admin-competition-create-saving", route: "/competitions/new", how: "filled, Create Competition pressed, POST held: 'Saving…'", fixture: "POST /admin/competitions never answers", ready: f3CompReady, mocks: [post("/admin/competitions", { hold: true })], act: async (pg) => { await f3CompFill()(pg); await f3CompCreate(pg); }, after: "Saving…" }),
  A32({ state: "admin-competition-create-error", route: "/competitions/new", how: "Create Competition pressed, POST answers 400: the red callout above the form", fixture: "POST 400 'A competition with this name already exists.'", ready: f3CompReady, mocks: [post("/admin/competitions", fail(400, "A competition with this name already exists."))], act: async (pg) => { await f3CompFill()(pg); await f3CompCreate(pg); }, after: "A competition with this name already exists." }),
  A32({ state: "admin-competition-create-no-access", route: "/competitions/new", how: "signed in as a moderator: card 'You can’t create competitions', no form", fixture: "role moderator", ready: "You can’t create competitions", mocks: [...ADMIN_AS("moderator")] }),
];

// =====================================================================================================================
// ---- Create tournament (/tournaments/new) ----
// =====================================================================================================================
const f3TourReady = "Create tournament";
const f3TourFill = (startDate = "2027-03-06") => async (pg: Page) => {
  await pg.getByPlaceholder("For example, Riverside Community Cup").fill("Riverside Community Cup");
  await pg.locator("form.ct-form-card select").nth(0).selectOption("NG");
  await pg.getByPlaceholder("For example, Riverside State").fill("Riverside State");
  await pg.locator("form.ct-form-card select").nth(1).selectOption("Africa/Lagos");
  if (startDate) await pg.locator('form.ct-form-card input[type="date"]').fill(startDate);
};
const f3TourPaste = async (pg: Page) => { await pg.getByRole("button", { name: "Paste many", exact: true }).click(); await pg.getByRole("dialog").waitFor(); };
const f3TourAreas = async (pg: Page) => {
  await f3TourPaste(pg);
  await pg.locator("textarea.tn-paste").fill("Riverside North\nRiverside South\nHarbour Town\nOld Mill\nOld Mill");
  await pg.getByRole("dialog").getByRole("button", { name: /^Add \d+ names?$/ }).click();
};
const f3TourCreate = f3Btn("Create tournament", true);
const f3TourFilled = async (pg: Page) => { await f3TourFill()(pg); await f3TourAreas(pg); await f3Btn("Use suggested stages", true)(pg); };

const f3TourStates: StateDef[] = [
  A32({ state: "admin-tournament-create-empty", route: "/tournaments/new", how: "empty form: no areas, the 'Suggested stages' callout", fixture: "super admin viewer", ready: f3TourReady }),
  A32({ state: "admin-tournament-create-errors", route: "/tournaments/new", how: "Create tournament pressed on the empty form: name, country, region and time zone flagged", fixture: "none", ready: f3TourReady, act: f3TourCreate, after: "Check the fields marked above." }),
  A32({ state: "admin-tournament-create-filled", route: "/tournaments/new", how: "details filled, four areas pasted, the two suggested stages added", fixture: "Riverside Community Cup, Nigeria, Africa/Lagos, 6 Mar 2027", ready: f3TourReady, act: f3TourFilled, after: "Stage 2" }),
  A32({ state: "admin-tournament-create-paste-dialog", route: "/tournaments/new", how: "Paste many pressed: the dialog with its empty text area, '0 names found'", fixture: "none", ready: f3TourReady, act: f3TourPaste, after: "0 names found", viewportOnly: true }),
  A32({ state: "admin-tournament-create-paste-names", route: "/tournaments/new", how: "five lines pasted (one repeated): '4 names found', 'Add 4 names'", fixture: "none", ready: f3TourReady, act: async (pg) => { await f3TourPaste(pg); await pg.locator("textarea.tn-paste").fill("Riverside North\nRiverside South\nHarbour Town\nOld Mill\nOld Mill"); }, after: "4 names found", viewportOnly: true }),
  A32({ state: "admin-tournament-create-start-date-past", route: "/tournaments/new", how: "start date 1 Dec 2026 (already past), Create tournament pressed: the message by the date field", fixture: "none", ready: f3TourReady, act: async (pg) => { await f3TourFill("2026-12-01")(pg); await f3TourCreate(pg); }, after: "The start date must be in the future." }),
  A32({ state: "admin-tournament-create-saving", route: "/tournaments/new", how: "filled, Create tournament pressed, POST held: 'Saving…'", fixture: "POST /admin/tournaments never answers", ready: f3TourReady, mocks: [post("/admin/tournaments", { hold: true })], act: async (pg) => { await f3TourFilled(pg); await f3TourCreate(pg); }, after: "Saving…" }),
  A32({ state: "admin-tournament-create-error", route: "/tournaments/new", how: "Create tournament pressed, POST answers 409: the red callout above the form", fixture: "POST 409 'A tournament with this name already exists.'", ready: f3TourReady, mocks: [post("/admin/tournaments", fail(409, "A tournament with this name already exists."))], act: async (pg) => { await f3TourFilled(pg); await f3TourCreate(pg); }, after: "A tournament with this name already exists." }),
  A32({ state: "admin-tournament-create-start-date-refused", route: "/tournaments/new", how: "POST answers 400 'Start date must be in the future': the API's refusal shown by the date field", fixture: "POST 400", ready: f3TourReady, mocks: [post("/admin/tournaments", fail(400, "Start date must be in the future."))], act: async (pg) => { await f3TourFilled(pg); await f3TourCreate(pg); }, after: "The start date must be in the future." }),
  A32({ state: "admin-tournament-create-no-access", route: "/tournaments/new", how: "signed in as a moderator: card 'You can’t create tournaments', no form", fixture: "role moderator", ready: "You can’t create tournaments", mocks: [...ADMIN_AS("moderator")] }),
];

// =====================================================================================================================
// ---- Invite members (/users/invite) and Invitations (/users/invitations) ----
// =====================================================================================================================
const f3InvReady = "Each person gets an email";
const f3Counts = (over: Record<string, number> = {}) => ({ sent: 0, skipped_existing_user: 0, skipped_already_invited: 0, skipped_opted_out: 0, invalid: 0, failed: 0, ...over });
const f3Attest = async (pg: Page) => { await pg.getByRole("checkbox").check(); };
const f3InvOne = async (pg: Page) => { await pg.locator("#inv-single").fill("kemi.ojo@example.test"); await f3Attest(pg); };
const f3ManyTab = async (pg: Page) => { await pg.getByRole("tab", { name: "Many people", exact: true }).click(); };
const f3ManyText = async (pg: Page, text: string) => { await f3ManyTab(pg); await pg.locator("#inv-many").fill(text); };
const F3_MANY5 = ["ade.bello@example.test", "kemi.ojo@example.test", "tolu.wing@example.test", "chi.mba@example.test", "jo.kane@example.test"].join("\n");
const F3_MANY_MIXED = ["ade.bello@example.test", "kemi.ojo@example.test", "not-an-email", "tolu.wing@example.test", "ade.bello@example.test", "sam@example"].join("\n");
const f3Send = (name: string | RegExp) => f3Btn(name);
const f3InvPost = (r: Resp | Handler) => post("/admin/user-invitations", r);
const f3MixedResults = {
  batchId: "aaaaaaaa-0000-4000-8000-000000000701",
  results: [
    { email: "ade.bello@example.test", result: "sent" }, { email: "kemi.ojo@example.test", result: "sent" }, { email: "tolu.wing@example.test", result: "skipped_existing_user" },
    { email: "chi.mba@example.test", result: "skipped_already_invited" }, { email: "jo.kane@example.test", result: "failed", error: "Mailbox unavailable" },
  ],
  counts: f3Counts({ sent: 2, skipped_existing_user: 1, skipped_already_invited: 1, failed: 1 }), duplicatesRemoved: 0,
};
const f3Inv = (n: number, status: string, over: Record<string, unknown> = {}) => ({
  id: `aaaaaaaa-0000-4000-8000-00000000080${n}`, email: ["ade.bello", "kemi.ojo", "tolu.wing", "chi.mba", "jo.kane", "sam.eze"][n - 1] + "@example.test", status,
  createdAt: "2026-12-1" + n + "T09:00:00.000Z", lastSentAt: "2026-12-1" + n + "T09:00:00.000Z", expiresAt: "2027-01-1" + n + "T09:00:00.000Z", sendError: null, canResend: true, canCancel: true, ...over,
});
const F3_INVS = [f3Inv(1, "pending"), f3Inv(2, "pending", { canResend: false }), f3Inv(3, "accepted", { canResend: false, canCancel: false }), f3Inv(4, "expired", { canCancel: false }), f3Inv(5, "cancelled", { canResend: false, canCancel: false }), f3Inv(6, "failed", { canCancel: false, sendError: "Mailbox unavailable" })];
const f3InvList = (r: Resp | Handler) => get("/admin/user-invitations", r);
const f3InvRowAction = (label: string) => async (pg: Page) => { await pg.locator(".inv-row", { hasText: "ade.bello@example.test" }).getByRole("button", { name: label, exact: true }).click(); };
const f3InvConfirmCancel = async (pg: Page) => { await f3InvRowAction("Cancel")(pg); await pg.getByRole("button", { name: "Cancel invitation", exact: true }).click(); };
const f3Csv = (rows: string[]) => ({ name: "members.csv", mimeType: "text/csv", buffer: Buffer.from(["email,name", ...rows.map((r) => `${r},Member`)].join("\n")) });

const f3InviteStates: StateDef[] = [
  A32({ state: "admin-invite-one-empty", route: "/users/invite", how: "'One person' tab, nothing typed: Send invitation disabled", fixture: "none", ready: f3InvReady }),
  A32({ state: "admin-invite-one-ready", route: "/users/invite", how: "one address typed and the consent box ticked: 'Check before sending' preview, Send invitation enabled", fixture: "kemi.ojo@example.test", ready: f3InvReady, act: f3InvOne, after: "Check before sending" }),
  A32({ state: "admin-invite-many-empty", route: "/users/invite", how: "'Many people' tab: text area, drop zone for .csv/.xlsx", fixture: "none", ready: f3InvReady, act: f3ManyTab, after: "Drop a .csv or .xlsx file here" }),
  A32({ state: "admin-invite-many-preview", route: "/users/invite", how: "six lines typed (one repeated, two not addresses): '3 ready, 2 can't be used, 1 repeated, removed' and the preview table", fixture: "6 lines", ready: f3InvReady, act: async (pg) => { await f3ManyText(pg, F3_MANY_MIXED); await f3Attest(pg); }, after: "Check before sending" }),
  A32({ state: "admin-invite-many-file-read", route: "/users/invite", how: "a .csv with 5 addresses chosen: the drop zone reads 'members.csv · 5 rows read' and the preview lists them", fixture: "members.csv, column 'email'", ready: f3InvReady, act: async (pg) => { await f3ManyTab(pg); await pg.getByLabel("Choose a .csv or .xlsx file").setInputFiles(f3Csv(F3_MANY5.split("\n"))); await f3Attest(pg); }, after: "members.csv · 5 rows read" }),
  A32({ state: "admin-invite-file-error", route: "/users/invite", how: "a .txt file chosen: 'Use a .csv or .xlsx file.'", fixture: "notes.txt", ready: f3InvReady, act: async (pg) => { await f3ManyTab(pg); await pg.getByLabel("Choose a .csv or .xlsx file").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") }); }, after: "Use a .csv or .xlsx file." }),
  A32({ state: "admin-invite-too-many", route: "/users/invite", how: "501 addresses typed: 'That's more than 500 addresses…', Send disabled", fixture: "501 generated @example.test addresses", ready: f3InvReady, act: async (pg) => { await f3ManyText(pg, Array.from({ length: 501 }, (_, i) => `member${i + 1}@example.test`).join("\n")); await f3Attest(pg); }, after: "more than 500 addresses" }),
  A32({ state: "admin-invite-sending", route: "/users/invite", how: "one address, Send invitation pressed, POST held: 'Sending…'", fixture: "POST /admin/user-invitations never answers", ready: f3InvReady, mocks: [f3InvPost({ hold: true })], act: async (pg) => { await f3InvOne(pg); await f3Send("Send invitation")(pg); }, after: "Sending…" }),
  A32({ state: "admin-invite-send-error", route: "/users/invite", how: "Send invitation pressed, POST answers 500: the red line with a 'Try again' link", fixture: "POST 500", ready: f3InvReady, mocks: [f3InvPost(fail(500, "Server error"))], act: async (pg) => { await f3InvOne(pg); await f3Send("Send invitation")(pg); }, after: "Server error" }),
  A32({ state: "admin-invite-summary-sent", route: "/users/invite", how: "one invitation sent: '1 invitation sent' summary card", fixture: "POST 200, counts sent 1", ready: f3InvReady, mocks: [f3InvPost(ok({ batchId: "aaaaaaaa-0000-4000-8000-000000000702", results: [{ email: "kemi.ojo@example.test", result: "sent" }], counts: f3Counts({ sent: 1 }), duplicatesRemoved: 0 }))], act: async (pg) => { await f3InvOne(pg); await f3Send("Send invitation")(pg); }, after: "1 invitation sent" }),
  A32({ state: "admin-invite-summary-mixed", route: "/users/invite", how: "five addresses sent: '2 invitations sent' with skipped (already has an account, already invited) and failed lines, Download and Try again buttons", fixture: "POST 200 mixed counts", ready: f3InvReady, mocks: [f3InvPost(ok(f3MixedResults))], act: async (pg) => { await f3ManyText(pg, F3_MANY5); await f3Attest(pg); await f3Send(/^Send 5 invitations$/)(pg); }, after: "2 invitations sent" }),
  A32({ state: "admin-invite-retry", route: "/users/invite", how: "from the mixed summary, Try again pressed: 'Trying again with the 1 address that couldn't be sent.'", fixture: "POST 200 mixed counts", ready: f3InvReady, mocks: [f3InvPost(ok(f3MixedResults))], act: async (pg) => { await f3ManyText(pg, F3_MANY5); await f3Attest(pg); await f3Send(/^Send 5 invitations$/)(pg); await pg.getByText("2 invitations sent").waitFor(); await f3Btn("Try again", true)(pg); }, after: "Trying again with the 1 address" }),
];

const f3InvitationStates: StateDef[] = [
  A32({ state: "admin-invitations-list", route: "/users/invitations", how: "six invitations in every status (pending, pending with Resend locked, accepted, expired, cancelled, failed), a next page", fixture: "6 rows, nextCursor set", ready: "ade.bello@example.test", mocks: [f3InvList(ok({ items: F3_INVS, nextCursor: "next-1" }))], after: "Load more" }),
  A32({ state: "admin-invitations-empty", route: "/users/invitations", how: "no invitations: 'No invitations yet. Invite members to see them here.'", fixture: "items []", ready: "No invitations yet.", mocks: [f3InvList(ok({ items: [], nextCursor: null }))] }),
  A32({ state: "admin-invitations-loading", route: "/users/invitations", how: "GET held: 'Loading invitations…'", fixture: "never answers", ready: "Loading invitations…", mocks: [f3InvList({ hold: true })] }),
  A32({ state: "admin-invitations-error", route: "/users/invitations", how: "GET answers 500: the red line with 'Try again'", fixture: "500", ready: "Server error", mocks: [f3InvList(fail(500, "Server error"))] }),
  A32({ state: "admin-invitations-forbidden-editor", route: "/users/invitations", how: "signed in as an editor, GET answers 403: the API's message (the page itself draws no 'no access' card)", fixture: "role editor; 403", ready: "Forbidden resource", mocks: [...ADMIN_AS("editor"), f3InvList(fail(403, "Forbidden resource"))] }),
  A32({ state: "admin-invitations-cancel-confirm", route: "/users/invitations", how: "Cancel pressed on the first row: 'Cancel this invitation?' with Cancel invitation and Keep it", fixture: "6 rows", ready: "ade.bello@example.test", mocks: [f3InvList(ok({ items: F3_INVS, nextCursor: null }))], act: f3InvRowAction("Cancel"), after: "Cancel this invitation?" }),
  A32({ state: "admin-invitations-cancel-busy", route: "/users/invitations", how: "cancel confirmed, POST held: 'Cancelling…'", fixture: "POST cancel never answers", ready: "ade.bello@example.test", mocks: [f3InvList(ok({ items: F3_INVS, nextCursor: null })), post(/^\/admin\/user-invitations\/[^/]+\/cancel$/, { hold: true })], act: f3InvConfirmCancel, after: "Cancelling…" }),
  A32({ state: "admin-invitations-cancel-error", route: "/users/invitations", how: "cancel confirmed, POST answers 500: the message inside the row, confirm stays open", fixture: "POST cancel 500", ready: "ade.bello@example.test", mocks: [f3InvList(ok({ items: F3_INVS, nextCursor: null })), post(/^\/admin\/user-invitations\/[^/]+\/cancel$/, fail(500, "Server error"))], act: f3InvConfirmCancel, after: "Server error" }),
  A32({ state: "admin-invitations-resend-busy", route: "/users/invitations", how: "Resend pressed on the first row, POST held: 'Sending…'", fixture: "POST resend never answers", ready: "ade.bello@example.test", mocks: [f3InvList(ok({ items: F3_INVS, nextCursor: null })), post(/^\/admin\/user-invitations\/[^/]+\/resend$/, { hold: true })], act: f3InvRowAction("Resend"), after: "Sending…" }),
];

// =====================================================================================================================
// ---- Media upload (/media/upload) and preview (/media/preview/:id) ----
// =====================================================================================================================
const F3_UPLOAD_READY = "Select up to 5 media files";
const f3Files = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `training-${i + 1}.png`, mimeType: "image/png", buffer: tinyPng }));
const f3Choose = (n: number) => async (pg: Page) => { await pg.locator('input[type="file"]').setInputFiles(f3Files(n)); };
const f3UploadGo = f3Btn("Upload", true);
const F3_MEDIA_ID = "aaaaaaaa-0000-4000-8000-000000000501";
const F3_MEDIA_PATH = `/admin/media/${F3_MEDIA_ID}`;
const f3PreviewMedia = f3Media(1, { id: F3_MEDIA_ID, url: `${f3Origin}/media/uploads/9f2c1e41-lagos-lions-training.png` });

const f3MediaStates: StateDef[] = [
  A32({ state: "admin-media-upload-empty", route: "/media/upload", how: "nothing chosen: the drop area and a disabled Upload", fixture: "none", ready: F3_UPLOAD_READY }),
  A32({ state: "admin-media-upload-selected", route: "/media/upload", how: "three files chosen: each row reads 'Ready'", fixture: "3 PNG files", ready: F3_UPLOAD_READY, act: f3Choose(3), after: "Selected files" }),
  A32({ state: "admin-media-upload-too-many", route: "/media/upload", how: "six files chosen: 'You can select up to 5 files at a time. The first 5 were kept.'", fixture: "6 PNG files", ready: F3_UPLOAD_READY, act: f3Choose(6), after: "The first 5 were kept." }),
  A32({ state: "admin-media-upload-uploading", route: "/media/upload", how: "three files chosen, Upload pressed, first POST held: first row 'Uploading…', the others 'Ready'", fixture: "POST /admin/media/upload never answers", ready: F3_UPLOAD_READY, mocks: [post("/admin/media/upload", { hold: true })], act: async (pg) => { await f3Choose(3)(pg); await f3UploadGo(pg); }, after: "Uploading…" }),
  A32({ state: "admin-media-upload-mixed", route: "/media/upload", how: "three files uploaded one after another: Done, a refusal (415 message), Done", fixture: "POST answers 200, 415, 200", ready: F3_UPLOAD_READY, mocks: [post("/admin/media/upload", (() => { let n = 0; return () => (++n === 2 ? fail(415, "That file type isn't allowed.") : ok(f3Media(n))); })())], act: async (pg) => { await f3Choose(3)(pg); await f3UploadGo(pg); }, after: "That file type isn't allowed." }),
  A32({ state: "admin-media-upload-all-done", route: "/media/upload", how: "two files uploaded: both 'Done' and the button turns into 'Back to Media'", fixture: "POST 200 twice", ready: F3_UPLOAD_READY, mocks: [post("/admin/media/upload", (() => { let n = 0; return () => ok(f3Media(++n)); })())], act: async (pg) => { await f3Choose(2)(pg); await f3UploadGo(pg); }, after: "Back to Media" }),
  A32({ state: "admin-media-upload-failed-network", route: "/media/upload", how: "one file, Upload pressed, the connection fails: the row reads 'Upload failed. Please try again.' (no retry control; re-choosing the file is the only way)", fixture: "POST aborted", ready: F3_UPLOAD_READY, mocks: [post("/admin/media/upload", { abort: true })], act: async (pg) => { await f3Choose(1)(pg); await f3UploadGo(pg); }, after: "Upload failed. Please try again." }),
  A32({ state: "admin-media-preview-image", route: `/media/preview/${F3_MEDIA_ID}`, how: "direct visit: GET media by id answers an image: the picture, name, uploaded time, size, type", fixture: "image asset 225 KB", ready: "File size", mocks: [get(F3_MEDIA_PATH, ok(f3PreviewMedia))] }),
  A32({ state: "admin-media-preview-video", route: `/media/preview/${F3_MEDIA_ID}`, how: "a video asset: a video player box instead of the picture", fixture: "type video, .mp4 URL (the fixture serves a PNG, so the player stays empty)", ready: "File size", mocks: [get(F3_MEDIA_PATH, ok({ ...f3PreviewMedia, type: "video", url: `${f3Origin}/media/uploads/9f2c1e41-skills-clip.mp4`, size: 18_874_368 }))], notes: "The player is empty in the shot because every /media/uploads/ read is answered with a PNG; only the layout is meaningful." }),
  A32({ state: "admin-media-preview-loading", route: `/media/preview/${F3_MEDIA_ID}`, how: "GET held: 'Loading the file…'", fixture: "never answers", ready: "Loading the file…", mocks: [get(F3_MEDIA_PATH, { hold: true })] }),
  A32({ state: "admin-media-preview-not-found", route: `/media/preview/${F3_MEDIA_ID}`, how: "GET answers 404: card 'File not found' with the 'No file exists with this id' note", fixture: "404", ready: "File not found", mocks: [get(F3_MEDIA_PATH, fail(404, "Not found"))], after: "No file exists with this id." }),
  A32({ state: "admin-media-preview-error", route: `/media/preview/${F3_MEDIA_ID}`, how: "GET answers 500: the same 'File not found' heading with 'Couldn’t load this file.'", fixture: "500", ready: "File not found", mocks: [get(F3_MEDIA_PATH, fail(500, "Server error"))], after: "Couldn’t load this file.", notes: "A server error shows the heading 'File not found', and there is no Try again." }),
];

// =====================================================================================================================
// ---- Admin profile (/profile): view, edit, change password, two-factor card ----
// =====================================================================================================================
const f3TfGet = (over: Record<string, unknown> = {}, r?: Resp | Handler) => get("/admin/auth/two-factor/status", r ?? ok({ enabled: true, backupCodesRemaining: 8, enforced: true, ...over }));
const F3_TF_ON = f3TfGet();
const F3_PROFILE_READY = "Backup codes remaining";
const f3ProfileWithPhone = get("/admin/profile", ok({ ...ADMIN_ME, phone: "+44 7700 900123" }));
const f3Dlg = (name: string | RegExp, exact = true) => async (pg: Page) => { await pg.getByRole("dialog").getByRole("button", { name, exact }).click(); };
const f3OpenRegen = async (pg: Page) => { await f3Btn("Regenerate backup codes", true)(pg); await pg.getByRole("dialog").waitFor(); };
const f3OpenTurnOff = async (pg: Page) => { await f3Btn("Turn off two-factor", true)(pg); await pg.getByRole("dialog").waitFor(); };
const f3DlgPassword = async (pg: Page) => { await pg.getByRole("dialog").getByLabel("Password").fill("my-current-password"); };
const f3RegenPost = (r: Resp | Handler) => post("/admin/auth/two-factor/backup-codes/regenerate", r);
const f3DisablePost = (r: Resp | Handler) => post("/admin/auth/two-factor/disable", r);
const F3_CODES = ["K7M2P9XQ4A", "R3T8V5ZN6B", "C4D9F2HJ7L", "W6Y1S8GE3U", "M5N7Q2XB9K", "P8R4T6VC1D", "F3H9J5LZ2W", "Y7S2G6EA8M", "N1Q4X9BK5P", "T6V3C8DF2R"];
const F3_WRONG_PW = { status: 401, json: { message: "Incorrect password", code: "two_factor_incorrect_password" } } as Resp;
const f3PwFill = (cur: string, next: string, conf: string) => async (pg: Page) => {
  await pg.getByLabel(/^Current password/).fill(cur);
  await pg.getByLabel(/^New password/).fill(next);
  await pg.getByLabel(/^Confirm new password/).fill(conf);
};
const f3PwOpen = f3Btn("Change Password", true);
const f3PwSubmit = f3Btn("Update password", true);
const f3PwPost = (r: Resp | Handler) => post("/admin/auth/change-password", r);
const f3PwGood = f3PwFill("my-current-password", "a-new-long-passphrase-1", "a-new-long-passphrase-1");

const f3ProfileStates: StateDef[] = [
  A32({ state: "admin-profile-view", route: "/profile", how: "the profile card (initials, name, role, full name, email, role, phone) and the two-factor card, on with enforcement", fixture: "super admin with a phone; two-factor on, 8 of 10 backup codes, enforced", ready: F3_PROFILE_READY, mocks: [f3ProfileWithPhone, F3_TF_ON] }),
  A32({ state: "admin-profile-view-no-phone", route: "/profile", how: "same card with no phone saved: the Phone value reads '—'", fixture: "phone null", ready: F3_PROFILE_READY, mocks: [F3_TF_ON] }),
  A32({ state: "admin-profile-load-failed", route: "/profile", how: "GET /admin/profile answers 500 at start-up: the shell opens and the page reads 'Loading your profile…' for good (no error, no retry)", fixture: "profile 500", ready: "Loading your profile…", mocks: [get("/admin/profile", fail(500, "Server error"))], notes: "A non-401 failure of the profile read leaves the page on the loading line forever." }),
  A32({ state: "admin-profile-edit", route: "/profile", how: "Edit Profile pressed: name and phone fields, email and role read-only with the 'changed by a superadmin' note", fixture: "none", ready: F3_PROFILE_READY, mocks: [f3ProfileWithPhone, F3_TF_ON], act: f3Btn("Edit Profile", true), after: "Email and role are changed by a superadmin, not here." }),
  A32({ state: "admin-profile-edit-saving", route: "/profile", how: "Edit Profile, phone changed, Save pressed, PATCH held: 'Saving…'", fixture: "PATCH /admin/profile never answers", ready: F3_PROFILE_READY, mocks: [f3ProfileWithPhone, F3_TF_ON, patch("/admin/profile", { hold: true })], act: async (pg) => { await f3Btn("Edit Profile", true)(pg); await f3Fill("Phone", "+44 7700 900456")(pg); await f3Btn("Save", true)(pg); }, after: "Saving…" }),
  A32({ state: "admin-profile-edit-error", route: "/profile", how: "Save pressed, PATCH answers 400: the red line above the fields", fixture: "PATCH 400", ready: F3_PROFILE_READY, mocks: [f3ProfileWithPhone, F3_TF_ON, patch("/admin/profile", fail(400, "Phone number is not valid."))], act: async (pg) => { await f3Btn("Edit Profile", true)(pg); await f3Fill("Phone", "12")(pg); await f3Btn("Save", true)(pg); }, after: "Phone number is not valid." }),
  A32({ state: "admin-profile-password-form", route: "/profile", how: "Change Password pressed: the three password fields, the 12-character hint and the sign-out note", fixture: "none", ready: F3_PROFILE_READY, mocks: [F3_TF_ON], act: f3PwOpen, after: "Confirm new password" }),
  A32({ state: "admin-profile-password-too-short", route: "/profile", how: "an 8-character new password, Update password pressed", fixture: "none", ready: F3_PROFILE_READY, mocks: [F3_TF_ON], act: async (pg) => { await f3PwOpen(pg); await f3PwFill("my-current-password", "short-pw", "short-pw")(pg); await f3PwSubmit(pg); }, after: "Your new password must be at least 12 characters." }),
  A32({ state: "admin-profile-password-mismatch", route: "/profile", how: "new password and confirmation differ, Update password pressed", fixture: "none", ready: F3_PROFILE_READY, mocks: [F3_TF_ON], act: async (pg) => { await f3PwOpen(pg); await f3PwFill("my-current-password", "a-new-long-passphrase-1", "a-new-long-passphrase-2")(pg); await f3PwSubmit(pg); }, after: "The new passwords don’t match." }),
  A32({ state: "admin-profile-password-saving", route: "/profile", how: "valid details, Update password pressed, POST held: 'Updating…'", fixture: "POST change-password never answers", ready: F3_PROFILE_READY, mocks: [F3_TF_ON, f3PwPost({ hold: true })], act: async (pg) => { await f3PwOpen(pg); await f3PwGood(pg); await f3PwSubmit(pg); }, after: "Updating…" }),
  A32({ state: "admin-profile-password-wrong-current", route: "/profile", how: "POST answers 401: 'Your current password is incorrect.'", fixture: "POST 401", ready: F3_PROFILE_READY, mocks: [F3_TF_ON, f3PwPost(fail(401, "Unauthorized"))], act: async (pg) => { await f3PwOpen(pg); await f3PwGood(pg); await f3PwSubmit(pg); }, after: "Your current password is incorrect." }),
  A32({ state: "admin-profile-password-error", route: "/profile", how: "POST answers 500", fixture: "POST 500", ready: F3_PROFILE_READY, mocks: [F3_TF_ON, f3PwPost(fail(500, "Server error"))], act: async (pg) => { await f3PwOpen(pg); await f3PwGood(pg); await f3PwSubmit(pg); }, after: "Server error" }),
  A32({ state: "admin-profile-password-done", route: "/profile", how: "POST answers a fresh session: 'Password changed' panel with Done", fixture: "POST 200 { accessToken }", ready: F3_PROFILE_READY, mocks: [F3_TF_ON, f3PwPost(ok({ accessToken: admJwt(ADM_ME, "superadmin") }))], act: async (pg) => { await f3PwOpen(pg); await f3PwGood(pg); await f3PwSubmit(pg); }, after: "Password changed" }),
  // ---- two-factor card ----
  A32({ state: "admin-profile-2fa-loading", route: "/profile", how: "GET two-factor status held: 'Loading two-factor status…'", fixture: "never answers", ready: "Loading two-factor status…", mocks: [f3TfGet({}, { hold: true })] }),
  A32({ state: "admin-profile-2fa-load-error", route: "/profile", how: "GET status answers 500: the red banner and 'Try again'", fixture: "500", ready: "We couldn’t load your two-factor status.", mocks: [f3TfGet({}, fail(500, "Server error"))] }),
  A32({ state: "admin-profile-2fa-on-can-turn-off", route: "/profile", how: "enforcement off: no 'required' note, both Regenerate backup codes and Turn off two-factor offered", fixture: "enabled true, enforced false, 10 of 10 codes", ready: F3_PROFILE_READY, mocks: [f3TfGet({ enforced: false, backupCodesRemaining: 10 })] }),
  A32({ state: "admin-profile-2fa-off", route: "/profile", how: "two-factor not set up: pill absent, 'Two-factor authentication is not turned on.'", fixture: "enabled false", ready: "is not turned on", mocks: [f3TfGet({ enabled: false, backupCodesRemaining: 0 })] }),
  A32({ state: "admin-profile-2fa-regenerate-dialog", route: "/profile", how: "Regenerate backup codes pressed: password dialog", fixture: "none", ready: F3_PROFILE_READY, mocks: [F3_TF_ON], act: f3OpenRegen, after: "Enter your password to create 10 new backup codes.", viewportOnly: true }),
  A32({ state: "admin-profile-2fa-regenerate-busy", route: "/profile", how: "password typed, Regenerate pressed, POST held: 'Working…'", fixture: "POST regenerate never answers", ready: F3_PROFILE_READY, mocks: [F3_TF_ON, f3RegenPost({ hold: true })], act: async (pg) => { await f3OpenRegen(pg); await f3DlgPassword(pg); await f3Dlg("Regenerate")(pg); }, after: "Working…", viewportOnly: true }),
  A32({ state: "admin-profile-2fa-regenerate-wrong-password", route: "/profile", how: "POST answers 401 two_factor_incorrect_password: 'Incorrect password' banner in the dialog", fixture: "POST 401 with code", ready: F3_PROFILE_READY, mocks: [F3_TF_ON, f3RegenPost(F3_WRONG_PW)], act: async (pg) => { await f3OpenRegen(pg); await f3DlgPassword(pg); await f3Dlg("Regenerate")(pg); }, after: "Incorrect password", viewportOnly: true }),
  A32({ state: "admin-profile-2fa-regenerate-error", route: "/profile", how: "POST answers 500: 'Couldn’t regenerate your backup codes. Please try again.'", fixture: "POST 500", ready: F3_PROFILE_READY, mocks: [F3_TF_ON, f3RegenPost(fail(500, "Server error"))], act: async (pg) => { await f3OpenRegen(pg); await f3DlgPassword(pg); await f3Dlg("Regenerate")(pg); }, after: "Couldn’t regenerate your backup codes.", viewportOnly: true }),
  A32({ state: "admin-profile-2fa-regenerate-codes", route: "/profile", how: "POST answers 10 codes: 'Your new backup codes' dialog (shown once; Done stays disabled until the box is ticked)", fixture: "POST 200 with 10 invented codes", ready: F3_PROFILE_READY, mocks: [F3_TF_ON, f3RegenPost(ok({ backupCodes: F3_CODES }))], act: async (pg) => { await f3OpenRegen(pg); await f3DlgPassword(pg); await f3Dlg("Regenerate")(pg); }, after: "Your new backup codes", viewportOnly: true }),
  A32({ state: "admin-profile-2fa-turn-off-dialog", route: "/profile", how: "enforcement off, Turn off two-factor pressed: 'Turn off two-factor authentication?' with the warning", fixture: "enforced false", ready: F3_PROFILE_READY, mocks: [f3TfGet({ enforced: false })], act: f3OpenTurnOff, after: "Turning this off makes your account less secure.", viewportOnly: true }),
  A32({ state: "admin-profile-2fa-turn-off-busy", route: "/profile", how: "password typed, Turn off pressed, POST held: 'Working…'", fixture: "POST disable never answers", ready: F3_PROFILE_READY, mocks: [f3TfGet({ enforced: false }), f3DisablePost({ hold: true })], act: async (pg) => { await f3OpenTurnOff(pg); await f3DlgPassword(pg); await f3Dlg("Turn off")(pg); }, after: "Working…", viewportOnly: true }),
  A32({ state: "admin-profile-2fa-turn-off-wrong-password", route: "/profile", how: "POST answers 401 two_factor_incorrect_password", fixture: "POST 401 with code", ready: F3_PROFILE_READY, mocks: [f3TfGet({ enforced: false }), f3DisablePost(F3_WRONG_PW)], act: async (pg) => { await f3OpenTurnOff(pg); await f3DlgPassword(pg); await f3Dlg("Turn off")(pg); }, after: "Incorrect password", viewportOnly: true }),
  A32({ state: "admin-profile-2fa-turn-off-done", route: "/profile", how: "POST answers 204: 'Two-factor authentication turned off' banner above a card with the Off pill", fixture: "POST 204", ready: F3_PROFILE_READY, mocks: [f3TfGet({ enforced: false }), f3DisablePost({ status: 204 })], act: async (pg) => { await f3OpenTurnOff(pg); await f3DlgPassword(pg); await f3Dlg("Turn off")(pg); }, after: "Two-factor authentication turned off" }),
];

// =====================================================================================================================
// ---- Login (/login), signed out ----
// =====================================================================================================================
const F3_LOGIN_READY = "Sign in with your staff account.";
const f3SignIn = async (pg: Page) => {
  await pg.locator('input[name="email"]').fill("founder@example.test");
  await pg.locator('input[name="password"]').fill("my-current-password");
  await pg.getByRole("button", { name: "Sign in", exact: true }).click();
};
const f3LoginPost = (r: Resp | Handler) => post("/admin/auth/login", r);
const F3_CHALLENGE = ok({ twoFactorRequired: true, challengeToken: "challenge-token-0001", challengeExpiresInSeconds: 300 });
const F3_ENROL = ok({ twoFactorEnrolmentRequired: true, enrolmentToken: "enrolment-token-0001", expiresInSeconds: 600 });
const f3CodePost = (r: Resp | Handler) => post("/admin/auth/login/two-factor", r);
const f3CodeFail = (status: number, code?: string) => ({ status, json: { message: "That code did not work.", ...(code ? { code } : {}) } }) as Resp;
const f3Challenge = async (pg: Page) => { await f3SignIn(pg); await pg.getByText("Enter your authentication code").first().waitFor(); };
const f3Code = async (pg: Page) => { await f3Challenge(pg); await pg.locator("#tf-signin-code").fill("123456"); await pg.getByRole("button", { name: "Sign in", exact: true }).click(); };
const F3_ENROL_START = post("/admin/auth/login/two-factor/enrol/start", ok({ secret: "JBSWY3DPEHPK3PXP", otpauthUri: "otpauth://totp/Soccernity:founder@example.test?secret=JBSWY3DPEHPK3PXP&issuer=Soccernity" }));
const f3Enrol = async (pg: Page) => { await f3SignIn(pg); await pg.getByText("Set up two-factor authentication").first().waitFor(); };
const f3EnrolCode = async (pg: Page) => { await f3Enrol(pg); await pg.getByRole("button", { name: "Continue", exact: true }).click(); await pg.getByText("Enter the 6-digit code").first().waitFor(); };
const f3EnrolSubmit = async (pg: Page) => { await f3EnrolCode(pg); await pg.locator("#tf-enrol-code").fill("123456"); await pg.getByRole("button", { name: "Confirm", exact: true }).click(); };

const f3LoginStates: StateDef[] = [
  A32({ state: "admin-login-empty", route: "/login", how: "signed out (refresh answers 401): the sign-in card", fixture: "none", ready: F3_LOGIN_READY, mocks: [f3Out] }),
  A32({ state: "admin-login-submitting", route: "/login", how: "details typed, Sign in pressed, POST held: 'Signing in…'", fixture: "POST /admin/auth/login never answers", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost({ hold: true })], act: f3SignIn, after: "Signing in…" }),
  A32({ state: "admin-login-wrong-password", route: "/login", how: "POST answers 401: 'Invalid email or password.'", fixture: "POST 401", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(fail(401, "Unauthorized"))], act: f3SignIn, after: "Invalid email or password." }),
  A32({ state: "admin-login-rate-limited", route: "/login", how: "POST answers 429: 'Too many sign-in attempts. Please wait 15 minutes and try again.'", fixture: "POST 429", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(fail(429, "Too many requests"))], act: f3SignIn, after: "Too many attempts." }),
  A32({ state: "admin-login-server-error", route: "/login", how: "POST answers 500: 'Sign in failed (500). Please try again.'", fixture: "POST 500", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(fail(500, "Server error"))], act: f3SignIn, after: "Sign in failed (500). Please try again." }),
  A32({ state: "admin-login-two-factor-required-notice", route: "/login", how: "start-up refresh answers 401 with code admin_two_factor_enrolment_required: the 'Two-factor authentication is now required' banner above the form", fixture: "refresh 401 with the enrolment-required code", ready: "Two-factor authentication is now required", mocks: [post("/admin/auth/refresh", { status: 401, json: { message: "Two-factor enrolment required", code: "admin_two_factor_enrolment_required" } })] }),
  A32({ state: "admin-login-code-prompt", route: "/login", how: "login answers a two-factor challenge: 'Enter your authentication code' (six boxes)", fixture: "POST login { twoFactorRequired }", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_CHALLENGE)], act: f3Challenge, after: "Enter the 6-digit code from your authenticator app" }),
  A32({ state: "admin-login-code-filled", route: "/login", how: "six digits typed into the prompt, Sign in pressed, POST held: 'Checking…'", fixture: "POST login/two-factor never answers", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_CHALLENGE), f3CodePost({ hold: true })], act: f3Code, after: "Checking…" }),
  A32({ state: "admin-login-code-wrong", route: "/login", how: "code refused with two_factor_invalid_code: the red banner 'That code did not work…' and red cells", fixture: "POST login/two-factor 401 with code", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_CHALLENGE), f3CodePost(f3CodeFail(401, "two_factor_invalid_code"))], act: f3Code, after: "That code did not work. Check it and try again." }),
  A32({ state: "admin-login-code-locked", route: "/login", how: "429: 'Too many wrong codes' banner, input and button disabled", fixture: "POST login/two-factor 429 with two_factor_code_locked", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_CHALLENGE), f3CodePost(f3CodeFail(429, "two_factor_code_locked"))], act: f3Code, after: "Too many wrong codes" }),
  A32({ state: "admin-login-code-expired", route: "/login", how: "401 without the invalid-code code: 'Sign-in expired' with Back to sign in", fixture: "POST login/two-factor 401 two_factor_invalid_challenge", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_CHALLENGE), f3CodePost(f3CodeFail(401, "two_factor_invalid_challenge"))], act: f3Code, after: "Sign-in expired" }),
  A32({ state: "admin-login-code-error", route: "/login", how: "500: 'Something went wrong. Please try again.' banner", fixture: "POST login/two-factor 500", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_CHALLENGE), f3CodePost(f3CodeFail(500))], act: f3Code, after: "Something went wrong. Please try again." }),
  A32({ state: "admin-login-backup-code", route: "/login", how: "'Use a backup code instead' pressed: 'Enter a backup code' with a text field", fixture: "none", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_CHALLENGE)], act: async (pg) => { await f3Challenge(pg); await pg.getByRole("button", { name: "Use a backup code instead", exact: true }).click(); }, after: "Enter a backup code" }),
  A32({ state: "admin-login-enrol-loading", route: "/login", how: "login answers 'enrolment required', enrol/start held: 'Preparing your setup code…'", fixture: "POST enrol/start never answers", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_ENROL), post("/admin/auth/login/two-factor/enrol/start", { hold: true })], act: f3Enrol, after: "Preparing your setup code…" }),
  A32({ state: "admin-login-enrol-qr", route: "/login", how: "enrol/start answers a secret: 'Step 1 of 2' with the QR code", fixture: "secret JBSWY3DPEHPK3PXP (a well-known sample)", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_ENROL), F3_ENROL_START], act: f3Enrol, after: "Step 1 of 2" }),
  A32({ state: "admin-login-enrol-key", route: "/login", how: "'Can’t scan? Enter a setup key instead' pressed: the grouped key and Copy key", fixture: "same secret", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_ENROL), F3_ENROL_START], act: async (pg) => { await f3Enrol(pg); await pg.getByRole("button", { name: /Enter a setup key/ }).click(); }, after: "Enter the setup key" }),
  A32({ state: "admin-login-enrol-code", route: "/login", how: "Continue pressed: 'Step 2 of 2', 'Enter the 6-digit code'", fixture: "same secret", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_ENROL), F3_ENROL_START], act: f3EnrolCode, after: "Step 2 of 2" }),
  A32({ state: "admin-login-enrol-code-wrong", route: "/login", how: "a wrong code confirmed: the red banner", fixture: "POST enrol/confirm 401 two_factor_invalid_code", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_ENROL), F3_ENROL_START, post("/admin/auth/login/two-factor/enrol/confirm", f3CodeFail(401, "two_factor_invalid_code"))], act: f3EnrolSubmit, after: "That code did not work. Check it and try again." }),
  A32({ state: "admin-login-enrol-backup-codes", route: "/login", how: "code accepted: 'Save your backup codes' with 10 codes, the tick box and 'Continue to the Admin Console' (disabled until ticked)", fixture: "POST enrol/confirm 200 with a session and 10 invented codes", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_ENROL), F3_ENROL_START, post("/admin/auth/login/two-factor/enrol/confirm", ok({ accessToken: admJwt(ADM_ME, "superadmin"), accessTokenExpiresIn: 900, refreshTokenExpiresAt: "2027-01-19T00:00:00.000Z", admin: ADMIN_ME, backupCodes: F3_CODES }))], act: f3EnrolSubmit, after: "Save your backup codes" }),
  A32({ state: "admin-login-enrol-expired", route: "/login", how: "enrol/start answers 401 invalid challenge: 'Setup expired' with Back to sign in", fixture: "POST enrol/start 401", ready: F3_LOGIN_READY, mocks: [f3Out, f3LoginPost(F3_ENROL), post("/admin/auth/login/two-factor/enrol/start", f3CodeFail(401, "two_factor_invalid_challenge"))], act: async (pg) => { await f3SignIn(pg); }, after: "Setup expired" }),
];

// =====================================================================================================================
// ---- Reset password (/reset-password?token=...), signed out ----
// =====================================================================================================================
const F3_RESET_ROUTE = "/reset-password?token=sample-reset-token-0001";
const F3_RESET_READY = "Set a new password";
const f3ResetPost2 = (r: Resp | Handler) => post("/admin/auth/reset-password", r);
const f3ResetFill = (a: string, b: string) => async (pg: Page) => {
  await pg.getByLabel("New password", { exact: true }).fill(a);
  await pg.getByLabel("Confirm new password", { exact: true }).fill(b);
};
const f3ResetGo = f3Btn("Update password", true);
const F3_RESET_OK = f3ResetFill("a-new-long-passphrase-1", "a-new-long-passphrase-1");

const f3ResetStates: StateDef[] = [
  A32({ state: "admin-reset-password-form", route: F3_RESET_ROUTE, how: "the emailed link opened: 'Set a new password' with two fields and the 12-character rule", fixture: "token in the address (removed from the bar on load)", ready: F3_RESET_READY, mocks: [f3Out] }),
  A32({ state: "admin-reset-password-too-short", route: F3_RESET_ROUTE, how: "an 8-character password, Update password pressed", fixture: "none", ready: F3_RESET_READY, mocks: [f3Out], act: async (pg) => { await f3ResetFill("short-pw", "short-pw")(pg); await f3ResetGo(pg); }, after: "Your new password must be at least 12 characters." }),
  A32({ state: "admin-reset-password-mismatch", route: F3_RESET_ROUTE, how: "the two passwords differ", fixture: "none", ready: F3_RESET_READY, mocks: [f3Out], act: async (pg) => { await f3ResetFill("a-new-long-passphrase-1", "a-new-long-passphrase-2")(pg); await f3ResetGo(pg); }, after: "The new passwords don’t match." }),
  A32({ state: "admin-reset-password-submitting", route: F3_RESET_ROUTE, how: "valid passwords, POST held: 'Updating…'", fixture: "POST reset-password never answers", ready: F3_RESET_READY, mocks: [f3Out, f3ResetPost2({ hold: true })], act: async (pg) => { await F3_RESET_OK(pg); await f3ResetGo(pg); }, after: "Updating…" }),
  A32({ state: "admin-reset-password-refused-400", route: F3_RESET_ROUTE, how: "POST answers 400 (the server will not take that password): the too-short sentence, the form stays", fixture: "POST 400", ready: F3_RESET_READY, mocks: [f3Out, f3ResetPost2(fail(400, "Password too weak"))], act: async (pg) => { await F3_RESET_OK(pg); await f3ResetGo(pg); }, after: "Your new password must be at least 12 characters.", notes: "A 400 for any reason (a weak or common password) shows the 'at least 12 characters' sentence even when the password already has 12 or more." }),
  A32({ state: "admin-reset-password-rate-limited", route: F3_RESET_ROUTE, how: "POST answers 429: 'Too many attempts. Please wait a few minutes and try again.'", fixture: "POST 429", ready: F3_RESET_READY, mocks: [f3Out, f3ResetPost2(fail(429, "Too many requests"))], act: async (pg) => { await F3_RESET_OK(pg); await f3ResetGo(pg); }, after: "Too many attempts." }),
  A32({ state: "admin-reset-password-server-error", route: F3_RESET_ROUTE, how: "POST answers 500: 'Couldn’t change your password. Please try again.'", fixture: "POST 500", ready: F3_RESET_READY, mocks: [f3Out, f3ResetPost2(fail(500, "Server error"))], act: async (pg) => { await F3_RESET_OK(pg); await f3ResetGo(pg); }, after: "Couldn’t change your password." }),
  A32({ state: "admin-reset-password-success", route: F3_RESET_ROUTE, how: "POST answers 200: 'Your password has been changed. Sign in with your new password.' and a Sign in button", fixture: "POST 200", ready: F3_RESET_READY, mocks: [f3Out, f3ResetPost2(ok({ message: "Password updated" }))], act: async (pg) => { await F3_RESET_OK(pg); await f3ResetGo(pg); }, after: "Your password has been changed." }),
  A32({ state: "admin-reset-password-link-refused", route: F3_RESET_ROUTE, how: "POST answers 401 (bad, used or expired token): 'This link can't be used.' with Back to sign in", fixture: "POST 401", ready: F3_RESET_READY, mocks: [f3Out, f3ResetPost2(fail(401, "Invalid or expired token"))], act: async (pg) => { await F3_RESET_OK(pg); await f3ResetGo(pg); }, after: "This link can't be used." }),
  A32({ state: "admin-reset-password-no-token", route: "/reset-password", how: "the page opened with no token in the address: the same 'This link can't be used.' state at once", fixture: "none", ready: "This link can't be used.", mocks: [f3Out] }),
];

// ---------------------------------------------------------------------------------------------------------------------
const a32Frag3: StateDef[] = [
  ...f3ArticleStates,
  ...f3CategoryStates,
  ...f3AddRoleStates,
  ...f3EditStates,
  ...f3DelStates,
  ...f3CapsStates,
  ...f3ContestStates,
  ...f3CompStates,
  ...f3TourStates,
  ...f3InviteStates,
  ...f3InvitationStates,
  ...f3MediaStates,
  ...f3ProfileStates,
  ...f3LoginStates,
  ...f3ResetStates,
];

suite("a32-admin-frag3", () => {
  it("captures the admin forms and tools states", () => runAll(a32Frag3), 7200000);
});

// ---- A32-A fragment 4: tournament pages ----
// =========================================================================================================
// A32-A fragment 4: admin Tournaments (detail, entries, entry players, generate, schedule, standings, progression, add / edit match,
// age proofs queue and review). Reuses RT, RT_BASE, rtTournament, rtGet, rtStage, rtKnockout, rtCounts, RT_RUNNING, RT_FINISHED, RM, MPATH,
// rmDetail, KO, ENTERED, ADMIN_AS, seq, A32 from the runner above. Every declared name starts with f4 / F4.
// =========================================================================================================
const F4_ROUTE = `/tournaments/${RT}`;
const f4Click = (name: string) => async (pg: Page) => { await pg.getByRole("button", { name, exact: true }).click(); };
const f4DlgClick = (name: string) => async (pg: Page) => { await pg.getByRole("dialog").getByRole("button", { name, exact: true }).click(); };
const F4_BOTH = [1280, 640];

// ---- fixtures: tournaments ----
const f4Areas = (counts: boolean) => [
  { id: "a-n", name: "North", position: 0, entryCounts: counts ? rtCounts(2, 5) : rtCounts() },
  { id: "a-c", name: "Central", position: 1, entryCounts: counts ? rtCounts(1, 4) : rtCounts() },
  { id: "a-s", name: "South", position: 2, entryCounts: counts ? rtCounts(0, 3) : rtCounts() },
];
const f4Draft = (over: Record<string, unknown> = {}) => rtTournament({ status: "draft", registrationOpen: false, startDate: "2027-03-14", areas: f4Areas(false), entryCounts: rtCounts(), ...over });
const F4_OPEN = rtTournament();
const F4_REG_CLOSED = rtTournament({ registrationOpen: false, registrationClosedAt: "2026-12-10T10:00:00.000Z" });
const F4_CANCELLED = rtTournament({ status: "cancelled", registrationOpen: false, cancelledAt: "2026-12-12T10:00:00.000Z" });

const f4Detail = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma" | "route"> & { ready?: string | RegExp; route?: string; widths?: number[] }): StateDef => A32({ route: F4_ROUTE, ready: "Riverside Community Cup", ...def });

// ---- Tournament detail ----
const F4_START = (reply: Resp | Handler) => post(`${RT_BASE}/start`, reply);
const F4_CANCEL = (reply: Resp | Handler) => post(`${RT_BASE}/cancel`, reply);
const F4_OPEN_POST = (reply: Resp | Handler) => post(`${RT_BASE}/open`, reply);
const f4StartDlg = seq(f4Click("Start tournament"));
const f4CancelDlg = seq(f4Click("Cancel tournament"));
const f4Area = (n: number) => ({ id: `a-${n}`, name: `Area ${String(n).padStart(3, "0")}`, position: n - 1, entryCounts: rtCounts() });
const f4Switch = async (pg: Page) => { await pg.getByRole("switch", { name: "Show player names" }).click(); };
const f4Rename = (typed?: string) => async (pg: Page) => {
  await pg.getByRole("button", { name: "Rename North", exact: true }).click();
  const box = pg.getByLabel("New name for North", { exact: true });
  await box.waitFor();
  if (typed !== undefined) await box.fill(typed);
};
const f4PasteOpen = async (pg: Page) => {
  await pg.getByRole("button", { name: "Paste many", exact: true }).click();
  await pg.getByRole("dialog").getByLabel("Names", { exact: true }).fill("East\nWest\nCoastal\nNorth");
};
const f4StageName = (n: number, value: string) => async (pg: Page) => { await pg.getByLabel(`Name of stage ${n}`, { exact: true }).fill(value); };

const f4TournamentDetailStates: StateDef[] = [
  // ---- the page by status ----
  f4Detail({ state: "admin-tournament-detail-draft-ready", widths: F4_BOTH, how: "a draft with a start date, three areas (no entries yet) and two stages: Open enabled, areas and stages editable, 'Show player names' off", fixture: "Riverside Community Cup, draft, startDate 2027-03-14, areas North / Central / South, stages Group stage + Knockout; superadmin", mocks: [rtGet(f4Draft())], after: "Save start date" }),
  f4Detail({ state: "admin-tournament-detail-draft-blocked-all", how: "a draft with no start date, no areas and no stages: Open disabled and the callout lists all three reasons", fixture: "startDate null, areas [], stages []", mocks: [rtGet(f4Draft({ startDate: null, areas: [], stages: [] }))], after: "Open is not available yet", notes: "With no stages the Stage settings card is not drawn at all." }),
  f4Detail({ state: "admin-tournament-detail-draft-blocked-date-passed", how: "a draft whose start date has passed: the callout says 'The start date has passed. Choose a later one.'", fixture: "startDate 2026-12-01 (before the sandbox date 2026-12-19)", mocks: [rtGet(f4Draft({ startDate: "2026-12-01" }))], after: "The start date has passed." }),
  f4Detail({ state: "admin-tournament-detail-open-registration-open", widths: F4_BOTH, how: "open, registration open: Close registration, Start tournament and Cancel tournament; areas editable with entry counts; stages read-only", fixture: "status open, registrationOpen true, 12 approved + 3 submitted entries over three areas", mocks: [rtGet(F4_OPEN)], after: "Close registration" }),
  f4Detail({ state: "admin-tournament-detail-open-registration-closed", how: "open, registration closed: the pill reads 'Registration closed' and the button 'Reopen registration'", fixture: "status open, registrationOpen false", mocks: [rtGet(F4_REG_CLOSED)], after: "Reopen registration" }),
  f4Detail({ state: "admin-tournament-detail-running", how: "running: no status buttons, areas read-only ('This tournament is running, so nothing here can be changed.')", fixture: "RT_RUNNING", mocks: [rtGet(RT_RUNNING)], after: "so nothing here can be changed" }),
  f4Detail({ state: "admin-tournament-detail-finished", how: "finished: navy pill, no buttons, read-only areas", fixture: "RT_FINISHED", mocks: [rtGet(RT_FINISHED)], after: "so nothing here can be changed" }),
  f4Detail({ state: "admin-tournament-detail-cancelled", how: "cancelled: 'This tournament is cancelled. It cannot be reopened.'", fixture: "status cancelled", mocks: [rtGet(F4_CANCELLED)], after: "It cannot be reopened." }),
  f4Detail({ state: "admin-tournament-detail-moderator-view", how: "a moderator: the page is read-only (no buttons, no start-date field, no Show player names, no match settings cards)", fixture: "role moderator; open tournament", mocks: [...ADMIN_AS("moderator"), rtGet(F4_OPEN)], after: "Teams by area" }),
  f4Detail({ state: "admin-tournament-detail-editor-view", how: "an editor: can open, close, start and cancel and edit areas, but the Show player names and match settings cards are not drawn", fixture: "role editor; open tournament", mocks: [...ADMIN_AS("editor"), rtGet(F4_OPEN)], after: "Close registration" }),
  // ---- load states ----
  f4Detail({ state: "admin-tournament-detail-loading", how: "GET tournament held: 'Loading tournament…' under the back link", fixture: "never answers", ready: "Loading tournament…", mocks: [get(RT_BASE, { hold: true })] }),
  f4Detail({ state: "admin-tournament-detail-not-found", how: "GET tournament answers 404: 'Tournament not found.' and no retry", fixture: "404", ready: "Tournament not found.", mocks: [get(RT_BASE, fail(404, "Not found"))] }),
  f4Detail({ state: "admin-tournament-detail-load-error", how: "GET tournament answers 500: the API's words and a 'Try again' link-button", fixture: "500", ready: "Try again", mocks: [get(RT_BASE, fail(500, "Couldn’t load the tournament."))] }),
  // ---- status actions ----
  f4Detail({ state: "admin-tournament-detail-open-busy", how: "Open pressed on a ready draft, POST open held: every header button is disabled (there is no 'Working…' text on the page buttons)", fixture: "POST open never answers", mocks: [rtGet(f4Draft()), F4_OPEN_POST({ hold: true })], act: f4Click("Open"), notes: "The busy state is only the disabled look of the buttons; no label changes." }),
  f4Detail({ state: "admin-tournament-detail-open-refused", how: "Open pressed, POST open answers 409: the API's words in a red callout above the cards", fixture: "POST open 409", mocks: [rtGet(f4Draft()), F4_OPEN_POST(fail(409, "The start date must be in the future."))], act: f4Click("Open"), after: "The start date must be in the future." }),
  f4Detail({ state: "admin-tournament-detail-start-dialog", how: "Start tournament pressed: the confirmation dialog 'Start this tournament?'", fixture: "open tournament", mocks: [rtGet(F4_OPEN)], act: f4StartDlg, after: "Start this tournament?", viewportOnly: true }),
  f4Detail({ state: "admin-tournament-detail-start-busy", how: "start confirmed, POST start held: the dialog button reads 'Working…' and both buttons are disabled", fixture: "POST start never answers", mocks: [rtGet(F4_OPEN), F4_START({ hold: true })], act: seq(f4StartDlg, f4DlgClick("Start tournament")), after: "Working…", viewportOnly: true }),
  f4Detail({ state: "admin-tournament-detail-start-error", how: "start confirmed, POST start answers 409: the dialog closes and the API's words show as a red callout on the page", fixture: "POST start 409 (invented wording)", mocks: [rtGet(F4_OPEN), F4_START(fail(409, "This tournament can’t start until it has at least two approved teams."))], act: seq(f4StartDlg, f4DlgClick("Start tournament")), after: "can’t start until it has at least two approved teams", notes: "The dialog closes on an error and the message appears behind it on the page (no error inside the dialog)." }),
  f4Detail({ state: "admin-tournament-detail-cancel-dialog", how: "Cancel tournament pressed: the confirmation dialog 'Cancel this tournament?'", fixture: "open tournament", mocks: [rtGet(F4_OPEN)], act: f4CancelDlg, after: "Cancel this tournament?", viewportOnly: true }),
  f4Detail({ state: "admin-tournament-detail-cancel-busy", how: "cancel confirmed, POST cancel held: 'Working…'", fixture: "POST cancel never answers", mocks: [rtGet(F4_OPEN), F4_CANCEL({ hold: true })], act: seq(f4CancelDlg, f4DlgClick("Cancel tournament")), after: "Working…", viewportOnly: true }),
  f4Detail({ state: "admin-tournament-detail-cancel-error", how: "cancel confirmed, POST cancel answers 409: dialog closes, callout on the page", fixture: "POST cancel 409 (invented wording)", mocks: [rtGet(F4_OPEN), F4_CANCEL(fail(409, "This tournament has already finished."))], act: seq(f4CancelDlg, f4DlgClick("Cancel tournament")), after: "This tournament has already finished." }),
  // ---- start date ----
  f4Detail({ state: "admin-tournament-detail-start-date-edited", how: "the date input changed to 2027-04-01: 'Save start date' becomes enabled", fixture: "draft, startDate 2027-03-14", mocks: [rtGet(f4Draft())], act: async (pg) => { await pg.locator('input[type="date"]').fill("2027-04-01"); }, after: "Save start date" }),
  f4Detail({ state: "admin-tournament-detail-start-date-refused", how: "date changed, Save start date pressed, PATCH answers 400: the API's words in a callout", fixture: "PATCH tournament 400 (invented wording)", mocks: [rtGet(f4Draft()), patch(RT_BASE, fail(400, "The start date must be in the future."))], act: async (pg) => { await pg.locator('input[type="date"]').fill("2026-12-01"); await pg.getByRole("button", { name: "Save start date", exact: true }).click(); }, after: "The start date must be in the future." }),
  // ---- areas panel ----
  f4Detail({ state: "admin-tournament-detail-area-rename", how: "Rename pressed on North: the name becomes an input with Save and Cancel", fixture: "open tournament", mocks: [rtGet(F4_OPEN)], act: f4Rename(), after: "Cancel" }),
  f4Detail({ state: "admin-tournament-detail-area-rename-empty", how: "rename input emptied, Save pressed: 'Give this area a name.' under the row (no request)", fixture: "open tournament", mocks: [rtGet(F4_OPEN)], act: seq(f4Rename(""), f4Click("Save")), after: "Give this area a name." }),
  f4Detail({ state: "admin-tournament-detail-area-rename-duplicate", how: "rename to 'Central', Save pressed, PATCH area answers 409: the API's words under the row", fixture: "PATCH area 409 (invented wording)", mocks: [rtGet(F4_OPEN), patch(`${RT_BASE}/areas/a-n`, fail(409, "Another area is already called Central."))], act: seq(f4Rename("Central"), f4Click("Save")), after: "Another area is already called Central." }),
  f4Detail({ state: "admin-tournament-detail-area-delete-refused", how: "Delete North pressed on an area that has entries: DELETE answers 409, the words show under the row (no confirmation step)", fixture: "DELETE area 409 (invented wording)", mocks: [rtGet(F4_OPEN), m("DELETE", `${RT_BASE}/areas/a-n`, fail(409, "North has entries, so it can’t be deleted."))], act: f4Click("Delete North"), after: "North has entries, so it can’t be deleted.", notes: "Delete is one press with no 'are you sure' dialog." }),
  f4Detail({ state: "admin-tournament-detail-area-add-duplicate", how: "'North' typed in the add field and Add area pressed, POST areas answers 409: the API's words under the field", fixture: "POST areas 409 (invented wording)", mocks: [rtGet(F4_OPEN), post(`${RT_BASE}/areas`, fail(409, "An area called North already exists."))], act: async (pg) => { await pg.getByPlaceholder("Area name").fill("North"); await pg.getByRole("button", { name: "Add area", exact: true }).click(); }, after: "An area called North already exists." }),
  f4Detail({ state: "admin-tournament-detail-area-paste-dialog", how: "Paste many pressed and four lines typed (one repeats an existing area): '3 names found.'", fixture: "open tournament; text East / West / Coastal / North", mocks: [rtGet(F4_OPEN)], act: f4PasteOpen, after: "3 names found.", viewportOnly: true }),
  f4Detail({ state: "admin-tournament-detail-area-paste-busy", how: "'Add 3 names' pressed, POST areas held: the button reads 'Working…'", fixture: "POST areas never answers", mocks: [rtGet(F4_OPEN), post(`${RT_BASE}/areas`, { hold: true })], act: seq(f4PasteOpen, f4DlgClick("Add 3 names")), after: "Working…", viewportOnly: true }),
  f4Detail({ state: "admin-tournament-detail-area-paste-error", how: "'Add 3 names' pressed, POST areas answers 409: the API's words inside the dialog, which stays open", fixture: "POST areas 409 (invented wording)", mocks: [rtGet(F4_OPEN), post(`${RT_BASE}/areas`, fail(409, "An area called Coastal already exists."))], act: seq(f4PasteOpen, f4DlgClick("Add 3 names")), after: "An area called Coastal already exists.", viewportOnly: true }),
  f4Detail({ state: "admin-tournament-detail-areas-at-limit", how: "200 areas (the limit): the add field is disabled and 'A tournament can have at most 200 areas.'", fixture: "draft with 200 areas named Area 001 to Area 200", mocks: [rtGet(f4Draft({ areas: Array.from({ length: 200 }, (_, i) => f4Area(i + 1)) }))], after: "A tournament can have at most 200 areas.", notes: "A very tall page (200 rows)." }),
  // ---- stages panel (draft only) ----
  f4Detail({ state: "admin-tournament-detail-stage-edited", how: "stage 1 renamed: 'Save changes', 'Cancel' and 'Unsaved changes' appear on its card", fixture: "draft", mocks: [rtGet(f4Draft())], act: f4StageName(1, "Group phase"), after: "Unsaved changes" }),
  f4Detail({ state: "admin-tournament-detail-stage-name-empty", how: "stage 1 name emptied, Save changes pressed: 'Give this stage a name.' (no request)", fixture: "draft", mocks: [rtGet(f4Draft())], act: seq(f4StageName(1, ""), f4Click("Save changes")), after: "Give this stage a name." }),
  f4Detail({ state: "admin-tournament-detail-stage-save-refused", how: "stage 1 renamed and saved, PATCH stage answers 409: the API's words under that card", fixture: "PATCH stage 409 (invented wording)", mocks: [rtGet(f4Draft()), patch(`${RT_BASE}/stages/s-groups`, fail(409, "A stage with that name already exists."))], act: seq(f4StageName(1, "Knockout"), f4Click("Save changes")), after: "A stage with that name already exists." }),
  f4Detail({ state: "admin-tournament-detail-stage-add-card", how: "Add stage pressed: a new 'Stage 3' card with an empty name, Per area scope and Knockout format; the Add stage button is disabled", fixture: "draft with two stages", mocks: [rtGet(f4Draft())], act: f4Click("Add stage"), after: "Stage 3" }),
  f4Detail({ state: "admin-tournament-detail-stage-add-name-empty", how: "Add stage, then Save changes with no name: 'Give this stage a name.'", fixture: "draft", mocks: [rtGet(f4Draft())], act: seq(f4Click("Add stage"), f4Click("Save changes")), after: "Give this stage a name." }),
  f4Detail({ state: "admin-tournament-detail-stage-add-refused", how: "a new stage named and saved, POST stages answers 400: the API's words under the new card", fixture: "POST stages 400 (invented wording)", mocks: [rtGet(f4Draft()), post(`${RT_BASE}/stages`, fail(400, "A tournament can’t have two knockout stages in a row."))], act: seq(f4Click("Add stage"), f4StageName(3, "Plate"), f4Click("Save changes")), after: "can’t have two knockout stages in a row" }),
  f4Detail({ state: "admin-tournament-detail-stage-delete-refused", how: "Delete Knockout pressed, DELETE stage answers 409: the words under that card (no confirmation step)", fixture: "DELETE stage 409 (invented wording)", mocks: [rtGet(f4Draft()), m("DELETE", `${RT_BASE}/stages/s-ko`, fail(409, "This stage has fixtures, so it can’t be deleted."))], act: f4Click("Delete Knockout"), after: "This stage has fixtures, so it can’t be deleted." }),
  // ---- Show player names (superadmin / admin) ----
  f4Detail({ state: "admin-tournament-detail-player-names-on", how: "the Show player names switch on: the card says 'On. The public team page can show each team’s cleared players by username.'", fixture: "showPlayerNames true", mocks: [rtGet(rtTournament({ showPlayerNames: true }))], after: "On. The public team page" }),
  f4Detail({ state: "admin-tournament-detail-player-names-confirm", how: "the switch pressed while off: the dialog 'Show player names publicly?'", fixture: "showPlayerNames false", mocks: [rtGet(F4_OPEN)], act: f4Switch, after: "Show player names publicly?", viewportOnly: true }),
  f4Detail({ state: "admin-tournament-detail-player-names-confirm-busy", how: "confirmed, POST player-names held: the dialog button reads 'Working…'", fixture: "POST player-names never answers", mocks: [rtGet(F4_OPEN), post(`${RT_BASE}/player-names`, { hold: true })], act: seq(f4Switch, f4DlgClick("Show player names")), after: "Working…", viewportOnly: true }),
  f4Detail({ state: "admin-tournament-detail-player-names-error", how: "confirmed, POST player-names answers 403: the dialog closes and the API's words show as a callout inside the card", fixture: "POST player-names 403 (invented wording)", mocks: [rtGet(F4_OPEN), post(`${RT_BASE}/player-names`, fail(403, "Only a super admin or an admin can change this."))], act: seq(f4Switch, f4DlgClick("Show player names")), after: "Only a super admin or an admin can change this." }),
];

// ---- Entries ----
const F4_ENTRY_ROUTE = /^\/admin\/tournaments\/t-riverside\/entries(\?|$)/;
const f4Entry = (id: string, team: string, city: string, area: [string, string], status: string, org: [string | null, string | null] = ["Coach Dayo", "coach_dayo"], note: string | null = null) => ({
  id, status, teamId: `team-${id}`, teamName: team, city, organiserPublicName: org[0], organiserUsername: org[1], areaId: area[0], areaName: area[1],
  decisionNote: note, decidedAt: status === "submitted" ? null : "2026-12-08T10:00:00.000Z", createdAt: "2026-12-02T09:00:00.000Z",
});
const F4_ENTRIES = [
  f4Entry("e-ng", "Northgate Rovers", "Northgate", ["a-n", "North"], "approved", ["Coach Dayo", "coach_dayo"]),
  f4Entry("e-ms", "Millside United", "Millside", ["a-c", "Central"], "approved", ["Mrs Tolu", "tolu_manager"]),
  f4Entry("e-eb", "Eastbrook Athletic", "Eastbrook", ["a-n", "North"], "submitted", ["Femi B", "femi_b"]),
  f4Entry("e-ht", "Harbour Town", "Harbour", ["a-s", "South"], "approved", ["Kemi Gk", "kemi_gk"]),
  f4Entry("e-hw", "Hillcrest Wanderers", "Hillcrest", ["a-c", "Central"], "approved", [null, null]),
  f4Entry("e-lf", "Lakeside FC", "Lakeside", ["a-n", "North"], "rejected", ["Ade B", "ade_b"], "Squad list was incomplete: fewer than 11 players named."),
  f4Entry("e-sb", "Stonebridge Town", "Stonebridge", ["a-s", "South"], "withdrawn", ["Sam K", "sam_k"]),
  f4Entry("e-lg", "Saint Bartholomew’s Old Boys and Girls Football Club Under 17s", "Greater Riverside Metropolitan Borough", ["a-c", "Central"], "submitted", ["Organiser with a very long public name for the layout", "organiser_with_a_very_long_username_for_layout"]),
];
const f4EntryList = (items = F4_ENTRIES, next: string | null = null): Handler => (req) => {
  const s = req.url.searchParams.get("status");
  const a = req.url.searchParams.get("areaId");
  return ok({ items: items.filter((e) => (!s || e.status === s) && (!a || e.areaId === a)), nextCursor: next });
};
const f4EntryPaged: Handler = (req) => (req.url.searchParams.get("cursor") ? { hold: true } : ok({ items: F4_ENTRIES, nextCursor: "page-2" }));
const F4_ENTRIES_ROUTE = `${F4_ROUTE}/entries`;
const f4Ent = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma" | "route"> & { ready?: string | RegExp; route?: string; widths?: number[] }): StateDef => A32({ route: F4_ENTRIES_ROUTE, ready: "Riverside Community Cup", ...def });
const f4EntMocks = (reply: Resp | Handler = f4EntryList(), t: unknown = F4_OPEN) => [rtGet(t), get(F4_ENTRY_ROUTE, reply)];
const f4Reject = (team: string, note?: string) => async (pg: Page) => {
  await pg.getByRole("button", { name: `Reject ${team}`, exact: true }).click();
  await pg.getByRole("dialog").getByText("Reject this entry?").waitFor();
  if (note) await pg.getByRole("dialog").getByLabel("Note (optional)").fill(note);
};

const f4TournamentEntriesStates: StateDef[] = [
  f4Ent({ state: "admin-tournament-entries-populated", widths: F4_BOTH, how: "eight entries in four statuses: Approve / Reject on the two submitted, a Players link on approved ones, an organiser-less team ('Not available'), a rejected team with its note, one very long team and organiser name", fixture: "8 entries over North / Central / South; superadmin; tournament open", mocks: f4EntMocks(), after: "Northgate Rovers" }),
  f4Ent({ state: "admin-tournament-entries-load-more", how: "first page of 8 with a next cursor: '8 entries so far' and Load more", fixture: "nextCursor page-2", mocks: f4EntMocks(f4EntryList(F4_ENTRIES, "page-2")), after: "Load more" }),
  f4Ent({ state: "admin-tournament-entries-load-more-busy", how: "Load more pressed, the second page held: 'Loading entries…' under the table and the button is gone", fixture: "second page never answers", mocks: f4EntMocks(f4EntryPaged), act: f4Click("Load more"), after: "Loading entries…" }),
  f4Ent({ state: "admin-tournament-entries-load-more-error", how: "Load more pressed, second page answers 500: the red callout and 'Try again' above the table that stays", fixture: "second page 500", mocks: f4EntMocks((req) => (req.url.searchParams.get("cursor") ? fail(500, "Couldn’t load more entries.") : ok({ items: F4_ENTRIES, nextCursor: "page-2" }))), act: f4Click("Load more"), after: "Couldn’t load more entries.", notes: "'Try again' reloads from the first page (not the failed page)." }),
  f4Ent({ state: "admin-tournament-entries-filtered-area", route: `${F4_ENTRIES_ROUTE}?area=a-n`, how: "the North area filter on (as the Areas card links to it): three entries and a 'Clear filters' button", fixture: "areaId=a-n returns the 3 North entries", mocks: f4EntMocks(), after: "Clear filters" }),
  f4Ent({ state: "admin-tournament-entries-filtered-status", how: "Status select set to Rejected: the one rejected entry with its 'Note:' line and 'Clear filters'", fixture: "status=rejected returns Lakeside FC", mocks: f4EntMocks(), act: async (pg) => { await pg.locator("select").nth(1).selectOption("rejected"); }, after: "Note: Squad list was incomplete" }),
  f4Ent({ state: "admin-tournament-entries-empty", how: "no entries, no filter: 'No entries yet' / 'Entries appear here when a team organiser enters a team.'", fixture: "items []", mocks: f4EntMocks(ok({ items: [], nextCursor: null })), after: "No entries yet" }),
  f4Ent({ state: "admin-tournament-entries-empty-filtered", route: `${F4_ENTRIES_ROUTE}?area=a-s`, how: "a filter that returns nothing: 'No entries match' / 'Try different filters, or clear them.'", fixture: "areaId=a-s returns []", mocks: f4EntMocks(ok({ items: [], nextCursor: null })), after: "No entries match" }),
  f4Ent({ state: "admin-tournament-entries-loading", how: "GET entries held: 'Loading entries…'", fixture: "entries never answer", mocks: f4EntMocks({ hold: true }), after: "Loading entries…" }),
  f4Ent({ state: "admin-tournament-entries-error", how: "GET entries answers 500: the callout and 'Try again'", fixture: "entries 500", mocks: f4EntMocks(fail(500, "Couldn’t load the entries.")), after: "Couldn’t load the entries." }),
  f4Ent({ state: "admin-tournament-entries-approve-refused", how: "Approve pressed on Eastbrook Athletic, POST approve answers 409: the API's words in a callout above the (reloaded) table", fixture: "POST approve 409 (invented wording)", mocks: [...f4EntMocks(), post(`${RT_BASE}/entries/e-eb/approve`, fail(409, "This entry has already been decided."))], act: f4Click("Approve Eastbrook Athletic"), after: "This entry has already been decided." }),
  f4Ent({ state: "admin-tournament-entries-reject-dialog", how: "Reject pressed on Eastbrook Athletic: the dialog 'Reject this entry?' with team, city and area, an empty optional note and '0 / 300'", fixture: "submitted entry", mocks: f4EntMocks(), act: f4Reject("Eastbrook Athletic"), after: "Reject this entry?", viewportOnly: true }),
  f4Ent({ state: "admin-tournament-entries-reject-dialog-note", how: "a note typed in the reject dialog: the counter moves", fixture: "note 59 characters", mocks: f4EntMocks(), act: f4Reject("Eastbrook Athletic", "Squad list is incomplete. Please add at least eleven players."), after: "/ 300", viewportOnly: true }),
  f4Ent({ state: "admin-tournament-entries-reject-busy", how: "'Reject entry' pressed, POST reject held: the button reads 'Working…'", fixture: "POST reject never answers", mocks: [...f4EntMocks(), post(`${RT_BASE}/entries/e-eb/reject`, { hold: true })], act: seq(f4Reject("Eastbrook Athletic", "Squad list is incomplete."), f4DlgClick("Reject entry")), after: "Working…", viewportOnly: true }),
  f4Ent({ state: "admin-tournament-entries-reject-error", how: "'Reject entry' pressed, POST reject answers 409: the dialog closes and the API's words show as a callout above the table", fixture: "POST reject 409 (invented wording)", mocks: [...f4EntMocks(), post(`${RT_BASE}/entries/e-eb/reject`, fail(409, "This entry has already been decided."))], act: seq(f4Reject("Eastbrook Athletic"), f4DlgClick("Reject entry")), after: "This entry has already been decided.", notes: "The dialog closes on an error; the message is on the page behind it." }),
  f4Ent({ state: "admin-tournament-entries-moderator-view", how: "a moderator: the same table with no Approve or Reject buttons (the Players link stays on approved entries)", fixture: "role moderator", mocks: [...ADMIN_AS("moderator"), ...f4EntMocks()], after: "Northgate Rovers" }),
  f4Ent({ state: "admin-tournament-entries-coordinator-view", how: "a tournament coordinator: no Organiser column (lean table), no Approve / Reject, no Players link", fixture: "role tournament_coordinator", mocks: [...ADMIN_AS("tournament_coordinator"), ...f4EntMocks()], after: "Northgate Rovers", notes: "If the coordinator shell asks for an endpoint that is not mocked, it shows in the UNMOCKED list; the table itself only needs the two tournament reads." }),
  f4Ent({ state: "admin-tournament-entries-running-readonly", how: "a running tournament: entries are read-only (no Approve or Reject on the submitted rows, because decisions are only allowed in draft or open)", fixture: "RT_RUNNING; entries as the populated state", mocks: f4EntMocks(f4EntryList(), RT_RUNNING), after: "Eastbrook Athletic" }),
];

// ---- Entry players ----
const F4_CLEAR = ["cleared", "awaiting_age_proof", "awaiting_guardian", "awaiting_player_consent", "consent_withdrawn", "not_eligible", "removed"];
const f4Players = (list: Array<[string | null, string | null, string]>) => {
  const players = list.map(([publicName, username, clearance], i) => ({ playerId: `pl${i + 1}`, publicName, username, clearance }));
  const byClearance: Record<string, number> = Object.fromEntries(F4_CLEAR.map((c) => [c, players.filter((p) => p.clearance === c).length]));
  return { players, counts: { total: players.length, cleared: byClearance.cleared, byClearance } };
};
const F4_PLAYERS_PATH = `${RT_BASE}/entries/e-ng/players`;
const F4_PLAYERS_FULL = f4Players([
  ["skipper_9", "skipper_9", "cleared"], ["wing_back", "wing_back", "cleared"], ["keeper_1", "keeper_1", "cleared"], ["number_ten", "number_ten", "cleared"], ["left_mid", "left_mid", "cleared"], ["striker_7", "striker_7", "cleared"],
  ["late_joiner", "late_joiner", "awaiting_age_proof"], ["new_signing", "new_signing", "awaiting_age_proof"],
  ["young_winger", "young_winger", "awaiting_guardian"], ["sub_keeper", "sub_keeper", "awaiting_guardian"],
  ["quiet_defender", "quiet_defender", "awaiting_player_consent"],
  ["moved_away", "moved_away", "consent_withdrawn"],
  [null, null, "not_eligible"],
]);
const f4ToPlayers = async (pg: Page) => { await pg.getByRole("link", { name: "Players on the Northgate Rovers entry", exact: true }).click(); };
const f4Pl = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma" | "route"> & { ready?: string | RegExp; widths?: number[] }): StateDef => A32({ route: F4_ENTRIES_ROUTE, ready: "Northgate Rovers", ...def, how: `${def.how} (reached by pressing 'Players' on Northgate Rovers in the entries list, so the page gets the team name the way the product does)` });
const f4PlMocks = (reply: Resp | Handler, t: unknown = F4_OPEN) => [...f4EntMocks(f4EntryList(), t), get(F4_PLAYERS_PATH, reply)];

const f4EntryPlayersStates: StateDef[] = [
  f4Pl({ state: "admin-entry-players-populated", how: "thirteen players: six cleared, two awaiting age proof, two awaiting guardian, one awaiting player, one consent withdrawn and one 'Unnamed player' that can’t play; the count tiles show only non-zero extras", fixture: "13 players over five clearance values", mocks: f4PlMocks(ok(F4_PLAYERS_FULL)), act: f4ToPlayers, after: "Players on this entry" }),
  f4Pl({ state: "admin-entry-players-empty", how: "no players: the four standard tiles read 0 and 'No players on this entry yet'", fixture: "players [], all counts 0", mocks: f4PlMocks(ok(f4Players([]))), act: f4ToPlayers, after: "No players on this entry yet" }),
  f4Pl({ state: "admin-entry-players-loading", how: "GET players held: 'Loading players…'", fixture: "never answers", mocks: f4PlMocks({ hold: true }), act: f4ToPlayers, after: "Loading players…" }),
  f4Pl({ state: "admin-entry-players-error", how: "GET players answers 500: the API's words and 'Try again'", fixture: "players 500", mocks: f4PlMocks(fail(500, "We couldn’t load the players.")), act: f4ToPlayers, after: "We couldn’t load the players." }),
  f4Pl({ state: "admin-entry-players-not-found", how: "GET players answers 404: 'This entry was not found.' (no retry)", fixture: "players 404", mocks: f4PlMocks(fail(404, "Not found")), act: f4ToPlayers, after: "This entry was not found." }),
  A32({ state: "admin-entry-players-coordinator-no-access", route: `${F4_ENTRIES_ROUTE}/e-ng/players`, how: "a tournament coordinator opens the players URL directly: the Console's 'no access' page", fixture: "role tournament_coordinator", ready: "You don’t have access to this page", mocks: [...ADMIN_AS("tournament_coordinator")] }),
];

// ---- Shared tournament frame (generate, schedule, standings, progression, add / edit match all load the tournament the same way) ----
const F4_GEN_ROUTE = `${F4_ROUTE}/generate`;
const f4TournamentFrameStates: StateDef[] = [
  A32({ state: "admin-tournament-frame-loading", route: F4_GEN_ROUTE, how: "GET tournament held on a match screen (Generate fixtures shown): 'Loading tournament…' under the back link. The same frame serves Schedule, Standings, Progression, Add and Edit match.", fixture: "never answers", ready: "Loading tournament…", mocks: [get(RT_BASE, { hold: true })] }),
  A32({ state: "admin-tournament-frame-not-found", route: F4_GEN_ROUTE, how: "GET tournament answers 404 on a match screen: 'Tournament not found.' with no retry", fixture: "404", ready: "Tournament not found.", mocks: [get(RT_BASE, fail(404, "Not found"))] }),
  A32({ state: "admin-tournament-frame-error", route: F4_GEN_ROUTE, how: "GET tournament answers 500 on a match screen: the callout and 'Try again'", fixture: "500", ready: "Try again", mocks: [get(RT_BASE, fail(500, "Couldn’t load the tournament."))] }),
];

// ---- Generate fixtures ----
const F4_GEN_BASE = `${RT_BASE}/stages/s-groups`;
const F4_TEAMS: Record<string, string[]> = { North: ["Northgate Rovers", "Eastbrook Athletic", "Lakeside FC", "Highfield Town"], Central: ["Millside United", "Hillcrest Wanderers", "Riverbank Albion", "Castle Park"] };
const f4GenMatches = (teams: string[], group: string) => {
  const [a, b, c, d] = teams;
  const pairs: Array<[string, string, number]> = [[a, b, 1], [c, d, 1], [a, c, 2], [b, d, 2], [a, d, 3], [b, c, 3]];
  return pairs.map(([h, w, round], i) => ({ matchNumber: i + 1, groupLabel: group, round, roundLabel: null, tieNumber: null, leg: null, mustHaveWinner: false, home: { entryId: `g-${h}`, teamName: h, slot: null }, away: { entryId: `g-${w}`, teamName: w, slot: null } }));
};
const f4GenOne = (preview: boolean, area = "North", over: Record<string, unknown> = {}) => ({
  preview, stageId: "s-groups", areaId: area === "North" ? "a-n" : "a-c", format: "groups_knockout", seed: null, replaced: 0,
  summary: { entries: 4, matches: 6, rounds: 3, byes: 0, groups: [4], qualifiers: 2, knockoutSize: null },
  matches: f4GenMatches(F4_TEAMS[area], "Group A"), ...over,
});
const f4GenAll = (preview: boolean) => ({
  preview, stageId: "s-groups", matches: 12,
  areas: [
    { ...f4GenOne(preview, "North"), areaName: "North", ok: true },
    { ...f4GenOne(preview, "Central"), areaName: "Central", ok: true },
    { areaId: "a-s", areaName: "South", ok: false, code: "fixtures_too_few_entries", message: "South has only one approved team, so there is nothing to draw." },
  ],
});
const F4_KO_ONE = {
  preview: true, stageId: "s-ko", areaId: null, format: "knockout", seed: null, replaced: 0,
  summary: { entries: 8, matches: 7, rounds: 3, byes: 0, groups: [], qualifiers: null, knockoutSize: 8 },
  matches: [
    { matchNumber: 1, groupLabel: null, round: 1, roundLabel: "Quarter-final", tieNumber: 1, leg: null, mustHaveWinner: true, home: { entryId: null, teamName: null, slot: "Group A, 1st" }, away: { entryId: null, teamName: null, slot: "Group B, 2nd" } },
    { matchNumber: 2, groupLabel: null, round: 1, roundLabel: "Quarter-final", tieNumber: 2, leg: null, mustHaveWinner: true, home: { entryId: null, teamName: null, slot: "Group B, 1st" }, away: { entryId: null, teamName: null, slot: "Group A, 2nd" } },
    { matchNumber: 5, groupLabel: null, round: 2, roundLabel: "Semi-final", tieNumber: 1, leg: null, mustHaveWinner: true, home: { entryId: null, teamName: null, slot: "Winner of match 1" }, away: { entryId: null, teamName: null, slot: "Winner of match 2" } },
    { matchNumber: 7, groupLabel: null, round: 3, roundLabel: "Final", tieNumber: 1, leg: null, mustHaveWinner: true, home: { entryId: null, teamName: null, slot: "Winner of match 5" }, away: { entryId: null, teamName: null, slot: "Winner of match 6" } },
  ],
};
const F4_GEN_ALL_PATH = `${F4_GEN_BASE}/generate-all`;
const F4_GEN_ONE_PATH = `${F4_GEN_BASE}/generate`;
const F4_FRESH = rtTournament({ registrationOpen: false, registrationClosedAt: "2026-12-10T10:00:00.000Z" });
const f4Gen = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma" | "route"> & { ready?: string | RegExp; route?: string; widths?: number[] }): StateDef => A32({ route: F4_GEN_ROUTE, ready: "Preview shows the draw without saving it.", ...def });
const f4Preview = f4Click("Preview");
/** A field inside <label class="ct-field"> by its caption span (getByLabel(exact) misses a label that also wraps a select's option text). */
const f4Field = (pg: Page, caption: string) => pg.locator("label.ct-field").filter({ has: pg.locator("span.ct-field__label", { hasText: new RegExp(`^${caption.replace(/[\\()]/g, "\\$&")}$`) }) }).locator("select, input, textarea").first();
const f4Seed = (text: string) => async (pg: Page) => { await f4Field(pg, "Seed (optional)").fill(text); };

const f4GenerateFixturesStates: StateDef[] = [
  f4Gen({ state: "admin-generate-form", how: "the form before any preview: stage, 'Every area', seed; Preview enabled, Generate fixtures disabled", fixture: "group stage (per area) and knockout stage; superadmin", mocks: [rtGet(F4_FRESH)] }),
  f4Gen({ state: "admin-generate-no-stages", how: "a tournament with no stages: 'No stages yet' / 'A stage must be added to the tournament before fixtures can be drawn.'", fixture: "stages []", ready: "No stages yet", mocks: [rtGet(rtTournament({ stages: [] }))] }),
  f4Gen({ state: "admin-generate-preview-all-areas", how: "Preview pressed with 'Every area': North and Central drawn, South refused inside the list", fixture: "POST generate-all (preview) answers two areas ok and one not ok", mocks: [rtGet(F4_FRESH), post(F4_GEN_ALL_PATH, ok(f4GenAll(true)))], act: f4Preview, after: "12 matches in all." }),
  f4Gen({ state: "admin-generate-preview-one-area", how: "North chosen, Preview pressed: summary line and the six pairings", fixture: "POST generate (preview) for a-n", mocks: [rtGet(F4_FRESH), post(F4_GEN_ONE_PATH, ok(f4GenOne(true)))], act: async (pg) => { await f4Field(pg, "Area").selectOption({ label: "North" }); await f4Preview(pg); }, after: "Groups of 4" }),
  f4Gen({ state: "admin-generate-preview-knockout", how: "the Knockout stage chosen (overall, so no area select), Preview pressed: the bracket with waiting slots such as 'Group A, 1st'", fixture: "POST generate (preview) for s-ko", mocks: [rtGet(F4_FRESH), post(`${RT_BASE}/stages/s-ko/generate`, ok(F4_KO_ONE))], act: async (pg) => { await pg.locator("select").first().selectOption("s-ko"); await f4Preview(pg); }, after: "Knockout field of 8", notes: "The fixture lists matches 1, 2, 5 and 7 only (a trimmed bracket) to show slots, not a full draw." }),
  f4Gen({ state: "admin-generate-preview-busy", how: "Preview pressed, POST held: the Preview button reads 'Working…'", fixture: "generate-all never answers", mocks: [rtGet(F4_FRESH), post(F4_GEN_ALL_PATH, { hold: true })], act: f4Preview, after: "Working…" }),
  f4Gen({ state: "admin-generate-applied", how: "Preview then Generate fixtures: 'Fixtures saved.' with 'View matches' and 'schedule them' links and 'Saved fixtures'", fixture: "generate-all answers preview flag per request", mocks: [rtGet(F4_FRESH), post(F4_GEN_ALL_PATH, (req) => ok(f4GenAll(!!req.body?.preview === true)))], act: seq(f4Preview, f4Click("Generate fixtures")), after: "Fixtures saved." }),
  f4Gen({ state: "admin-generate-replace-dialog", how: "Preview pressed, POST answers 409 fixtures_exist: the dialog 'Replace the existing fixtures?'", fixture: "generate-all 409 code fixtures_exist", mocks: [rtGet(F4_FRESH), post(F4_GEN_ALL_PATH, { status: 409, json: { message: "Fixtures already exist for this stage.", code: "fixtures_exist" } })], act: f4Preview, after: "Replace the existing fixtures?", viewportOnly: true }),
  f4Gen({ state: "admin-generate-replace-busy", how: "Replace fixtures pressed, the repeat POST held: 'Working…' in the dialog", fixture: "first POST 409 fixtures_exist, repeat with replace held", mocks: [rtGet(F4_FRESH), post(F4_GEN_ALL_PATH, (req) => (req.body?.replace ? { hold: true } : { status: 409, json: { message: "Fixtures already exist for this stage.", code: "fixtures_exist" } }))], act: seq(f4Preview, f4DlgClick("Replace fixtures")), after: "Working…", viewportOnly: true }),
  f4Gen({ state: "admin-generate-refused-replace-blocked", how: "Replace fixtures pressed, the repeat POST answers 409 fixtures_replace_blocked: titled 'Results already exist, so the fixtures cannot be replaced' and the API's words", fixture: "first 409 fixtures_exist, repeat 409 fixtures_replace_blocked (invented wording)", mocks: [rtGet(F4_FRESH), post(F4_GEN_ALL_PATH, (req) => (req.body?.replace ? { status: 409, json: { message: "Eleven matches in this stage already have a result.", code: "fixtures_replace_blocked" } } : { status: 409, json: { message: "Fixtures already exist for this stage.", code: "fixtures_exist" } }))], act: seq(f4Preview, f4DlgClick("Replace fixtures")), after: "Results already exist, so the fixtures cannot be replaced" }),
  f4Gen({ state: "admin-generate-refused-too-few", how: "Preview pressed, POST answers 409 fixtures_too_few_entries: titled 'There are fewer than two teams to draw'", fixture: "generate-all 409 (invented wording)", mocks: [rtGet(F4_FRESH), post(F4_GEN_ALL_PATH, { status: 409, json: { message: "Only one team has been approved.", code: "fixtures_too_few_entries" } })], act: f4Preview, after: "There are fewer than two teams to draw" }),
  f4Gen({ state: "admin-generate-refused-no-code", how: "Preview pressed, POST answers 500 with no code: just the API's words in a callout", fixture: "generate-all 500", mocks: [rtGet(F4_FRESH), post(F4_GEN_ALL_PATH, fail(500, "Couldn’t draw the fixtures."))], act: f4Preview, after: "Couldn’t draw the fixtures." }),
  f4Gen({ state: "admin-generate-seed-invalid", how: "'bad!' typed in Seed: 'Use letters, numbers, spaces and . : - only.' and both buttons disabled", fixture: "seed 'bad!'", mocks: [rtGet(F4_FRESH)], act: f4Seed("bad!"), after: "Use letters, numbers, spaces and . : - only." }),
  f4Gen({ state: "admin-generate-finished", how: "a finished tournament: 'This tournament is finished' notice and the form in a disabled fieldset", fixture: "RT_FINISHED", mocks: [rtGet(RT_FINISHED)], after: "This tournament is finished" }),
  f4Gen({ state: "admin-generate-role-no-access", how: "an editor opens the page: 'Your role cannot generate fixtures.' (no form)", fixture: "role editor", ready: "Your role cannot generate fixtures.", mocks: [...ADMIN_AS("editor"), rtGet(F4_FRESH)] }),
];

// ---- Schedule ----
const F4_SCHED_ROUTE = `${F4_ROUTE}/schedule`;
const F4_SCHED_PATH = `${RT_BASE}/matches/schedule`;
const F4_TIMES = ["10:00", "10:00", "11:30", "11:30", "13:00", "13:00", "14:30", "14:30"];
const f4Placed = (preview: boolean, unplaced: Array<{ id: string; matchNumber: number; reason: string }> = []) => ({
  preview, stageId: "s-groups", areaId: null, timezone: "Europe/London",
  placed: F4_TIMES.map((t, i) => ({ id: `sm${i + 1}`, matchNumber: i + 1, scheduledAt: `2027-03-14T${t}:00.000Z`, venueName: i % 2 === 0 ? "Riverside Park" : "Millside Ground" })),
  unplaced,
});
const F4_UNPLACED = [{ id: "sm9", matchNumber: 9, reason: "No ground is free before 18:00." }, { id: "sm10", matchNumber: 10, reason: "No ground is free before 18:00." }];
const f4Sch = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma" | "route"> & { ready?: string | RegExp; widths?: number[] }): StateDef => A32({ route: F4_SCHED_ROUTE, ready: "When and where", ...def });
const f4SchFill = async (pg: Page) => {
  await pg.locator('input[type="datetime-local"]').fill("2027-03-14T10:00");
  await pg.locator("textarea").fill("Riverside Park\nMillside Ground");
};
const f4SchPreview = seq(f4SchFill, f4Click("Preview"));

const f4ScheduleStates: StateDef[] = [
  f4Sch({ state: "admin-schedule-form-empty", how: "the form before anything is typed: interval 90 and 1 at once, Preview and Apply schedule disabled", fixture: "group stage first; superadmin", mocks: [rtGet(F4_FRESH)] }),
  f4Sch({ state: "admin-schedule-form-filled", how: "first kick-off typed, two grounds typed: Preview enabled, Apply schedule still disabled", fixture: "2027-03-14T10:00; Riverside Park, Millside Ground", mocks: [rtGet(F4_FRESH)], act: f4SchFill, after: "Preview" }),
  f4Sch({ state: "admin-schedule-preview", how: "Preview pressed: eight placed matches in the tournament's zone and two 'Not placed' with the API's reason", fixture: "POST matches/schedule (preview) 8 placed, 2 unplaced (invented wording)", mocks: [rtGet(F4_FRESH), post(F4_SCHED_PATH, ok(f4Placed(true, F4_UNPLACED)))], act: f4SchPreview, after: "could not be placed" }),
  f4Sch({ state: "admin-schedule-preview-all-placed", how: "Preview pressed, every match placed: no 'Not placed' block", fixture: "8 placed, none unplaced", mocks: [rtGet(F4_FRESH), post(F4_SCHED_PATH, ok(f4Placed(true)))], act: f4SchPreview, after: "8 matches placed" }),
  f4Sch({ state: "admin-schedule-applied", how: "Preview then Apply schedule: 'Schedule applied' and 'Back to the matches'", fixture: "the POST answers preview flag per request", mocks: [rtGet(F4_FRESH), post(F4_SCHED_PATH, (req) => ok(f4Placed(!!req.body?.preview === true)))], act: seq(f4SchPreview, f4Click("Apply schedule")), after: "Schedule applied" }),
  f4Sch({ state: "admin-schedule-refused", how: "Preview pressed, POST answers 409: the API's words in a callout", fixture: "POST schedule 409 (invented wording)", mocks: [rtGet(F4_FRESH), post(F4_SCHED_PATH, fail(409, "Matches that already have a result can’t be rescheduled."))], act: f4SchPreview, after: "can’t be rescheduled" }),
  f4Sch({ state: "admin-schedule-interval-invalid", how: "'0' typed in 'Minutes between kick-offs': 'Enter 1 to 1440.' and the buttons disabled", fixture: "interval 0", mocks: [rtGet(F4_FRESH)], act: async (pg) => { await pg.getByLabel("Minutes between kick-offs", { exact: true }).fill("0"); }, after: "Enter 1 to 1440." }),
  f4Sch({ state: "admin-schedule-finished", how: "a finished tournament: the notice and a disabled form", fixture: "RT_FINISHED", mocks: [rtGet(RT_FINISHED)], after: "This tournament is finished" }),
  f4Sch({ state: "admin-schedule-role-no-access", how: "a moderator opens the page: 'Your role cannot schedule matches.'", fixture: "role moderator", ready: "Your role cannot schedule matches.", mocks: [...ADMIN_AS("moderator"), rtGet(F4_FRESH)] }),
];

// ---- Standings ----
const F4_STAND_ROUTE = `${F4_ROUTE}/standings`;
const F4_STAND_PATH = /^\/admin\/tournaments\/t-riverside\/stages\/[^/]+\/standings(\?|$)/;
const f4Row = (position: number, id: string, name: string, p: number, w: number, d: number, l: number, gf: number, ga: number, pts: number, form: Array<"W" | "D" | "L">, over: Record<string, unknown> = {}) => ({
  entryId: id, teamId: `team-${id}`, withdrawn: false, manualOrder: false, position, teamName: name, areaName: "North", played: p, won: w, drawn: d, lost: l,
  goalsFor: gf, goalsAgainst: ga, goalDifference: gf - ga, points: pts, form, tiedUnresolved: false, ...over,
});
const F4_GROUP_A = [
  f4Row(1, "e-ng", "Northgate Rovers", 3, 2, 1, 0, 6, 2, 7, ["W", "D", "W"]),
  f4Row(2, "e-eb", "Eastbrook Athletic", 3, 2, 0, 1, 5, 3, 6, ["W", "L", "W"]),
  f4Row(3, "e-hc", "Hillcrest Wanderers", 3, 1, 0, 2, 3, 5, 3, ["L", "W", "L"]),
  f4Row(4, "e-lf", "Lakeside FC", 3, 0, 1, 2, 2, 6, 1, ["L", "D", "L"]),
];
const F4_GROUP_B = [
  f4Row(1, "e-ms", "Millside United", 3, 3, 0, 0, 7, 1, 9, ["W", "W", "W"]),
  f4Row(2, "e-ht", "Harbour Town", 3, 1, 1, 1, 4, 4, 4, ["D", "W", "L"]),
  f4Row(3, "e-sb", "Stonebridge Town", 3, 1, 1, 1, 3, 3, 4, ["L", "D", "W"]),
  f4Row(4, "e-oj", "Oakfield Juniors", 3, 0, 0, 3, 1, 7, 0, ["L", "L", "L"]),
];
const f4Standings = (over: Record<string, unknown> = {}) => ({
  stageId: "s-groups", areaId: "a-n", settings: { pointsWin: 3, pointsDraw: 1, pointsLoss: 0, tieBreakers: ["goal_difference", "goals_for"], walkoverScore: 3 },
  excludeWithdrawn: false, tables: [{ groupLabel: "Group A", rows: F4_GROUP_A }, { groupLabel: "Group B", rows: F4_GROUP_B }], unresolvedTies: [], nextCursor: null, ...over,
});
const F4_TIED = f4Standings({
  tables: [{ groupLabel: "Group A", rows: F4_GROUP_A }, { groupLabel: "Group B", rows: [F4_GROUP_B[0], { ...F4_GROUP_B[1], tiedUnresolved: true }, { ...F4_GROUP_B[2], position: 2, tiedUnresolved: true }, F4_GROUP_B[3]] }],
  unresolvedTies: [{ groupLabel: "Group B", fromPosition: 2, entryIds: ["e-ht", "e-sb"] }],
});
const f4Stand = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma" | "route"> & { ready?: string | RegExp; route?: string; widths?: number[] }): StateDef => A32({ route: F4_STAND_ROUTE, ready: "Standings", ...def });
const f4StandMocks = (reply: Resp | Handler, t: unknown = RT_RUNNING) => [rtGet(t), get(F4_STAND_PATH, reply)];
const f4PickNorth = async (pg: Page) => { await f4Field(pg, "Area").selectOption({ label: "North" }); };
const f4SetOrder = seq(f4PickNorth, async (pg: Page) => { await pg.getByRole("button", { name: "Set order for Harbour Town" }).click(); await pg.getByRole("dialog").getByText("Set the order in Group B").waitFor(); });
const F4_ORDER_PATH = `${F4_GEN_BASE}/standings-order`;
const F4_LEAGUE = rtTournament({ status: "running", registrationOpen: false, stages: [rtStage({ id: "s-league", name: "League", scope: "overall", format: "round_robin", status: "running" })] });

const f4StandingsStates: StateDef[] = [
  f4Stand({ state: "admin-standings-choose-area", how: "the group stage is per area, so nothing loads until an area is chosen: 'Choose a area to see its table.'", fixture: "RT_RUNNING; no standings request is made", mocks: f4StandMocks(ok(f4Standings())), after: "to see its table.", notes: "The sentence is built from the tournament's own word for an area: with the default 'Area' it reads 'Choose a area' (a/an is not handled)." }),
  f4Stand({ state: "admin-standings-populated", widths: F4_BOTH, how: "North chosen: two group tables, the first two in each group shaded as going through, the points note and 'The first 2 in each group go through.'", fixture: "Group A and Group B, four teams each", mocks: f4StandMocks(ok(f4Standings())), act: f4PickNorth, after: "Group B", notes: "At 640 the GF, GA (and Form below 1024) columns are hidden and 'GF, GA and Form show on a wider screen.' appears." }),
  f4Stand({ state: "admin-standings-ties-unresolved", how: "two teams level in Group B: the amber note 'Teams are level and nobody has set their order.', the 'Tie unresolved' chip, '2=' positions and a 'Set order' button on each", fixture: "unresolvedTies one set; Harbour Town and Stonebridge Town both 2=", mocks: f4StandMocks(ok(F4_TIED)), act: f4PickNorth, after: "Tie unresolved" }),
  f4Stand({ state: "admin-standings-tie-dialog", how: "Set order pressed: the dialog 'Set the order in Group B' with the two level teams and up / down arrows", fixture: "as ties-unresolved", mocks: f4StandMocks(ok(F4_TIED)), act: f4SetOrder, after: "Set the order in Group B", viewportOnly: true }),
  f4Stand({ state: "admin-standings-tie-dialog-saving", how: "Save order pressed, PUT standings-order held: the button reads 'Saving…'", fixture: "PUT never answers", mocks: [...f4StandMocks(ok(F4_TIED)), m("PUT", F4_ORDER_PATH, { hold: true })], act: seq(f4SetOrder, f4DlgClick("Save order")), after: "Saving…", viewportOnly: true }),
  f4Stand({ state: "admin-standings-tie-dialog-error", how: "Save order pressed, PUT answers 409: the API's words inside the dialog, which stays open", fixture: "PUT 409 (invented wording)", mocks: [...f4StandMocks(ok(F4_TIED)), m("PUT", F4_ORDER_PATH, fail(409, "These teams are no longer level."))], act: seq(f4SetOrder, f4DlgClick("Save order")), after: "These teams are no longer level.", viewportOnly: true }),
  f4Stand({ state: "admin-standings-withdrawn-manual", how: "a withdrawn team (' (withdrawn)'), a hand-set order (' · set by hand') and the line 'Withdrawn teams are left out of the tables.'", fixture: "one row withdrawn, one manualOrder, excludeWithdrawn true", mocks: f4StandMocks(ok(f4Standings({ excludeWithdrawn: true, tables: [{ groupLabel: "Group A", rows: [F4_GROUP_A[0], { ...F4_GROUP_A[1], manualOrder: true }, { ...F4_GROUP_A[2], withdrawn: true }, F4_GROUP_A[3]] }] }))), act: f4PickNorth, after: "(withdrawn)" }),
  f4Stand({ state: "admin-standings-load-more", how: "a next cursor: a 'Load more' button under the tables", fixture: "nextCursor t2", mocks: f4StandMocks(ok(f4Standings({ nextCursor: "t2" }))), act: f4PickNorth, after: "Load more", notes: "Pressing Load more shows no busy text while it loads (the 'Loading standings…' line is only drawn when no table is shown)." }),
  f4Stand({ state: "admin-standings-league-overall", how: "a round-robin stage over the whole tournament: no area select, one table with no group heading, no 'go through' shading", fixture: "one stage League, scope overall, format round_robin", mocks: f4StandMocks(ok(f4Standings({ stageId: "s-league", areaId: null, tables: [{ groupLabel: null, rows: [...F4_GROUP_A, ...F4_GROUP_B].sort((a: any, b: any) => b.points - a.points).map((r, i) => ({ ...r, position: i + 1 })) }] })), F4_LEAGUE), after: "Points: 3 for a win" }),
  f4Stand({ state: "admin-standings-empty", how: "North chosen but no table yet: 'No table yet' / 'A table appears once fixtures exist for this stage.'", fixture: "tables []", mocks: f4StandMocks(ok(f4Standings({ tables: [] }))), act: f4PickNorth, after: "No table yet" }),
  f4Stand({ state: "admin-standings-loading", how: "North chosen, GET standings held: 'Loading standings…'", fixture: "never answers", mocks: f4StandMocks({ hold: true }), act: f4PickNorth, after: "Loading standings…" }),
  f4Stand({ state: "admin-standings-error", how: "North chosen, GET standings answers 500: the callout, and no retry control", fixture: "standings 500", mocks: f4StandMocks(fail(500, "Couldn’t load the standings.")), act: f4PickNorth, after: "Couldn’t load the standings.", notes: "No 'Try again' on this page; the admin has to change the area and back, or reload." }),
  f4Stand({ state: "admin-standings-forbidden", how: "a moderator: GET standings answers 403, shown in the callout", fixture: "role moderator; standings 403 (invented wording)", mocks: [...ADMIN_AS("moderator"), ...f4StandMocks(fail(403, "Your role can’t see standings."))], act: f4PickNorth, after: "Your role can’t see standings." }),
  f4Stand({ state: "admin-standings-no-tables", how: "a tournament with only a knockout stage: 'No tables' / 'This tournament has no group or league stage…'", fixture: "stages [knockout]", ready: "No tables", mocks: [rtGet(rtTournament({ status: "running", registrationOpen: false, stages: [rtKnockout()] }))] }),
];

// ---- Progression ----
const F4_PROG_ROUTE = `${F4_ROUTE}/progression?stage=s-groups&area=a-n`;
const F4_PROG_PATH = `${F4_GEN_BASE}/progression`;
const f4Progress = (preview: boolean) => ({
  preview, stageId: "s-groups", areaId: "a-n", slotsFilled: 8,
  advances: [
    { entryId: "e-ng", teamName: "Northgate Rovers", groupLabel: "Group A", fromPosition: 1, kind: "place" },
    { entryId: "e-eb", teamName: "Eastbrook Athletic", groupLabel: "Group A", fromPosition: 2, kind: "place" },
    { entryId: "e-ms", teamName: "Millside United", groupLabel: "Group B", fromPosition: 1, kind: "place" },
    { entryId: "e-ht", teamName: "Harbour Town", groupLabel: "Group B", fromPosition: 2, kind: "place" },
    { entryId: "e-hc", teamName: "Hillcrest Wanderers", groupLabel: null, fromPosition: 3, kind: "best" },
  ],
});
const f4Prog = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma" | "route"> & { ready?: string | RegExp; route?: string; widths?: number[] }): StateDef => A32({ route: F4_PROG_ROUTE, ready: "Apply progression", ...def });
const f4Blocked = (code: string, message: string, blockers: unknown[] = []): Resp => ({ status: 409, json: { message, code, blockers } });
const f4ProgMocks = (reply: Resp | Handler, t: unknown = RT_RUNNING) => [rtGet(t), post(F4_PROG_PATH, reply)];

const f4ProgressionStates: StateDef[] = [
  f4Prog({ state: "admin-progression-ready", how: "opened from Standings with the stage and area in the link: Preview enabled, Apply progression disabled", fixture: "RT_RUNNING; group stage, North", mocks: f4ProgMocks(ok(f4Progress(true))) }),
  f4Prog({ state: "admin-progression-choose-area", route: `${F4_ROUTE}/progression`, how: "opened with no area: 'Choose a area first.' and Preview disabled", fixture: "RT_RUNNING", mocks: f4ProgMocks(ok(f4Progress(true))), after: "first.", notes: "Same 'a area' wording as Standings." }),
  f4Prog({ state: "admin-progression-preview", how: "Preview pressed: 'Preview: who goes through', four group qualifiers and one 'best runner-up', and 'N waiting places are filled'", fixture: "POST progression (preview): 5 advances, 8 slots filled", mocks: f4ProgMocks(ok(f4Progress(true))), act: f4Click("Preview"), after: "Preview: who goes through" }),
  f4Prog({ state: "admin-progression-confirm-dialog", how: "Preview then Apply progression: the dialog 'Apply progression?'", fixture: "as preview", mocks: f4ProgMocks(ok(f4Progress(true))), act: seq(f4Click("Preview"), f4Click("Apply progression")), after: "Apply progression?", viewportOnly: true }),
  f4Prog({ state: "admin-progression-confirm-busy", how: "confirmed, the applying POST held: 'Working…' in the dialog", fixture: "preview answers, apply never answers", mocks: f4ProgMocks((req) => (req.body?.preview ? ok(f4Progress(true)) : { hold: true })), act: seq(f4Click("Preview"), f4Click("Apply progression"), f4DlgClick("Apply progression")), after: "Working…", viewportOnly: true }),
  f4Prog({ state: "admin-progression-applied", how: "confirmed and applied: 'Progression applied' with 'See the next round'", fixture: "POST answers preview flag per request", mocks: f4ProgMocks((req) => ok(f4Progress(!!req.body?.preview === true))), act: seq(f4Click("Preview"), f4Click("Apply progression"), f4DlgClick("Apply progression")), after: "Progression applied" }),
  f4Prog({ state: "admin-progression-blocked-tie", how: "Preview refused 409 progression_tie_unresolved: 'Progression is blocked', the level group listed, and a link 'Set the order in the standings'", fixture: "409 with blockers [Group B, place 2] (invented wording)", mocks: f4ProgMocks(f4Blocked("progression_tie_unresolved", "Two teams are level at the cut-off.", [{ groupLabel: "Group B", fromPosition: 2 }])), act: f4Click("Preview"), after: "Progression is blocked" }),
  f4Prog({ state: "admin-progression-blocked-disputed", how: "Preview refused 409 progression_disputed: the words and a link 'Go to the matches'", fixture: "409 (invented wording)", mocks: f4ProgMocks(f4Blocked("progression_disputed", "Two matches in this stage are disputed.")), act: f4Click("Preview"), after: "Go to the matches" }),
  f4Prog({ state: "admin-progression-blocked-not-confirmed", how: "Preview refused 409 progression_not_confirmed: the words and a link 'Go to the matches'", fixture: "409 (invented wording)", mocks: f4ProgMocks(f4Blocked("progression_not_confirmed", "Three matches in this stage are not confirmed yet.")), act: f4Click("Preview"), after: "Go to the matches" }),
  f4Prog({ state: "admin-progression-blocked-other", how: "Preview refused with a code the page has no link for: only the words", fixture: "409 progression_already_applied (invented wording)", mocks: f4ProgMocks(f4Blocked("progression_already_applied", "Progression has already been applied for this stage.")), act: f4Click("Preview"), after: "Progression has already been applied" }),
  f4Prog({ state: "admin-progression-finished", how: "a finished tournament: the notice and a disabled form", fixture: "RT_FINISHED", mocks: f4ProgMocks(ok(f4Progress(true)), RT_FINISHED), after: "This tournament is finished" }),
  f4Prog({ state: "admin-progression-no-stages", how: "a tournament with no stages: the card 'No stages yet'", fixture: "stages []", ready: "No stages yet", mocks: [rtGet(rtTournament({ stages: [] }))] }),
  f4Prog({ state: "admin-progression-role-no-access", how: "a moderator opens the page: 'Your role cannot run progression.'", fixture: "role moderator", ready: "Your role cannot run progression.", mocks: [...ADMIN_AS("moderator"), rtGet(RT_RUNNING)] }),
];

// ---- Add match and Edit match ----
const F4_ADD_ROUTE = `${F4_ROUTE}/matches/new`;
const F4_EDIT_ROUTE = `${F4_ROUTE}/matches/${RM}/edit`;
const f4Add = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma" | "route"> & { ready?: string | RegExp; widths?: number[] }): StateDef => A32({ route: F4_ADD_ROUTE, ready: "Add a match", ...def });
const f4Edit = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma" | "route"> & { ready?: string | RegExp; widths?: number[] }): StateDef => A32({ route: F4_EDIT_ROUTE, ready: "Edit match", ...def });
const f4AddMocks = (...extra: Mock[]) => [rtGet(RT_RUNNING), get(F4_ENTRY_ROUTE, f4EntryList()), ...extra];
const f4EditMocks = (detail: unknown, ...extra: Mock[]) => [rtGet(RT_RUNNING), get(F4_ENTRY_ROUTE, f4EntryList()), get(MPATH, ok(detail)), ...extra];
const f4FillMatch = async (pg: Page) => {
  await f4Field(pg, "Area").selectOption({ label: "North" });
  await pg.getByLabel("Home team or waiting slot").selectOption("e-ng");
  await pg.getByLabel("Away team or waiting slot").selectOption("e-ms");
  await pg.locator('input[type="datetime-local"]').fill("2027-03-14T10:00");
  await pg.getByLabel("Ground", { exact: true }).fill("Riverside Park");
  await pg.getByLabel("Match number", { exact: true }).fill("7");
  await pg.getByLabel("Round", { exact: true }).fill("1");
  await pg.getByLabel("Group (optional)", { exact: true }).fill("Group A");
};
const f4Slots = async (pg: Page) => {
  await f4Field(pg, "Stage").selectOption("s-ko");
  await pg.getByLabel("Home team or waiting slot").selectOption("__slot");
  await pg.getByLabel("Away team or waiting slot").selectOption("__slot");
  await pg.getByLabel("Home waiting slot text").fill("Winner of match 1");
  await pg.getByLabel("Away waiting slot text").fill("Winner of match 2");
  await pg.getByRole("checkbox").check();
};
const F4_SLOT_MATCH = rmDetail({ ...KO, matchNumber: 3, round: 2, roundLabel: "Semi-final", home: { entryId: null, teamId: null, teamName: null, areaName: null, slot: "Winner of match 1" }, away: { entryId: null, teamId: null, teamName: null, areaName: null, slot: "Winner of match 2" } });

const f4MatchFormStates: StateDef[] = [
  f4Add({ state: "admin-match-add-empty", how: "the Add a match form: stage (group stage, per area), an Area select 'Choose…', Home and Away 'Not set', empty fields, 'Add match'", fixture: "RT_RUNNING; approved entries for the selects", mocks: f4AddMocks() }),
  f4Add({ state: "admin-match-add-filled", how: "area North, Northgate Rovers v Millside United, 14 March 10:00, a ground, match 7, round 1, Group A typed", fixture: "approved entries e-ng and e-ms", mocks: f4AddMocks(), act: f4FillMatch, after: "Add match" }),
  f4Add({ state: "admin-match-add-problems", how: "round '100' typed and Add match pressed with no area chosen: the list 'Choose the area this match belongs to.' and 'Round must be 1 to 99.'", fixture: "no request is sent", mocks: f4AddMocks(), act: seq(async (pg) => { await pg.getByLabel("Round", { exact: true }).fill("100"); }, f4Click("Add match")), after: "Round must be 1 to 99." }),
  f4Add({ state: "admin-match-add-knockout-slots", how: "the Knockout stage with both sides set to 'Waiting for a result…' (a slot text each) and 'must have a winner' ticked", fixture: "stage s-ko (overall, no area select)", mocks: f4AddMocks(), act: f4Slots, after: "Shown until a team is placed here." }),
  f4Add({ state: "admin-match-add-saving", how: "Add match pressed on the filled form, POST matches held: the button reads 'Saving…'", fixture: "POST matches never answers", mocks: f4AddMocks(post(`${RT_BASE}/matches`, { hold: true })), act: seq(f4FillMatch, f4Click("Add match")), after: "Saving…" }),
  f4Add({ state: "admin-match-add-refused", how: "Add match pressed, POST matches answers 409: the API's words in a callout above the buttons", fixture: "POST matches 409 (invented wording)", mocks: f4AddMocks(post(`${RT_BASE}/matches`, fail(409, "A team can’t play itself."))), act: seq(f4FillMatch, f4Click("Add match")), after: "A team can’t play itself." }),
  f4Add({ state: "admin-match-add-finished", how: "a finished tournament: the notice and the form in a disabled fieldset", fixture: "RT_FINISHED", mocks: [rtGet(RT_FINISHED), get(F4_ENTRY_ROUTE, f4EntryList())], after: "This tournament is finished" }),
  f4Add({ state: "admin-match-add-role-no-access", how: "an editor opens the page: 'Your role cannot add or change matches.'", fixture: "role editor", ready: "Your role cannot add or change matches.", mocks: [...ADMIN_AS("editor"), ...f4AddMocks()] }),
  f4Edit({ state: "admin-match-edit-populated", how: "Edit match on a scheduled group match: stage and area as a line of text, both teams chosen, time, ground, match 7, round 1, Group A filled in", fixture: "rmDetail(): Northgate Rovers v Millside United, 14 March 10:00 Riverside Park", mocks: f4EditMocks(rmDetail()), after: "Save match" }),
  f4Edit({ state: "admin-match-edit-slots", how: "Edit match on a knockout semi-final whose sides are waiting slots: both sides show the slot text boxes", fixture: "KO match with slots 'Winner of match 1' and 'Winner of match 2'", mocks: f4EditMocks(F4_SLOT_MATCH), after: "Shown until a team is placed here." }),
  f4Edit({ state: "admin-match-edit-has-result", how: "Edit match on a match that has a result: the line 'This match has a result. The API refuses a change to its teams…'", fixture: "ENTERED() 2 – 1", mocks: f4EditMocks(ENTERED()), after: "This match has a result." }),
  f4Edit({ state: "admin-match-edit-loading", how: "GET match held (the tournament loaded): 'Loading match…'", fixture: "match never answers", ready: "Loading match…", mocks: [rtGet(RT_RUNNING), get(F4_ENTRY_ROUTE, f4EntryList()), get(MPATH, { hold: true })] }),
  f4Edit({ state: "admin-match-edit-not-found", how: "GET match answers 404: the API's words in a callout (no retry)", fixture: "match 404", ready: "Match not found.", mocks: [rtGet(RT_RUNNING), get(F4_ENTRY_ROUTE, f4EntryList()), get(MPATH, fail(404, "Match not found."))] }),
  f4Edit({ state: "admin-match-edit-saving", how: "Save match pressed, PATCH held: 'Saving…'", fixture: "PATCH match never answers", mocks: f4EditMocks(rmDetail(), patch(MPATH, { hold: true })), act: f4Click("Save match"), after: "Saving…" }),
  f4Edit({ state: "admin-match-edit-refused", how: "Save match pressed, PATCH answers 409: the API's words in a callout", fixture: "PATCH match 409 (invented wording)", mocks: f4EditMocks(rmDetail(), patch(MPATH, fail(409, "This match changed since you opened it."))), act: f4Click("Save match"), after: "This match changed since you opened it." }),
];

// ---- Age proofs queue ----
const F4_PROOFS_ROUTE = "/tournaments/age-proofs";
const F4_PROOFS_PATH = /^\/admin\/tournaments\/age-proofs(\?|$)/;
const F4_TOURNAMENTS_PATH = /^\/admin\/tournaments(\?|$)/;
const f4Proof = (n: number, username: string | null, publicName: string | null, tournament: [string, string], team: string, at: string, removed = false) => ({ playerId: `pp-${String(n).padStart(4, "0")}`, publicName, username, tournamentId: tournament[0], tournamentName: tournament[1], teamName: team, status: "submitted", submittedAt: at, removed });
const F4_T_RIVER: [string, string] = [RT, "Riverside Community Cup"];
const F4_T_NORTH: [string, string] = ["t-northland", "Northland Youth Trophy"];
const F4_PROOFS = [
  f4Proof(1, "ade_b", "ade_b", F4_T_RIVER, "Northgate Rovers", "2026-12-08T09:30:00.000Z"),
  f4Proof(2, "kemi_gk", "kemi_gk", F4_T_RIVER, "Harbour Town", "2026-12-08T14:05:00.000Z"),
  f4Proof(3, "tolu_wing", "tolu_wing", F4_T_NORTH, "Dockside FC", "2026-12-09T08:12:00.000Z"),
  f4Proof(4, null, null, F4_T_RIVER, "Millside United", "2026-12-09T16:40:00.000Z"),
  f4Proof(5, "sam_keeper", "sam_keeper", F4_T_NORTH, "Fernhill Athletic", "2026-12-10T11:00:00.000Z", true),
  f4Proof(6, "chi_mid", "chi_mid", F4_T_RIVER, "Lakeside FC", "2026-12-11T10:20:00.000Z"),
];
const f4ProofList = (items = F4_PROOFS, next: string | null = null): Handler => (req) => {
  const tid = req.url.searchParams.get("tournamentId");
  return ok({ items: items.filter((p) => !tid || p.tournamentId === tid), nextCursor: next });
};
const F4_TOURNAMENT_LIST = ok({ items: [{ ...rtTournament(), areaCount: 3, stageCount: 2, entryCount: 15 }, { ...rtTournament({ id: "t-northland", name: "Northland Youth Trophy" }), areaCount: 2, stageCount: 1, entryCount: 9 }], nextCursor: null });
const f4Queue = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma" | "route"> & { ready?: string | RegExp; route?: string; widths?: number[] }): StateDef => A32({ route: F4_PROOFS_ROUTE, ready: "Oldest first", ...def });
const f4QMocks = (reply: Resp | Handler = f4ProofList()) => [get(F4_PROOFS_PATH, reply), get(F4_TOURNAMENTS_PATH, F4_TOURNAMENT_LIST)];

const f4AgeProofsQueueStates: StateDef[] = [
  f4Queue({ state: "admin-age-proofs-queue-populated", how: "six proofs waiting, oldest first: one with no username ('Unnamed player'), one 'Removed' with no Review button; '6 waiting'", fixture: "6 proofs over two tournaments; superadmin", mocks: f4QMocks(), after: "6 waiting" }),
  f4Queue({ state: "admin-age-proofs-queue-load-more", how: "a next cursor: '6 waiting so far' and Load more", fixture: "nextCursor page-2", mocks: f4QMocks(f4ProofList(F4_PROOFS, "page-2")), after: "Load more" }),
  f4Queue({ state: "admin-age-proofs-queue-load-more-busy", how: "Load more pressed, second page held: 'Loading age proofs…' and the button is gone", fixture: "second page never answers", mocks: f4QMocks((req) => (req.url.searchParams.get("cursor") ? { hold: true } : ok({ items: F4_PROOFS, nextCursor: "page-2" }))), act: f4Click("Load more"), after: "Loading age proofs…" }),
  f4Queue({ state: "admin-age-proofs-queue-load-more-error", how: "Load more pressed, second page answers 500: the callout 'We couldn’t load the age proofs.' with Try again, above the rows that stay", fixture: "second page 500", mocks: f4QMocks((req) => (req.url.searchParams.get("cursor") ? fail(500, "x") : ok({ items: F4_PROOFS, nextCursor: "page-2" }))), act: f4Click("Load more"), after: "We couldn’t load the age proofs.", notes: "The callout text is fixed by the page, not the API's words." }),
  f4Queue({ state: "admin-age-proofs-queue-filtered", route: `${F4_PROOFS_ROUTE}?tournament=t-northland`, how: "the Tournament filter set to Northland Youth Trophy: two proofs", fixture: "tournamentId=t-northland returns 2 proofs", mocks: f4QMocks(), after: "2 waiting" }),
  f4Queue({ state: "admin-age-proofs-queue-empty", how: "no proofs: '0 waiting' and 'No age proofs to review' / 'When a player uploads a document, it appears here.'", fixture: "items []", mocks: f4QMocks(ok({ items: [], nextCursor: null })), after: "No age proofs to review" }),
  f4Queue({ state: "admin-age-proofs-queue-loading", how: "GET age proofs held: 'Loading age proofs…'", fixture: "never answers", mocks: f4QMocks({ hold: true }), after: "Loading age proofs…" }),
  f4Queue({ state: "admin-age-proofs-queue-error", how: "GET age proofs answers 500: the callout 'We couldn’t load the age proofs.' with Try again", fixture: "500", mocks: f4QMocks(fail(500, "x")), after: "We couldn’t load the age proofs." }),
  f4Queue({ state: "admin-age-proofs-queue-not-vetted", how: "GET age proofs answers 403 with code child_safety_vetting_required: the full-page message and no retry", fixture: "403 coded", ready: "Reviewing age proofs needs a child-safety-vetted admin.", mocks: f4QMocks({ status: 403, json: { message: "Forbidden", code: "child_safety_vetting_required" } }) }),
  f4Queue({ state: "admin-age-proofs-queue-forbidden", how: "GET age proofs answers 403 with no code: the 'not allowed' card", fixture: "403 plain", ready: "You aren’t allowed to review age proofs.", mocks: f4QMocks(fail(403, "Forbidden")) }),
  f4Queue({ state: "admin-age-proofs-queue-editor-no-access", how: "an editor opens the page: the 'not allowed' card (no request is made)", fixture: "role editor", ready: "You aren’t allowed to review age proofs.", mocks: [...ADMIN_AS("editor"), ...f4QMocks()] }),
];

// ---- Age proof review ----
const F4_PID = "pp-0001";
const F4_PROOF = `/admin/tournaments/age-proofs/${F4_PID}`;
const F4_REVIEW_ROUTE = `/tournaments/age-proofs/${F4_PID}`;
const f4ProofDetail = (over: Record<string, unknown> = {}) => ({
  playerId: F4_PID, publicName: "ade_b", username: "ade_b", accountName: "Ade Example", dateOfBirth: "2011-05-02",
  tournament: { id: RT, name: "Riverside Community Cup", startDate: "2027-03-14", maxAgeYears: 17 }, teamName: "Northgate Rovers",
  submittedAt: "2026-12-10T09:30:00.000Z", fileType: "image/jpeg", ...over,
});
const f4RMocks = (over: Record<string, unknown> = {}, file: Resp | Handler = { png: true }, ...extra: Mock[]) => [get(F4_PROOF, ok(f4ProofDetail(over))), get(`${F4_PROOF}/file`, file), ...extra];
const f4Rev = (def: Omit<StateDef, "app" | "widths" | "ready" | "figma" | "route"> & { ready?: string | RegExp; widths?: number[] }): StateDef => A32({ route: F4_REVIEW_ROUTE, ready: "Check the document against the account", ...def });
/** Wait until the <img> has loaded and Approve is enabled. */
const f4DocShown = async (pg: Page) => {
  await pg.locator("img.tn-viewer__image").waitFor();
  await pg.waitForFunction(() => { const b = Array.from(document.querySelectorAll("button")).find((x) => x.textContent?.trim() === "Approve"); return !!b && !(b as HTMLButtonElement).disabled; });
};
const F4_REASON = "Reviewer judged the image to need a child-safety referral.";
const f4AsideOpen = seq(f4DocShown, f4Click("Suspected illegal imagery"));
const f4AsideTyped = seq(f4AsideOpen, async (pg: Page) => { await pg.getByRole("dialog").getByLabel("Reason (required)").fill(F4_REASON); });
const F4_ASIDE = (reply: Resp | Handler) => post(`${F4_PROOF}/suspected-illegal`, reply);
const f4Rejecting = seq(f4DocShown, f4Click("Reject"));

const f4AgeProofReviewStates: StateDef[] = [
  f4Rev({ state: "admin-age-proof-review-opened", widths: F4_BOTH, how: "a proof opened: the document image beside the account card (username, tournament, team, name on the account, date of birth, start date, maximum age) with Approve, Reject and 'Suspected illegal imagery'", fixture: "detail 200 and the document answered as the striped fixture PNG (not a real document)", mocks: f4RMocks(), act: f4DocShown, notes: "At 640 the two columns stack (rule at 960)." }),
  f4Rev({ state: "admin-age-proof-review-document-loading", how: "the document request held: 'Loading the document…' and Approve disabled", fixture: "file never answers", mocks: f4RMocks({}, { hold: true }), after: "Loading the document…" }),
  f4Rev({ state: "admin-age-proof-review-document-error", how: "the document request answers 500: 'We couldn’t show this document, so it can’t be approved. Try again, or reject it.' with Try again; Approve disabled", fixture: "file 500", mocks: f4RMocks({}, fail(500, "x")), after: "We couldn’t show this document" }),
  f4Rev({ state: "admin-age-proof-review-legacy-pdf", how: "a proof stored as a PDF: 'This is a PDF, which we no longer accept, so it can’t be approved. Reject it and ask for a photo.' (the file is not fetched)", fixture: "detail fileType application/pdf", mocks: f4RMocks({ fileType: "application/pdf" }), after: "which we no longer accept" }),
  f4Rev({ state: "admin-age-proof-review-no-account-details", how: "the account has no name and no date of birth on record: 'Not on record' and 'Not set'", fixture: "accountName null, dateOfBirth null, username null (reads 'Unnamed player')", mocks: f4RMocks({ accountName: null, dateOfBirth: null, username: null, publicName: null }), act: f4DocShown, after: "Not on record" }),
  f4Rev({ state: "admin-age-proof-review-reject-panel", how: "Reject pressed: the panel 'Reject this age proof' with the reason select (Document is unreadable), an optional staff note and 'Only staff see this note. 0 / 200'", fixture: "detail 200", mocks: f4RMocks(), act: f4Rejecting, after: "Reject this age proof" }),
  f4Rev({ state: "admin-age-proof-review-reject-reason-note", how: "reason 'Other' chosen and a staff note typed", fixture: "note 49 characters", mocks: f4RMocks(), act: seq(f4Rejecting, async (pg) => { await pg.locator("select").selectOption("other"); await pg.locator("textarea").fill("Photo shows a school ID with no date of birth."); }), after: "/ 200" }),
  f4Rev({ state: "admin-age-proof-review-reject-busy", how: "Reject age proof pressed, POST reject held: the button reads 'Rejecting…'", fixture: "POST reject never answers", mocks: f4RMocks({}, { png: true }, post(`${F4_PROOF}/reject`, { hold: true })), act: seq(f4Rejecting, f4Click("Reject age proof")), after: "Rejecting…" }),
  f4Rev({ state: "admin-age-proof-review-approve-busy", how: "Approve pressed, POST approve held: the button reads 'Approving…'", fixture: "POST approve never answers", mocks: f4RMocks({}, { png: true }, post(`${F4_PROOF}/approve`, { hold: true })), act: seq(f4DocShown, f4Click("Approve")), after: "Approving…" }),
  f4Rev({ state: "admin-age-proof-review-already-decided", how: "Approve pressed, POST answers 409: the API's words in a callout, Approve and Reject switched off and 'The document is no longer available.'", fixture: "POST approve 409 (invented wording)", mocks: f4RMocks({}, { png: true }, post(`${F4_PROOF}/approve`, fail(409, "This age proof has already been decided."))), act: seq(f4DocShown, f4Click("Approve")), after: "The document is no longer available." }),
  f4Rev({ state: "admin-age-proof-review-decision-error", how: "Approve pressed, POST answers 500: the API's words in a callout; the buttons stay on", fixture: "POST approve 500", mocks: f4RMocks({}, { png: true }, post(`${F4_PROOF}/approve`, fail(500, "We couldn’t save your decision. Please try again."))), act: seq(f4DocShown, f4Click("Approve")), after: "We couldn’t save your decision. Please try again." }),
  f4Rev({ state: "admin-age-proof-review-loading", how: "GET age proof held: 'Loading age proof…'", fixture: "detail never answers", ready: "Loading age proof…", mocks: [get(F4_PROOF, { hold: true })] }),
  f4Rev({ state: "admin-age-proof-review-not-found", how: "GET age proof answers 404: the API's words in a callout and no retry", fixture: "detail 404", ready: "This age proof is no longer waiting.", mocks: [get(F4_PROOF, fail(404, "This age proof is no longer waiting."))] }),
  f4Rev({ state: "admin-age-proof-review-load-error", how: "GET age proof answers 500: the callout and 'Try again'", fixture: "detail 500", ready: "Try again", mocks: [get(F4_PROOF, fail(500, "We couldn’t load this age proof."))] }),
  f4Rev({ state: "admin-age-proof-review-not-vetted", how: "GET age proof answers 403 with code child_safety_vetting_required: the full-page message", fixture: "detail 403 coded", ready: "Reviewing age proofs needs a child-safety-vetted admin.", mocks: [get(F4_PROOF, { status: 403, json: { message: "Forbidden", code: "child_safety_vetting_required" } })] }),
  f4Rev({ state: "admin-age-proof-review-forbidden", how: "GET age proof answers 403 with no code: the 'not allowed' card", fixture: "detail 403 plain", ready: "You aren’t allowed to review age proofs.", mocks: [get(F4_PROOF, fail(403, "Forbidden"))] }),
  f4Rev({ state: "admin-age-proof-review-editor-no-access", how: "an editor opens the URL: the 'not allowed' card", fixture: "role editor", ready: "You aren’t allowed to review age proofs.", mocks: [...ADMIN_AS("editor"), ...f4RMocks()] }),
  // set aside dialog
  f4Rev({ state: "admin-age-proof-set-aside-dialog", how: "'Suspected illegal imagery' pressed: the dialog with the three effect lines, an empty required reason and '0 / 500'", fixture: "detail 200", mocks: f4RMocks(), act: f4AsideOpen, after: "Set this age proof aside as suspected illegal imagery?", viewportOnly: true }),
  f4Rev({ state: "admin-age-proof-set-aside-typed", how: "a reason typed in the dialog", fixture: "reason 58 characters", mocks: f4RMocks(), act: f4AsideTyped, after: "/ 500", viewportOnly: true }),
  f4Rev({ state: "admin-age-proof-set-aside-empty-error", how: "Confirm pressed with no reason: 'Enter a reason to continue.'", fixture: "no request is sent", mocks: f4RMocks(), act: seq(f4AsideOpen, f4DlgClick("Confirm")), after: "Enter a reason to continue.", viewportOnly: true }),
  f4Rev({ state: "admin-age-proof-set-aside-busy", how: "Confirm pressed, POST suspected-illegal held: the button reads 'Setting aside…'", fixture: "POST never answers", mocks: f4RMocks({}, { png: true }, F4_ASIDE({ hold: true })), act: seq(f4AsideTyped, f4DlgClick("Confirm")), after: "Setting aside…", viewportOnly: true }),
  f4Rev({ state: "admin-age-proof-set-aside-already-decided", how: "Confirm pressed, POST answers 409 age_proof_already_decided: 'This age proof was already decided. Nothing was changed…' and Confirm switched off", fixture: "POST 409 coded", mocks: f4RMocks({}, { png: true }, F4_ASIDE({ status: 409, json: { message: "Already decided", code: "age_proof_already_decided" } })), act: seq(f4AsideTyped, f4DlgClick("Confirm")), after: "This age proof was already decided.", viewportOnly: true }),
  f4Rev({ state: "admin-age-proof-set-aside-error", how: "Confirm pressed, POST answers 500: 'Couldn’t set this aside. Nothing was changed. Please try again.' (the typed reason is kept)", fixture: "POST 500", mocks: f4RMocks({}, { png: true }, F4_ASIDE(fail(500, "x"))), act: seq(f4AsideTyped, f4DlgClick("Confirm")), after: "Couldn’t set this aside.", viewportOnly: true }),
  f4Rev({ state: "admin-age-proof-set-aside-done", how: "Confirm pressed, POST answers 201: the dialog closes, the document is dropped and the banner 'Set aside. The file is kept and the proof is marked rejected.' with 'Open the record'", fixture: "POST 201 {id}", mocks: f4RMocks({}, { png: true }, F4_ASIDE({ status: 201, json: { id: "si-0001" } })), act: seq(f4AsideTyped, f4DlgClick("Confirm")), after: "Set aside. The file is kept" }),
  f4Rev({ state: "admin-age-proof-set-aside-not-vetted", how: "Confirm pressed, POST answers 403 with code child_safety_vetting_required: the dialog closes and the full-page message replaces the page", fixture: "POST 403 coded", ready: "Check the document against the account", mocks: f4RMocks({}, { png: true }, F4_ASIDE({ status: 403, json: { message: "Forbidden", code: "child_safety_vetting_required" } })), act: seq(f4AsideTyped, f4DlgClick("Confirm")), after: "Reviewing age proofs needs a child-safety-vetted admin." }),
];

const a32Frag4: StateDef[] = [
  ...f4TournamentDetailStates,
  ...f4TournamentEntriesStates,
  ...f4EntryPlayersStates,
  ...f4TournamentFrameStates,
  ...f4GenerateFixturesStates,
  ...f4ScheduleStates,
  ...f4StandingsStates,
  ...f4ProgressionStates,
  ...f4MatchFormStates,
  ...f4AgeProofsQueueStates,
  ...f4AgeProofReviewStates,
];

suite("a32-admin-frag4", () => {
  it("captures the admin tournament pages states", () => runAll(a32Frag4), 7200000);
});

// ---------------------------------------------------------------------------------------------------------
// A32-A, Group 2 part 4: the narrow retakes. The Admin shell collapses below 1024 (useNarrowShell.ts: a Menu button instead of the
// 260px sidebar), so EVERY page differs at 820 and 640; the pages below are the ones with a rule of their own (see the report table).
// Each state is a state already taken at 1280, retaken with its own fixture at the widths listed. Files: <state>-after-<width>.png.
// ---------------------------------------------------------------------------------------------------------
const A32_NARROW: Record<string, number[]> = {
  "admin-dashboard-populated": [820, 640, 480],
  "admin-invitations-list": [640],
  "admin-report-detail-message": [820, 640],
  "admin-contact-enquiry-detail-new": [820, 640],
  "admin-username-review-detail-pending": [820, 640],
  "admin-article-images-three-placed": [640, 600],
  "admin-talent-week-full-draft": [820, 640],
  "admin-competition-manage-closed-voting-open": [640],
  "admin-tournament-create-empty": [640],
  "admin-tournaments-populated": [820, 640],
  "admin-tournament-detail-draft-ready": [820],
  "admin-tournament-entries-populated": [820],
  "admin-age-proof-review-opened": [820],
  "admin-media-review-item-profile-avatar": [820, 640],
  "admin-clubs-populated": [640],
  "admin-settings-roles-populated": [640],
  "admin-matches-populated-load-more": [820, 640],
  "admin-generate-form": [640],
  "admin-login-empty": [480],
};
const a32NarrowStates = (): StateDef[] => {
  const all: StateDef[] = [...adminStates, ...competitionManageStates, ...matchesListStates, ...a32Frag1, ...a32Frag2, ...a32Frag3, ...a32Frag4];
  const byName = new Map(all.map((d) => [d.state, d]));
  const out: StateDef[] = [];
  for (const [name, widths] of Object.entries(A32_NARROW)) {
    const d = byName.get(name);
    if (!d) throw new Error(`narrow plan names an unknown state: ${name}`);
    out.push({ ...d, widths, merge: true });
  }
  const dash = byName.get("admin-dashboard-populated")!;
  const openMenu = async (pg: Page) => { await pg.getByRole("button", { name: "Menu" }).click(); await pg.locator("#admin-narrow-nav").waitFor({ state: "visible" }); };
  out.push({ ...dash, state: "admin-dashboard-menu-open", how: "the Menu button pressed below 1024 wide: the navigation panel opens over the page", fixture: "as admin-dashboard-populated", widths: [820, 640], act: openMenu, notes: "Narrow shell only: the 260px sidebar is replaced by a Menu button below 1024.", merge: false });
  return out;
};
suite("a32-admin-narrow", () => {
  it("captures the admin narrow retakes", () => runAll(a32NarrowStates()), 3600000);
});

// FA-2: the admin mocks, fixtures and runner, for adminSweepStatesFull*.test.ts to add states with.
export {
  A32, ADMIN_AS, ADM_ME, ADM_TOLA, ADM_LAST, ADMIN_ME, admJwt, runAll, get, post, patch, m, ok, fail, seq,
  rtGet, rtTournament, rtStage, rtKnockout, rtCounts, RT, RT_BASE, RT_RUNNING, RM, MPATH, rmGet, rmDetail, rmStaff,
  ENTERED, DISPUTED, DEPENDENT, PLAYED_21, MATCH_READY, MATCHES_ROUTE, listMocks, listPage, score, goEnter, addScorer,
  submitResult, F4_ROUTE, f4Click, F4_FRESH, F4_GEN_ROUTE, F4_GEN_ALL_PATH, f4Preview, F4_PROG_ROUTE, f4ProgMocks,
  f4Progress, F4_ADD_ROUTE, f4AddMocks, f4FillMatch, f4Field, F4_ENTRIES_ROUTE, F4_ENTRY_ROUTE, f4EntryList,
  F4_SCHED_ROUTE, F4_STAND_ROUTE, f4StandMocks, f4Standings, F4_TIED, f4PickNorth, F4_PROOF, F4_REVIEW_ROUTE,
  f4RMocks, f4DocShown, f4AsideTyped, f3TourFill, f3TourAreas, f3TourPaste,
  f2Uuid, f2Btn, f2Open, f2DlgBtn, f2DlgFill, f2REASON, f2RGet, f2RPatch, f2RPost, f2Report, f2_R, f2_RPATH,
  f2_MSG_REPORT, f2AppealRep, f2Decide, f2Hold, f2MiGet, f2Media, f2_MI, f2MiPost, f2SiGet, f2_SI, f2SiList,
  f2EnqDetail, f2_E, f2_ENQS, f2Held, f2HeldGet, f2SiPath, f1Search, f1SearchResult, f1Report, f1Reports,
  F1_REPORTS_PATH, f2UrList,
  f2_U, f2Guardian, f2_MINOR, f2UserGet, f2NoticesGet, f2Withheld, f2Notices, f2_NOT_WITHHELD, f2_NPATH, f2_DOBP, f2DobGet,
  f2DobPost, f2DobFill, f2DobReview, f2DobConfirm, f2DobApplied, f2_DRP, f2_DOBREQS, f2DrGet, f3Btn, f3Out, f3StaffList,
  f3Me, f3Tola, f3Last, f3VettedTola, f3Edit, f3VetPatch, f3StatusPatch, f3AddFill, f3AddSubmit, f3AddCreated, f3GivenLabel,
  f3CapsGet, f3CapsConfirm, F3_CAPS, f3InvReady, f3Counts, f3Attest, f3InvOne, f3ManyTab, f3ManyText, f3InvPost, f3InvList,
  F3_INVS, f3InvRowAction, F3_PROFILE_READY, F3_TF_ON, f3TfGet, f3ProfileWithPhone, f3OpenTurnOff, f3DlgPassword, f3DisablePost,
  f3LoginPost, F3_CHALLENGE, f3CodePost, f3Code,
  cpDetail, cpGet, cpDialog, cpConfirm, cpWrite, CP, CP_PATH, CP_OPEN, CP_CUSTOM, CP_RESULTS, cpEntry, upload, mediaAsset, f3Media, f3Photos, f3ArtMocks, f3CatName, f3CompFill, f3CompReady, F3_MEDIA_ID, F3_MEDIA_PATH, f3CycleGet, f3CycleDetail, f3EditRoute, f3EditReadyText, F3_CYC_PATH, f2Detail2, f2CyGet, f2CyclePath, f2CRound, f2CEntry, f2Expo, f2Expo2, f2Current, f2RejectFilled, F1_ACT_PATH, F1_ACT_READY, F1_ACT_ITEMS, f1ActPage, f1ByParam, f1PickAction, f1Act, f3Cat, f3CatList,
};
