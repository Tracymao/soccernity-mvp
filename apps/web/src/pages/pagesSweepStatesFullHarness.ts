/* global Buffer, process */
import { createRequire } from "node:module";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";

// FA-1 (full Figma pass): the shared runner behind pagesSweepStatesFull*.test.ts. Built the same way as
// pagesSweepStates.test.ts: the real app in headless Chromium, every API call answered by page.route (nothing
// reaches a real service), a session made by answering POST /auth/refresh. It needs a running Vite dev server
// (APP_URL, default http://localhost:5199) and a Chromium that Playwright can launch, and the files that use it
// are skipped unless SWEEP_STATES=1. Images are JPEG (to keep the repository small):
// docs/screens/web-states-sweep-4/<state>-1280.jpg and -390.jpg. All names and addresses are made up.

export const ENABLED = process.env.SWEEP_STATES === "1";
export const APP_URL = process.env.APP_URL ?? "http://localhost:5199";
export const API_ORIGIN = "http://localhost:3000";
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const OUT = process.env.SWEEP_OUT ? path.resolve(process.env.SWEEP_OUT) : path.resolve(HERE, "../../../../docs/screens/web-states-sweep-4");

// DM-2 (Decision Log #1048), all optional:
//   SWEEP_OUT=<dir>       where the pictures go.
//   SWEEP_THEME=dark|light  the saved theme choice and the device colour scheme.
//   SWEEP_WIDTHS=1280     overrides every state's widths.
//   SWEEP_CONTRAST=<file> appends, per shot, the visible text under 4.5:1 (one JSON line each).
//   SWEEP_LIST=<file>     takes no pictures; appends each state's id and route.
const THEME = process.env.SWEEP_THEME;
const WIDTHS = process.env.SWEEP_WIDTHS?.split(",").map(Number);

/** Runs in the page: text nodes whose colour is under 4.5:1 on the flat colour behind them. */
export const contrastAudit = () => {
  const doc = document;
  const cx = doc.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const rgba = (css: string) => {
    cx.clearRect(0, 0, 1, 1);
    cx.fillStyle = "#000";
    cx.fillStyle = css;
    cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const over = (top: number[], base: number[]) => [0, 1, 2].map((i) => top[i] * top[3] + base[i] * (1 - top[3]));
  const lum = (c: number[]) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const hex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const out: Record<string, unknown>[] = [];
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim();
    const el = node.parentElement;
    if (!text || !el || el.closest("svg, option, .visually-hidden, .sr-only")) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const range = doc.createRange();
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    if (box.width < 2 || box.height < 2 || box.right <= 0 || box.bottom + window.scrollY <= 0 || el.getBoundingClientRect().width <= 1) continue;
    const layers: number[][] = [];
    let opacity = 1;
    let picture = false;
    for (let a: Element | null = el; a; a = a.parentElement) {
      const cs = getComputedStyle(a);
      opacity *= Number(cs.opacity);
      if (!layers.some((l) => l[3] >= 1)) {
        if (cs.backgroundImage !== "none") picture = true;
        const bg = rgba(cs.backgroundColor);
        if (bg[3] > 0) layers.push(bg);
      }
    }
    if (picture) continue; // over artwork or a gradient: looked at by eye
    const base = rgba(getComputedStyle(doc.documentElement).getPropertyValue("--sn-background-base") || "#fff");
    const bg = layers.reduceRight((under, layer) => over(layer, under), base.slice(0, 3));
    const cs = getComputedStyle(el);
    const fg = rgba(cs.color);
    const ink = over([fg[0], fg[1], fg[2], fg[3] * opacity], bg);
    const [hi, lo] = [lum(ink), lum(bg)].sort((x, y) => y - x);
    const ratio = (hi + 0.05) / (lo + 0.05);
    if (ratio >= 4.5) continue;
    out.push({
      text: text.slice(0, 40),
      cls: (el.closest("[class]")?.getAttribute("class") ?? el.tagName).slice(0, 80),
      ink: hex(ink),
      bg: hex(bg),
      ratio: Math.round(ratio * 100) / 100,
      size: parseFloat(cs.fontSize),
      weight: Number(cs.fontWeight),
      disabled: !!el.closest("[disabled], [aria-disabled='true']"),
    });
  }
  return out;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Page = any;
type Route = any;

export interface Resp {
  status?: number;
  json?: unknown;
  /** Never answer (a loading or busy state). */
  hold?: boolean;
  headers?: Record<string, string>;
  /** Answer with a striped PNG (a media read). */
  png?: boolean;
  /** Refuse the connection (the page's fetch rejects). */
  abort?: boolean;
}
export interface Req {
  url: URL;
  method: string;
  body: any;
}
export type Handler = (req: Req) => Resp | Promise<Resp>;
export interface Mock {
  method: string;
  path: string | RegExp;
  reply: Resp | Handler;
}
export const m = (method: string, p: string | RegExp, reply: Resp | Handler): Mock => ({ method, path: p, reply });
export const get = (p: string | RegExp, reply: Resp | Handler) => m("GET", p, reply);
export const post = (p: string | RegExp, reply: Resp | Handler) => m("POST", p, reply);
export const patch = (p: string | RegExp, reply: Resp | Handler) => m("PATCH", p, reply);
export const put = (p: string | RegExp, reply: Resp | Handler) => m("PUT", p, reply);
export const del = (p: string | RegExp, reply: Resp | Handler) => m("DELETE", p, reply);
export const ok = (json: unknown): Resp => ({ status: 200, json });
export const fail = (status = 500, message = "Server error"): Resp => ({ status, json: { message } });
export const hold: Resp = { hold: true };
export const page = (items: unknown[], nextCursor: string | null = null) => ({ items, nextCursor });

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
export const jwt = (sub: string, role = "player") => `${b64({ alg: "none" })}.${b64({ sub, role, exp: 4102444800 })}.x`;

export const ME_ID = "11111111-1111-4111-8111-111111111111";
export const ADE_ID = "22222222-2222-4222-8222-222222222222";
export const KEMI_ID = "33333333-3333-4333-8333-333333333333";
export const POST_AT = "2026-12-01T09:00:00.000Z";

export const ME = {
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

export const author = (id: string, name: string, isFollowing = false) => ({ id, publicName: name, isFollowing });
export const mkPost = (n: number, over: Record<string, unknown> = {}) => ({
  id: `post-${n}`,
  authorId: ME_ID,
  author: author(ME_ID, "sam_okafor"),
  contentText: `Training session ${n} done. Back at it Saturday.`,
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

/** What every signed-in page needs from the app shell. A state's own mocks are tried first. */
const DEFAULT_MOCKS: Mock[] = [
  post("/auth/refresh", () => ok({ accessToken: jwt(ME_ID) })),
  post("/auth/logout", { status: 204 }),
  get(`/users/${ME_ID}`, ok(ME)),
  get("/users/me/settings", ok({ dmPermission: "everyone", mediaSensitive: false, readReceipts: true, isProfilePublic: true })),
  get(/^\/media\/uploads\//, { png: true }),
  get("/users/me/username-review", ok({ state: "none", requestableUntil: null })),
  post(/^\/posts\/[^/]+\/view/, { status: 204 }),
  get("/articles", ok(page([]))),
  get("/sports/fixtures", ok(page([]))),
  get("/posts/feed", ok(page([]))),
  get(/^\/trending/, ok({ items: [{ tag: "sundayleague", postCount: 42, score: 9 }, { tag: "longthrow", postCount: 31, score: 7 }] })),
  get(/^\/users\/suggested/, ok({ items: [{ id: ADE_ID, publicName: "ade_b" }, { id: KEMI_ID, publicName: "kemi_gk" }] })),
  get(/^\/notifications\/unread-count$/, ok({ count: 0, unreadCount: 0 })),
  get(/^\/notifications/, ok(page([]))),
  get(/^\/messages\/unread/, ok({ count: 0, unreadCount: 0 })),
  get(/^\/conversations/, ok(page([]))),
];

/** Signed out: the session restore fails. Put this in a state's mocks. */
export const SIGNED_OUT = post("/auth/refresh", fail(401, "No session"));

export interface StateDef {
  /** The ledger state id; also the file name. */
  state: string;
  route: string;
  /** Text or regexp that must be visible before the shot (before `act`). */
  ready: string | RegExp;
  mocks?: Mock[];
  /** Open a menu, type, click, and so on. */
  act?: (page: Page) => Promise<void>;
  /** Text to wait for after `act`. */
  after?: string | RegExp;
  widths?: number[];
  /** Shoot the viewport (overlays, toasts) instead of the full page. */
  viewportOnly?: boolean;
  /** Keep keyboard focus (focus states). */
  keepFocus?: boolean;
  /** Extra setup before navigation (for example localStorage through addInitScript). */
  init?: (page: Page) => Promise<void>;
  /** Leave reduced motion off (the Accessibility page shows "locked" when the device asks for it). */
  deviceMotionOff?: boolean;
}

let browserP: Promise<any> | null = null;
function browser() {
  if (!browserP) {
    const require = createRequire(import.meta.url);
    browserP = require("playwright").chromium.launch();
  }
  return browserP as Promise<any>;
}
export async function closeBrowser() {
  if (browserP) await (await browserP).close();
  browserP = null;
}

const unmocked = new Set<string>();
let photoCache: Buffer | null = null;
const photo = () => (photoCache ??= stripedPng(640, 360));

async function installApi(pg: Page, own: Mock[]) {
  const all = [...own, ...DEFAULT_MOCKS];
  await pg.route(`${API_ORIGIN}/**`, async (route: Route) => {
    const req = route.request();
    const origin = (await req.headerValue("origin")) ?? APP_URL;
    const headers = {
      "access-control-allow-origin": origin,
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
    };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const url = new URL(req.url());
    let body: any = null;
    try {
      body = req.postDataJSON();
    } catch {
      body = null;
    }
    const hit = all.find(
      (mk) => mk.method === req.method() && (typeof mk.path === "string" ? mk.path === url.pathname : mk.path.test(url.pathname + url.search)),
    );
    if (!hit) {
      unmocked.add(`${req.method()} ${url.pathname}`);
      return route.fulfill({ status: 404, headers, contentType: "application/json", body: JSON.stringify({ message: "not mocked" }) });
    }
    const r = typeof hit.reply === "function" ? await hit.reply({ url, method: req.method(), body }) : hit.reply;
    if (r.hold) return; // stays pending
    if (r.abort) return route.abort("failed");
    const status = r.status ?? 200;
    if (r.png) return route.fulfill({ status: 200, headers: { ...headers, ...r.headers }, contentType: "image/png", body: photo() });
    if (status === 204 || r.json === undefined) return route.fulfill({ status, headers: { ...headers, ...r.headers } });
    return route.fulfill({ status, headers: { ...headers, ...r.headers }, contentType: "application/json", body: JSON.stringify(r.json) });
  });
  await pg.route(/\.(png|jpe?g|webp)(\?.*)?$/i, (route: Route) => {
    const u = route.request().url();
    if (u.startsWith(APP_URL)) return route.continue();
    return route.fulfill({ status: 200, contentType: "image/png", body: photo() });
  });
}

async function capture(def: StateDef) {
  mkdirSync(OUT, { recursive: true });
  const b = await browser();
  for (const width of WIDTHS ?? def.widths ?? [1280, 390]) {
    const ctx = await b.newContext({
      viewport: { width, height: width >= 1000 ? 900 : 844 },
      deviceScaleFactor: 1,
      reducedMotion: def.deviceMotionOff ? "no-preference" : "reduce",
      ...(THEME ? { colorScheme: THEME } : {}),
    });
    const pg: Page = await ctx.newPage();
    await installApi(pg, def.mocks ?? []);
    if (def.init) await def.init(pg);
    if (THEME) await pg.addInitScript((choice: string) => window.localStorage.setItem("soccernity.theme.v1", choice), THEME);
    try {
      await pg.goto(`${APP_URL}${def.route}`, { waitUntil: "domcontentloaded" });
      await pg.getByText(def.ready).first().waitFor({ state: "visible", timeout: 15000 });
      if (def.act) await def.act(pg);
      if (def.after) await pg.getByText(def.after).first().waitFor({ state: "visible", timeout: 15000 });
      await pg.evaluate(() => (document as any).fonts?.ready);
      await pg.waitForTimeout(350);
      if (!def.keepFocus) await pg.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
      // A full-page picture of a scrolled page draws the off-screen skip link over the content.
      if (!def.viewportOnly) await pg.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      if (process.env.SWEEP_CONTRAST) {
        const items = await pg.evaluate(contrastAudit);
        appendFileSync(process.env.SWEEP_CONTRAST, JSON.stringify({ state: def.state, route: def.route, width, theme: THEME ?? "default", items }) + "\n");
      }
      await pg.screenshot({ path: path.join(OUT, `${def.state}-${width}.jpg`), type: "jpeg", quality: 60, fullPage: !def.viewportOnly });
    } catch (e) {
      // SWEEP_FAILSHOT=<dir outside the repo>: keep a picture of the page where a state failed.
      const dir = process.env.SWEEP_FAILSHOT;
      if (dir) {
        await pg.screenshot({ path: path.join(dir, `${def.state}-fail-${width}.png`), fullPage: true }).catch(() => {});
        writeFileSync(path.join(dir, `${def.state}-fail-${width}.html`), await pg.evaluate(() => document.querySelector("#root")?.innerHTML ?? "").catch(() => ""));
      }
      throw e;
    } finally {
      await ctx.close();
    }
  }
}

/** Takes every state. SWEEP_ONLY=a,b or SWEEP_MATCH=<regexp> narrows the run. */
export async function runAll(defs: StateDef[]) {
  const failed: string[] = [];
  const only = process.env.SWEEP_ONLY?.split(",").filter(Boolean);
  const match = process.env.SWEEP_MATCH ? new RegExp(process.env.SWEEP_MATCH) : null;
  if (process.env.SWEEP_LIST) {
    for (const d of defs) appendFileSync(process.env.SWEEP_LIST, JSON.stringify({ state: d.state, route: d.route, widths: d.widths ?? null, keepFocus: !!d.keepFocus, hasAct: !!d.act }) + "\n");
    return;
  }
  for (const d of defs.filter((x) => (!only || only.includes(x.state)) && (!match || match.test(x.state)))) {
    try {
      await capture(d);
    } catch (e) {
      failed.push(`${d.state}: ${(e as Error).message.split("\n").slice(0, 3).join(" ")}`);
    }
  }
  if (unmocked.size) console.log("UNMOCKED API CALLS:\n" + [...unmocked].sort().join("\n"));
  if (failed.length) throw new Error(`States not captured:\n${failed.join("\n")}`);
}

/** A striped brand-tint PNG for every fixture picture. */
function stripedPng(w: number, h: number): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const stripe = Math.floor((x + y) / 40) % 2 === 0;
      const i = y * (w * 3 + 1) + 1 + x * 3;
      raw[i] = stripe ? 0x7b : 0xd9;
      raw[i + 1] = stripe ? 0xb9 : 0xea;
      raw[i + 2] = stripe ? 0x29 : 0xc4;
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
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
