// Decision Log #878: the on-device accessibility preference store.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  ACCESSIBILITY_STORAGE_KEY,
  applyAccessibilityPrefs,
  getEffectiveAccessibility,
  initAccessibilityPrefs,
  prefersReducedMotionNow,
  resetAccessibilityPrefsForTests,
  setAccessibilityPref,
} from "./accessibilityPrefs";

function mockDevice(motion: boolean, contrast: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes("reduced-motion") ? motion : query.includes("prefers-contrast") ? contrast : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

describe("accessibilityPrefs", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAccessibilityPrefsForTests();
    mockDevice(false, false);
    document.documentElement.removeAttribute("data-motion");
    document.documentElement.removeAttribute("data-contrast");
  });
  afterEach(() => vi.restoreAllMocks());

  it("starts off, and reads a saved choice", () => {
    expect(getEffectiveAccessibility().motion).toBe(false);
    window.localStorage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify({ motion: true, contrast: false }));
    resetAccessibilityPrefsForTests();
    expect(getEffectiveAccessibility()).toMatchObject({ motion: true, contrast: false });
  });

  it("ignores corrupt storage", () => {
    window.localStorage.setItem(ACCESSIBILITY_STORAGE_KEY, "{not json");
    resetAccessibilityPrefsForTests();
    expect(getEffectiveAccessibility()).toMatchObject({ motion: false, contrast: false });
  });

  it("writes one JSON key and applies then removes the attributes", () => {
    setAccessibilityPref("motion", true);
    setAccessibilityPref("contrast", true);
    expect(JSON.parse(window.localStorage.getItem(ACCESSIBILITY_STORAGE_KEY) as string)).toEqual({ motion: true, contrast: true });
    expect(document.documentElement.getAttribute("data-motion")).toBe("reduced");
    expect(document.documentElement.getAttribute("data-contrast")).toBe("more");
    setAccessibilityPref("motion", false);
    setAccessibilityPref("contrast", false);
    expect(document.documentElement.hasAttribute("data-motion")).toBe(false);
    expect(document.documentElement.hasAttribute("data-contrast")).toBe(false);
  });

  it("still works for the session when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    resetAccessibilityPrefsForTests();
    expect(() => setAccessibilityPref("motion", true)).not.toThrow();
    expect(prefersReducedMotionNow()).toBe(true);
  });

  it("follows a change made in another tab (storage event)", () => {
    initAccessibilityPrefs();
    window.localStorage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify({ motion: false, contrast: true }));
    window.dispatchEvent(new StorageEvent("storage", { key: ACCESSIBILITY_STORAGE_KEY }));
    expect(document.documentElement.getAttribute("data-contrast")).toBe("more");
  });

  it("the device setting wins: it can only be added to, never switched off", () => {
    mockDevice(true, true);
    resetAccessibilityPrefsForTests();
    setAccessibilityPref("motion", false);
    const state = getEffectiveAccessibility();
    expect(state.device).toEqual({ motion: true, contrast: true });
    expect(state.motion).toBe(true);
    expect(state.contrast).toBe(true);
    applyAccessibilityPrefs();
    expect(document.documentElement.getAttribute("data-motion")).toBe("reduced");
  });
});
