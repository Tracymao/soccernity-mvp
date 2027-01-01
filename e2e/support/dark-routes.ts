import { expect, type Page } from '@playwright/test';
import { settle } from './dark';
import type { WebWorld } from './dark-world';

// Pre-launch FX22 (specs 98-c and 98-d): how one route of the web sweep is opened, and what has to be true of it before
// it is measured.

export interface Route {
  name: string;
  path: (world: WebWorld) => string;
  /** The path the browser ends on, when it is not the one asked for. 'any': not asserted (the screen shown is checked). */
  lands?: string | 'any';
  /** The screen is meant to show an error (a dead link, say). */
  errors?: boolean;
  notFound?: boolean;
}

export async function visit(page: Page, route: Route, world: WebWorld): Promise<void> {
  const path = route.path(world);
  await page.goto(path);
  await settle(page);
  if (route.lands !== 'any') {
    const wanted = route.lands ?? new URL(path, 'http://localhost').pathname;
    await expect(page).toHaveURL((url) => url.pathname === wanted);
    await settle(page);
  }
  // A screen stuck on a failed load would pass the colour checks while showing nothing.
  if (!route.errors) {
    await expect.soft(page.getByText(/something went wrong|couldn.t load|could not load/i)).toHaveCount(0);
  }
  if (!route.notFound) await expect.soft(page.getByRole('heading', { name: /can.t find that page/i })).toHaveCount(0);
}
