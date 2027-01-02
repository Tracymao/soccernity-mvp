import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import GuardianFeaturePage from "./GuardianFeaturePage";

vi.mock("../../api/talents", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/talents")>();
  return { ...actual, getGuardianFeature: vi.fn(), decideGuardianFeature: vi.fn() };
});
import { getGuardianFeature } from "../../api/talents";

beforeEach(() => {
  window.scrollTo = vi.fn();
  window.HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  window.HTMLMediaElement.prototype.pause = vi.fn();
  vi.mocked(getGuardianFeature).mockReset().mockResolvedValue({
    name: "ade_b",
    status: "pending",
    expired: false,
    withdrawnByAuthor: false,
    mediaUrl: "https://x/clip.mp4",
  });
});
afterEach(cleanup);

describe("guardian clip approval", () => {
  it("opens the clip in the viewer, with no Report, and Back leaves the choices as they were", async () => {
    render(
      <MemoryRouter>
        <GuardianFeaturePage />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Open video" }));
    const viewer = screen.getByRole("dialog", { name: "Media viewer" });
    expect(viewer.querySelector("video")?.getAttribute("src")).toBe("https://x/clip.mp4");
    expect(viewer.textContent).not.toMatch(/Report/);
    fireEvent.click(screen.getByRole("button", { name: /Back/ }));
    expect(await screen.findByRole("button", { name: "Allow this clip" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Media viewer" })).toBeNull();
    expect(getGuardianFeature).toHaveBeenCalledTimes(1);
  });
});
