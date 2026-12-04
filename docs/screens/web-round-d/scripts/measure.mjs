import { chromium, BASE, newPage, shot, gate } from "./lib.mjs";
import fs from "node:fs";
const browser = await chromium.launch();
const R = {};
const cs = (page, sel, props, pseudo) => page.locator(sel).first().evaluate((el, [props, pseudo]) => { const s = getComputedStyle(el, pseudo); const r = el.getBoundingClientRect(); const o = { h: Math.round(r.height * 10) / 10, w: Math.round(r.width * 10) / 10 }; for (const p of props) o[p] = s.getPropertyValue(p); return o; }, [props, pseudo ?? null]);
// ---- verify prompt: values at 1280 and 390, motion ON
for (const w of [1280, 390]) {
  const { ctx, page } = await newPage(browser, w, {}, { reduced: false });
  await page.goto(`${BASE}/verify-email/prompt`);
  await page.getByRole("button", { name: /Resend/ }).waitFor();
  await page.waitForTimeout(900);
  const V = {};
  V.heading = await cs(page, ".verify-heading", ["font-size", "line-height", "font-weight", "font-family"]);
  V.subheading = await cs(page, ".verify-subheading", ["font-size", "line-height", "font-family"]);
  V.column = await cs(page, ".verify-page__column", []);
  V.card = await cs(page, ".verify-card", ["padding-top", "border-radius"]);
  V.rowIcon = await cs(page, ".verify-row__icon", []);
  V.rowTitle = await cs(page, ".verify-row__title", ["font-size", "font-weight", "line-height"]);
  V.rowBody = await cs(page, ".verify-row__body", ["font-size", "line-height"]);
  V.primary = await cs(page, ".verify-button--primary", ["border-radius", "font-size", "background-color"]);
  V.secondary = await cs(page, ".verify-button--secondary", ["border-top-color", "border-top-width", "border-radius"]);
  V.link = await cs(page, ".verify-link-button", ["color", "text-decoration-color", "text-decoration-thickness", "font-weight", "font-size"]);
  // hover primary + secondary + link
  await page.locator(".verify-button--primary").hover(); await page.waitForTimeout(250);
  V.primaryHover = await cs(page, ".verify-button--primary", ["background-color", "transform", "box-shadow"]);
  await page.locator(".verify-button--secondary").hover(); await page.waitForTimeout(250);
  V.secondaryHover = await cs(page, ".verify-button--secondary", ["border-top-color", "background-color"]);
  await page.locator(".verify-link-button").hover(); await page.waitForTimeout(250);
  V.linkHover = await cs(page, ".verify-link-button", ["text-decoration-thickness"]);
  V.linkHoverTint = await cs(page, ".verify-link-button", ["background-color", "content"], "::before");
  await page.keyboard.press("Tab");
  // focus ring on the buttons
  await page.locator(".verify-button--primary").focus(); await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab");
  V.focusPrimary = await cs(page, ".verify-button--primary", ["outline", "outline-offset"]);
  await page.locator(".verify-link-button").focus(); await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab");
  V.focusLink = await cs(page, ".verify-link-button", ["outline", "outline-offset"]);
  // entrance (motion on): animation names per column child
  V.entrance = await page.evaluate(() => [...document.querySelector(".verify-page__column").children].map((c) => { const s = getComputedStyle(c); return `${c.className.split(" ")[0] || c.tagName}: ${s.animationName} ${s.animationDuration} delay ${s.animationDelay}`; }));
  R[`verify-prompt-${w}`] = V;
  await ctx.close();
}
// verified: icon scale-in, motion ON and reduced
for (const reduced of [false, true]) {
  const { ctx, page } = await newPage(browser, 390, {}, { reduced });
  await page.goto(`${BASE}/verify-email?token=abc`);
  await page.getByRole("heading", { name: "Email verified" }).waitFor();
  R[`verified-motion-${reduced ? "reduced" : "on"}`] = await page.evaluate(() => { const c = document.querySelector(".verify-icon-circle--success"); const s = getComputedStyle(c); return `${s.animationName} ${s.animationDuration}`; });
  await ctx.close();
}
// spinner under both settings
for (const reduced of [false, true]) {
  const g = gate();
  const { ctx, page } = await newPage(browser, 390, { verifyGate: g.promise }, { reduced });
  await page.goto(`${BASE}/verify-email?token=abc`);
  await page.getByText("Verifying your email").waitFor();
  R[`spinner-${reduced ? "reduced" : "on"}`] = await page.evaluate(() => { const s = getComputedStyle(document.querySelector(".verify-spinner")); return `${s.animationName} ${s.animationDuration}`; });
  await ctx.close();
}
// resend link disabled
{
  const state = {}; const g = gate(); state.resendGate = g.promise;
  const { ctx, page } = await newPage(browser, 1280, state, { reduced: true });
  await page.goto(`${BASE}/verify-email/prompt`);
  await page.getByRole("button", { name: /Resend/ }).click();
  await page.waitForTimeout(150);
  R.linkDisabled = await cs(page, ".verify-link-button", ["color", "text-decoration-color", "opacity", "cursor"]);
  await page.locator(".verify-link-button").hover({ force: true });
  R.linkDisabledHoverTint = await cs(page, ".verify-link-button", ["content"], "::before");
  await ctx.close();
}
// ---- club
for (const w of [1280, 390, 320]) {
  const { ctx, page } = await newPage(browser, w, {}, { reduced: false });
  await page.goto(`${BASE}/signup/clubs`);
  await page.locator(".club-picker__item").first().waitFor();
  await page.waitForTimeout(1000);
  const C = {};
  C.heading = await cs(page, ".club-picker__heading", ["font-size", "line-height", "font-weight", "font-family"]);
  C.subheading = await cs(page, ".club-picker__subheading", ["font-size", "line-height"]);
  C.search = await cs(page, ".club-picker__search-bar", ["border-top-color", "border-radius"]);
  C.searchIcon = await cs(page, ".club-picker__search-icon", []);
  C.searchInput = await cs(page, ".club-picker__search", ["font-size"]);
  C.card = await cs(page, ".club-picker__item", ["border-radius", "border-top-color"]);
  C.logo = await cs(page, ".club-picker__logo", ["border-radius"]);
  C.name = await cs(page, ".club-picker__name", ["font-size", "font-weight"]);
  C.secondary = await cs(page, ".club-picker__secondary", ["font-size", "line-height"]);
  C.members = await cs(page, ".club-picker__members", ["font-size", "line-height"]);
  C.join = await cs(page, ".club-picker__join-button", ["border-radius", "font-size", "font-weight"]);
  C.joinHit = await cs(page, ".club-picker__join-button", ["top", "bottom"], "::after");
  C.loadMore = await cs(page, ".club-picker__load-more", ["border-top-color", "border-radius"]);
  C.continue = await cs(page, ".club-picker__continue", ["border-radius", "background-color"]);
  C.animations = await page.evaluate(() => { const items = [...document.querySelectorAll(".club-picker__item")]; return { total: items.length, animated: items.filter((i) => getComputedStyle(i).animationName !== "none").length, firstDelays: items.slice(0, 9).map((i) => getComputedStyle(i).animationDelay + "/" + getComputedStyle(i).animationName) }; });
  await page.locator(".club-picker__item").nth(1).hover(); await page.waitForTimeout(250);
  C.cardHover = await cs(page, ".club-picker__item:nth-child(2)", ["border-top-color"]);
  await page.locator(".club-picker__item:nth-child(2) .club-picker__join-button").focus(); await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab");
  C.joinFocus = await cs(page, ".club-picker__item:nth-child(2) .club-picker__join-button", ["outline", "outline-offset"]);
  await page.getByLabel("Filter clubs by name").focus();
  C.searchFocus = await cs(page, ".club-picker__search-bar", ["outline", "outline-offset", "box-shadow", "border-top-color"]);
  // load more: after append, do new items animate?
  await page.locator(".club-picker__load-more").click();
  await page.waitForTimeout(100);
  C.afterLoadMore = await page.evaluate(() => { const items = [...document.querySelectorAll(".club-picker__item")]; return { total: items.length, animatedBeyond8: items.slice(8).filter((i) => getComputedStyle(i).animationName !== "none").length }; });
  R[`club-${w}`] = C;
  await ctx.close();
}
// joined / joining states
{
  const state = {}; const jg = gate(); state.joinGate = jg.promise;
  const { ctx, page } = await newPage(browser, 1280, state, { reduced: true });
  await page.goto(`${BASE}/signup/clubs`);
  await page.locator(".club-picker__item").first().waitFor();
  await page.locator(".club-picker__join-button").first().click();
  await page.getByRole("button", { name: /Joining/ }).waitFor();
  R.joining = await cs(page, ".club-picker__join-button--joining", ["color", "background-color", "border-top-color", "opacity"]);
  jg.release(); state.joinGate = null;
  await page.getByRole("button", { name: "Joined" }).waitFor();
  R.joined = await cs(page, ".club-picker__join-button--joined", ["color", "background-color", "opacity", "height"]);
  R.joinedCheck = await cs(page, ".club-picker__join-button--joined", ["content", "width", "height"], "::before");
  R.joinedText = await page.locator(".club-picker__join-button--joined").innerText();
  R.itemError = null;
  await ctx.close();
}
{
  const { ctx, page } = await newPage(browser, 1280, { joinFails: true }, { reduced: true });
  await page.goto(`${BASE}/signup/clubs`);
  await page.locator(".club-picker__item").first().waitFor();
  await page.locator(".club-picker__join-button").first().click();
  await page.locator(".club-picker__item-error").first().waitFor();
  R.itemError = await cs(page, ".club-picker__item-error", ["font-size", "line-height", "border-left-color", "border-left-width", "color"]);
  await ctx.close();
}
// harness confirmation
{
  const { ctx, page } = await newPage(browser, 1280, {}, { reduced: true });
  await page.goto(`${BASE}/harness-club.html`);
  await page.locator(".club-picker__item").first().waitFor();
  R.confirmation = { heading: await cs(page, ".club-picker__confirmation-heading", ["font-size", "line-height", "font-family"]), body: await cs(page, ".club-picker__confirmation-body", ["font-size", "line-height"]) };
  await ctx.close();
}
fs.writeFileSync("/tmp/claude-0/s/250171422635/scratchpad/measure.json", JSON.stringify(R, null, 1));
console.log("ok");
await browser.close();
