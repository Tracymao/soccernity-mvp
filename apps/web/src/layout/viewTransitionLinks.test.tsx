// Decision Log #833: only the top-level links start a view transition, and the page-arrival fade
// runs exactly when the view transition does not. jsdom has no startViewTransition, so the
// supported case uses a stub that records the call and runs the update at once.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Link, RouterProvider, createMemoryRouter } from "react-router";
import AppShell from "./AppShell";
import { topLevelLinkProps } from "../components/loading/usePageArrival";

const doc = document as unknown as { startViewTransition?: unknown };
const globals = globalThis as unknown as { CSS?: unknown };

function stubSupport(active: boolean) {
  const calls: number[] = [];
  doc.startViewTransition = (update: () => void | Promise<void>) => {
    calls.push(1);
    document.documentElement.setAttribute("data-vt-active", "");
    const done = Promise.resolve(update()).then(() => document.documentElement.removeAttribute("data-vt-active"));
    return { finished: done, ready: Promise.resolve(), updateCallbackDone: done, skipTransition() {} };
  };
  globals.CSS = { supports: () => true };
  const proto = Element.prototype;
  const original = proto.matches;
  proto.matches = function (this: Element, selector: string) {
    if (selector === ":active-view-transition") return active && this.hasAttribute("data-vt-active");
    return original.call(this, selector);
  };
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  return { calls, restore: () => (proto.matches = original) };
}

afterEach(() => {
  cleanup();
  delete doc.startViewTransition;
  delete globals.CSS;
});

function renderShell() {
  const router = createMemoryRouter(
    [
      {
        element: <AppShell />,
        children: [
          {
            path: "/",
            element: (
              <>
                <p>home</p>
                <Link to="/other" {...topLevelLinkProps()}>top-level</Link>
                <Link to="/?tab=2">query only</Link>
              </>
            ),
          },
          { path: "/other", element: <p>other page</p> },
        ],
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe("top-level links and the arrival fade", () => {
  it("without startViewTransition: navigates normally and the arrival class is applied", async () => {
    renderShell();
    const main = document.getElementById("main")!;
    expect(topLevelLinkProps()).toEqual({});
    fireEvent.click(screen.getByText("top-level"));
    expect(await screen.findByText("other page")).toBeTruthy();
    expect(main.classList.contains("sn-page-arrive")).toBe(true);
  });

  it("with the API: the view transition runs once for a top-level link, not for a query-only change, and the fade is skipped", async () => {
    const stub = stubSupport(true);
    try {
      expect(topLevelLinkProps()).toEqual({ viewTransition: true });
      renderShell();
      const main = document.getElementById("main")!;
      fireEvent.click(screen.getByText("query only"));
      await new Promise((r) => setTimeout(r, 20));
      expect(stub.calls.length).toBe(0);
      main.classList.remove("sn-page-arrive"); // the first-load fade, which jsdom never finishes
      fireEvent.click(screen.getByText("top-level"));
      expect(await screen.findByText("other page")).toBeTruthy();
      expect(stub.calls.length).toBe(1);
      expect(main.classList.contains("sn-page-arrive")).toBe(false);
    } finally {
      stub.restore();
    }
  });
});
