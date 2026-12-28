/* global process */
import { createRequire } from "node:module";

// FA-2: shared by adminSweepStatesFull*.test.ts. Sends the screenshots of the sweep-3 runner
// (pagesSweepStates.test.ts) to docs/screens/web-states-sweep-4/ as JPEG, at 1280 only (other widths are walked
// through with a stub page, so nothing is rendered for them). Each test file keeps the runner's INDEX files from
// being written (a vi.mock of node:fs, which has to stand in the test file itself).
//   SWEEP_VERIFY_DIR=<dir outside the repo>  writes full PNGs and the words on each screen there instead.
//   SWEEP_WORDS_DIR=<dir outside the repo>   writes the words on each screen there as well as the JPEG.

/* eslint-disable @typescript-eslint/no-explicit-any */
/** A page that accepts every call and does nothing (used for the widths FA-2 does not take). */
function stub(): any {
  const fn: any = new Proxy(function () {}, {
    get: (_t, key) => (key === "then" ? undefined : key === Symbol.toPrimitive ? () => 0 : fn),
    apply: () => fn,
  });
  return fn;
}

export function redirectShots() {
  const verifyDir = process.env.SWEEP_VERIFY_DIR;
  const wordsDir = verifyDir ?? process.env.SWEEP_WORDS_DIR;
  const { chromium } = createRequire(import.meta.url)("playwright");
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async (...args: unknown[]) => {
    const browser = await launch(...args);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (options: any) => {
      if (options?.viewport?.width !== 1280) return { newPage: async () => stub(), close: async () => {} };
      const context = await newContext(options);
      const newPage = context.newPage.bind(context);
      context.newPage = async () => {
        const page = await newPage();
        const missed = new Set<string>();
        const route = page.route.bind(page);
        page.route = (pattern: unknown, handler: (r: any) => unknown) =>
          route(pattern, (r: any) => {
            const fulfill = r.fulfill.bind(r);
            r.fulfill = (o: any) => {
              if (o?.status === 404 && String(o.body).includes("not mocked")) missed.add(new URL(r.request().url()).pathname);
              return fulfill(o);
            };
            return handler(r);
          });
        const shoot = page.screenshot.bind(page);
        page.screenshot = async (o: any) => {
          const name = String(o.path).split("/").pop()!;
          if (missed.size) process.stdout.write(`NOT MOCKED ${name}: ${[...missed].join(" ")}\n`);
          // A full-page picture of a scrolled page draws the off-screen skip link over the content.
          if (o.fullPage) await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
          if (wordsDir) {
            // The words on the screen, so a string can be matched to the states that draw it.
            const words = await page.evaluate(() => `${document.body.innerText}\n${[...document.querySelectorAll("[placeholder]")].map((e) => e.getAttribute("placeholder")).join("\n")}`);
            const { writeFileSync } = createRequire(import.meta.url)("node:fs");
            writeFileSync(`${wordsDir}/${name}.txt`, words);
          }
          if (verifyDir) return shoot({ ...o, path: `${verifyDir}/${name}` });
          if (name.includes("-fail-")) return shoot(o);
          const file = name.replace("-after-", "-").replace(/\.png$/, ".jpg");
          return shoot({ ...o, path: String(o.path).replace(/web-states-sweep-3\/.*$/, `web-states-sweep-4/${file}`), type: "jpeg", quality: 55 });
        };
        return page;
      };
      return context;
    };
    return browser;
  };
}
