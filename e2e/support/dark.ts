import * as fs from 'fs';
import * as path from 'path';
import { expect, type Browser, type BrowserContext, type Locator, type Page, type TestInfo } from '@playwright/test';
import { adminToken } from './helpers';
import { RUN_DIR, URLS } from './stack';

// Pre-launch FX22 (specs 98-*): the dark mode checks, shared by the web and the Admin Console.
//
// What a dark check does on one screen (or one open dialog):
//   - the dark theme is on <html> and the page itself is dark;
//   - the page does not scroll sideways;
//   - no large light surface is left (pictures, video, canvases, drawn illustrations and the two-factor QR ground excepted);
//   - every visible word is at least 4.5:1 against what is really behind it. "Behind it" is read from the pixels: the
//     screen is shot a second time with all text made invisible, and the colour under each line is taken from that shot, so
//     layers and pseudo-element fills count. Text over a picture or a gradient is listed for an eye check, not judged.
//   - a picture of the screen is kept with the run's artifacts.
//
// The only exceptions are disabled or inactive controls and the cases the two dark mode reports list as the same in light
// (docs/dm-2-dark-web-report.md, docs/dm-3-dark-admin-email-report.md).

export const WIDTHS = [1280, 390] as const;
export type Width = (typeof WIDTHS)[number];
export const heightFor = (width: number): number => (width <= 700 ? 844 : 900);

/** Screens are only as tall as this when measured; anything further down a very long list repeats what is above it. */
const MAX_HEIGHT = 8000;
const MIN_RATIO = 4.5;
/** A light patch of at least this many pixels (about 50 x 50) counts as a surface. */
const LIGHT_AREA = 2500;

/** From the dark mode reports: the same in light, so allowed here. Disabled controls are handled separately. */
const LISTED_EXCEPTIONS: Array<[string, string]> = [
  ['.lb-medal--1', 'leaderboard first place medal (DM-2 report: same in light)'],
  ['.comment--hidden', 'a comment hidden by the post author, faded on purpose (DM-2 report)'],
  ['.competition-switcher__arrow--off', 'entry switcher arrow at the end of its range (DM-2 report: inactive control)'],
];

export interface TextFinding {
  text: string;
  where: string;
  ratio: number;
  fg: string;
  bg: string;
  lightRatio?: number;
  allowed?: string;
}
export interface LightPatch {
  x: number;
  y: number;
  width: number;
  height: number;
  where: string;
}
export interface DarkResult {
  name: string;
  width: number;
  theme: { attr: string | null; scheme: string; pageLuminance: number };
  sideways: number;
  measured: number;
  low: TextFinding[];
  overPicture: TextFinding[];
  light: LightPatch[];
  screenshot: string;
}

// ---------------------------------------------------------------------------------------------------------------------
// Browser contexts
// ---------------------------------------------------------------------------------------------------------------------

/** A web context on a device set to dark. Animations are reduced so a screen is measured at rest. */
export async function darkWebContext(browser: Browser, width: number): Promise<BrowserContext> {
  return browser.newContext({
    baseURL: URLS.web,
    viewport: { width, height: heightFor(width) },
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
}

/**
 * An Admin Console page on a dark device, signed in as the account given. The same stand-in for the boot refresh as
 * support/helpers.ts adminPageAs, except that the token is asked for each time (a long sweep outlives one token).
 */
export async function darkAdminPage(
  browser: Browser,
  who: { email: string; password: string } | null,
  width: number,
): Promise<Page> {
  const ctx = await browser.newContext({
    baseURL: URLS.admin,
    viewport: { width, height: heightFor(width) },
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
  if (who) await signInStub(ctx, who);
  return ctx.newPage();
}

export async function signInStub(ctx: BrowserContext, who: { email: string; password: string }): Promise<void> {
  const cors = {
    'access-control-allow-origin': URLS.admin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type, authorization, x-auth-mode',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'Origin',
  };
  await ctx.route(`${URLS.api}/admin/auth/refresh`, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const accessToken = await adminToken(who.email, who.password);
    return route.fulfill({
      status: 200,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({
        accessToken,
        accessTokenExpiresIn: 900,
        refreshTokenExpiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      }),
    });
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Settling
// ---------------------------------------------------------------------------------------------------------------------

/** Waits for the screen to stop changing: requests done, no loading state, fonts and pictures in. */
export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('load');
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
  await expect(page.locator('.sn-boot')).toHaveCount(0);
  await page
    .waitForFunction(() => !document.querySelector('[aria-busy="true"]'), undefined, { timeout: 10_000 })
    .catch(() => undefined);
  await page.evaluate(async () => {
    await document.fonts.ready;
    const pending = Array.from(document.images)
      .filter((img) => !img.complete)
      .map((img) => img.decode().catch(() => undefined));
    await Promise.race([Promise.all(pending), new Promise((done) => setTimeout(done, 4000))]);
    // Two frames, so what was just laid out has been painted.
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Measuring
// ---------------------------------------------------------------------------------------------------------------------

interface Item {
  text: string;
  where: string;
  rect: { x: number; y: number; w: number; h: number };
  fg: [number, number, number, number];
  opacity: number;
  overMedia: boolean;
  allowed?: string;
}

interface Collected {
  items: Item[];
  exclude: Array<{ x: number; y: number; w: number; h: number }>;
  area: { x: number; y: number; w: number; h: number };
}

const HIDE_TEXT = `
*, *::before, *::after, *::placeholder {
  -webkit-text-fill-color: transparent !important;
  text-shadow: none !important;
  text-decoration-color: transparent !important;
  caret-color: transparent !important;
  transition: none !important;
}
svg text, svg tspan { fill: transparent !important; }
`;

async function collect(page: Page, scope?: Locator): Promise<Collected> {
  const handle = scope ? await scope.elementHandle() : null;
  return page.evaluate(
    ({ root, exceptions }) => {
      const top = (root as HTMLElement | null) ?? document.body;
      // Everything answers hit tests while measuring, so a layer with pointer-events: none still counts.
      const probe = document.createElement('style');
      probe.textContent = '*, *::before, *::after { pointer-events: auto !important; }';
      document.head.appendChild(probe);

      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const paint = canvas.getContext('2d', { willReadFrequently: true })!;
      const rgba = (colour: string): [number, number, number, number] => {
        paint.clearRect(0, 0, 1, 1);
        paint.fillStyle = '#000';
        paint.fillStyle = colour;
        paint.fillRect(0, 0, 1, 1);
        const d = paint.getImageData(0, 0, 1, 1).data;
        return [d[0], d[1], d[2], d[3] / 255];
      };
      const describe = (el: Element): string => {
        const one = (node: Element) => {
          const cls = typeof node.className === 'string' ? node.className.trim().split(/\s+/).filter(Boolean) : [];
          return `${node.tagName.toLowerCase()}${cls.length ? `.${cls.slice(0, 3).join('.')}` : ''}`;
        };
        return el.parentElement ? `${one(el.parentElement)} > ${one(el)}` : one(el);
      };
      const opacityOf = (el: Element): number => {
        let value = 1;
        for (let node: Element | null = el; node; node = node.parentElement) value *= Number(getComputedStyle(node).opacity);
        return value;
      };
      /** Screen reader only text, and anything else squeezed to a dot. */
      const squeezed = (el: Element): boolean => {
        for (let node: Element | null = el; node && node !== document.documentElement; node = node.parentElement) {
          const style = getComputedStyle(node);
          if (style.overflow === 'visible') continue;
          const box = node.getBoundingClientRect();
          if (box.width <= 1 || box.height <= 1) return true;
        }
        return false;
      };
      const exceptionFor = (el: Element): string | undefined => {
        if (el.closest(':disabled, [aria-disabled="true"]')) return 'disabled control';
        const label = el.closest('label');
        if (label && (label.querySelector(':disabled') || (label as HTMLLabelElement).control?.matches(':disabled'))) {
          return 'disabled control';
        }
        for (const [selector, reason] of exceptions) if (el.closest(selector)) return reason;
        return undefined;
      };
      type Box = { x: number; y: number; w: number; h: number };
      /** The part of a box that is really on show: inside every clipping ancestor and inside the window. */
      const visiblePart = (el: Element, box: DOMRect): Box | null => {
        let left = box.left;
        let right = box.right;
        let upper = box.top;
        let lower = box.bottom;
        for (let node: Element | null = el; node && node !== document.documentElement; node = node.parentElement) {
          const style = getComputedStyle(node);
          if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
            const clip = node.getBoundingClientRect();
            if (style.overflowX !== 'visible') {
              left = Math.max(left, clip.left);
              right = Math.min(right, clip.right);
            }
            if (style.overflowY !== 'visible') {
              upper = Math.max(upper, clip.top);
              lower = Math.min(lower, clip.bottom);
            }
          }
          if (style.position === 'fixed') break;
        }
        left = Math.max(left, 0);
        upper = Math.max(upper, 0);
        right = Math.min(right, window.innerWidth);
        lower = Math.min(lower, window.innerHeight);
        if (right - left < 2 || lower - upper < 4) return null;
        return { x: left, y: upper, w: right - left, h: lower - upper };
      };
      const isPicture = (el: Element): boolean =>
        /^(IMG|VIDEO|CANVAS|PICTURE|IFRAME)$/.test(el.tagName) || getComputedStyle(el).backgroundImage !== 'none';
      /** Where the line of text sits: whether something else covers it, and whether a picture is under it. */
      const place = (el: Element, box: Box): { covered: boolean; overMedia: boolean } => {
        const stack = document.elementsFromPoint(box.x + box.w / 2, box.y + box.h / 2);
        const own = stack.findIndex((node) => node === el || el.contains(node) || node.contains(el));
        const first = stack[0];
        const covered = !!first && !(first === el || el.contains(first) || first.contains(el));
        const under = own >= 0 ? stack.slice(own) : stack;
        return { covered, overMedia: under.some(isPicture) };
      };

      const items: Item[] = [];
      const add = (el: Element, text: string, box: Box, colour: string, extraOpacity = 1) => {
        const where = describe(el);
        const opacity = opacityOf(el) * extraOpacity;
        if (opacity < 0.05) return;
        const { covered, overMedia } = place(el, box);
        if (covered) return;
        const fg = rgba(colour);
        if (fg[3] === 0) return;
        items.push({ text: text.slice(0, 60), where, rect: box, fg, opacity, overMedia, allowed: exceptionFor(el) });
      };

      // 1. Text nodes.
      const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (!/[\p{L}\p{N}]/u.test(text)) continue;
        const el = node.parentElement;
        if (!el || el.closest('script, style, noscript, template, option')) continue;
        const style = getComputedStyle(el);
        if (style.visibility !== 'visible' || squeezed(el)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const colour =
          el instanceof SVGElement ? style.fill : style.getPropertyValue('-webkit-text-fill-color') || style.color;
        for (const line of Array.from(range.getClientRects()).slice(0, 3)) {
          const box = visiblePart(el, line);
          if (box) add(el, text, box, colour);
        }
      }

      // 2. What is typed in a field, or shown in it before anything is typed.
      const fields = Array.from(top.querySelectorAll<HTMLElement>('input, textarea, select'));
      for (const field of fields) {
        const style = getComputedStyle(field);
        if (style.visibility !== 'visible' || squeezed(field)) continue;
        const input = field as HTMLInputElement;
        if (['checkbox', 'radio', 'range', 'hidden', 'file', 'color'].includes(input.type)) continue;
        let text = '';
        let colour = style.color;
        let faded = 1;
        if (field instanceof HTMLSelectElement) text = field.selectedOptions[0]?.textContent?.trim() ?? '';
        else if (input.value) text = input.type === 'password' ? '••••' : input.value;
        else if (input.placeholder) {
          text = input.placeholder;
          const hint = getComputedStyle(field, '::placeholder');
          colour = hint.color;
          faded = Number(hint.opacity);
        }
        if (!text.trim()) continue;
        const box = field.getBoundingClientRect();
        if (box.width < 8 || box.height < 8) continue;
        const size = parseFloat(style.fontSize);
        paint.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
        const room = box.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const line = new DOMRect(
          box.left + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth),
          field instanceof HTMLTextAreaElement ? box.top + parseFloat(style.paddingTop) : box.top + box.height / 2 - size / 2,
          Math.max(4, Math.min(room, paint.measureText(text).width)),
          size,
        );
        const shown = visiblePart(field, line);
        if (shown) add(field, text, shown, colour, faded);
      }

      // 3. Words drawn by ::before and ::after (the column names on table cards, for one).
      for (const el of [top, ...Array.from(top.querySelectorAll('*'))]) {
        for (const pseudo of ['::before', '::after'] as const) {
          const style = getComputedStyle(el, pseudo);
          const content = style.content;
          if (!content.startsWith('"') || !/[\p{L}\p{N}]/u.test(content) || style.display === 'none') continue;
          if (getComputedStyle(el).visibility !== 'visible' || squeezed(el)) continue;
          const box = el.getClientRects()[0];
          const shown = box ? visiblePart(el, box) : null;
          if (shown) add(el, content.slice(1, -1), shown, style.color);
        }
      }

      // Areas where light pixels are expected.
      const exclude: Box[] = [];
      for (const el of Array.from(document.querySelectorAll('*'))) {
        const big = el.tagName === 'svg' && el.getBoundingClientRect().width * el.getBoundingClientRect().height > 1024;
        const qr = el.matches('.tf-qr, [class*="two-factor"][class*="qr"]');
        if (!big && !qr && !isPicture(el)) continue;
        // A gradient alone is a fill, not a picture.
        const image = getComputedStyle(el).backgroundImage;
        if (!big && !qr && !/^(IMG|VIDEO|CANVAS|PICTURE|IFRAME)$/.test(el.tagName) && !image.includes('url(')) continue;
        const box = el.getBoundingClientRect();
        if (box.width && box.height) exclude.push({ x: box.left, y: box.top, w: box.width, h: box.height });
      }

      const bounds = root ? top.getBoundingClientRect() : new DOMRect(0, 0, window.innerWidth, window.innerHeight);
      probe.remove();
      return { items, exclude, area: { x: bounds.left, y: bounds.top, w: bounds.width, h: bounds.height } };
    },
    { root: handle, exceptions: LISTED_EXCEPTIONS },
  );
}

interface Analysed {
  low: TextFinding[];
  overPicture: TextFinding[];
  patches: Array<{ x: number; y: number; width: number; height: number }>;
}

/** Reads the shot taken with the text hidden. Runs in a blank page, which needs no image library. */
async function analyse(page: Page, png: Buffer, collected: Collected): Promise<Analysed> {
  const blank = await page.context().newPage();
  try {
    return await blank.evaluate(
      async ({ data, items, exclude, area, minRatio, lightArea }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const W = image.width;
        const H = image.height;
        const canvas = new OffscreenCanvas(W, H);
        const context = canvas.getContext('2d', { willReadFrequently: true })!;
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0, 0, W, H).data;
        const lum = (r: number, g: number, b: number): number => {
          const f = (v: number) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          };
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        const hex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

        const low: TextFinding[] = [];
        const overPicture: TextFinding[] = [];
        for (const item of items) {
          const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
          let total = 0;
          const stepX = Math.max(1, Math.floor(item.rect.w / 24));
          const stepY = Math.max(1, Math.floor(item.rect.h / 10));
          for (let y = Math.ceil(item.rect.y); y < Math.min(H, item.rect.y + item.rect.h); y += stepY) {
            for (let x = Math.ceil(item.rect.x); x < Math.min(W, item.rect.x + item.rect.w); x += stepX) {
              const at = (y * W + x) * 4;
              const key = ((pixels[at] >> 3) << 10) | ((pixels[at + 1] >> 3) << 5) | (pixels[at + 2] >> 3);
              const b = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
              b.n += 1;
              b.r += pixels[at];
              b.g += pixels[at + 1];
              b.b += pixels[at + 2];
              buckets.set(key, b);
              total += 1;
            }
          }
          if (total === 0) continue;
          const main = [...buckets.values()].sort((a, b) => b.n - a.n)[0];
          const bg = [main.r / main.n, main.g / main.n, main.b / main.n];
          const alpha = item.fg[3] * item.opacity;
          const fg = [0, 1, 2].map((i) => item.fg[i] * alpha + bg[i] * (1 - alpha));
          const got = ratio(lum(fg[0], fg[1], fg[2]), lum(bg[0], bg[1], bg[2]));
          const finding = {
            text: item.text,
            where: item.where,
            ratio: Math.round(got * 100) / 100,
            fg: hex(fg),
            bg: hex(bg),
            ...(item.allowed ? { allowed: item.allowed } : {}),
          };
          const busy = main.n / total < 0.5;
          if (item.overMedia || busy) overPicture.push(finding);
          else if (got < minRatio - 0.005) low.push(finding);
        }

        // Light patches: 8px cells that are almost wholly light, joined up.
        const CELL = 8;
        const cols = Math.floor(W / CELL);
        const rows = Math.floor(H / CELL);
        const lit = new Uint8Array(cols * rows);
        const overlaps = (x: number, y: number) =>
          exclude.some((e) => x < e.x + e.w && x + CELL > e.x && y < e.y + e.h && y + CELL > e.y);
        for (let cy = 0; cy < rows; cy += 1) {
          for (let cx = 0; cx < cols; cx += 1) {
            const x0 = cx * CELL;
            const y0 = cy * CELL;
            if (x0 < area.x - 1 || y0 < area.y - 1 || x0 + CELL > area.x + area.w + 1 || y0 + CELL > area.y + area.h + 1) continue;
            let bright = 0;
            for (let y = y0 + 1; y < y0 + CELL; y += 2) {
              for (let x = x0 + 1; x < x0 + CELL; x += 2) {
                const at = (y * W + x) * 4;
                if (lum(pixels[at], pixels[at + 1], pixels[at + 2]) > 0.5) bright += 1;
              }
            }
            if (bright >= 15 && !overlaps(x0, y0)) lit[cy * cols + cx] = 1;
          }
        }
        const patches: Array<{ x: number; y: number; width: number; height: number }> = [];
        for (let start = 0; start < lit.length; start += 1) {
          if (lit[start] !== 1) continue;
          lit[start] = 2;
          const queue = [start];
          let n = 0;
          let minX = cols;
          let maxX = 0;
          let minY = rows;
          let maxY = 0;
          while (queue.length) {
            const at = queue.pop()!;
            const x = at % cols;
            const y = (at - x) / cols;
            n += 1;
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
            for (const next of [x > 0 ? at - 1 : -1, x < cols - 1 ? at + 1 : -1, at - cols, at + cols]) {
              if (next >= 0 && next < lit.length && lit[next] === 1) {
                lit[next] = 2;
                queue.push(next);
              }
            }
          }
          if (n * CELL * CELL >= lightArea) {
            patches.push({ x: minX * CELL, y: minY * CELL, width: (maxX - minX + 1) * CELL, height: (maxY - minY + 1) * CELL });
          }
        }
        return { low, overPicture, patches };
      },
      {
        data: png.toString('base64'),
        items: collected.items,
        exclude: collected.exclude,
        area: collected.area,
        minRatio: MIN_RATIO,
        lightArea: LIGHT_AREA,
      },
    );
  } finally {
    await blank.close();
  }
}

async function shootWithoutText(page: Page): Promise<Buffer> {
  const style = await page.addStyleTag({ content: HIDE_TEXT });
  try {
    return await page.screenshot({ animations: 'disabled', scale: 'css' });
  } finally {
    await style.evaluate((node) => (node as HTMLElement).remove());
  }
}

/** The text measurement alone, for one theme, on the screen as it stands. Used by the checks below and for emails. */
export async function measureText(page: Page, scope?: Locator): Promise<Analysed & { measured: number }> {
  const collected = await collect(page, scope);
  const shot = await shootWithoutText(page);
  return { ...(await analyse(page, shot, collected)), measured: collected.items.length };
}

const fileName = (name: string) => name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();

/** One line per screen checked, kept with the artifacts: the route table in the report is built from these. */
function record(result: DarkResult): void {
  const dir = path.join(RUN_DIR, 'artifacts', 'dark-results');
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(path.join(dir, `results-${process.pid}.ndjson`), `${JSON.stringify(result)}\n`);
}

export interface CheckOptions {
  /** For a menu that closes when the window changes size: measure it in the window as it is. */
  keepViewport?: boolean;
  /** Check only this dialog, menu or region, in the window as it is. */
  scope?: Locator;
}

/**
 * The whole dark check on the screen as it stands. Failures are soft, so one run reports every screen.
 * The window is made as tall as the page while measuring, then put back.
 */
export async function checkDark(page: Page, testInfo: TestInfo, name: string, opts: CheckOptions = {}): Promise<DarkResult> {
  const size = page.viewportSize()!;
  await settle(page);

  const theme = await page.evaluate(() => {
    const root = document.documentElement;
    const bg = [getComputedStyle(document.body).backgroundColor, getComputedStyle(root).backgroundColor].find(
      (value) => value !== 'rgba(0, 0, 0, 0)' && value !== 'transparent',
    );
    const [r, g, b] = (bg?.match(/[\d.]+/g) ?? ['255', '255', '255']).map(Number);
    const f = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    return {
      attr: root.getAttribute('data-theme'),
      scheme: getComputedStyle(root).colorScheme,
      pageLuminance: Math.round((0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)) * 1000) / 1000,
    };
  });
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  const tall = opts.keepViewport
    ? size.height
    : opts.scope
    ? Math.max(size.height, 1400)
    : await page.evaluate(
        ({ max, min }) => {
          // The page's own height, or that of the scrolling column inside a full-height screen (the Console, Messages).
          let need = document.documentElement.scrollHeight;
          for (const el of Array.from(document.querySelectorAll<HTMLElement>('main, [class*="content"], [class*="scroll"]'))) {
            if (el.scrollHeight > el.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) {
              need = Math.max(need, min + el.scrollHeight - el.clientHeight);
            }
          }
          return Math.min(max, Math.max(min, need));
        },
        { max: MAX_HEIGHT, min: size.height },
      );
  if (!opts.keepViewport) {
    await page.setViewportSize({ width: size.width, height: tall });
    await settle(page);
    await page.evaluate(() => window.scrollTo(0, 0));
  }

  const dir = testInfo.outputPath('dark');
  fs.mkdirSync(dir, { recursive: true });
  const screenshot = path.join(dir, `${fileName(name)}-${size.width}.jpg`);
  await page.screenshot({ path: screenshot, type: 'jpeg', quality: 60, animations: 'disabled', scale: 'css' });
  testInfo.attachments.push({ name: `dark ${name} ${size.width}`, path: screenshot, contentType: 'image/jpeg' });

  const collected = await collect(page, opts.scope);
  const analysed = await analyse(page, await shootWithoutText(page), collected);
  const light: LightPatch[] = [];
  for (const patch of analysed.patches) {
    const where = await page.evaluate(({ x, y, width, height }) => {
      const el = document.elementFromPoint(x + width / 2, y + height / 2);
      return el ? `${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '')}` : '?';
    }, patch);
    light.push({ ...patch, where });
  }

  let low = analysed.low.filter((f) => !f.allowed);
  // Say for each low line what it is in light, so a fault of dark mode and one of both themes can be told apart.
  if (low.length > 0) {
    await page.emulateMedia({ colorScheme: 'light' });
    await settle(page);
    const inLight = await measureText(page, opts.scope);
    const all = [...inLight.low, ...inLight.overPicture];
    low = low.map((finding) => {
      const same = all.find((other) => other.text === finding.text && other.where === finding.where);
      return { ...finding, lightRatio: same ? same.ratio : MIN_RATIO };
    });
    await page.emulateMedia({ colorScheme: 'dark' });
  }
  await page.setViewportSize(size);

  const result: DarkResult = {
    name,
    width: size.width,
    theme,
    sideways,
    measured: collected.items.length,
    low,
    overPicture: analysed.overPicture.filter((f) => f.ratio < MIN_RATIO && !f.allowed),
    light,
    screenshot: path.relative(RUN_DIR, screenshot),
  };
  record(result);

  const at = `${name} at ${size.width}px`;
  expect.soft(theme.attr, `${at}: data-theme`).toBe('dark');
  expect.soft(theme.pageLuminance, `${at}: the page itself is dark`).toBeLessThan(0.05);
  expect.soft(sideways, `${at}: the page scrolls sideways`).toBeLessThanOrEqual(1);
  expect.soft(result.light, `${at}: large light surfaces`).toEqual([]);
  expect.soft(result.low, `${at}: text under ${MIN_RATIO}:1`).toEqual([]);
  expect.soft(result.measured, `${at}: something was measured`).toBeGreaterThan(0);
  return result;
}

/** Both widths, one after the other, on the same signed-in page. */
export async function checkBothWidths(
  page: Page,
  testInfo: TestInfo,
  name: string,
  opts: CheckOptions & { open: () => Promise<void> },
): Promise<void> {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: heightFor(width) });
    await opts.open();
    await checkDark(page, testInfo, name, { scope: opts.scope });
  }
}
