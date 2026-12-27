// The action log by viewer (TRN-4D): an admin reads the whole log (as a super admin does); a coordinator, editor and moderator see only
// their own entries. The page enforces nothing itself (the API answers with the right rows); it names the page and offers the
// Actor filter accordingly, and it labels the match actions in step with the API.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

vi.mock("../../api/adminActionLog", async (importOriginal) => ({ ...(await importOriginal<typeof import("../../api/adminActionLog")>()), listActionLog: vi.fn() }));
vi.mock("../../api/adminStaff", async (importOriginal) => ({ ...(await importOriginal<typeof import("../../api/adminStaff")>()), listStaff: vi.fn() }));
vi.mock("../../auth/AdminAuthContext", () => ({ useOptionalAdminAuth: vi.fn(), useAdminAuth: vi.fn() }));

import { actionLabel, listActionLog, targetTypeLabel, type ActionLogItem } from "../../api/adminActionLog";
import { listStaff } from "../../api/adminStaff";
import { useOptionalAdminAuth } from "../../auth/AdminAuthContext";
import AuditLogPage from "./AuditLogPage";

const as = (role: string) => vi.mocked(useOptionalAdminAuth).mockReturnValue({ status: "authenticated", admin: { id: "me", email: "me@soccernity.com", fullName: "Me", role } } as never);
const item = (action: string, targetType = "tournament_match"): ActionLogItem => ({
  id: `log-${action}`, createdAt: "2026-12-05T14:05:00.000Z", actor: { id: "a1", displayName: "Amara Okafor" }, action, targetType, targetId: "11111111-aaaa-4aaa-8aaa-111111111111", notes: null,
});
const open = () => render(<MemoryRouter initialEntries={["/activity"]}><Routes><Route path="/activity" element={<AuditLogPage />} /></Routes></MemoryRouter>);

beforeEach(() => {
  vi.mocked(listStaff).mockResolvedValue({ items: [{ id: "a1", fullName: "Amara Okafor", email: "a@soccernity.com", role: "tournament_coordinator" }], nextCursor: null } as never);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe.each([
  ["superadmin", true],
  ["admin", true],
  ["tournament_coordinator", false],
  ["editor", false],
  ["moderator", false],
])("action log for %s", (role, whole) => {
  it(whole ? "reads the whole log: 'Audit log', with the Actor filter and column" : "sees their own: 'My activity', with no Actor filter or column", async () => {
    as(role);
    vi.mocked(listActionLog).mockResolvedValue({ items: [item("tournament.match_result_entered")], nextCursor: null });
    open();
    expect(screen.getByRole("heading", { level: 1, name: whole ? "Audit log" : "My activity" })).not.toBeNull();
    const table = await screen.findByRole("table");
    expect(screen.queryByLabelText("Actor") !== null).toBe(whole);
    expect(within(table).queryByRole("columnheader", { name: "Actor" }) !== null).toBe(whole);
    expect(vi.mocked(listStaff).mock.calls.length > 0).toBe(whole);
  });
});

describe("match actions in the log", () => {
  it("every match and contact-reveal action has a plain label and the match target has one", async () => {
    as("admin");
    const actions = ["tournament.match_created", "tournament.match_result_entered", "tournament.match_result_corrected", "tournament.match_confirmed", "tournament.match_dispute_resolved", "tournament.match_reopened", "tournament.match_contact_revealed"];
    vi.mocked(listActionLog).mockResolvedValue({ items: actions.map((a) => item(a)), nextCursor: null });
    open();
    const table = await screen.findByRole("table");
    for (const a of actions) expect(actionLabel(a)).not.toBe(a);
    expect(within(table).getByText("Tournament match result entered")).not.toBeNull();
    expect(within(table).getByText("Tournament player emergency contact shown")).not.toBeNull();
    expect(targetTypeLabel("tournament_match")).toBe("Tournament match");
    expect(within(table).getAllByText("Tournament match", { selector: "span[role=cell]" }).length).toBe(actions.length);
  });

  it("a refused contact reveal says why in plain words, read from the code at the start of the note", async () => {
    as("admin");
    const note = (code: string, reason = "a player is hurt") => `player=p-1 refused=${code} reason=${reason}`;
    const cases = [
      [note("tournament_match_player_not_found"), "Emergency contact not shown (player not on the team sheet)"],
      [note("tournament_match_player_not_cleared"), "Emergency contact not shown (player not cleared)"],
      [note("tournament_match_not_found"), "Emergency contact not shown (match not found or cancelled)"],
      [note("tournament_not_found"), "Emergency contact not shown (tournament not found)"],
      [note("tournament_matches_closed"), "Emergency contact not shown (tournament not open or running)"],
      [note("tournament_match_contact_not_held"), "Emergency contact not shown (no contact held)"],
      [note("something_new", "refused=tournament_not_found reason=x"), "Emergency contact not shown"],
    ];
    vi.mocked(listActionLog).mockResolvedValue({
      items: cases.map(([notes], i) => ({ ...item("tournament.match_contact_refused"), id: `r${i}`, notes })),
      nextCursor: null,
    });
    open();
    const table = await screen.findByRole("table");
    for (const [, words] of cases) expect(within(table).getByText(words, { selector: "span[role=cell]" })).not.toBeNull();
    expect(within(table).queryByText("tournament.match_contact_refused")).toBeNull();
    expect(
      within(table).getByText("Player not on the team sheet. Player: p-1. Reason given: a player is hurt", { selector: "span[role=cell]" }),
    ).not.toBeNull();
    // The stored code is never printed (the typed reason is the person's own words and is shown as typed).
    expect(table.textContent).not.toContain("refused=tournament_match_player_not_found");
    expect(actionLabel("tournament.match_contact_refused")).toBe("Tournament player emergency contact not shown");
  });
});
