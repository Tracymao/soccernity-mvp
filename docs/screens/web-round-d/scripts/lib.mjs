import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
export const { chromium } = require("playwright");
export const PORT = 5291;
export const BASE = `http://localhost:${PORT}`;
export const API = "http://localhost:3000";
export const OUT = "/home/user/soccernity-mvp/docs/screens/web-round-d";
fs.mkdirSync(OUT, { recursive: true });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export const UID = "11111111-1111-4111-8111-111111111111";
export const TOKEN = `${b64({ alg: "none" })}.${b64({ sub: UID, role: "user" })}.sig`;

export function cors(route, extra = {}) {
  const origin = route.request().headers()["origin"] ?? BASE;
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
    ...extra,
  };
}
export const json = (route, status, body) =>
  (route._done = true) && route.fulfill({ status, headers: cors(route, { "content-type": "application/json" }), body: JSON.stringify(body) });

export const clubs = Array.from({ length: 24 }, (_, i) => {
  const n = i + 1;
  const independent = n % 5 === 3;
  return {
    id: `club-${n}`,
    name: n === 2 ? "Greater Manchester Sunday League Veterans Association FC" : `QA Club ${String(n).padStart(2, "0")} ${["Rovers FC", "United", "Town Youth", "Athletic"][i % 4]}`,
    league: independent ? null : ["Ogun State Amateur League", "Lagos Amateur Division", "Greater Manchester Sunday League"][i % 3],
    country: independent ? null : ["Nigeria", "Nigeria", "England"][i % 3],
    logoUrl: null,
    memberCount: [1284, 842, 1, 2106, 0][i % 5],
    joined: false,
  };
});

// state: mutable per-page scenario knobs. Any handler may await a gate promise to hold a response open.
export async function installApi(page, state = {}) {
  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors(route) });
    const url = new URL(req.url());
    const p = url.pathname;
    const m = req.method();
    if (state.custom) {
      await state.custom(p, m, url, route, req);
      if (route._done) return;
    }
    if (p === "/auth/refresh") return json(route, 200, { accessToken: TOKEN, accessTokenExpiresIn: 900 });
    if (p === "/notifications/unread-count") return json(route, 200, { unreadCount: 0 });
    if (/^\/users\/[^/]+$/.test(p)) {
      return json(route, 200, { id: UID, email: "tobi@example.com", displayName: "Tobi Adeyemi", verificationStatus: "unverified", isMinor: !!state.minor, isTeamOrganiser: false, profileComplete: true, publicName: "tobi_a" });
    }
    if (p === "/auth/resend-verification-email") {
      if (state.resendGate) await state.resendGate;
      if (state.resend === 429) return json(route, 429, { message: "Too Many Requests" });
      if (state.resend === 500) return json(route, 500, { message: "boom" });
      return json(route, 200, { message: "ok" });
    }
    if (p === "/auth/verify-email" && m === "POST") {
      if (state.verifyGate) await state.verifyGate;
      if (state.verify === "invalid") return json(route, 400, { message: "Invalid or expired verification token" });
      return json(route, 200, { message: "ok", guardianConsentStatus: state.verify === "pending" ? "pending" : null });
    }
    if (p === "/clubs" && m === "GET") {
      const cursor = url.searchParams.get("cursor");
      if (state.clubsGate && !cursor) await state.clubsGate;
      if (cursor && state.gateMore) await state.gateMore;
      if (state.clubsError) return json(route, 500, { message: "boom" });
      if (state.clubsEmpty) return json(route, 200, { items: [], nextCursor: null });
      return json(route, 200, cursor ? { items: clubs.slice(12), nextCursor: null } : { items: clubs.slice(0, 12), nextCursor: "c2" });
    }
    const join = /^\/clubs\/([^/]+)\/join$/.exec(p);
    if (join) {
      if (state.joinGate) await state.joinGate;
      if (state.joinFails) return json(route, 500, { message: "boom" });
      if (state.joinNeedsVerify) return json(route, 403, { code: "email_verification_required", message: "verify" });
      return json(route, 200, { joined: true, memberCount: 1 });
    }
    return json(route, 404, { message: "not mocked" });
  });
}

export const gate = () => {
  let release;
  const promise = new Promise((r) => (release = r));
  return { promise, release };
};

export async function newPage(browser, width, state = {}, { reduced = true, height } = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height: height ?? (width < 700 ? 844 : 900) },
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  await installApi(page, state);
  return { ctx, page, errors };
}

export async function shot(page, name) {
  await page.mouse.move(2, 2);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
}

// Measurements that go into the report.
export async function audit(page) {
  return page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    let minFont = 99;
    const small = [];
    for (const el of document.querySelectorAll("body *")) {
      if (!el.childNodes.length) continue;
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!hasText) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const fs = parseFloat(cs.fontSize);
      if (fs < minFont) minFont = fs;
      if (fs < 12) small.push(`${el.className || el.tagName}:${fs}`);
    }
    return { overflow, minFont, small };
  });
}
