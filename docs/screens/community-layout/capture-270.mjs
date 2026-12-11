// Messages window at 270 wide (Decision Log #894; layout first captured by #886's capture.mjs). Starts the apps/web Vite dev server and answers every API call
// in the browser (page.route), because the database is not available here. The people, posts, fixtures and
// conversations below exist ONLY in this script, to fill the layout for the pictures; nothing of it is in the app.
//
//   node docs/screens/community-layout/capture-270.mjs      (from the repo root)
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const require = createRequire("/opt/node-tools/package.json");
const { chromium } = require("playwright");

const PORT = 5294;
const API = "http://localhost:3000";
const ME = "11111111-1111-4111-8111-111111111111";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const TOKEN = `${b64({ alg: "none" })}.${b64({ sub: ME, role: "user" })}.sig`;

const vite = spawn(process.execPath, [path.join(ROOT, "apps/web/node_modules/vite/bin/vite.js"), "--port", String(PORT), "--strictPort"], {
  cwd: path.join(ROOT, "apps/web"), stdio: "ignore",
});
process.on("exit", () => vite.kill());
for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 1000)); }

const now = Date.now();
const iso = (msAgo) => new Date(now - msAgo).toISOString();
const post = (n, name, text) => ({
  id: `p${n}`, authorId: `u${n}`, author: { id: `u${n}`, publicName: name, isFollowing: false }, contentText: text,
  mediaUrls: [], media: [], clubPageId: null, banterRoomId: null, likeCount: 3 + n, commentCount: n, viewCount: 20 * n,
  createdAt: iso(n * 3_600_000), isLiked: false, isSaved: false,
});
const feed = [
  post(1, "Kingsley Chukwudi", "Great session on Saturday. The new back four finally clicked."),
  post(2, "Emeka Hassan", "Looking for a keeper for Sunday league, Lagos mainland. DM me."),
  post(3, "Ada Player", "First goal of the season, left foot from outside the box."),
  post(4, "Tobi Adeyemi", "Match day. Same time next week?"),
];
const team = (n) => ({ id: `t${n}`, name: n, shortName: n, logo: null });
const fixture = (i, h, a) => ({
  id: `m${i}`, competition: "Sample League", league: { id: "l1", name: "Sample League", season: "2026", round: "Round 12", rank: 1, country: "England" },
  venue: null, kickoffTime: new Date(now + (i + 1) * 3_600_000).toISOString(), status: "scheduled", statusDetail: null,
  homeTeam: team(h), awayTeam: team(a), homeScore: null, awayScore: null, score: null, kickoffAlert: false,
});
const convs = [
  ["c1", "Kingsley Chukwudi", "Morning", 0], ["c2", "Emeka Hassan", "Hey man", 2], ["c3", "Ada Player", "See you Sunday", 0],
  ["c4", "Tobi Adeyemi", "Thanks", 0], ["c5", "Chidi Okafor", "Training at 6?", 0], ["c6", "Seyi Balogun", "Sent you the clip", 0],
].map(([id, name, text, unread], i) => ({
  id, otherParticipant: { id: `u-${id}`, publicName: name }, lastMessageAt: iso((i + 1) * 5_400_000), createdAt: iso(48 * 3_600_000),
  lastMessage: { contentText: text, senderId: `u-${id}`, sentAt: iso((i + 1) * 5_400_000) }, unreadCount: unread,
}));

convs.unshift({
  id: "cx", otherParticipant: { id: "u-cx", publicName: "Oluwaseun Adebayo-Chukwuemeka Fernandes-Okonkwo" }, lastMessageAt: iso(60_000), createdAt: iso(48 * 3_600_000),
  lastMessage: { contentText: "Thanks for sending the match report over, I will read it properly tonight and come back to you before training tomorrow", senderId: "u-cx", sentAt: iso(60_000) },
  unreadCount: 12,
});
const MODE = { conv: "normal" };
function cors(route, extra = {}) {
  const origin = route.request().headers()["origin"] ?? `http://localhost:${PORT}`;
  return { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS", ...extra };
}
const json = (route, body, status = 200) => route.fulfill({ status, headers: cors(route, { "content-type": "application/json" }), body: JSON.stringify(body) });

async function install(page) {
  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors(route) });
    const p = new URL(req.url()).pathname;
    if (p === "/auth/refresh") return json(route, { accessToken: TOKEN, accessTokenExpiresIn: 900 });
    if (p === "/notifications/unread-count") return json(route, { unreadCount: 0 });
    if (p === "/posts/feed") return json(route, { items: feed, nextCursor: null });
    if (p === "/trending") return json(route, { items: ["SundayLeague", "GoalOfTheWeek", "TrialsDay", "LagosFC", "GrassrootsGold"].map((tag, i) => ({ tag, postCount: 120 - i * 17, score: 10 - i })) });
    if (p === "/sports/fixtures") return json(route, { items: [fixture(0, "Rovers", "United"), fixture(1, "Town", "Athletic"), fixture(2, "City", "Wanderers")], nextCursor: null });
    if (p === "/users/suggested") return json(route, { items: [{ id: "s1", publicName: "Seyi Balogun" }, { id: "s2", publicName: "Chidi Okafor" }, { id: "s3", publicName: "Funke Adebayo" }] });
    if (p === "/contest/current") return json(route, { cycle: null, phase: null, calendarState: null, isAcceptingEntries: false, activeRound: null, callerCanEnter: false, callerEntry: null });
    if (p === "/contest/final-week/carousel") return json(route, { live: false, items: [] });
    if (p === "/conversations") return (MODE.conv === "error" ? json(route, { message: "boom" }, 500) : json(route, { items: MODE.conv === "empty" ? [] : MODE.conv === "stress" ? convs : convs.slice(1), nextCursor: null }));
    if (/^\/conversations\/[^/]+\/messages$/.test(p)) return json(route, { items: [], nextCursor: null });
    if (/^\/conversations\/[^/]+\/read$/.test(p)) return json(route, { conversationId: "c1", markedRead: 0 });
    if (/^\/users\/[^/]+$/.test(p)) return json(route, { id: ME, email: "ada@example.com", displayName: "Ada Player", verificationStatus: "unverified", isMinor: false, isTeamOrganiser: false, profileComplete: true, publicName: "ada_player" });
    if (p.startsWith("/leaderboard")) return json(route, { items: [], nextCursor: null }, 200);
    return json(route, {}, 404);
  });
}


const out = (n) => path.join(HERE, n);
const measures = {};
const rect = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
async function open(browser, w, h, mode = "normal") {
  MODE.conv = mode;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await install(page);
  await page.goto(`http://localhost:${PORT}/community`);
  await page.getByText("Kingsley Chukwudi").first().waitFor();
  await page.waitForTimeout(700);
  return page;
}
const bar = (page) => page.locator(".msg-bar");
async function expand(page) { await bar(page).click(); await page.locator(".msg-window").waitFor(); await page.waitForTimeout(400); }
async function measure(page) {
  return page.evaluate(() => {
    const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), r: Math.round(b.right), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
    const post = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Post");
    let postInfo = null;
    if (post) {
      const b = post.getBoundingClientRect();
      const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      postInfo = { x: Math.round(b.x), r: Math.round(b.right), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), visibleInViewport: b.y >= 0 && b.bottom <= innerHeight && b.x >= 0 && b.right <= innerWidth, topElementIsPost: top === post || post.contains(top) };
    }
    const win = r(".msg-window"); const centre = r(".community__center");
    return { viewport: innerWidth, window: win, centre, right: r(".community__right"), bar: r(".msg-bar"), tray: r(".chat-tray"), chat: r(".chat-window"),
      windowLeftMinusCentreRight: win && centre ? win.x - centre.r : null, post: postInfo, scrollW: document.documentElement.scrollWidth,
      rows: [...document.querySelectorAll(".msg-row")].map((e) => Math.round(e.getBoundingClientRect().height)), panelInner: (() => { const p = document.querySelector(".msg-panel"); if (!p) return null; const cs = getComputedStyle(p); return Math.round(p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)); })() };
  });
}

const browser = await chromium.launch();
// 1440 collapsed
{ const page = await open(browser, 1440, 1100); await page.screenshot({ path: out("messages270-1440-collapsed.png") }); measures["1440-collapsed"] = await measure(page); await page.context().close(); }
// open + one chat at 1440 and 1200
for (const [w, h] of [[1440, 1100], [1200, 900]]) {
  const page = await open(browser, w, h);
  await expand(page);
  await page.locator(".msg-row", { hasText: "Emeka Hassan" }).click();
  await page.getByRole("region", { name: "Chat with Emeka Hassan" }).waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: out(`messages270-${w}-open-chat.png`) });
  measures[`${w}-open-chat`] = await measure(page);
  await page.context().close();
}
// 960 open (no right rail: the window overlays the feed)
{ const page = await open(browser, 960, 900); await expand(page); await page.screenshot({ path: out("messages270-960-open.png") }); measures["960-open"] = await measure(page); await page.context().close(); }
// stress: long name, long preview, double-digit unread; and the empty and error states
for (const mode of ["stress", "empty", "error"]) {
  const page = await open(browser, 1440, 900, mode).catch(async () => null);
  if (!page) continue;
  await expand(page);
  await page.waitForTimeout(500);
  await page.locator(".msg-window").screenshot({ path: out(`messages270-window-${mode}.png`) });
  measures[`window-${mode}`] = await page.evaluate(() => {
    const win = document.querySelector(".msg-window"); const panel = document.querySelector(".msg-panel");
    const over = [...win.querySelectorAll("*")].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === "visible").map((e) => e.className);
    const q = (s) => { const e = win.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x - win.getBoundingClientRect().x), w: Math.round(b.width), h: Math.round(b.height) }; };
    return { panelScrollW: panel.scrollWidth, panelClientW: panel.clientWidth, overflowingVisible: over, header: q(".msg-panel__header"), search: q(".msg-panel__search"), chips: q(".msg-panel__chips"), row: q(".msg-row"), name: q(".msg-row__name"), preview: q(".msg-row__preview"), time: q(".msg-row__time"), dot: q(".msg-row__unread"), status: q(".msg-panel__status"), empty: q(".msg-panel__empty") };
  });
  await page.context().close();
}
fs.writeFileSync(out("measure-270.json"), JSON.stringify(measures, null, 2));
await browser.close();
vite.kill();
console.log(JSON.stringify(measures, null, 2));
