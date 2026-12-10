// Accessibility preferences kept on this device only (Decision Log #871, register Section 412).
// One localStorage key holds { motion, contrast }. No API, no account field. The device's own setting
// (prefers-reduced-motion / prefers-contrast) always wins: the effective state is "device asks OR the
// person switched it on", so a switch can add to the device setting but never remove it.
// Every storage call is wrapped: when storage is blocked the choice still works for the session.
import { useSyncExternalStore } from "react";

export const ACCESSIBILITY_STORAGE_KEY = "soccernity.accessibility.v1";

export interface AccessibilityPrefs {
  motion: boolean;
  contrast: boolean;
}

export interface EffectiveAccessibility {
  /** What the person switched on here. */
  saved: AccessibilityPrefs;
  /** What the device asks for. */
  device: AccessibilityPrefs;
  /** Device OR saved: what the page actually does. */
  motion: boolean;
  contrast: boolean;
}

const OFF: AccessibilityPrefs = { motion: false, contrast: false };
const MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const CONTRAST_QUERY = "(prefers-contrast: more)";

let saved: AccessibilityPrefs = OFF;
let loaded = false;
const listeners = new Set<() => void>();

function parse(raw: string | null): AccessibilityPrefs {
  if (!raw) return OFF;
  try {
    const value = JSON.parse(raw) as Partial<AccessibilityPrefs> | null;
    return { motion: value?.motion === true, contrast: value?.contrast === true };
  } catch {
    return OFF;
  }
}

function readStorage(): AccessibilityPrefs {
  try {
    return parse(window.localStorage.getItem(ACCESSIBILITY_STORAGE_KEY));
  } catch {
    return OFF;
  }
}

function media(query: string): MediaQueryList | null {
  try {
    return typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(query) : null;
  } catch {
    return null;
  }
}

export function readDevicePrefs(): AccessibilityPrefs {
  return { motion: media(MOTION_QUERY)?.matches === true, contrast: media(CONTRAST_QUERY)?.matches === true };
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  saved = readStorage();
}

let snapshot: EffectiveAccessibility | null = null;
function compute(): EffectiveAccessibility {
  ensureLoaded();
  const device = readDevicePrefs();
  if (
    snapshot &&
    snapshot.saved === saved &&
    snapshot.device.motion === device.motion &&
    snapshot.device.contrast === device.contrast
  ) {
    return snapshot;
  }
  snapshot = { saved, device, motion: device.motion || saved.motion, contrast: device.contrast || saved.contrast };
  return snapshot;
}

/** What the page does right now: the device asks OR the person switched it on. */
export function getEffectiveAccessibility(): EffectiveAccessibility {
  return compute();
}

/** One place for JavaScript motion checks (smooth scroll, exit timers, autoplay, view transitions). */
export function prefersReducedMotionNow(): boolean {
  return compute().motion;
}

export function applyAccessibilityPrefs(root: HTMLElement = document.documentElement): void {
  const state = compute();
  if (state.motion) root.setAttribute("data-motion", "reduced");
  else root.removeAttribute("data-motion");
  if (state.contrast) root.setAttribute("data-contrast", "more");
  else root.removeAttribute("data-contrast");
}

function emit() {
  applyAccessibilityPrefs();
  listeners.forEach((listener) => listener());
}

/** Save one choice. Storage failures are swallowed: the choice still holds for this session. */
export function setAccessibilityPref(key: keyof AccessibilityPrefs, value: boolean): void {
  ensureLoaded();
  saved = { ...saved, [key]: value };
  try {
    window.localStorage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify(saved));
  } catch {
    /* storage blocked: session only */
  }
  emit();
}

let watching = false;
function watch() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  window.addEventListener("storage", (event) => {
    if (event.key !== null && event.key !== ACCESSIBILITY_STORAGE_KEY) return;
    saved = readStorage();
    emit();
  });
  for (const query of [MOTION_QUERY, CONTRAST_QUERY]) {
    const list = media(query);
    if (!list) continue;
    if (typeof list.addEventListener === "function") list.addEventListener("change", emit);
    else if (typeof list.addListener === "function") list.addListener(emit);
  }
}

/** Call once, first thing in main.tsx, before React renders, so the first paint already has the attributes. */
export function initAccessibilityPrefs(): void {
  watch();
  applyAccessibilityPrefs();
}

function subscribe(listener: () => void) {
  watch();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAccessibilityPrefs() {
  const state = useSyncExternalStore(subscribe, compute, compute);
  return {
    ...state,
    setMotion: (value: boolean) => setAccessibilityPref("motion", value),
    setContrast: (value: boolean) => setAccessibilityPref("contrast", value),
  };
}

/** Test helper: forget what was loaded so the next read hits storage again. */
export function resetAccessibilityPrefsForTests(): void {
  loaded = false;
  saved = OFF;
  snapshot = null;
}
