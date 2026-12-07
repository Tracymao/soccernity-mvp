// CH-H43: the shell's back-to-top arrow. Real AppShell with the site Header stubbed (the Header pulls in
// API calls that are not under test), mounted in a memory router so route matching and the Not Found splat
// behave as in the app. requestAnimationFrame is queued by hand so the throttle can be observed.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes, type RouteObject } from "react-router";
import { useRef } from "react";
import AppShell from "../../layout/AppShell";
import { useBackToTopScrollTarget } from "./scrollTarget";
import { BACK_TO_TOP_RELEASE_MARGIN_PX, BACK_TO_TOP_THRESHOLD_VIEWPORTS, BACK_TO_TOP_YIELD_MARGIN_PX } from "./BackToTop";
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

// CH-H46: the arrow yields to a video's progress bar. jsdom has no layout, so the boxes are mocked: the arrow is the
// phone placement on a 390 x 800 screen (left 16, bottom 16, 44px: x 16 to 60, y 740 to 784) and each video's bar is
// a full-width element with the player's bar class whose bottom edge the test sets.
describe("BackToTop yields to a video progress bar", () => {
  const ARROW = { left: 16, right: 60, top: 740, bottom: 784 };
  const BAR_HEIGHT = 44;
  let barBottoms: Map<HTMLElement, number>;

  function box(left: number, right: number, top: number, bottom: number): DOMRect {
    return { left, right, top, bottom, x: left, y: top, width: right - left, height: bottom - top, toJSON: () => ({}) } as DOMRect;
  }

  function addBar(bottom: number): HTMLElement {
    const bar = document.createElement("div");
    bar.className = "vp__bar";
    document.body.appendChild(bar);
    barBottoms.set(bar, bottom);
    return bar;
  }

  beforeEach(() => {
    barBottoms = new Map();
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains("sn-back-to-top")) return box(ARROW.left, ARROW.right, ARROW.top, ARROW.bottom);
      const bottom = barBottoms.get(this);
      if (bottom !== undefined) return box(0, 390, bottom - BAR_HEIGHT, bottom);
      return box(0, 0, 0, 0);
    });
  });

  afterEach(() => {
    document.querySelectorAll(".vp__bar").forEach((node) => node.remove());
  });

  const hiddenByYield = () => {
    // By class: the accessibility queries skip an aria-hidden element, which is the state under test.
    const button = document.querySelector(".sn-back-to-top")!;
    return {
      yielding: button.classList.contains("sn-back-to-top--yielding"),
      shown: button.classList.contains("sn-back-to-top--visible"),
      inert: button.hasAttribute("inert"),
    };
  };

  it("uses the 8px and 16px margins", () => {
    expect(BACK_TO_TOP_YIELD_MARGIN_PX).toBe(8);
    expect(BACK_TO_TOP_RELEASE_MARGIN_PX).toBe(16);
  });

  it("with no video players the arrow behaves as before", () => {
    renderAt("/blog");
    scrollWindowTo(THRESHOLD_PX + 500);
    expect(arrow()).not.toBeNull();
    expect(hiddenByYield()).toEqual({ yielding: false, shown: true, inert: false });

    scrollWindowTo(0);
    expect(arrow()).toBeNull();
  });

  it("fades out while a bar's drag area is under the arrow, and returns when it is clear", () => {
    renderAt("/blog");
    const bar = addBar(900); // well below the arrow
    scrollWindowTo(THRESHOLD_PX + 500);
    expect(arrow()).not.toBeNull();

    barBottoms.set(bar, 790); // the bar's lower part is under the arrow
    scrollWindowTo(THRESHOLD_PX + 560);
    expect(arrow()).toBeNull(); // hidden: aria-hidden and inert, so not clickable or tabbable
    expect(hiddenByYield()).toEqual({ yielding: true, shown: false, inert: true });

    barBottoms.set(bar, 600); // scrolled on: the bar is above the arrow
    scrollWindowTo(THRESHOLD_PX + 700);
    expect(arrow()).not.toBeNull();
    expect(hiddenByYield()).toEqual({ yielding: false, shown: true, inert: false });
  });

  it("hides at the 8px margin and shows again only when 16px clear (no flicker in between)", () => {
    renderAt("/blog");
    const bar = addBar(732); // arrow top 740 - 8 = 732: touching the margin, not past it
    scrollWindowTo(THRESHOLD_PX + 500);
    expect(hiddenByYield().yielding).toBe(false);

    barBottoms.set(bar, 733); // 1px into the 8px margin
    scrollWindowTo(THRESHOLD_PX + 501);
    expect(hiddenByYield().yielding).toBe(true);

    barBottoms.set(bar, 725); // out of the 8px margin but inside the 16px one: stays hidden
    scrollWindowTo(THRESHOLD_PX + 502);
    expect(hiddenByYield().yielding).toBe(true);

    barBottoms.set(bar, 724); // 16px clear: back
    scrollWindowTo(THRESHOLD_PX + 503);
    expect(hiddenByYield().yielding).toBe(false);

    barBottoms.set(bar, 731); // inside 8px of nothing yet, and not yielding: stays shown until it meets the 8px margin
    scrollWindowTo(THRESHOLD_PX + 504);
    expect(hiddenByYield().yielding).toBe(false);
  });

  it("also yields when the bar is entering from below the arrow", () => {
    renderAt("/blog");
    const bar = addBar(900); // top 856
    scrollWindowTo(THRESHOLD_PX + 500);
    barBottoms.set(bar, 835); // top 791 < arrow bottom 784 + 8
    scrollWindowTo(THRESHOLD_PX + 501);
    expect(hiddenByYield().yielding).toBe(true);
    barBottoms.set(bar, 845); // top 801 >= 784 + 16
    scrollWindowTo(THRESHOLD_PX + 502);
    expect(hiddenByYield().yielding).toBe(false);
  });

  it("ignores bars beside the arrow, bars with no size, and finds a bar the feed adds later", () => {
    renderAt("/blog");
    scrollWindowTo(THRESHOLD_PX + 500);
    const beside = addBar(784);
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains("sn-back-to-top")) return box(ARROW.left, ARROW.right, ARROW.top, ARROW.bottom);
      if (this === beside) return box(100, 390, 740, 784); // same rows, but clear of the arrow's x 8 to 68
      return box(0, 0, 0, 0);
    });
    scrollWindowTo(THRESHOLD_PX + 501);
    expect(hiddenByYield().yielding).toBe(false);

    addBar(784); // added by the feed after mount: mocked by the Map as full width
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains("sn-back-to-top")) return box(ARROW.left, ARROW.right, ARROW.top, ARROW.bottom);
      const bottom = barBottoms.get(this);
      return bottom === undefined ? box(0, 0, 0, 0) : box(0, 390, bottom - BAR_HEIGHT, bottom);
    });
    scrollWindowTo(THRESHOLD_PX + 502);
    expect(hiddenByYield().yielding).toBe(true);
  });

  it("does not measure or yield while the arrow is below the 1.5-viewport rule", () => {
    renderAt("/blog");
    addBar(784);
    scrollWindowTo(100);
    expect(arrow()).toBeNull();
    expect(hiddenByYield()).toEqual({ yielding: false, shown: false, inert: true });
  });

  it("re-measures on resize through the same frame throttle", () => {
    renderAt("/blog");
    const bar = addBar(900);
    scrollWindowTo(THRESHOLD_PX + 500);
    barBottoms.set(bar, 780);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    flushFrames();
    expect(hiddenByYield().yielding).toBe(true);
  });

  it("ships the yielding rule in the stylesheet with the same hidden state and no new motion", () => {
    const css = readFileSync(join(import.meta.dirname, "BackToTop.css"), "utf8");
    expect(css).toMatch(/\.sn-back-to-top--yielding\s*\{\s*opacity: 0;\s*visibility: hidden;\s*\}/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
