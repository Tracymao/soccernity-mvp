// AppShell (Decision Log #772): the skip link is the first focusable element on the page, it goes to the <main>
// that carries id="main", and activating it moves focus there. Header and its API calls are stubbed the same way
// Header.test.tsx stubs them.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import AppShell from "./AppShell";
import { focusableIn } from "../lib/useFocusTrap";
import { clearSession } from "../test/session";

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return { ...actual, getUser: vi.fn() };
});
vi.mock("../api/notifications", async () => {
  const actual = await vi.importActual<typeof import("../api/notifications")>("../api/notifications");
  return { ...actual, getUnreadCount: vi.fn().mockResolvedValue(0) };
});

beforeEach(() => {
  clearSession();
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1200 });
  // jsdom has no layout, so scrollIntoView does not exist.
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

function renderShell() {
  const router = createMemoryRouter(
    [{ element: <AppShell />, children: [{ index: true, element: <h1>Page heading</h1> }] }],
    { initialEntries: ["/"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("AppShell skip link", () => {
  it("is the first focusable element on the page, ahead of the logo and the search box", () => {
    const { container } = renderShell();
    const first = focusableIn(container)[0];
    expect(first.textContent).toBe("Skip to main content");
    expect(first.getAttribute("href")).toBe("#main");
    expect(first.classList.contains("sn-skip-link")).toBe(true);
  });

  it("has a target: the <main> has id=main and can take programmatic focus", () => {
    renderShell();
    const main = document.getElementById("main");
    expect(main).not.toBeNull();
    expect(main?.tagName).toBe("MAIN");
    expect(main?.getAttribute("tabindex")).toBe("-1");
    expect(screen.getAllByRole("main")).toHaveLength(1);
  });

  it("moves focus to the main landmark when activated, without putting #main in the address", () => {
    renderShell();
    const link = screen.getByRole("link", { name: "Skip to main content" });
    expect(fireEvent.click(link)).toBe(false); // preventDefault: the browser does not follow the hash
    expect(document.activeElement).toBe(document.getElementById("main"));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });
});
