import { chromium, BASE, newPage, shot, audit, gate, json } from "./lib.mjs";
import fs from "node:fs";
const browser = await chromium.launch();
const report = {};
const iso = (d) => new Date(Date.now() + d * 864e5).toISOString();
const summary = (extra = {}) => ({
  minorName: "Tobi Adeyemi", dateOfBirth: "2012-05-14", guardianName: "Funmi Adeyemi", guardianRelationship: "Parent",
  requestedAt: iso(-1), expiresAt: iso(6), incorrectDetailsReported: false,
  notices: { guardianEmailShownOnMinorProfile: true, photoAndUsernameVisibleToOthers: true }, ...extra,
});
const consentStatus = { consentStatus: "pending", guardianEmail: "funmi@example.com", canResend: true, consentTimestamp: null, guardianFirstName: "Funmi", lastDecisionAt: null };

const h = (state) => async (p, m, url, route) => {
  if (p === "/auth/guardian-consent/status") {
    if (state.statusGate) await state.statusGate;
    if (state.status500) return json(route, 500, { message: "boom" });
    return json(route, 200, consentStatus);
  }
  if (p === "/auth/guardian-consent/request-summary") {
    if (state.summary400) return json(route, 400, { message: "Invalid or expired consent token" });
    return json(route, 200, summary());
  }
  if (p === "/auth/guardian-consent/verification") return json(route, 200, state.card ?? { cardRequired: false, cardVerified: false });
  if (p === "/auth/guardian-consent" && m === "POST") {
    if (state.confirmReject) return json(route, 400, { message: state.confirmReject });
    return json(route, 200, { message: "ok" });
  }
  if (p === "/auth/guardian-consent/decline" && m === "POST") {
    if (state.confirmReject) return json(route, 400, { message: state.confirmReject });
    return json(route, 200, { message: "ok" });
  }
  if (p === "/auth/guardian-consent/reinstate/check") return json(route, 200, { state: state.reinstate ?? "ready" });
  if (p === "/auth/guardian-consent/change-guardian-email") {
    if (state.cgeGate) await state.cgeGate;
    return json(route, 200, { message: "ok" });
  }
  if (p === "/public/talents/guardian-feature") {
    if (m === "GET") {
      if (state.featureBad) return json(route, 400, { message: "This link is not valid." });
      return json(route, 200, { name: "Tobi", status: state.featureStatus ?? "pending", expired: !!state.featureExpired, withdrawnByAuthor: false, mediaUrl: null });
    }
    return json(route, 200, { status: "approved" });
  }
  if (p === "/public/grassroots/membership-approval") {
    if (m === "GET") {
      if (state.teamGate) await state.teamGate;
      if (state.team404) return json(route, 404, { message: "nope" });
      if (state.team500) return json(route, 500, { message: "boom" });
      return json(route, 200, { childName: "Tobi", teamName: "Ogun Rovers", teamCity: "Abeokuta", organiserName: "Kunle Bello" });
    }
    return json(route, 200, { status: state.teamDecision ?? "approved" });
  }
  return undefined;
};

async function run(name, url, state, widths, prep) {
  for (const w of widths) {
    const st = { ...state };
    st.custom = h(st);
    const { ctx, page, errors } = await newPage(browser, w, st);
    await page.goto(`${BASE}${url}`);
    await prep(page, st);
    await shot(page, `${name}-${w}`);
    report[`${name}-${w}`] = { ...(await audit(page)), errors };
    await ctx.close();
  }
}
const W = [1280, 390];
const heading = (page, re) => page.getByRole("heading", { name: re }).first().waitFor();

// --- Part D.1 change guardian email
{
  for (const w of [1280, 390]) {
    const st = {}; st.custom = h(st);
    const { ctx, page, errors } = await newPage(browser, w, st);
    await page.goto(`${BASE}/guardian-consent/change-email`);
    await page.getByTestId("change-guardian-email").waitFor();
    await shot(page, `change-email-select-closed-${w}`);
    report[`cge-closed-${w}`] = { ...(await audit(page)), errors };
    await page.locator("#cge-relationship").focus();
    await shot(page, `change-email-select-focused-${w}`);
    await page.locator("#cge-relationship").selectOption({ label: "Parent" }).catch(async () => {
      const opts = await page.locator("#cge-relationship option").allTextContents();
      await page.locator("#cge-relationship").selectOption({ index: 1 });
      report.options = opts;
    });
    await shot(page, `change-email-select-chosen-${w}`);
    await page.locator("#cge-relationship").selectOption("");
    await page.getByLabel("Guardian’s full name").fill("Funmi Adeyemi");
    await page.getByLabel("New guardian email").fill("new@example.com");
    await page.getByRole("button", { name: "Send new request" }).click();
    await page.getByRole("alert").waitFor();
    await shot(page, `change-email-select-error-${w}`);
    await page.locator("#cge-relationship").selectOption({ index: 2 });
    const g = gate(); st.cgeGate = g.promise;
    await page.getByRole("button", { name: "Send new request" }).click();
    await page.waitForTimeout(200);
    await shot(page, `change-email-select-disabled-${w}`);
    if (w === 1280) {
      const info = await page.evaluate(() => {
        const s = document.querySelector("#cge-relationship");
        const cs = getComputedStyle(s);
        const after = getComputedStyle(s.parentElement, "::after");
        return { h: s.getBoundingClientRect().height, radius: cs.borderTopLeftRadius, border: cs.borderTopColor + " " + cs.borderTopWidth, appearance: cs.appearance, padRight: cs.paddingRight, font: cs.font, opacity: cs.opacity, chevron: after.width + "x" + after.height, chevronOpacity: after.opacity };
      });
      report.cgeSelectDisabled = info;
    }
    g.release();
    await ctx.close();
  }
  // focus ring + hover metrics (motion off)
  const st = {}; st.custom = h(st);
  const { ctx, page } = await newPage(browser, 1280, st);
  await page.goto(`${BASE}/guardian-consent/change-email`);
  await page.getByTestId("change-guardian-email").waitFor();
  const sel = page.locator("#cge-relationship");
  const rest = await sel.evaluate((s) => { const cs = getComputedStyle(s); return { h: s.getBoundingClientRect().height, radius: cs.borderTopLeftRadius, border: cs.borderTopColor, color: cs.color, appearance: cs.appearance, padRight: cs.paddingRight }; });
  await sel.hover();
  const hover = await sel.evaluate((s) => getComputedStyle(s).borderTopColor);
  await sel.focus();
  const focus = await sel.evaluate((s) => { const cs = getComputedStyle(s); return { outline: cs.outlineStyle + " " + cs.outlineWidth + " " + cs.outlineColor + " offset " + cs.outlineOffset, shadow: cs.boxShadow, border: cs.borderTopColor }; });
  const ref = await page.locator("#cge-email").evaluate((s) => { const cs = getComputedStyle(s); return { h: s.getBoundingClientRect().height, radius: cs.borderTopLeftRadius, border: cs.borderTopColor }; });
  report.cgeSelectMetrics = { rest, hover, focus, textInputForComparison: ref };
  await ctx.close();
}

// --- Part D.2 capture-only states
{ const g = gate();
  await run("guardian-consent-loading", "/guardian-consent", { statusGate: g.promise }, W, async (page) => { await page.getByText(/Loading/).first().waitFor(); }); g.release(); }
await run("guardian-consent-load-error", "/guardian-consent", { status500: true }, W, async (page) => { await page.getByRole("alert").first().waitFor(); });
await run("guardian-card-verification", "/guardian-consent/confirm?token=t1", { card: { cardRequired: true, cardVerified: false } }, W, async (page) => { await page.getByRole("button", { name: /card/i }).first().waitFor(); });
await run("guardian-card-verified", "/guardian-consent/confirm?token=t1", { card: { cardRequired: true, cardVerified: true } }, W, async (page) => { await page.waitForTimeout(600); });
await run("guardian-reinstatement-success", "/guardian-consent/reinstate?token=t1", {}, W, async (page) => {
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "I consent" }).click();
  await page.getByRole("heading").filter({ hasText: /reinstat|Thank|approved/i }).first().waitFor();
});
await run("guardian-reinstatement-expired", "/guardian-consent/reinstate?token=t1", { reinstate: "expired" }, W, async (page) => { await heading(page, /link can.t be used/i); });
await run("guardian-reinstatement-window-closed", "/guardian-consent/reinstate?token=t1", { reinstate: "window_closed" }, W, async (page) => { await heading(page, /can.t be reinstated/i); });
await run("guardian-clip-ask", "/guardian-consent/feature?token=t1", {}, W, async (page) => { await heading(page, /clip on the homepage/); });
await run("guardian-clip-allowed", "/guardian-consent/feature?token=t1", {}, W, async (page) => {
  await heading(page, /clip on the homepage/); await page.getByRole("button", { name: "Allow this clip" }).click(); await page.waitForTimeout(500);
});
await run("guardian-clip-already-approved", "/guardian-consent/feature?token=t1", { featureStatus: "approved" }, W, async (page) => { await heading(page, /clip on the homepage/); });
await run("guardian-clip-link-error", "/guardian-consent/feature?token=t1", { featureBad: true }, W, async (page) => { await page.getByText("This link is not valid.").first().waitFor(); });
await run("guardian-clip-expired", "/guardian-consent/feature?token=t1", { featureExpired: true }, W, async (page) => { await heading(page, /clip on the homepage/); });
{ const g = gate();
  await run("guardian-team-loading", "/guardian-consent/team?token=t1", { teamGate: g.promise }, W, async (page) => { await page.getByText("Loading the request").waitFor(); }); g.release(); }
await run("guardian-team-ask", "/guardian-consent/team?token=t1", {}, W, async (page) => { await heading(page, /Can Tobi join/); });
await run("guardian-team-approved", "/guardian-consent/team?token=t1", {}, W, async (page) => { await heading(page, /Can Tobi join/); await page.getByRole("button", { name: "Approve" }).click(); await heading(page, /Thank you/); });
await run("guardian-team-cancelled", "/guardian-consent/team?token=t1", { teamDecision: "declined" }, W, async (page) => { await heading(page, /Can Tobi join/); await page.getByRole("button", { name: /didn.t expect/ }).click(); await heading(page, /cancelled/); });
await run("guardian-team-link-dead", "/guardian-consent/team?token=t1", { team404: true }, W, async (page) => { await page.waitForTimeout(600); });
await run("guardian-team-load-error", "/guardian-consent/team?token=t1", { team500: true }, W, async (page) => { await page.waitForTimeout(600); });

// --- Part D.3: what /guardian-consent/confirm shows for a link that cannot be used
await run("guardian-confirm-link-expired", "/guardian-consent/confirm?token=expired", { summary400: true, confirmReject: "Invalid or expired consent token" }, W, async (page) => {
  await page.waitForTimeout(500); await page.getByRole("checkbox").check(); await page.getByRole("button", { name: "I consent" }).click(); await page.getByRole("alert").waitFor();
});
await run("guardian-confirm-link-malformed", "/guardian-consent/confirm?token=%E2%9C%93not-a-token", { summary400: true, confirmReject: "Invalid or expired consent token" }, W, async (page) => {
  await page.waitForTimeout(500);
});
await run("guardian-confirm-link-declined", "/guardian-consent/confirm?token=used", { confirmReject: "Consent for this account was declined or withdrawn, so this link can't be used to approve it. If you think this is a mistake, contact support." }, W, async (page) => {
  await page.waitForTimeout(500); await page.getByRole("checkbox").check(); await page.getByRole("button", { name: "I consent" }).click(); await page.getByRole("alert").waitFor();
});
fs.writeFileSync("/tmp/claude-0/s/250171422635/scratchpad/guardian-report.json", JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
await browser.close();
