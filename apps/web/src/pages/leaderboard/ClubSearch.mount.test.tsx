// The club search mounts together with the loaded leaderboard. Its "close when the breakpoint changes" effect
// must not run on mount: React can run a new component's effects a moment after it is on screen, and a field
// focused in that moment was closed again, so no search was made (the intermittent LeaderboardPage failures).
import { describe, it, expect, vi, afterEach } from "vitest";
import { createRoot } from "react-dom/client";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import ClubSearch from "./ClubSearch";

vi.mock("../../api/clubs", async () => {
  const actual = await vi.importActual<typeof import("../../api/clubs")>("../../api/clubs");
  return { ...actual, listClubs: vi.fn().mockResolvedValue({ items: [], nextCursor: null }) };
});

import { listClubs } from "../../api/clubs";

const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
const actEnvironment = environment.IS_REACT_ACT_ENVIRONMENT;

afterEach(() => {
  environment.IS_REACT_ACT_ENVIRONMENT = actEnvironment;
  document.body.innerHTML = "";
});

describe("ClubSearch focused as soon as it appears", () => {
  it("stays open and searches", async () => {
    // Outside act(), so React schedules the effects as it does in a browser.
    environment.IS_REACT_ACT_ENVIRONMENT = false;
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const appeared = new Promise<HTMLInputElement>((resolve) => {
      const observer = new MutationObserver(() => {
        const field = host.querySelector("input");
        if (!field) return;
        observer.disconnect();
        field.focus(); // before the mount effects have run
        resolve(field);
      });
      observer.observe(host, { childList: true, subtree: true });
    });

    root.render(<ClubSearch token="token" value={null} yourClub={null} onChange={() => {}} />);
    const field = await appeared;
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(field.getAttribute("aria-expanded")).toBe("true");
    expect(listClubs).toHaveBeenCalledTimes(1);
    root.unmount();
  });
});

describe("ClubSearch across the breakpoint", () => {
  it("still closes an open list when the screen becomes narrow", () => {
    render(<ClubSearch token="token" value={null} yourClub={null} onChange={() => {}} />);
    fireEvent.focus(screen.getByRole("combobox"));
    expect(screen.getByRole("combobox").getAttribute("aria-expanded")).toBe("true");

    act(() => {
      window.innerWidth = 390;
      window.dispatchEvent(new Event("resize"));
    });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.querySelector('[aria-expanded="true"]')).toBeNull();
    window.innerWidth = 1024;
    cleanup();
  });
});

