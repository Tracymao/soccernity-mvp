import { chromium, BASE, newPage, shot, audit, gate } from "./lib.mjs";
import fs from "node:fs";
const browser = await chromium.launch();
const report = {};
const note = async (key, page, errors) => { report[key] = { ...(await audit(page)), errors }; };

for (const w of [1280, 390, 320]) {
  const widths = w === 320 ? ["prompt-default"] : null;
  // ---- prompt
  {
    const state = {};
    const { ctx, page, errors } = await newPage(browser, w, state);
    await page.goto(`${BASE}/verify-email/prompt`);
    const btn = page.getByRole("button", { name: /Resend verification email/ });
    await btn.waitFor();
    await shot(page, `verify-prompt-default-${w}`);
    await note(`prompt-default-${w}`, page, errors);
    if (w !== 320) {
      const g = gate(); state.resendGate = g.promise;
      await btn.click();
      await page.waitForTimeout(150);
      await shot(page, `verify-prompt-sending-${w}`);
      g.release(); state.resendGate = null;
      await page.getByRole("status").filter({ hasText: "If that email" }).waitFor();
      await shot(page, `verify-prompt-resent-${w}`);
      state.resend = 500;
      await btn.click();
      await page.getByRole("alert").waitFor();
      await shot(page, `verify-prompt-resend-error-${w}`);
      state.resend = 429;
      await btn.click();
      await page.getByText("Too many requests").waitFor();
      await shot(page, `verify-prompt-resend-limited-${w}`);
    }
    await ctx.close();
  }
  if (w === 320) continue;
  // ---- verify page states
  {
    const state = {};
    const g = gate(); state.verifyGate = g.promise;
    const { ctx, page, errors } = await newPage(browser, w, state);
    await page.goto(`${BASE}/verify-email?token=abc`);
    await page.getByText("Verifying your email").waitFor();
    await shot(page, `verify-verifying-${w}`);
    g.release(); state.verifyGate = null;
    await page.getByRole("heading", { name: "Email verified" }).waitFor();
    await shot(page, `verify-verified-${w}`);
    await note(`verified-${w}`, page, errors);
    await ctx.close();
  }
  {
    const { ctx, page } = await newPage(browser, w, { verify: "pending" });
    await page.goto(`${BASE}/verify-email?token=abc`);
    await page.getByRole("heading", { name: /approval still pending/ }).waitFor();
    await shot(page, `verify-verified-pending-consent-${w}`);
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await newPage(browser, w, { verify: "invalid" });
    await page.goto(`${BASE}/verify-email?token=abc`);
    await page.getByRole("heading", { name: /no longer valid/ }).waitFor();
    await shot(page, `verify-link-invalid-${w}`);
    await note(`invalid-${w}`, page, errors);
    await ctx.close();
  }
  {
    const { ctx, page } = await newPage(browser, w, {});
    await page.goto(`${BASE}/verify-email`);
    await page.getByRole("heading", { name: /missing its verification token/ }).waitFor();
    await shot(page, `verify-missing-token-${w}`);
    await ctx.close();
  }
}
// 320 too for the invalid state (long heading, two buttons)
{
  const { ctx, page } = await newPage(browser, 320, { verify: "invalid" });
  await page.goto(`${BASE}/verify-email?token=abc`);
  await page.getByRole("heading", { name: /no longer valid/ }).waitFor();
  await shot(page, `verify-link-invalid-320`);
  report["invalid-320"] = await audit(page);
  await ctx.close();
}
{
  const g = gate();
  const { ctx, page } = await newPage(browser, 320, { verifyGate: g.promise });
  await page.goto(`${BASE}/verify-email?token=abc`);
  await page.getByText("Verifying your email").waitFor();
  await shot(page, `verify-verifying-320`);
  report["verifying-320"] = await audit(page);
  await ctx.close();
}
fs.writeFileSync("/tmp/claude-0/s/250171422635/scratchpad/verify-report.json", JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
await browser.close();
