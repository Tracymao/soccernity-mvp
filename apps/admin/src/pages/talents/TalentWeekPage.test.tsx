import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import TalentWeekPage from "./TalentWeekPage";
import * as api from "../../api/talents";
import { useAdminAuth } from "../../auth/AdminAuthContext";

vi.mock("../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../api/talents", async (original) => ({
  ...(await original<typeof import("../../api/talents")>()),
  getTalentWeek: vi.fn(),
  getShortlist: vi.fn(),
}));

const week: api.TalentWeek = {
  weekStart: "2026-11-30",
  weekEnd: "2026-12-06",
  weekNumber: 49,
  source: "community",
  status: "draft",
  published: false,
  slots: 5,
  items: [],
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/talents/2026-11-30"]}>
      <Routes>
        <Route path="/talents/:weekStart" element={<TalentWeekPage />} />
      </Routes>
    </MemoryRouter>,
  );

const backLink = () => screen.getByRole("link", { name: "← Talents" });

beforeEach(() => {
  vi.mocked(api.getShortlist).mockResolvedValue({ source: "community", entries: [] });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe.each(["editor", "moderator"])("TalentWeekPage back link (%s)", (role) => {
  beforeEach(() => {
    vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
  });

  it("is shown while loading", () => {
    vi.mocked(api.getTalentWeek).mockReturnValue(new Promise(() => {}));
    renderPage();
    screen.getByText("Loading…");
    expect(backLink().getAttribute("href")).toBe("/talents");
  });

  it("is shown when the week cannot be loaded", async () => {
    vi.mocked(api.getTalentWeek).mockRejectedValue(new Error("down"));
    renderPage();
    await screen.findByRole("button", { name: "Try again" });
    expect(backLink().getAttribute("href")).toBe("/talents");
  });

  it("is shown on the loaded week", async () => {
    vi.mocked(api.getTalentWeek).mockResolvedValue(week);
    renderPage();
    await screen.findByRole("heading", { name: "0 of 5 slots filled" });
    expect(backLink().getAttribute("href")).toBe("/talents");
    // The shortlist is the editor's alone, which shows the role took effect.
    expect(screen.queryByRole("heading", { name: "Shortlist" }) !== null).toBe(role === "editor");
  });
});
