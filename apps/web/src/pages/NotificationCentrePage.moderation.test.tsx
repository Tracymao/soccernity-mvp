// moderation_decision rows (report outcomes, Decision Log #997): a row for every outcome on both sides, the
// removed-report line, tap-marks-read, and which rows open Contact Us (founder decision 2026-12-28). Same conventions
// as NotificationCentrePage.test.tsx.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import NotificationCentrePage from "./NotificationCentrePage";
import { MODERATION_ROW_COPY } from "./notifications/moderationDecisionCopy";
import type { ModerationNoticeOutcome, ModerationNoticeSide, Notification } from "../api/notifications";

vi.mock("../api/notifications", async () => {
  const actual = await vi.importActual<typeof import("../api/notifications")>("../api/notifications");
  return { ...actual, listNotifications: vi.fn(), markNotificationRead: vi.fn(), markAllNotificationsRead: vi.fn() };
});

import { listNotifications, markNotificationRead } from "../api/notifications";
import { seedSession, clearSession } from "../test/session";

// Every row the API can send: [side, outcome, the whole line as read, where the row goes (null: not a link)].
const ROWS: [ModerationNoticeSide, ModerationNoticeOutcome, string, "/contact" | null][] = [
  ["reporter", "content_removed", "Content removed. The content you reported was found to break Soccernity's community guidelines and was removed.", null],
  ["reporter", "warning_issued", "Warning issued. The account involved was given a warning for breaking Soccernity's community guidelines.", null],
  ["reporter", "user_suspended", "Account suspended. The account involved was suspended for breaking Soccernity's community guidelines.", null],
  ["reporter", "room_deactivated", "Room deactivated. The room you reported was found to break Soccernity's community guidelines and was deactivated.", null],
  ["reporter", "dismissed", "No action taken. We reviewed your report and found it did not breach Soccernity's community guidelines, so no action was taken.", null],
  ["reporter", "under_review", "Your report is being looked at again.", null],
  ["reported", "content_removed", "Content removed. Your content was found to break Soccernity's community guidelines and was removed. If you disagree, contact us.", "/contact"],
  ["reported", "warning_issued", "Warning issued. Your account was given a warning for breaking Soccernity's community guidelines. If you disagree, contact us.", "/contact"],
  ["reported", "user_suspended", "Account suspended. Your account was suspended for breaking Soccernity's community guidelines. If you disagree, contact us.", "/contact"],
  ["reported", "room_deactivated", "Room deactivated. Your Banter Room was found to break Soccernity's community guidelines and was deactivated. If you disagree, contact us.", "/contact"],
  ["reported", "appeal_upheld", "Appeal reviewed. The original decision has been upheld, so no change has been made.", null],
  ["reported", "appeal_overturned", "Appeal reviewed. The original decision was overturned and the report was sent back to be decided again.", null],
  ["reported", "under_review", "A decision about your account is being looked at again.", null],
];

function row(data: Notification["data"], id = "n-mod"): Notification {
  return { id, type: "moderation_decision", read: false, createdAt: "2026-12-27T10:00:00.000Z", payloadRefId: "report-1", data };
}

function renderWith(items: Notification[]) {
  vi.mocked(listNotifications).mockResolvedValue({ items, nextCursor: null, unreadCount: items.length });
  return render(
    <MemoryRouter initialEntries={["/notifications"]}>
      <Routes>
        <Route path="/notifications" element={<NotificationCentrePage />} />
        <Route path="/contact" element={<p>contact page</p>} />
        <Route path="*" element={<p>somewhere else</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const rowText = () => document.querySelector(".notif-row__text")?.textContent;

describe("NotificationCentrePage: report outcome rows", () => {
  beforeEach(() => {
    seedSession("test-token");
    vi.mocked(markNotificationRead).mockResolvedValue({} as never);
  });
  afterEach(() => {
    cleanup();
    clearSession();
    vi.clearAllMocks();
  });

  it.each(ROWS)("words the %s row for %s", async (side, outcome, line, to) => {
    renderWith([row({ moderation: { side, outcome } })]);
    await waitFor(() => expect(document.querySelector(".notif-row")).not.toBeNull());
    expect(rowText()).toBe(line);
    expect(screen.queryByText("You have a new notification")).toBeNull();
    const element = document.querySelector(".notif-row")!;
    if (to) {
      expect(element.tagName).toBe("A");
      expect(element.getAttribute("href")).toBe(to);
    } else {
      expect(element.tagName).toBe("BUTTON");
      expect(element.textContent).not.toMatch(/contact us/i);
    }
  });

  it.each(ROWS.filter(([, , , to]) => to !== null))("opening the %s %s row marks it read and opens Contact Us", async (side, outcome) => {
    renderWith([row({ moderation: { side, outcome } })]);
    const link = await screen.findByRole("link", { name: /contact us/i });

    fireEvent.click(link);

    await screen.findByText("contact page");
    expect(markNotificationRead).toHaveBeenCalledWith(expect.any(String), "n-mod");
  });

  it("has no wording for anything the table above does not list (no dismissed line for the reported person)", () => {
    const written = (["reporter", "reported"] as const).flatMap((side) =>
      Object.keys(MODERATION_ROW_COPY[side]).map((outcome) => `${side}:${outcome}`),
    );
    expect(written.sort()).toEqual(ROWS.map(([side, outcome]) => `${side}:${outcome}`).sort());
  });

  it.each([
    ["the report has been removed", null],
    ["the outcome is one this build does not know", { moderation: { side: "reporter", outcome: "something_new" } }],
  ])("says there was an update when %s", async (_why, data) => {
    renderWith([row(data as Notification["data"])]);
    await screen.findByText("There was an update about a report.");
    expect(screen.queryByText("This notification is no longer available.")).toBeNull();
    expect(document.querySelector(".notif-row")?.tagName).toBe("BUTTON");
  });

  it("tapping a row with nowhere to go marks it read and stays on the page", async () => {
    renderWith([row({ moderation: { side: "reporter", outcome: "warning_issued" } })]);
    const button = await screen.findByRole("button", { name: /Warning issued/ });
    expect(button.className).toContain("notif-row--unread");

    fireEvent.click(button);

    await waitFor(() => expect(markNotificationRead).toHaveBeenCalledWith(expect.any(String), "n-mod"));
    expect(screen.getByRole("button", { name: /Warning issued/ }).className).toContain("notif-row--read");
    expect(screen.queryByText("somewhere else")).toBeNull();
    expect(screen.queryByRole("link", { name: /Warning issued/ })).toBeNull();
  });
});
