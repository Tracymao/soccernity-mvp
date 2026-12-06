// The shared focus trap (Decision Log #795): the behaviours the navigation drawer and the Blocked users dialog
// each relied on, now in one hook. Real browser focus is not exercised here (jsdom has no layout).
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useFocusTrap, type FocusTrapOptions } from "./useFocusTrap";

afterEach(cleanup);

type Extra = Partial<Omit<FocusTrapOptions, "containerRef" | "active">>;

function Harness({ extra = {}, startOpen = false }: { extra?: Extra; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap({ containerRef: ref, active: open, ...extra });
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        opener
      </button>
      <button type="button" onClick={() => setOpen(false)}>
        closer outside
      </button>
      {open ? (
        <div ref={ref} tabIndex={-1} data-testid="box">
          <button type="button">first</button>
          <button type="button">second</button>
          <button type="button" disabled>
            disabled
          </button>
        </div>
      ) : null}
    </div>
  );
}

const open = () => {
  const opener = screen.getByRole("button", { name: "opener" });
  opener.focus();
  fireEvent.click(opener);
  return opener;
};

describe("useFocusTrap", () => {
  it("moves focus to the first focusable element, or to initialFocus (selector or function)", () => {
    const { unmount } = render(<Harness />);
    open();
    expect(document.activeElement?.textContent).toBe("first");
    unmount();
    render(<Harness extra={{ initialFocus: "button:nth-of-type(2)" }} />);
    open();
    expect(document.activeElement?.textContent).toBe("second");
    cleanup();
    render(<Harness extra={{ initialFocus: () => screen.getByTestId("box").querySelectorAll("button")[1] as HTMLElement }} />);
    open();
    expect(document.activeElement?.textContent).toBe("second");
  });

  it("Tab and Shift+Tab cycle inside the container, and Shift+Tab from the container itself goes to the last stop", () => {
    render(<Harness />);
    open();
    const [first, second] = [screen.getByRole("button", { name: "first" }), screen.getByRole("button", { name: "second" })];
    second.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(second);
    (screen.getByTestId("box") as HTMLElement).focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(second);
  });

  it("pulls stray focus back by default, and not when pullBack is false", () => {
    const { unmount } = render(<Harness />);
    open();
    screen.getByRole("button", { name: "closer outside" }).focus();
    expect(document.activeElement?.textContent).toBe("first");
    unmount();
    render(<Harness extra={{ pullBack: false }} />);
    open();
    const outside = screen.getByRole("button", { name: "closer outside" });
    outside.focus();
    expect(document.activeElement).toBe(outside);
  });

  it("calls onEscape only when one is given", () => {
    const onEscape = vi.fn();
    const { unmount } = render(<Harness extra={{ onEscape }} />);
    open();
    const event = new KeyboardEvent("keydown", { key: "Escape", cancelable: true, bubbles: true });
    document.dispatchEvent(event);
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
    unmount();
    render(<Harness />);
    open();
    const plain = new KeyboardEvent("keydown", { key: "Escape", cancelable: true, bubbles: true });
    document.dispatchEvent(plain);
    expect(plain.defaultPrevented).toBe(false);
  });

  it("returns focus to the remembered opener on close; returnTarget wins; fallbackTarget is the last resort", () => {
    const { unmount } = render(<Harness />);
    const opener = open();
    fireEvent.click(screen.getByRole("button", { name: "closer outside" }));
    expect(document.activeElement).toBe(opener);
    unmount();

    render(<Harness extra={{ returnTarget: () => screen.getByRole("button", { name: "closer outside" }) }} />);
    open();
    const target = screen.getByRole("button", { name: "closer outside" });
    fireEvent.click(target);
    expect(document.activeElement).toBe(target);
    cleanup();

    const fallback = document.createElement("h1");
    fallback.tabIndex = -1;
    document.body.appendChild(fallback);
    render(<Harness extra={{ returnTarget: () => null, fallbackTarget: () => fallback }} />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "closer outside" }));
    expect(document.activeElement).toBe(fallback);
    fallback.remove();
  });
});
