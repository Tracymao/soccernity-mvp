// Light, Dark or System. Kept on this device only: one localStorage key, no API and no account field, so it
// applies on the sign-in screen too. System is the default and follows prefers-color-scheme live.
// Every storage call is wrapped: when storage is blocked the choice still holds for the session.
// public/theme-init.js applies the same rule before the first paint. The same rule as
// apps/web/src/lib/themePref.ts, copied for the reason given in theme/adminTheme.ts.
import { useSyncExternalStore } from "react";
import { applyAdminTheme, type AdminThemeMode } from "../theme/adminTheme";

export const THEME_STORAGE_KEY = "soccernity.admin.theme.v1";
export const THEME_CHOICES = ["light", "dark", "system"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

const DARK_QUERY = "(prefers-color-scheme: dark)";

let choice: ThemeChoice = "system";
let loaded = false;
const listeners = new Set<() => void>();

function parse(raw: string | null): ThemeChoice {
  return raw === "light" || raw === "dark" ? raw : "system";
}

function readStorage(): ThemeChoice {
  try {
    return parse(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
}

function media(): MediaQueryList | null {
  try {
    return typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(DARK_QUERY) : null;
  } catch {
    return null;
  }
}

export function getThemeChoice(): ThemeChoice {
  if (!loaded) {
    loaded = true;
    choice = readStorage();
  }
  return choice;
}

/** The theme on screen: the person's choice, or the device's when the choice is System. */
export function getResolvedTheme(): AdminThemeMode {
  const current = getThemeChoice();
  if (current !== "system") return current;
  return media()?.matches === true ? "dark" : "light";
}

function emit() {
  applyAdminTheme(getResolvedTheme());
  listeners.forEach((listener) => listener());
}

export function setThemeChoice(value: ThemeChoice): void {
  loaded = true;
  choice = value;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, value);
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
    if (event.key !== null && event.key !== THEME_STORAGE_KEY) return;
    choice = readStorage();
    emit();
  });
  const list = media();
  if (!list) return;
  if (typeof list.addEventListener === "function") list.addEventListener("change", emit);
  else if (typeof list.addListener === "function") list.addListener(emit);
}

/** Call once in main.tsx, before React renders. */
export function initThemePreference(): void {
  watch();
  applyAdminTheme(getResolvedTheme());
}

function subscribe(listener: () => void) {
  watch();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useThemeChoice(): [ThemeChoice, (value: ThemeChoice) => void] {
  return [useSyncExternalStore(subscribe, getThemeChoice, getThemeChoice), setThemeChoice];
}

export function useResolvedTheme(): AdminThemeMode {
  return useSyncExternalStore(subscribe, getResolvedTheme, getResolvedTheme);
}

/** Test helper: forget what was loaded so the next read hits storage again. */
export function resetThemePrefForTests(): void {
  loaded = false;
  choice = "system";
}
