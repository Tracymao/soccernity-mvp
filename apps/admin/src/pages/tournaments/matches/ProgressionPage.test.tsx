import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import ProgressionPage from "./ProgressionPage";
import { runProgression, type ProgressionResult } from "../../../api/tournamentMatches";
import { getTournament } from "../../../api/tournaments";
import { AdminApiError } from "../../../api/adminClient";
import { useAdminAuth } from "../../../auth/AdminAuthContext";
import { running } from "./matchTestData";

vi.mock("../../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../../api/tournaments", async (original) => ({ ...(await original<typeof import("../../../api/tournaments")>()), getTournament: vi.fn() }));
vi.mock("../../../api/tournamentMatches", async (original) => ({ ...(await original<typeof import("../../../api/tournamentMatches")>()), runProgression: vi.fn() }));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const open = () =>
  render(
    <MemoryRouter initialEntries={["/tournaments/t1/progression?stage=s1&area=a-n"]}>
      <Routes>
        <Route path="/tournaments/:id/progression" element={<ProgressionPage />} />
      </Routes>
    </MemoryRouter>,
  );

const result = (advances: number, runnersUp = 0): ProgressionResult => ({
  preview: true,
  stageId: "s1",
  areaId: "a-n",
  advances: Array.from({ length: advances }, (_, i) => ({ entryId: `e${i}`, teamName: `Team ${i + 1}`, groupLabel: `Group ${String.fromCharCode(65 + (i % 2))}`, fromPosition: i < advances - runnersUp ? 1 : 3, kind: i < advances - runnersUp ? "place" : "best" })),
  slotsFilled: advances,
});

beforeEach(() => {
  as("tournament_coordinator");
  vi.mocked(getTournament).mockResolvedValue(running());
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Progression", () => {
  it("previews who goes through, then applies after a confirmation", async () => {
    vi.mocked(runProgression).mockResolvedValueOnce(result(5, 1));
    open();
    const preview = await screen.findByRole("button", { name: "Preview" });
    const apply = screen.getByRole("button", { name: "Apply progression" }) as HTMLButtonElement;
    expect(apply.disabled).toBe(true);
    fireEvent.click(preview);
    expect((await screen.findByTestId("progression-result")).textContent).toContain("5 teams go through; 5 waiting places are filled.");
    expect(screen.getByText("Group A · best runner-up")).not.toBeNull();
    expect(runProgression).toHaveBeenCalledWith("t1", "s1", { areaId: "a-n", preview: true });
    vi.mocked(runProgression).mockResolvedValueOnce({ ...result(5, 1), preview: false });
    fireEvent.click(apply);
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Apply progression" }));
    await waitFor(() => expect(runProgression).toHaveBeenLastCalledWith("t1", "s1", { areaId: "a-n", preview: false }));
    expect(await screen.findByText("Progression applied")).not.toBeNull();
  });

  it.each([
    ["progression_disputed", "2 matches are disputed. Resolve them first.", "Go to the matches", "/tournaments/t1/matches"],
    ["progression_not_confirmed", "3 matches are not confirmed or cancelled yet.", "Go to the matches", "/tournaments/t1/matches"],
    ["progression_tie_unresolved", "Teams are still level in a place that decides who goes through. Record a manual order for them first.", "Set the order in the standings", "/tournaments/t1/standings"],
  ])("blocked by %s: shows the API's words and the way to fix it", async (code, message, linkText, href) => {
    vi.mocked(runProgression).mockRejectedValue(new AdminApiError(409, message, { code, blockers: code === "progression_tie_unresolved" ? [{ code: "tie_unresolved", groupLabel: "Group B", fromPosition: 2 }] : undefined }));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Preview" }));
    const blocked = await screen.findByTestId("progression-blocked");
    expect(blocked.getAttribute("data-code")).toBe(code);
    expect(blocked.textContent).toContain(message);
    expect(within(blocked).getByRole("link", { name: linkText }).getAttribute("href")).toBe(href);
    if (code === "progression_tie_unresolved") expect(blocked.textContent).toContain("Group B");
    expect((screen.getByRole("button", { name: "Apply progression" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("says when it has already been applied and offers no apply", async () => {
    vi.mocked(runProgression).mockRejectedValue(new AdminApiError(409, "Progression has already been applied for this stage here.", { code: "progression_already_applied" }));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Preview" }));
    expect(await screen.findByText("Progression has already been applied for this stage here.")).not.toBeNull();
  });

  it.each([2, 4, 8, 16])("lists every team of a field of %i who goes through", async (n) => {
    vi.mocked(runProgression).mockResolvedValue(result(n));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Preview" }));
    const list = await screen.findByTestId("progression-result");
    expect(within(list).getAllByRole("listitem")).toHaveLength(n);
  });

  it("is not drawn for a role that cannot work matches", async () => {
    as("moderator");
    open();
    expect(await screen.findByText("Your role cannot run progression.")).not.toBeNull();
  });
});
