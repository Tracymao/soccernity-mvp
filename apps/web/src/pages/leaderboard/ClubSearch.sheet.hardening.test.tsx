// The mobile club sheet's page-level hardening: iOS-safe scroll lock, visual-viewport sizing, Android Back.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import ClubSearch from "./ClubSearch";
import { lockPageScroll } from "./useBottomSheet";

vi.mock("../../api/clubs", async () => {
  const actual = await vi.importActual<typeof import("../../api/clubs")>("../../api/clubs");
  return { ...actual, listClubs: vi.fn() };
});
import { listClubs } from "../../api/clubs";

const scrollTo = vi.fn();
const trigger = () => screen.getByRole("button", { name: /^CLUB/ });
const sheet = () => screen.getByRole("dialog").parentElement as HTMLElement;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const marked = () => Boolean(window.history.state && "lbClubSheet" in window.history.state);

function Page() {
  return <ClubSearch token="t" value={null} yourClub={null} onChange={() => {}} />;
}

async function openSheet() {
  render(<Page />);
  fireEvent.click(trigger());
  await screen.findByRole("option", { name: "Yaba Athletic" });
  await settle();
}

beforeEach(() => {
  window.innerWidth = 390;
  scrollTo.mockReset();
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
  Object.defineProperty(window, "scrollY", { value: 240, configurable: true });
  vi.mocked(listClubs)
    .mockReset()
    .mockResolvedValue({
      items: [{ id: "k9", name: "Yaba Athletic", league: null, country: null, logoUrl: null, memberCount: 1, joined: false }],
      nextCursor: null,
    });
});
afterEach(async () => {
  cleanup();
  // jsdom runs history.back() asynchronously; let a queued one land before the next test starts.
  await new Promise((r) => setTimeout(r, 30));
  window.innerWidth = 1024;
  Reflect.deleteProperty(window, "visualViewport");
});

describe("scroll lock", () => {
  it("pins the page at its scroll position and restores both on close", async () => {
    await openSheet();
    expect(document.body.style.position).toBe("fixed");
    expect(document.body.style.top).toBe("-240px");
    expect(document.body.style.width).toBe("100%");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(document.body.style.position).toBe("");
    expect(document.body.style.top).toBe("");
    expect(scrollTo).toHaveBeenCalledWith(0, 240);
  });

  it("is released when the page unmounts on a route change", async () => {
    render(
      <MemoryRouter initialEntries={["/a"]}>
        <Link to="/b">elsewhere</Link>
        <Routes>
          <Route path="/a" element={<Page />} />
          <Route path="/b" element={<p>b</p>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(trigger());
    expect(document.body.style.position).toBe("fixed");
    fireEvent.click(screen.getByText("elsewhere"));
    expect(screen.getByText("b")).toBeTruthy();
    expect(document.body.style.position).toBe("");
  });

  it("stays locked until the last of two overlapping locks is released, and a release is idempotent", () => {
    const a = lockPageScroll();
    const b = lockPageScroll();
    a();
    a();
    expect(document.body.style.position).toBe("fixed");
    b();
    expect(document.body.style.position).toBe("");
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it("does not stick after opening and closing repeatedly", async () => {
    render(<Page />);
    for (let i = 0; i < 3; i++) {
      fireEvent.click(trigger());
      await screen.findByRole("dialog");
      await settle();
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      await settle();
    }
    expect(document.body.style.position).toBe("");
    expect(marked()).toBe(false);
  });
});

describe("visual viewport", () => {
  it("sizes the sheet to the visible viewport and cleans up on close", async () => {
    const listeners: Record<string, Set<() => void>> = { resize: new Set(), scroll: new Set() };
    const vv = {
      height: 500,
      offsetTop: 0,
      addEventListener: (t: string, f: () => void) => listeners[t].add(f),
      removeEventListener: (t: string, f: () => void) => listeners[t].delete(f),
    };
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    await openSheet();
    const el = sheet();
    expect(el.style.getPropertyValue("--lb-sheet-height")).toBe("400px");
    expect(el.style.getPropertyValue("--lb-sheet-viewport-height")).toBe("500px");

    vv.height = 300;
    vv.offsetTop = 12;
    listeners.resize.forEach((f) => f());
    expect(el.style.getPropertyValue("--lb-sheet-height")).toBe("240px");
    expect(el.style.getPropertyValue("--lb-sheet-top")).toBe("12px");

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(listeners.resize.size + listeners.scroll.size).toBe(0);
    expect(el.style.getPropertyValue("--lb-sheet-height")).toBe("");
  });
});

describe("Back button", () => {
  it("adds one history entry; Back closes the sheet, releases the lock and returns focus to CLUB", async () => {
    const push = vi.spyOn(window.history, "pushState");
    await openSheet();
    expect(push).toHaveBeenCalledTimes(1);
    expect(marked()).toBe(true);

    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(marked()).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
    expect(document.body.style.position).toBe("");
    expect(push).toHaveBeenCalledTimes(1); // no second entry
    push.mockRestore();
  });

  it("removes its entry again when closed any other way, without leaving the page", async () => {
    const url = window.location.href;
    await openSheet();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(marked()).toBe(false));
    expect(window.location.href).toBe(url);
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
