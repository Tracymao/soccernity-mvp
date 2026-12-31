// The Light / Dark / System choice (Decision Log #1048), and the pre-paint script that shares its rule.
import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { colors } from "@soccernity/shared";
import {
  THEME_STORAGE_KEY,
  getResolvedTheme,
  getThemeChoice,
  initThemePreference,
  resetThemePrefForTests,
  setThemeChoice,
} from "./themePref";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (path: string) => readFileSync(join(HERE, path), "utf8");

const device = { dark: false, onChange: [] as Array<() => void> };
window.matchMedia = vi.fn().mockImplementation(() => ({
  get matches() {
    return device.dark;
  },
  addEventListener: (_: string, listener: () => void) => device.onChange.push(listener),
  removeEventListener: vi.fn(),
})) as unknown as typeof window.matchMedia;

const root = document.documentElement;
const cssVar = (name: string) => root.style.getPropertyValue(name);

function runThemeInit(): string | null {
  root.removeAttribute("data-theme");
  new Function(read("../../public/theme-init.js"))();
  return root.getAttribute("data-theme");
}

beforeEach(() => {
  window.localStorage.clear();
  device.dark = false;
  resetThemePrefForTests();
});

describe("theme choice", () => {
  it("defaults to System and follows the device, live", () => {
    initThemePreference();
    expect(getThemeChoice()).toBe("system");
    expect(root.dataset.theme).toBe("light");
    device.dark = true;
    device.onChange.forEach((listener) => listener());
    expect(root.dataset.theme).toBe("dark");
    expect(cssVar("--sn-background-page")).toBe(colors.dark.backgroundPage);
  });

  it("a saved Light or Dark beats the device", () => {
    device.dark = true;
    setThemeChoice("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(getResolvedTheme()).toBe("light");
    device.dark = false;
    setThemeChoice("dark");
    expect(root.dataset.theme).toBe("dark");
  });

  it("primary buttons are navy and white in light, green and navy in dark", () => {
    setThemeChoice("light");
    expect([cssVar("--sn-button-primary-bg"), cssVar("--sn-button-primary-text")]).toEqual(["#282E65", "#FFFFFF"]);
    setThemeChoice("dark");
    expect([cssVar("--sn-button-primary-bg"), cssVar("--sn-button-primary-text")]).toEqual(["#7BB929", "#282E65"]);
  });

  it("still works when storage is blocked", () => {
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(getThemeChoice()).toBe("system");
    setThemeChoice("dark");
    expect(root.dataset.theme).toBe("dark");
    expect(runThemeInit()).toBe("light");
    get.mockRestore();
    set.mockRestore();
  });
});

describe("public/theme-init.js", () => {
  it("applies the same rule before the first paint", () => {
    expect(runThemeInit()).toBe("light");
    device.dark = true;
    expect(runThemeInit()).toBe("dark");
    window.localStorage.setItem(THEME_STORAGE_KEY, "light");
    expect(runThemeInit()).toBe("light");
    device.dark = false;
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    expect(runThemeInit()).toBe("dark");
  });

  it("is loaded from a file in <head>, with no inline script", () => {
    const doc = new DOMParser().parseFromString(read("../../index.html"), "text/html");
    expect(doc.head.querySelector('script[src="/theme-init.js"]')).not.toBeNull();
    const inline = Array.from(doc.querySelectorAll("script")).filter((script) => !script.hasAttribute("src"));
    expect(inline).toEqual([]);
  });

  it("splash.css carries the dark token values for the paint before React", () => {
    const css = read("../../public/splash.css").toLowerCase();
    expect(css).toContain(colors.dark.backgroundPage.toLowerCase());
    expect(css).toContain("color-scheme: dark");
  });
});
