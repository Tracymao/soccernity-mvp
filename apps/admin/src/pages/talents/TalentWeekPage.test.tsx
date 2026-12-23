import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import TalentWeekPage from "./TalentWeekPage";
import * as api from "../../api/talents";
import { useAdminAuth } from "../../auth/AdminAuthContext";

vi.mock("../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../api/talents", async (original) => ({
  ...(await original<typeof import("../../api/talents")>()),
  getTalentWeek: vi.fn(),
  getShortlist: vi.fn(),
  endWeek: vi.fn(),
  discardWeek: vi.fn(),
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

// R128, R130: the callout names only what this viewer can do on this week.
describe("TalentWeekPage no-longer-qualifies callout", () => {
  const slot: api.TalentSlot = {
    id: "s1",
    postId: "p1",
    position: 1,
    headline: "Top corner",
    slotType: "organic",
    sponsorName: null,
    username: "ada",
    mediaUrl: null,
    qualifies: false,
    guardianApproved: true,
    contestName: null,
  };
  const LEAD = "This clip no longer qualifies and is hidden from the homepage.";
  const asRole = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
  const liveWeek = { ...week, status: "live" as const, published: true, items: [slot] };

  beforeEach(() => asRole("editor"));

  it("case 1: editor on a draft week is told to Remove and add a replacement", async () => {
    vi.mocked(api.getTalentWeek).mockResolvedValue({ ...week, items: [slot] });
    renderPage();
    const callout = await screen.findByRole("alert");
    expect(callout.textContent).toBe(`${LEAD} Remove it and add a replacement.`);
    expect(screen.getByRole("button", { name: "Remove" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pull clip" })).toBeNull();
  });

  it("case 2: moderator on a draft week gets no action sentence, and Remove is locked", async () => {
    asRole("moderator");
    vi.mocked(api.getTalentWeek).mockResolvedValue({ ...week, items: [slot] });
    renderPage();
    const callout = await screen.findByRole("alert");
    expect(callout.textContent).toBe(LEAD);
    expect((screen.getByRole("button", { name: "Remove" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Pull clip" })).toBeNull();
  });

  it("case 3: editor on a live week is told to Pull and add a replacement", async () => {
    vi.mocked(api.getTalentWeek).mockResolvedValue(liveWeek);
    renderPage();
    const callout = await screen.findByRole("alert");
    expect(callout.textContent).toBe(`${LEAD} Pull it and add a replacement.`);
    expect(screen.getByRole("button", { name: "Pull clip" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("case 4a: editor on an ended week is told only to Pull it, with no Shortlist", async () => {
    vi.mocked(api.getTalentWeek).mockResolvedValue({ ...liveWeek, status: "ended" });
    renderPage();
    const callout = await screen.findByRole("alert");
    expect(callout.textContent).toBe(`${LEAD} Pull it.`);
    expect(screen.getByRole("button", { name: "Pull clip" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Shortlist" })).toBeNull();
  });

  it("case 4b: moderator on a live week is told only to Pull it, with no Shortlist", async () => {
    asRole("moderator");
    vi.mocked(api.getTalentWeek).mockResolvedValue(liveWeek);
    renderPage();
    const callout = await screen.findByRole("alert");
    expect(callout.textContent).toBe(`${LEAD} Pull it.`);
    expect(screen.getByRole("button", { name: "Pull clip" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Shortlist" })).toBeNull();
  });
});

// R128: .ac-pill capitalises, so pills carrying authored or server-written text opt out with --plain.
describe("TalentWeekPage pills keep their own casing", () => {
  beforeEach(() => {
    vi.mocked(useAdminAuth).mockReturnValue({ admin: { role: "editor" } } as ReturnType<typeof useAdminAuth>);
  });

  it("marks slot and shortlist pills plain, and leaves the status pill alone", async () => {
    vi.mocked(api.getTalentWeek).mockResolvedValue({
      ...week,
      items: [
        {
          id: "s1",
          postId: "p1",
          position: 4,
          headline: "Top corner",
          slotType: "sponsored",
          sponsorName: "Acme",
          username: "ada",
          mediaUrl: null,
          qualifies: true,
          guardianApproved: true,
          contestName: null,
        },
      ],
    });
    vi.mocked(api.getShortlist).mockResolvedValue({
      source: "community",
      entries: [
        {
          postId: "p2",
          username: "bo",
          mediaUrl: "https://example.test/a.mp4",
          score: 12,
          why: ["214 views", "9 saves"],
          suggested: "rising",
          velocitySpike: true,
          guardianApproved: true,
          contestName: null,
        },
      ],
    });
    const { container } = renderPage();
    await screen.findByText("Sudden spike: check first");
    const pillTexts = [
      ...Array.from(container.querySelectorAll(".ac-pill")).map((el) => el.textContent),
    ];
    const plain = Array.from(container.querySelectorAll(".ac-pill--plain")).map((el) => el.textContent);
    expect(plain.filter((t) => t === "Guardian approved")).toHaveLength(2);
    for (const text of ["Sponsored", "Rising", "214 views", "9 saves", "Sudden spike: check first"]) {
      expect(plain).toContain(text);
    }
    // Only the status pill (Draft/Scheduled/Live/Ended) keeps the capitalising default.
    const notPlain = Array.from(container.querySelectorAll(".ac-pill:not(.ac-pill--plain)")).map((el) => el.textContent);
    expect(notPlain.length).toBe(pillTexts.length - plain.length);
    expect(notPlain).not.toContain("Guardian approved");
  });
});

describe("TalentWeekPage dialogs keep the keyboard", () => {
  const slot: api.TalentSlot = {
    id: "s1",
    postId: "p1",
    position: 1,
    headline: "Top corner",
    slotType: "organic",
    sponsorName: null,
    username: "ada",
    mediaUrl: null,
    qualifies: true,
    guardianApproved: true,
    contestName: null,
  };

  beforeEach(() => {
    vi.mocked(useAdminAuth).mockReturnValue({ admin: { role: "editor" } } as ReturnType<typeof useAdminAuth>);
  });

  it.each([
    ["End week", "End this week?", { status: "live" as const, published: true, items: [slot] }],
    ["Pull clip", "Pull this clip?", { status: "live" as const, published: true, items: [slot] }],
    ["Publish week", "Publish week 49?", { items: [slot] }],
    ["Discard draft", "Discard this draft?", { items: [slot] }],
  ])("%s: focus moves in, Escape and Cancel close it and give focus back", async (button, title, over) => {
    vi.mocked(api.getTalentWeek).mockResolvedValue({ ...week, ...over });
    renderPage();
    const opener = await screen.findByRole("button", { name: button });

    for (const close of ["Escape", "Cancel"]) {
      fireEvent.click(opener);
      const dialog = screen.getByRole("dialog", { name: title });
      expect(dialog.contains(document.activeElement)).toBe(true);
      if (close === "Escape") fireEvent.keyDown(document, { key: "Escape" });
      else fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(document.activeElement).toBe(opener);
    }
    expect(api.endWeek).not.toHaveBeenCalled();
    expect(api.discardWeek).not.toHaveBeenCalled();
  });
});
