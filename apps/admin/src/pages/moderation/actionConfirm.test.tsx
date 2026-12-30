// Founder decision 2026-12-29: Remove Content, Warn User, Dismiss Report and Deactivate Room each ask for
// confirmation before anything is sent.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/moderation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/moderation")>();
  return { ...actual, getReportById: vi.fn(), actionReport: vi.fn() };
});

import { actionReport, getReportById, REPORT_ACTION_LABELS, type Report, type ReportAction } from "../../api/moderation";
import { confirmText, type ConfirmableAction } from "./ActionConfirmDialog";
import ReportDetailPage from "./ReportDetailPage";

function openReport(overrides: Partial<Report> = {}): Report {
  return {
    id: "report-open-1234",
    reporterId: "reporter-abcd",
    reporterContactEmail: null,
    reporterContactName: null,
    targetType: "post",
    targetId: "post-5678",
    reasonCategory: "harassment_or_bullying",
    reason: "Abusive language",
    status: "open",
    createdAt: "2026-09-14T10:00:00.000Z",
    concernsMinor: false,
    severity: "medium",
    reviewedByAdminId: null,
    reviewedAt: null,
    actionTaken: null,
    appealStatus: null,
    appealReason: null,
    appealedAt: null,
    appealReviewedByAdminId: null,
    appealReviewedAt: null,
    escalatedAt: null,
    escalatedByAdminId: null,
    escalationNotes: null,
    escalatedToAuthority: false,
    ...overrides,
  };
}

function renderDetail(report: Report) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: `/moderation/reports/${report.id}`, state: { report } }]}>
      <Routes>
        <Route path="/moderation/reports/:id" element={<ReportDetailPage />} />
        <Route path="/moderation" element={<p>queue</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const CASES: { action: ConfirmableAction; targetType: string; title: string }[] = [
  { action: "content_removed", targetType: "post", title: "Remove this content?" },
  { action: "warning_issued", targetType: "post", title: "Warn this user?" },
  { action: "dismissed", targetType: "post", title: "Dismiss this report?" },
  { action: "room_deactivated", targetType: "banter_room", title: "Deactivate this room?" },
];

const actionButton = (action: ReportAction) => screen.getByRole("button", { name: REPORT_ACTION_LABELS[action] });
const confirmButton = (action: ReportAction) =>
  within(screen.getByRole("dialog")).getByRole("button", { name: REPORT_ACTION_LABELS[action] });

beforeEach(() => {
  vi.mocked(getReportById).mockReset();
  vi.mocked(getReportById).mockRejectedValue(new AdminApiError(500, "unavailable"));
  vi.mocked(actionReport).mockReset();
  vi.mocked(actionReport).mockResolvedValue(openReport({ status: "actioned" }));
});
afterEach(cleanup);

describe.each(CASES)("$title", ({ action, targetType, title }) => {
  it("opens a dialog with the title, the text, Cancel and the action's name, and sends nothing", async () => {
    renderDetail(openReport({ targetType }));
    await screen.findByText("Take action");
    fireEvent.click(actionButton(action));

    const dialog = screen.getByRole("dialog", { name: title });
    expect(dialog.querySelector(".mod-dialog__text")?.textContent).toBe(confirmText(action, targetType));
    expect(within(dialog).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Cancel",
      REPORT_ACTION_LABELS[action],
    ]);
    expect(actionReport).not.toHaveBeenCalled();
  });

  it.each(["Cancel", "Escape"])("%s sends nothing and returns focus to the button that opened it", async (way) => {
    renderDetail(openReport({ targetType }));
    await screen.findByText("Take action");
    const opener = actionButton(action);
    fireEvent.click(opener);
    if (way === "Cancel") fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    else fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(actionReport).not.toHaveBeenCalled();
  });

  it("confirm sends the action once, however often it is pressed", async () => {
    vi.mocked(actionReport).mockReturnValue(new Promise(() => {}));
    renderDetail(openReport({ targetType }));
    await screen.findByText("Take action");
    fireEvent.click(actionButton(action));
    const confirm = confirmButton(action);
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(actionReport).toHaveBeenCalledTimes(1);
    expect(actionReport).toHaveBeenCalledWith("report-open-1234", action);
    expect(screen.queryByRole("dialog")).toBeNull();
    const saving = screen.getByRole("button", { name: "Saving…" }) as HTMLButtonElement;
    expect(saving.disabled).toBe(true);
  });
});

describe("after a failure", () => {
  it("shows the server's message as before and asks again on the next press", async () => {
    vi.mocked(actionReport).mockRejectedValueOnce(new AdminApiError(409, "This report has already been reviewed"));
    renderDetail(openReport());
    await screen.findByText("Take action");
    fireEvent.click(actionButton("warning_issued"));
    fireEvent.click(confirmButton("warning_issued"));
    expect((await screen.findByRole("alert")).textContent).toBe("This report has already been reviewed");

    fireEvent.click(actionButton("warning_issued"));
    expect(actionReport).toHaveBeenCalledTimes(1);
    fireEvent.click(confirmButton("warning_issued"));
    await waitFor(() => expect(actionReport).toHaveBeenCalledTimes(2));
    await screen.findByText("queue");
  });
});

describe("the dismiss reason", () => {
  it("is kept through Cancel and sent with the confirmed dismissal", async () => {
    renderDetail(openReport());
    const box = (await screen.findByLabelText("Reason (optional)")) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "  Not against the rules.  " } });
    fireEvent.click(actionButton("dismissed"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(box.value).toBe("  Not against the rules.  ");

    fireEvent.click(actionButton("dismissed"));
    fireEvent.click(confirmButton("dismissed"));
    await waitFor(() =>
      expect(actionReport).toHaveBeenCalledWith("report-open-1234", "dismissed", "Not against the rules."),
    );
  });
});

describe("the removal reason", () => {
  it("is kept through Cancel and sent with the confirmed removal", async () => {
    renderDetail(openReport());
    const box = (await screen.findByLabelText("Reason (optional)")) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "  Abusive language.  " } });
    fireEvent.click(actionButton("content_removed"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(box.value).toBe("  Abusive language.  ");

    fireEvent.click(actionButton("content_removed"));
    fireEvent.click(confirmButton("content_removed"));
    await waitFor(() =>
      expect(actionReport).toHaveBeenCalledWith("report-open-1234", "content_removed", "Abusive language."),
    );
  });
});

describe("the actions that never carry a reason", () => {
  it.each([
    { action: "warning_issued" as const, targetType: "post" },
    { action: "room_deactivated" as const, targetType: "banter_room" },
  ])("$action sends none, even with text in the box", async ({ action, targetType }) => {
    renderDetail(openReport({ targetType }));
    fireEvent.change(await screen.findByLabelText("Reason (optional)"), { target: { value: "Typed text" } });
    fireEvent.click(actionButton(action));
    fireEvent.click(confirmButton(action));

    await waitFor(() => expect(actionReport).toHaveBeenCalledTimes(1));
    expect(vi.mocked(actionReport).mock.calls[0]).toEqual(["report-open-1234", action]);
  });
});

describe("the helper line under the reason box", () => {
  const helper = async () => {
    const box = await screen.findByLabelText("Reason (optional)");
    return document.getElementById(box.getAttribute("aria-describedby") ?? "")?.textContent;
  };

  it.each(["post", "comment", "message"])("names Remove Content and Dismiss Report for a %s", async (targetType) => {
    renderDetail(openReport({ targetType }));
    expect(await helper()).toBe(
      "Saved with Remove Content or Dismiss Report. Only staff can read it, in the action log.",
    );
  });

  it("names Dismiss Report only for a room", async () => {
    renderDetail(openReport({ targetType: "banter_room" }));
    expect(await helper()).toBe("Saved with Dismiss Report. Only staff can read it, in the action log.");
  });
});

describe("what the dialog says", () => {
  it("names the person the report is about", () => {
    expect(confirmText("warning_issued", "user")).toMatch(/^The reported user is told/);
    expect(confirmText("warning_issued", "comment")).toMatch(/^The author of the reported comment is told/);
    expect(confirmText("warning_issued", "message")).toMatch(/^The sender of the reported message is told/);
    expect(confirmText("warning_issued", "banter_room")).toMatch(/^The person who created the reported room is told/);
    expect(confirmText("warning_issued", "grassroots_team")).toMatch(/^The organiser of the reported team is told/);
    expect(confirmText("warning_issued", "fixture")).toMatch(/^The organiser of the reported fixture is told/);
    expect(confirmText("content_removed", "comment")).toMatch(/^The reported comment will be hidden/);
    expect(confirmText("content_removed", "message")).toMatch(/^The reported message will be hidden/);
  });

  it("says nobody is told when an enquiry report is dismissed, and says nothing about undoing", () => {
    expect(confirmText("dismissed", "enquiry")).toBe("The report is closed with no action. Nobody is told.");
    for (const { action, targetType } of CASES) {
      expect(confirmText(action, targetType)).not.toMatch(/undo|undone|—|–/);
    }
  });
});
