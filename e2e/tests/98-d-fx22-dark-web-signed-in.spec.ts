import { expect, test, type Browser, type Page } from '@playwright/test';
import { checkBothWidths, darkWebContext, settle } from '../support/dark';
import { SIGNED_IN_ROUTES as ROUTES, visit, type Who } from '../support/dark-routes';
import { webWorld, type WebWorld } from '../support/dark-world';
import { loginViaUi } from '../support/helpers';

// Pre-launch FX22: every web route, signed in as fits the page, on a device set to dark, at 1280px and 390px.
// support/dark.ts says what is checked on each screen.

let world: WebWorld;
const sessions = new Map<Who, Page>();

test.beforeAll(async () => {
  test.setTimeout(420_000);
  world = await webWorld();
});

/** One signed-in page per person for the whole file: the refresh cookie is renewed on each load, so it is not copied. */
async function pageFor(browser: Browser, who: Who): Promise<Page> {
  const known = sessions.get(who);
  if (known && !known.isClosed()) return known;
  const page = await (await darkWebContext(browser, 1280)).newPage();
  await loginViaUi(page, world[who].email);
  await expect(page).not.toHaveURL(/\/login/);
  await settle(page);
  sessions.set(who, page);
  return page;
}

for (const route of ROUTES) {
  test(`signed in (${route.as}), dark: ${route.name}`, async ({ browser }, testInfo) => {
    const page = await pageFor(browser, route.as);
    await checkBothWidths(page, testInfo, `${route.as} ${route.name}`, { open: () => visit(page, route, world) });
  });
}
