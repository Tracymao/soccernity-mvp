import { test, expect, type Page } from '@playwright/test';
import { addClub } from '../support/clubs-q5';
import { DESKTOP, MOBILE, RUN, adult, signIn, type Verified } from '../support/q5-community';

// FX15 (94-e): the Leaderboard's club search stays open when it is focused as it appears. The page is made to focus the
// field the moment it is put in the document, before the component's own effects have run, which is when it used to close
// itself again. Real Chrome against the real API.

const CLUB = `Focus ${RUN} Athletic`;
let viewer: Verified;

test.beforeAll(async () => {
  viewer = await adult('fx-club-v');
  await addClub(CLUB);
});

/** Focuses the club field as soon as it is added to the document (a MutationObserver runs before passive effects). */
async function focusOnAppear(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const seen = new WeakSet<Element>();
    new MutationObserver(() => {
      const field = document.querySelector<HTMLInputElement>('input.lb-combobox__input');
      if (field && !seen.has(field)) {
        seen.add(field);
        field.focus();
        field.dataset.qaFocused = 'on-appear';
      }
    }).observe(document, { childList: true, subtree: true });
  });
}

const field = (page: Page) => page.getByRole('combobox', { name: 'CLUB' });

async function expectOpenAndUsable(page: Page): Promise<void> {
  await expect(field(page)).toHaveAttribute('data-qa-focused', 'on-appear');
  // The list has loaded, so every mount effect has long run: it is still open and focused.
  await field(page).fill(CLUB);
  await expect(page.getByRole('option', { name: CLUB })).toBeVisible();
  await expect(field(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(field(page)).toBeFocused();
}

test.describe('the Leaderboard club search, focused as it appears', () => {
  test('wide screen: the list stays open, and a club can be chosen', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await signIn(page, viewer);
    await focusOnAppear(page);
    await page.goto('/leaderboard');
    await expect(field(page)).toHaveAttribute('data-qa-focused', 'on-appear');
    await expect(field(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('listbox', { name: 'Clubs' }).getByRole('option').first()).toBeVisible();
    await expectOpenAndUsable(page);
    await page.getByRole('option', { name: CLUB }).click();
    await expect(field(page)).toHaveValue(CLUB);
    await expect(field(page)).toHaveAttribute('aria-expanded', 'false');
  });

  test('390 px: the sheet opened from the CLUB button stays open', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await signIn(page, viewer);
    await focusOnAppear(page);
    await page.goto('/leaderboard');
    await page.getByRole('button', { name: /^CLUB All clubs$/ }).click();
    await expectOpenAndUsable(page);
  });
});
