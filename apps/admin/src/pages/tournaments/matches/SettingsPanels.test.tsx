import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import StageSettingsPanel from "./StageSettingsPanel";
import TournamentSettingsPanel from "./TournamentSettingsPanel";
import { updateStageSettings, updateTournamentSettings } from "../../../api/tournamentMatches";
import { getTournament } from "../../../api/tournaments";
import { AdminApiError } from "../../../api/adminClient";
import { useAdminAuth } from "../../../auth/AdminAuthContext";
import { running, stage } from "./matchTestData";

vi.mock("../../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../../api/tournaments", async (original) => ({ ...(await original<typeof import("../../../api/tournaments")>()), getTournament: vi.fn() }));
vi.mock("../../../api/tournamentMatches", async (original) => ({ ...(await original<typeof import("../../../api/tournamentMatches")>()), updateStageSettings: vi.fn(), updateTournamentSettings: vi.fn() }));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
beforeEach(() => {
  as("admin");
  vi.mocked(getTournament).mockResolvedValue(running());
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Tournament settings (the three)", () => {
  const draw = (over = {}) => render(<TournamentSettingsPanel tournament={running(over)} onUpdated={vi.fn()} />);

  it.each(["tournament_coordinator", "editor", "moderator"])("is not drawn for %s", (role) => {
    as(role);
    draw();
    expect(screen.queryByTestId("tournament-settings")).toBeNull();
  });

  it.each(["admin", "superadmin"])("is drawn for %s, with each setting in its off state when the API says null", (role) => {
    as(role);
    draw();
    expect(screen.getByText("No limit")).not.toBeNull();
    expect(screen.getByText("Until a result is entered")).not.toBeNull();
    expect(screen.getByText("Managers cannot dispute")).not.toBeNull();
    expect((screen.getByRole("button", { name: "Save settings" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("sends only what changed, with null for an off setting", async () => {
    vi.mocked(updateTournamentSettings).mockResolvedValue({});
    draw({ teamSheetMax: 16, teamSheetClosesMinutesBefore: 60, disputeWindowHours: null });
    fireEvent.click(screen.getByRole("radio", { name: "No limit" }));
    fireEvent.change(screen.getByLabelText("Team sheet closes value"), { target: { value: "30" } });
    fireEvent.click(screen.getAllByRole("radio", { name: /Managers can dispute for/ })[0]);
    fireEvent.change(screen.getByLabelText("Dispute window value"), { target: { value: "48" } });
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(updateTournamentSettings).toHaveBeenCalledWith("t1", { teamSheetMax: null, teamSheetClosesMinutesBefore: 30, disputeWindowHours: 48 }));
    expect(await screen.findByText("Saved.")).not.toBeNull();
  });

  it.each([
    ["Largest team sheet value", "0", "from 1 to 99"],
    ["Largest team sheet value", "100", "from 1 to 99"],
    ["Largest team sheet value", "x", "from 1 to 99"],
    ["Dispute window value", "721", "from 1 to 720"],
    ["Team sheet closes value", "10081", "from 0 to 10080"],
  ])("refuses %s = %s with the API's bounds and does not call it", (label, value, bounds) => {
    draw({ teamSheetMax: 16, teamSheetClosesMinutesBefore: 60, disputeWindowHours: 24 });
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    expect(screen.getByRole("alert").textContent).toContain(bounds);
    expect(updateTournamentSettings).not.toHaveBeenCalled();
  });

  it("shows the API's refusal as it comes", async () => {
    vi.mocked(updateTournamentSettings).mockRejectedValue(new AdminApiError(403, "Not allowed for your role."));
    draw({ teamSheetMax: 16 });
    fireEvent.change(screen.getByLabelText("Largest team sheet value"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    expect(await screen.findByText("Not allowed for your role.")).not.toBeNull();
  });
});

describe("Stage settings", () => {
  const draw = (stages = [stage()]) => render(<StageSettingsPanel tournament={running({ stages })} onUpdated={vi.fn()} />);

  it.each(["tournament_coordinator", "editor", "moderator"])("is not drawn for %s", (role) => {
    as(role);
    draw();
    expect(screen.queryByTestId("stage-settings-s1")).toBeNull();
  });

  it("shows the stage's resolved defaults as placeholders, never typed values", () => {
    draw([stage({ resolvedSettings: { ...stage().resolvedSettings!, pointsWin: 2, groupSize: 5 } })]);
    expect((screen.getByLabelText("Points for a win") as HTMLInputElement).placeholder).toBe("Default 2");
    expect((screen.getByLabelText("Teams per group") as HTMLInputElement).placeholder).toBe("Default 5");
    expect((screen.getByLabelText("Points for a win") as HTMLInputElement).value).toBe("");
  });

  it("offers the fields that fit the format: groups for groups-and-knockout, per-area qualifiers for a knockout, no tie-break order for a knockout", () => {
    draw([stage({ format: "knockout", scope: "per_area" })]);
    expect(screen.queryByLabelText("Number of groups")).toBeNull();
    expect(screen.getByLabelText("Go through from each area")).not.toBeNull();
    expect(screen.queryByText("When teams are level on points")).toBeNull();
    cleanup();
    draw([stage()]);
    expect(screen.getByLabelText("Number of groups")).not.toBeNull();
    expect(screen.queryByLabelText("Go through from each area")).toBeNull();
    expect(screen.getByText("When teams are level on points")).not.toBeNull();
  });

  it("sends only the changed settings: 2/1/0 points, 6 groups, and a clear back to the default", async () => {
    vi.mocked(updateStageSettings).mockResolvedValue({});
    draw([stage({ settings: { ...stage().settings!, groupCount: 3 } })]);
    fireEvent.change(screen.getByLabelText("Number of groups"), { target: { value: "6" } });
    fireEvent.change(screen.getByLabelText("Points for a win"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Points for a draw"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Points for a loss"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Save stage settings" }));
    await waitFor(() => expect(updateStageSettings).toHaveBeenCalledWith("t1", "s1", { groupCount: 6, pointsWin: 2, pointsDraw: 1, pointsLoss: 0 }));
    cleanup();
    vi.mocked(updateStageSettings).mockClear();
    draw([stage({ settings: { ...stage().settings!, groupCount: 3 } })]);
    fireEvent.change(screen.getByLabelText("Number of groups"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save stage settings" }));
    await waitFor(() => expect(updateStageSettings).toHaveBeenCalledWith("t1", "s1", { groupCount: null }));
  });

  it("does not call the API when nothing changed or a value is out of bounds", () => {
    draw();
    fireEvent.click(screen.getByRole("button", { name: "Save stage settings" }));
    fireEvent.change(screen.getByLabelText("Legs per tie"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Save stage settings" }));
    expect(screen.getAllByRole("alert")[0].textContent).toContain("from 1 to 2");
    expect(updateStageSettings).not.toHaveBeenCalled();
  });

  it("edits the tie-break order: starts from the default, moves, removes, and sends the new list", async () => {
    vi.mocked(updateStageSettings).mockResolvedValue({});
    draw();
    fireEvent.click(screen.getByRole("checkbox", { name: "Use the default order" }));
    const order = screen.getByRole("list", { name: "Tie-break order" });
    expect(within(order).getAllByRole("listitem").map((li) => li.querySelector(".tm-order__name")?.textContent)).toEqual(["Goal difference", "Goals scored"]);
    fireEvent.click(screen.getByRole("button", { name: "Move Goals scored up" }));
    fireEvent.click(screen.getByRole("button", { name: "Save stage settings" }));
    await waitFor(() => expect(updateStageSettings).toHaveBeenCalledWith("t1", "s1", { tieBreakers: ["goals_for", "goal_difference"] }));
  });

  it.each(["stage_settings_locked_by_fixtures", "stage_settings_locked_by_progression"])("when the API answers %s it says the settings are locked and shows its words", async (code) => {
    vi.mocked(updateStageSettings).mockRejectedValue(new AdminApiError(409, "These settings cannot change now.", { code }));
    draw();
    fireEvent.change(screen.getByLabelText("Teams per group"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save stage settings" }));
    expect(await screen.findByText("These settings cannot change now.")).not.toBeNull();
    expect(screen.getByRole("note").textContent).toContain("locked");
  });

  // The page hands the reloaded tournament back to the panel, as TournamentDetailPage does.
  function Page({ start }: { start: ReturnType<typeof running> }) {
    const [t, setT] = useState(start);
    return <StageSettingsPanel tournament={t} onUpdated={setT} />;
  }

  it.each([
    ["groups_knockout", "per_area", "Number of groups", "groupCount"],
    ["round_robin", "overall", "Points for a win", "pointsWin"],
    ["knockout", "per_area", "Go through from each area", "qualifiersPerArea"],
    ["knockout", "overall", "Legs per tie", "legs"],
  ] as const)("saves a %s (%s) stage and says Saved. with the stored value in the box", async (format, scope, label, key) => {
    vi.mocked(updateStageSettings).mockResolvedValue({});
    vi.mocked(getTournament).mockResolvedValue(running({ stages: [stage({ format, scope, settings: { ...stage().settings!, [key]: 2 } })] }));
    render(<Page start={running({ stages: [stage({ format, scope })] })} />);
    fireEvent.change(screen.getByLabelText(label), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Save stage settings" }));
    expect(await screen.findByText("Saved.")).not.toBeNull();
    expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe("2");
    expect(updateStageSettings).toHaveBeenCalledWith("t1", "s1", { [key]: 2 });
    // Typing again takes "Saved." away.
    fireEvent.change(screen.getByLabelText(label), { target: { value: "1" } });
    expect(screen.queryByText("Saved.")).toBeNull();
  });

  it("draws the new format's fields when the stage's format changes, without failing on save", async () => {
    vi.mocked(updateStageSettings).mockResolvedValue({});
    const view = render(<StageSettingsPanel tournament={running({ stages: [stage()] })} onUpdated={vi.fn()} />);
    view.rerender(<StageSettingsPanel tournament={running({ stages: [stage({ format: "knockout" })] })} onUpdated={vi.fn()} />);
    expect(screen.queryByLabelText("Number of groups")).toBeNull();
    fireEvent.change(screen.getByLabelText("Go through from each area"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Save stage settings" }));
    await waitFor(() => expect(updateStageSettings).toHaveBeenCalledWith("t1", "s1", { qualifiersPerArea: 2 }));
    expect(await screen.findByText("Saved.")).not.toBeNull();
  });

  it("draws a panel for each stage", () => {
    draw([stage({ id: "s1", name: "Groups" }), stage({ id: "s2", name: "Knockout", format: "knockout", scope: "overall" })]);
    expect(screen.getByTestId("stage-settings-s1")).not.toBeNull();
    expect(screen.getByTestId("stage-settings-s2")).not.toBeNull();
  });
});
