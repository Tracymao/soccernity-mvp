// CH-H43: the shell's back-to-top arrow. Real AppShell with the site Header stubbed (the Header pulls in
// API calls that are not under test), mounted in a memory router so route matching and the Not Found splat
// behave as in the app. requestAnimationFrame is queued by hand so the throttle can be observed.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes, type RouteObject } from "react-router";
import { useRef } from "react";
import AppShell from "../../layout/AppShell";
import { useBackToTopScrollTarget } from "./scrollTarget";
import { BACK_TO_TOP_THRESHOLD_VIEWPORTS } from "./BackToTop";
import { readFileSync } from "node:fs";
import { join } from "node:path";

vi.mock("../../layout/Header", () => ({
  default: () => (
    <header>
      <a href="/">Soccernity home</a>
    </header>
  ),
}));

const VIEWPORT = 800;
const THRESHOLD_PX = BACK_TO_TOP_THRESHOLD_VIEWPORTS * VIEWPORT; // 1200

type FrameCallback = (time: number) => void;

let frames: FrameCallback[] = [];
let scrollToSpy: ReturnType<typeof vi.fn>;

function setWindowScroll(y: number) {
  Object.defineProperty(window, "scrollY", { value: y, configurable: true });
}

function scrollWindowTo(y: number) {
  act(() => {
    setWindowScroll(y);
    window.dispatchEvent(new Event("scroll"));
  });
  flushFrames();
}

function flushFrames() {
  act(() => {
    const queued = frames;
    frames = [];
    queued.forEach((callback) => callback(0));
  });
}

function mockReducedMotion(reduced: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduced && query.includes("prefers-reduced-motion"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  }));
}

function Page({ title }: { title: string }) {
  return <h1>{title}</h1>;
}

function InnerScrollPage() {
  const ref = useRef<HTMLDivElement>(null);
  useBackToTopScrollTarget(ref);
  return (
    <div ref={ref} data-testid="panel">
      <h1>Inner scroller</h1>
    </div>
  );
}

const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { path: "blog", element: <Page title="Blog" /> },
      { path: "banter", element: <Page title="Banter rooms" /> },
      { path: "banter/:roomId", element: <Page title="Room" /> },
      { path: "settings/menu", element: <Page title="Settings" /> },
      { path: "settings/account/delete", element: <Page title="Delete" /> },
      { path: "messages/:conversationId", element: <Page title="Thread" /> },
      { path: "guardian-consent/team", element: <Page title="Team consent" /> },
      { path: "report", element: <Page title="Report" /> },
      { path: "no-heading", element: <p>No heading here</p> },
      { path: "inner", element: <InnerScrollPage /> },
      { path: "*", element: <Page title="Not found" /> },
    ],
  },
];

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

const arrow = () => screen.queryByRole("button", { name: "Back to top" });

beforeEach(() => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameCallback) => frames.push(callback));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  Object.defineProperty(window, "innerHeight", { value: VIEWPORT, configurable: true });
  setWindowScroll(0);
  scrollToSpy = vi.fn();
  vi.spyOn(window, "scrollTo").mockImplementation(scrollToSpy as never);
  mockReducedMotion(false);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("BackToTop visibility", () => {
  it("is hidden at the top of a page", () => {
    renderAt("/blog");
    expect(arrow()).toBeNull();
  });

  it("stays hidden up to 1.5 viewports, shows after, and hides again on return", () => {
    renderAt("/blog");

    scrollWindowTo(THRESHOLD_PX); // exactly 1.5 viewports is not "more than"
    expect(arrow()).toBeNull();

    scrollWindowTo(THRESHOLD_PX + 1);
    expect(arrow()).not.toBeNull();

    scrollWindowTo(0);
    expect(arrow()).toBeNull();
  });

  it("uses a passive scroll listener and throttles to one frame per burst of scroll events", () => {
    const add = vi.spyOn(window, "addEventListener");
    renderAt("/blog");
    const scrollCall = add.mock.calls.find(([type]) => type === "scroll");
    expect(scrollCall?.[2]).toEqual({ passive: true });

    flushFrames();
    act(() => {
      setWindowScroll(THRESHOLD_PX + 50);
      for (let i = 0; i < 5; i += 1) window.dispatchEvent(new Event("scroll"));
    });
    expect(frames).toHaveLength(1);
  });

  it("shows on mount when the page is already scrolled far down (restored scroll position)", () => {
    setWindowScroll(THRESHOLD_PX + 400);
    renderAt("/blog");
    expect(arrow()).not.toBeNull();
  });
});

describe("BackToTop click", () => {
  it("scrolls the window to the top smoothly, moves focus to the h1 and leaves the URL alone", () => {
    const router = renderAt("/blog");
    scrollWindowTo(THRESHOLD_PX + 500);

    fireEvent.click(arrow()!);

    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Blog" }));
    expect(router.state.location.pathname).toBe("/blog");
    expect(router.state.location.hash).toBe("");
  });

  it("falls back to the main landmark when the page has no h1", () => {
    renderAt("/no-heading");
    scrollWindowTo(THRESHOLD_PX + 500);

    fireEvent.click(arrow()!);

    expect(document.activeElement).toBe(document.getElementById("main"));
  });

  it("scrolls without animation when the person prefers reduced motion", () => {
    mockReducedMotion(true);
    renderAt("/blog");
    scrollWindowTo(THRESHOLD_PX + 500);

    fireEvent.click(arrow()!);

    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
  });

  it("ships a prefers-reduced-motion override that removes the fade", () => {
    const css = readFileSync(join(import.meta.dirname, "BackToTop.css"), "utf8");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition: none/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/); // tokens only, no hex
    expect(css).toMatch(/width: 44px;[\s\S]*height: 44px;/);
  });
});

describe("BackToTop route opt-out", () => {
  it.each([
    ["/messages/abc", "chat thread"],
    ["/banter/room-1", "banter room"],
    ["/guardian-consent/team", "guardian page"],
    ["/settings/account/delete", "settings leaf"],
    ["/report", "report form"],
    ["/definitely-not-a-page", "Not Found splat"],
  ])("never renders on %s (%s) even when scrolled far", (path) => {
    renderAt(path);
    scrollWindowTo(THRESHOLD_PX + 2000);
    expect(arrow()).toBeNull();
  });

  it.each([
    ["/blog", "a long content page"],
    ["/banter", "the Banter room list follows the length rule"],
    ["/settings/menu", "a settings hub follows the length rule"],
  ])("renders on %s (%s)", (path) => {
    renderAt(path);
    scrollWindowTo(THRESHOLD_PX + 2000);
    expect(arrow()).not.toBeNull();
  });
});

describe("BackToTop in AppShell", () => {
  it("is mounted once, after the page area", () => {
    renderAt("/blog");
    scrollWindowTo(THRESHOLD_PX + 500);

    const main = document.getElementById("main")!;
    expect(screen.getAllByRole("button", { name: "Back to top" })).toHaveLength(1);
    expect(main.compareDocumentPosition(arrow()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("BackToTop in a plain MemoryRouter", () => {
  // Other specs mount AppShell without a data router (no useMatches); it must not throw there.
  function renderPlain(path: string) {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="blog" element={<Page title="Blog" />} />
            <Route path="*" element={<Page title="Not found" />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  }

  it("renders the arrow on a content page and not on the Not Found splat", () => {
    renderPlain("/blog");
    scrollWindowTo(THRESHOLD_PX + 500);
    expect(arrow()).not.toBeNull();

    cleanup();
    renderPlain("/nowhere");
    scrollWindowTo(THRESHOLD_PX + 500);
    expect(arrow()).toBeNull();
  });
});

describe("BackToTop inner scroller", () => {
  it("watches and scrolls the element a page registers instead of the window", () => {
    renderAt("/inner");
    const panel = screen.getByTestId("panel") as HTMLElement;
    const panelScrollTo = vi.fn();
    let panelTop = 0;
    Object.defineProperty(panel, "clientHeight", { value: 400, configurable: true });
    Object.defineProperty(panel, "scrollTop", { get: () => panelTop, configurable: true });
    panel.scrollTo = panelScrollTo as never;

    // The window itself is not scrolled; the panel is.
    act(() => {
      panelTop = 400 * BACK_TO_TOP_THRESHOLD_VIEWPORTS + 10;
      panel.dispatchEvent(new Event("scroll"));
    });
    flushFrames();
    expect(arrow()).not.toBeNull();

    fireEvent.click(arrow()!);
    expect(panelScrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    expect(scrollToSpy).not.toHaveBeenCalled();
  });
});
