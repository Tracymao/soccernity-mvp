import { chromium, BASE, newPage, shot, audit } from "./lib.mjs";
import fs from "node:fs";
const browser = await chromium.launch();
const report = {};
async function probe(page) {
  return page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const vis = (el) => !!el && getComputedStyle(el).display !== "none" && el.getBoundingClientRect().width > 0;
    const right = q(".signup-split__right");
    const copy = q(".signup-split__right-copy");
    const rings = q(".signup-split__rings");
    const out = { rightVisible: vis(right), copyVisible: vis(copy), ringsVisible: vis(rings) };
    if (copy) {
      const c = copy.getBoundingClientRect(), r = right.getBoundingClientRect();
      out.copyInsidePane = c.left >= r.left - 0.5 && c.right <= r.right + 0.5 && c.top >= r.top && c.bottom <= r.bottom;
      out.copyBox = [Math.round(c.left), Math.round(c.top), Math.round(c.width), Math.round(c.height)];
      out.copyZ = getComputedStyle(copy).zIndex;
      out.ringsZ = rings ? getComputedStyle(rings).zIndex : null;
      out.ringsPositioned = rings ? getComputedStyle(rings).position : null;
      out.paneOverflow = getComputedStyle(right).overflow;
    }
    out.leftWidth = Math.round(q(".signup-split__left").getBoundingClientRect().width);
    out.panelWidth = Math.round(q(".signup-split__panel").getBoundingClientRect().width);
    const cs = getComputedStyle(q(".signup-split__panel"));
    out.panelAnimation = cs.animationName;
    out.rightAnimation = right ? getComputedStyle(right).animationName : null;
    out.heading = (() => { const h = q(".signup-split__heading"); const s = getComputedStyle(h); return s.fontSize + "/" + s.lineHeight + " " + s.fontFamily.split(",")[0]; })();
    return out;
  });
}
async function goAdult(page) {
  await page.goto(`${BASE}/signup`);
  await page.getByLabel("Day of birth").waitFor();
}
async function fillAge(page, d, m, y) {
  await page.getByLabel("Day of birth").fill(d);
  await page.getByLabel("Month of birth").fill(m);
  await page.getByLabel("Year of birth").fill(y);
  await page.locator("#age-gate-country").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Continue" }).click();
}
for (const w of [1280, 960, 390, 320]) {
  for (const reduced of [true]) {
    const { ctx, page, errors } = await newPage(browser, w, {}, { reduced });
    await goAdult(page);
    await shot(page, `shell-age-gate-${w}`);
    report[`age-gate-${w}`] = { ...(await probe(page)), ...(await audit(page)), errors };
    await fillAge(page, "14", "05", "2012");
    await page.locator("#guardian-name").waitFor();
    await shot(page, `shell-guardian-details-${w}`);
    report[`guardian-details-${w}`] = { ...(await probe(page)), ...(await audit(page)), errors };
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await newPage(browser, w, {});
    await goAdult(page);
    await fillAge(page, "04", "09", "1995");
    await page.locator(".signup-form").waitFor();
    await page.waitForTimeout(300);
    await shot(page, `shell-register-${w}`);
    report[`register-${w}`] = { ...(await probe(page)), ...(await audit(page)), errors };
    await ctx.close();
  }
}
// widths just above the breakpoint, motion ON for the pane transition and reduced for comparison
for (const w of [961, 1024]) {
  const { ctx, page } = await newPage(browser, w, {});
  await goAdult(page);
  report[`age-gate-${w}`] = await probe(page);
  await ctx.close();
}
for (const reduced of [false, true]) {
  const { ctx, page } = await newPage(browser, 1280, {}, { reduced });
  await goAdult(page);
  const t = await page.evaluate(() => {
    const r = document.querySelector(".signup-split__right"), p = document.querySelector(".signup-split__panel");
    const a = (e) => { const cs = getComputedStyle(e); return cs.animationName + " " + cs.animationDuration; };
    return { right: a(r), panel: a(p), running: document.getAnimations().length };
  });
  report[`motion-${reduced ? "reduced" : "on"}`] = t;
  await ctx.close();
}
fs.writeFileSync("/tmp/claude-0/s/250171422635/scratchpad/shell-report.json", JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
await browser.close();
