// Decision Log #878: Settings > Accessibility. The two switches are live and saved on this device only.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import AccessibilityPage from "./AccessibilityPage";
import { ACCESSIBILITY_STORAGE_KEY, resetAccessibilityPrefsForTests } from "../../lib/accessibilityPrefs";
import { seedSession, clearSession } from "../../test/session";
import { THEME_STORAGE_KEY, resetThemePrefForTests } from "../../lib/themePref";

function mockDevice(motion: boolean, contrast: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes("reduced-motion") ? motion : query.includes("prefers-contrast") ? contrast : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AccessibilityPage />
    </MemoryRouter>,
  );
}

describe("AccessibilityPage", () => {
  beforeEach(() => {
    seedSession("token");
    window.localStorage.clear();
    resetAccessibilityPrefsForTests();
    resetThemePrefForTests();
    mockDevice(false, false);
  });
  afterEach(() => {
    cleanup();
    clearSession();
  });

  it("both switches start off with the saved-on-this-device note", () => {
    renderPage();
    const [motion, contrast] = screen.getAllByRole("switch") as HTMLButtonElement[];
    expect(motion.getAttribute("aria-checked")).toBe("false");
    expect(contrast.getAttribute("aria-checked")).toBe("false");
    expect(screen.getAllByText("Saved on this device.")).toHaveLength(3); // Theme and the two switches
    expect(screen.queryByText(/Not adjustable yet\. (Motion|Contrast)/)).toBeNull();
  });

  it("turning Reduce motion on saves it and sets the attribute", () => {
    renderPage();
    fireEvent.click(screen.getAllByRole("switch")[0]);
    expect(screen.getAllByRole("switch")[0].getAttribute("aria-checked")).toBe("true");
    expect(JSON.parse(window.localStorage.getItem(ACCESSIBILITY_STORAGE_KEY) as string).motion).toBe(true);
    expect(document.documentElement.getAttribute("data-motion")).toBe("reduced");
    expect(screen.getAllByRole("switch")[1].getAttribute("aria-checked")).toBe("false");
  });

  it("turning Increase contrast on sets data-contrast", () => {
    renderPage();
    fireEvent.click(screen.getAllByRole("switch")[1]);
    expect(document.documentElement.getAttribute("data-contrast")).toBe("more");
  });

  it("when the device already asks, the switch is On, locked, and says why", () => {
    mockDevice(true, true);
    resetAccessibilityPrefsForTests();
    renderPage();
    const [motion, contrast] = screen.getAllByRole("switch") as HTMLButtonElement[];
    for (const toggle of [motion, contrast]) {
      expect(toggle.getAttribute("aria-checked")).toBe("true");
      expect(toggle.disabled).toBe(true);
    }
    expect(screen.getByText("Your device already asks for reduced motion, so this stays on.")).not.toBeNull();
    expect(screen.getByText("Your device already asks for more contrast, so this stays on.")).not.toBeNull();
  });

  it("offers Light, Dark or System, System by default, and applies the choice", () => {
    renderPage();
    const system = screen.getByRole("radio", { name: "System" }) as HTMLInputElement;
    expect(system.checked).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("offers the theme signed out too", () => {
    clearSession();
    renderPage();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByRole("link", { name: "Log in" })).not.toBeNull();
  });

  it("Text size is untouched", () => {
    renderPage();
    expect(screen.getByText("Text size")).not.toBeNull();
    expect(screen.getByText("Default")).not.toBeNull();
  });
});
