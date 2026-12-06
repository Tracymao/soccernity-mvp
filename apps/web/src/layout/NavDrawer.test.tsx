// NavDrawer (Decision Log #772): it traps focus, returns it, closes on Escape, locks the page behind it and plays
// an exit before it unmounts. jsdom has no layout and no matchMedia, so the motion path is driven by a stubbed
// matchMedia and fake timers; Tab is handled by the hook (not by the browser), so keydown on the document is real.
import { useState } from "react";
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import NavDrawer from "./NavDrawer";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.documentElement.className = "";
  // @ts-expect-error -- restore jsdom's lack of matchMedia
  delete window.matchMedia;
});

function stubMotion(reduced: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduced && query.includes("prefers-reduced-motion"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function Harness({ variant = "signed-in", onLogout = () => {} }: { variant?: "signed-in" | "logged-out"; onLogout?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <MemoryRouter>
      <button type="button" onClick={() => setOpen(true)}>
        Opener
      </button>
      {open && <NavDrawer variant={variant} onClose={() => setOpen(false)} onLogout={onLogout} unreadCount={2} />}
    </MemoryRouter>
  );
}

function openDrawer(variant: "signed-in" | "logged-out" = "signed-in") {
  render(<Harness variant={variant} />);
  const opener = screen.getByRole("button", { name: "Opener" });
  opener.focus();
  fireEvent.click(opener);
  return { opener, dialog: screen.getByRole("dialog", { name: "Navigation" }) };
}

const tab = (shift = false) => fireEvent.keyDown(document, { key: "Tab", shiftKey: shift });

describe("NavDrawer focus", () => {
  beforeEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it("moves focus into the dialog on open: the identity link when signed in, Login when logged out", () => {
    const { dialog } = openDrawer();
    expect(document.activeElement).toBe(within(dialog).getByRole("link", { name: /Signed in/ }));
    cleanup();
    const out = openDrawer("logged-out");
    expect(document.activeElement).toBe(within(out.dialog).getByRole("link", { name: "Login" }));
  });

  it("keeps Tab inside: from the last control it wraps to the first, and Shift+Tab from the first wraps to the last", () => {
    const { dialog } = openDrawer();
    const logout = within(dialog).getByRole("button", { name: "Log out" });
    const scrim = within(dialog).getByRole("button", { name: "Close navigation" });
    logout.focus();
    tab();
    expect(document.activeElement).toBe(scrim); // the scrim button is the first stop in the dialog
    tab(true);
    expect(document.activeElement).toBe(logout);
  });

  it("never lets focus leave over twenty Tab presses", () => {
    const { dialog } = openDrawer();
    // The browser would move focus on Tab; here each press steps to the next stop in order, which is what the
    // browser does inside the dialog, and the hook steps the wrap-around itself.
    const stops = Array.from(
      dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
    );
    let index = stops.indexOf(document.activeElement as HTMLElement);
    for (let i = 0; i < 20; i += 1) {
      const wasLast = index === stops.length - 1;
      tab();
      if (wasLast) index = 0;
      else {
        index += 1;
        stops[index].focus();
      }
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });

  it("pulls focus back when it lands outside the dialog by another route", () => {
    const { dialog, opener } = openDrawer();
    opener.focus();
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("closes on Escape (one listener on the document) and returns focus to the button that opened it", () => {
    const { opener } = openDrawer();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("closes on the scrim and returns focus", () => {
    const { opener, dialog } = openDrawer();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close navigation" }));
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("does not return focus to an opener that is gone (a signed-out header has no avatar any more)", () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    render(
      <MemoryRouter>
        <NavDrawer onClose={() => {}} onLogout={() => {}} />
      </MemoryRouter>,
    );
    opener.remove();
    cleanup();
    expect(document.activeElement).toBe(document.body);
  });
});

describe("NavDrawer scroll lock", () => {
  it("puts sn-scroll-locked on <html> while open and takes it off on close, with no inline style", () => {
    const { dialog } = openDrawer();
    expect(document.documentElement.classList.contains("sn-scroll-locked")).toBe(true);
    expect(document.documentElement.getAttribute("style")).toBeNull();
    expect(dialog.getAttribute("style")).toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.documentElement.classList.contains("sn-scroll-locked")).toBe(false);
  });

  it("leaves a lock that something else set in place", () => {
    document.documentElement.classList.add("sn-scroll-locked");
    openDrawer();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.documentElement.classList.contains("sn-scroll-locked")).toBe(true);
  });
});

describe("NavDrawer exit animation", () => {
  it("with motion allowed, Escape starts the exit (sn-drawer--closing) and unmounts on animationend", () => {
    stubMotion(false);
    const { dialog } = openDrawer();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(dialog.classList.contains("sn-drawer--closing")).toBe(true);
    expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeNull();
    fireEvent.animationEnd(dialog.querySelector(".sn-drawer__panel") as HTMLElement);
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
  });

  it("with motion allowed, a 200ms timer unmounts it when no animationend arrives", () => {
    vi.useFakeTimers();
    stubMotion(false);
    const { dialog } = openDrawer();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close navigation" }));
    expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(199);
    });
    expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(2);
    });
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
  });

  it("under reduced motion it closes at once, with no closing state", () => {
    stubMotion(true);
    openDrawer();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
  });

  it("a second Escape during the exit does not close twice", () => {
    vi.useFakeTimers();
    stubMotion(false);
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <NavDrawer onClose={onClose} onLogout={() => {}} />
      </MemoryRouter>,
    );
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.keyDown(document, { key: "Escape" });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
