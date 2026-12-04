import { chromium, BASE, newPage, shot, audit, gate } from "./lib.mjs";
import fs from "node:fs";
const browser = await chromium.launch();
const report = {};
for (const w of [1280, 390, 320]) {
  const state = {};
  const { ctx, page, errors } = await newPage(browser, w, state);
  await page.goto(`${BASE}/signup/clubs`);
  await page.locator(".club-picker__item").first().waitFor();
  await shot(page, `club-loaded-${w}`);
  report[`loaded-${w}`] = { ...(await audit(page)), errors };
  if (w === 320) { await ctx.close(); continue; }
  await page.getByLabel("Filter clubs by name").focus();
  await shot(page, `club-search-focused-${w}`);
  await page.getByLabel("Filter clubs by name").blur();
  // joining (held), then joined
  const jg = gate(); state.joinGate = jg.promise;
  await page.locator(".club-picker__join-button").first().click();
  await page.getByRole("button", { name: /Joining/ }).waitFor();
  await shot(page, `club-joining-${w}`);
  jg.release(); state.joinGate = null;
  await page.getByRole("button", { name: "Joined" }).first().waitFor();
  await shot(page, `club-joined-${w}`);
  state.joinFails = true;
  await page.locator(".club-picker__join-button:not(:disabled)").first().click();
  await page.locator(".club-picker__item-error").first().waitFor();
  await shot(page, `club-join-failed-${w}`);
  state.joinFails = false;
  const mg = gate(); state.gateMore = mg.promise;
  await page.locator(".club-picker__load-more").click();
  await page.getByRole("button", { name: /^Loading/ }).waitFor();
  await shot(page, `club-load-more-loading-${w}`);
  mg.release(); state.gateMore = null;
  await page.getByLabel("Filter clubs by name").fill("zzzz no such club");
  await page.getByText("No clubs match that filter.").waitFor();
  await shot(page, `club-no-match-${w}`);
  await ctx.close();
  // empty catalogue, load error, verification needed
  {
    const { ctx, page } = await newPage(browser, w, { clubsEmpty: true });
    await page.goto(`${BASE}/signup/clubs`);
    await page.getByText("No clubs available yet.").waitFor();
    await shot(page, `club-empty-catalogue-${w}`);
    await ctx.close();
  }
  {
    const { ctx, page } = await newPage(browser, w, { clubsError: true });
    await page.goto(`${BASE}/signup/clubs`);
    await page.getByRole("alert").waitFor();
    await shot(page, `club-load-error-${w}`);
    await ctx.close();
  }
  {
    const { ctx, page } = await newPage(browser, w, { joinNeedsVerify: true });
    await page.goto(`${BASE}/signup/clubs`);
    await page.locator(".club-picker__item").first().waitFor();
    await page.locator(".club-picker__join-button").first().click();
    await page.getByTestId("club-picker-verify-prompt").waitFor();
    await shot(page, `club-verify-needed-${w}`);
    await ctx.close();
  }
}
// confirmation view via the temporary harness
for (const w of [1280, 390, 320]) {
  const { ctx, page, errors } = await newPage(browser, w, {});
  await page.goto(`${BASE}/harness-club.html`);
  await page.locator(".club-picker__item").first().waitFor();
  await shot(page, `club-confirmation-${w}`);
  report[`confirmation-${w}`] = { ...(await audit(page)), errors };
  await ctx.close();
}
fs.writeFileSync("/tmp/claude-0/s/250171422635/scratchpad/club-report.json", JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
await browser.close();
