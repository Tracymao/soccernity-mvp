// Founder decision 2026-12-30: Uphold Original Decision and Overturn Decision each ask for confirmation before
// anything is sent.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/moderation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/moderation")>();
  return { ...actual, getReportById: vi.fn(), decideAppeal: vi.fn() };
});

import { decideAppeal, getReportById, type AppealDecision, type Report } from "../../api/moderation";
import { appealConfirmText, APPEAL_DECISION_LABELS } from "./AppealConfirmDialog";
import AppealReviewPage from "./AppealReviewPage";

function appeal(overrides: Partial<Report> = {}): Report {
  return {
    id: "report-appeal-1234",
    reporterId: "reporter-abcd",
    reporterContactEmail: null,
    reporterContactName: null,
    targetType: "post",
    targetId: "post-5678",
    reasonCategory: "harassment_or_bullying",
    reason: "Abusive language",
    status: "actioned",
    createdAt: "2026-09-14T10:00:00.000Z",
    concernsMinor: false,
    severity: "medium",
    reviewedByAdminId: "admin-1",
    reviewedAt: "2026-09-15T10:00:00.000Z",
    actionTaken: "content_removed",
    appealStatus: "pending",
    appealReason: "I did not mean it",
    appealedAt: "2026-09-16T10:00:00.000Z",
    appealReviewedByAdminId: null,
    appealReviewedAt: null,
    escalatedAt: null,
    escalatedByAdminId: null,
    escalationNotes: null,
    escalatedToAuthority: false,
    ...overrides,
  };
}

function renderAppeal(report: Report = appeal()) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: `/moderation/appeals/${report.id}`, state: { report } }]}>
      <Routes>
        <Route path="/moderation/appeals/:id" element={<AppealReviewPage />} />
        <Route path="/moderation" element={<p>queue</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const CASES: { decision: AppealDecision; title: string }[] = [
  { decision: "upheld", title: "Uphold the original decision?" },
  { decision: "overturned", title: "Overturn this decision?" },
];

const pageButton = (decision: AppealDecision) => screen.getByRole("button", { name: APPEAL_DECISION_LABELS[decision] });
const confirmButton = (decision: AppealDecision) =>
  within(screen.getByRole("dialog")).getByRole("button", { name: APPEAL_DECISION_LABELS[decision] });

beforeEach(() => {
  vi.mocked(getReportById).mockReset();
  vi.mocked(getReportById).mockRejectedValue(new AdminApiError(500, "unavailable"));
  vi.mocked(decideAppeal).mockReset();
  vi.mocked(decideAppeal).mockResolvedValue(appeal({ appealStatus: "upheld" }));
});
afterEach(cleanup);

describe.each(CASES)("$title", ({ decision, title }) => {
  it("opens a dialog with the title, the text, Cancel and the decision's name, and sends nothing", () => {
    renderAppeal();
    fireEvent.click(pageButton(decision));

    const dialog = screen.getByRole("dialog", { name: title });
    expect(dialog.querySelector(".mod-dialog__text")?.textContent).toBe(appealConfirmText(decision, "content_removed"));
    expect(within(dialog).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Cancel",
      APPEAL_DECISION_LABELS[decision],
    ]);
    expect(decideAppeal).not.toHaveBeenCalled();
  });

  it.each(["Cancel", "Escape"])("%s sends nothing and returns focus to the button that opened it", (way) => {
    renderAppeal();
    const opener = pageButton(decision);
    fireEvent.click(opener);
    if (way === "Cancel") fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    else fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(decideAppeal).not.toHaveBeenCalled();
  });

  it("confirm sends the decision once, however often it is pressed", () => {
    vi.mocked(decideAppeal).mockReturnValue(new Promise(() => {}));
    renderAppeal();
    fireEvent.click(pageButton(decision));
    const confirm = confirmButton(decision);
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(decideAppeal).toHaveBeenCalledTimes(1);
    expect(decideAppeal).toHaveBeenCalledWith("report-appeal-1234", decision);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect((screen.getByRole("button", { name: "Saving…" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows the server's message after a failure and asks again on the next press", async () => {
    vi.mocked(decideAppeal).mockRejectedValueOnce(new AdminApiError(409, "This report has no pending appeal to review"));
    renderAppeal();
    fireEvent.click(pageButton(decision));
    fireEvent.click(confirmButton(decision));
    expect((await screen.findByRole("alert")).textContent).toBe("This report has no pending appeal to review");

    fireEvent.click(pageButton(decision));
    expect(decideAppeal).toHaveBeenCalledTimes(1);
    fireEvent.click(confirmButton(decision));
    await waitFor(() => expect(decideAppeal).toHaveBeenCalledTimes(2));
    await screen.findByText("queue");
  });
});

describe("what the dialog says", () => {
  const actions = ["content_removed", "warning_issued", "user_suspended", "room_deactivated", null];

  it("says who is told, the same for every decision", () => {
    for (const decision of ["upheld", "overturned"] as const) {
      for (const action of actions) {
        const text = appealConfirmText(decision, action);
        expect(text).toContain("The reported user is told in the app and by email");
        expect(text).toContain("their guardian is emailed too if they are under 18, the guardian has approved the account and guardian notices are on");
        expect(text).toContain("the person who reported is not told.");
        expect(text).not.toMatch(/undo|undone|—|–/);
      }
    }
  });

  it("says what overturning lifts, by the action on the report", () => {
    expect(appealConfirmText("overturned", "content_removed")).toContain("the removal this report made is lifted");
    expect(appealConfirmText("overturned", "user_suspended")).toContain("a suspension this report made is lifted");
    expect(appealConfirmText("overturned", "room_deactivated")).toContain("the room stays deactivated");
    expect(appealConfirmText("overturned", "warning_issued")).toMatch(/with the action cleared\. /);
  });
});
