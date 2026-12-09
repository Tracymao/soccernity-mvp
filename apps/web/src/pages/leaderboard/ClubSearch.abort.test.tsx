// An aborted CLUB search request is not an error: no error line, and no unhandled rejection ("AbortError: signal
// is aborted without reason" in the console). A real failure of the current request still shows the error line.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import ClubSearch from "./ClubSearch";

vi.mock("../../api/clubs", async () => {
  const actual = await vi.importActual<typeof import("../../api/clubs")>("../../api/clubs");
  return { ...actual, listClubs: vi.fn() };
});
import { listClubs, ClubsApiError } from "../../api/clubs";

const unhandled = vi.fn();
const onUnhandled = (event: PromiseRejectionEvent) => {
  event.preventDefault();
  unhandled(event.reason);
};

beforeEach(() => {
  window.innerWidth = 390; // the bottom-sheet shape: a button opens it, and the search starts on open
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  window.addEventListener("unhandledrejection", onUnhandled);
  unhandled.mockReset();
  vi.mocked(listClubs).mockReset();
});
afterEach(() => {
  window.innerWidth = 1024;
  window.removeEventListener("unhandledrejection", onUnhandled);
  cleanup();
});

const renderPicker = () =>
  render(<ClubSearch token="t" value={null} yourClub={null} onChange={() => undefined} />);
const trigger = () => screen.getByRole("button", { name: /^CLUB/ });
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

describe("aborted club search", () => {
  it("closing the picker mid-request leaves no unhandled rejection and no error state", async () => {
    // Rejects the way the browser's fetch does when its signal fires.
    vi.mocked(listClubs).mockImplementation(
      (_token, _cursor, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () =>
            reject(new DOMException("signal is aborted without reason", "AbortError")),
          );
        }),
    );
    renderPicker();
    fireEvent.click(trigger());
    await settle(); // the search starts on the next tick
    expect(listClubs).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(document.body);
    cleanup(); // unmounting aborts whatever is still in flight
    await settle();
    expect(unhandled).not.toHaveBeenCalled();
  });

  it("an AbortError from a request whose signal was not marked aborted is still ignored, with no error line", async () => {
    vi.mocked(listClubs).mockRejectedValue(new DOMException("signal is aborted without reason", "AbortError"));
    renderPicker();
    fireEvent.click(trigger());
    await settle();
    expect(screen.queryByText(/couldn.t load clubs/i)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(unhandled).not.toHaveBeenCalled();
  });

  it("a real failure still shows the error state", async () => {
    vi.mocked(listClubs).mockRejectedValue(new ClubsApiError("Couldn't reach the Soccernity server."));
    renderPicker();
    fireEvent.click(trigger());
    await settle();
    expect(document.body.textContent).toMatch(/couldn.t|try again|something went wrong/i);
  });
});
