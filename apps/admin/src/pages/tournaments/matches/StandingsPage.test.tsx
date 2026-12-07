import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import StandingsPage from "./StandingsPage";
import { getStandings, setStandingsOrder } from "../../../api/tournamentMatches";
import { getTournament } from "../../../api/tournaments";
import { AdminApiError } from "../../../api/adminClient";
import { useAdminAuth } from "../../../auth/AdminAuthContext";
import { row, running, stage, standings, tables } from "./matchTestData";

vi.mock("../../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../../api/tournaments", async (original) => ({ ...(await original<typeof import("../../../api/tournaments")>()), getTournament: vi.fn() }));
vi.mock("../../../api/tournamentMatches", async (original) => ({ ...(await original<typeof import("../../../api/tournamentMatches")>()), getStandings: vi.fn(), setStandingsOrder: vi.fn() }));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const open = () =>
  render(
    <MemoryRouter initialEntries={["/tournaments/t1/standings"]}>
      <Routes>
        <Route path="/tournaments/:id/standings" element={<StandingsPage />} />
      </Routes>
    </MemoryRouter>,
  );
const pickArea = async () => {
  await screen.findByText(/Choose a/);
  fireEvent.change(screen.getByLabelText("Area"), { target: { value: "a-n" } });
};

beforeEach(() => {
  as("tournament_coordinator");
  vi.mocked(getTournament).mockResolvedValue(running());
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Standings", () => {
  it("waits for an area on a per-area stage, then asks the API for that area's tables", async () => {
    vi.mocked(getStandings).mockResolvedValue(standings(tables(1, 3)));
    open();
    await pickArea();
    expect(await screen.findByRole("table", { name: "Group A table" })).not.toBeNull();
    expect(getStandings).toHaveBeenCalledWith("t1", "s1", { areaId: "a-n" });
  });

  it.each([
    ["an area of 3 teams in one table", 1, 3],
    ["8 teams in 2 groups", 2, 4],
    ["20 teams in 6 groups", 6, 4],
  ])("draws %s, every group with its own heading", async (_name, groups, size) => {
    vi.mocked(getStandings).mockResolvedValue(standings(tables(groups, size)));
    open();
    await pickArea();
    await screen.findAllByRole("table");
    expect(screen.getAllByRole("table")).toHaveLength(groups);
    expect(screen.getAllByRole("row").filter((r) => r.textContent?.startsWith("1Team"))).toHaveLength(groups);
    if (groups > 1) expect(screen.getByRole("heading", { name: `Group ${String.fromCharCode(64 + groups)}` })).not.toBeNull();
  });

  it("shades the places that go through from the stage's own setting, and says the points the stage uses", async () => {
    vi.mocked(getTournament).mockResolvedValue(running({ stages: [stage({ resolvedSettings: { ...stage().resolvedSettings!, qualifiersPerGroup: 3, pointsWin: 2, pointsDraw: 1, pointsLoss: 0 } })] }));
    vi.mocked(getStandings).mockResolvedValue(standings(tables(1, 5), { settings: { pointsWin: 2, pointsDraw: 1, pointsLoss: 0, tieBreakers: [], walkoverScore: 3 } }));
    open();
    await pickArea();
    await screen.findByRole("table");
    const shaded = document.querySelectorAll(".tm-row--through");
    expect(shaded).toHaveLength(3);
    expect(screen.getByText(/Points: 2 for a win, 1 for a draw, 0 for a loss\./)).not.toBeNull();
    expect(screen.getByText(/The first 3 in each group go through\./)).not.toBeNull();
  });

  it("marks a withdrawn team and a hand-set order, and leaves out the 'through' line for a league", async () => {
    vi.mocked(getTournament).mockResolvedValue(running({ stages: [stage({ format: "round_robin", scope: "overall" })] }));
    vi.mocked(getStandings).mockResolvedValue(standings([{ groupLabel: null, rows: [row(1, { withdrawn: true }), row(2, { manualOrder: true })] }]));
    open();
    await screen.findByRole("table");
    expect(screen.getByText("(withdrawn)")).not.toBeNull();
    expect(screen.getByText(/set by hand/)).not.toBeNull();
    expect(screen.queryByText(/go through/)).toBeNull();
    expect(getStandings).toHaveBeenCalledWith("t1", "s1", {});
  });

  it("says plainly when there is no table yet, and when the stage is a knockout", async () => {
    vi.mocked(getStandings).mockResolvedValue(standings([]));
    open();
    await pickArea();
    expect(await screen.findByTestId("standings-empty")).not.toBeNull();
    cleanup();
    vi.mocked(getTournament).mockResolvedValue(running({ stages: [stage({ format: "knockout" })] }));
    open();
    expect(await screen.findByText("No tables")).not.toBeNull();
  });

  it("shows the API's refusal", async () => {
    vi.mocked(getStandings).mockRejectedValue(new AdminApiError(409, "This stage has no table."));
    open();
    await pickArea();
    expect(await screen.findByText("This stage has no table.")).not.toBeNull();
  });
});

describe("the tied-group order dialog", () => {
  const tied = () =>
    standings(
      [{ groupLabel: "Group B", rows: [row(1, { entryId: "e1", teamName: "Alders" }), row(2, { entryId: "e2", teamName: "Birches", tiedUnresolved: true }), row(2, { entryId: "e3", teamName: "Cedars", tiedUnresolved: true }), row(4, { entryId: "e4", teamName: "Dunes" })] }],
      { unresolvedTies: [{ groupLabel: "Group B", fromPosition: 2, entryIds: ["e2", "e3"] }] },
    );

  it("flags the tie and opens a dialog with exactly the level teams", async () => {
    vi.mocked(getStandings).mockResolvedValue(tied());
    open();
    await pickArea();
    expect((await screen.findByTestId("ties-note")).textContent).toBe("Teams are level and nobody has set their order.");
    fireEvent.click(screen.getAllByRole("button", { name: /Set order for/ })[0]);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getAllByRole("listitem").map((li) => li.textContent?.replace(/[↑↓]/g, ""))).toEqual(["2Birches", "3Cedars"]);
    expect(within(dialog).queryByText("Alders")).toBeNull();
  });

  it("moves a team and saves the order in the API's shape (area, group, entry ids), then reloads the table", async () => {
    vi.mocked(getStandings).mockResolvedValue(tied());
    vi.mocked(setStandingsOrder).mockResolvedValue(standings([]));
    open();
    await pickArea();
    fireEvent.click((await screen.findAllByRole("button", { name: /Set order for/ }))[0]);
    const dialog = await screen.findByRole("dialog");
    expect((within(dialog).getByRole("button", { name: "Move Birches up" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole("button", { name: "Move Birches down" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save order" }));
    await waitFor(() => expect(setStandingsOrder).toHaveBeenCalledWith("t1", "s1", { areaId: "a-n", group: "Group B", entryIds: ["e3", "e2"] }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(vi.mocked(getStandings).mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("keeps the dialog open and shows the API's words when the order is refused", async () => {
    vi.mocked(getStandings).mockResolvedValue(tied());
    vi.mocked(setStandingsOrder).mockRejectedValue(new AdminApiError(409, "Those teams are not level, so there is nothing to order."));
    open();
    await pickArea();
    fireEvent.click((await screen.findAllByRole("button", { name: /Set order for/ }))[0]);
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Save order" }));
    expect(await screen.findByText("Those teams are not level, so there is nothing to order.")).not.toBeNull();
    expect(screen.getByRole("dialog")).not.toBeNull();
  });

  it("offers a three-way tie as three teams and a second tie in another group on its own", async () => {
    const two = standings(
      [
        { groupLabel: "Group A", rows: ["e1", "e2", "e3"].map((id, i) => row(1, { entryId: id, teamName: `T${i + 1}`, tiedUnresolved: true })) },
        { groupLabel: "Group B", rows: ["e4", "e5"].map((id, i) => row(1, { entryId: id, teamName: `U${i + 1}`, tiedUnresolved: true })) },
      ],
      { unresolvedTies: [{ groupLabel: "Group A", fromPosition: 1, entryIds: ["e1", "e2", "e3"] }, { groupLabel: "Group B", fromPosition: 1, entryIds: ["e4", "e5"] }] },
    );
    vi.mocked(getStandings).mockResolvedValue(two);
    open();
    await pickArea();
    expect((await screen.findByTestId("ties-note")).textContent).toBe("2 sets of teams are level and nobody has set their order.");
    fireEvent.click(screen.getAllByRole("button", { name: "Set order for U1" })[0]);
    expect(within(await screen.findByRole("dialog")).getAllByRole("listitem")).toHaveLength(2);
  });

  it("the buttons are not drawn for a role that cannot work matches", async () => {
    as("editor");
    vi.mocked(getStandings).mockResolvedValue(tied());
    open();
    await pickArea();
    await screen.findByTestId("ties-note");
    expect(screen.queryByRole("button", { name: /Set order for/ })).toBeNull();
    expect(screen.queryByRole("link", { name: "Progression" })).toBeNull();
  });
});

// TRN-4F3: the empty state, the tie-unresolved state and the columns that give way on a narrower window (frames 21j, 22f, 22p, 22q, 23c).
describe("the empty, tie-unresolved and narrower states", () => {
  it("empty Standings: 'No table yet' and the sentence that says when one appears, and nothing else is drawn as a table", async () => {
    vi.mocked(getStandings).mockResolvedValue(standings([]));
    open();
    await pickArea();
    const empty = await screen.findByTestId("standings-empty");
    expect(within(empty).getByRole("heading", { name: "No table yet" })).not.toBeNull();
    expect(within(empty).getByText("A table appears once fixtures exist for this stage.")).not.toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByTestId("ties-note")).toBeNull();
  });

  it("empty Standings for a league (no area to choose) says the same", async () => {
    vi.mocked(getTournament).mockResolvedValue(running({ stages: [stage({ format: "round_robin", scope: "overall" })] }));
    vi.mocked(getStandings).mockResolvedValue(standings([]));
    open();
    expect(await screen.findByText("No table yet")).not.toBeNull();
  });

  const tied = () =>
    standings(
      [
        { groupLabel: "Group B", rows: [row(1, { entryId: "e1", teamName: "Alders" }), row(2, { entryId: "e2", teamName: "Birches", tiedUnresolved: true }), row(2, { entryId: "e3", teamName: "Cedars", tiedUnresolved: true })] },
        { groupLabel: "Group C", rows: [row(1, { entryId: "e4", teamName: "Dunes" }), row(2, { entryId: "e5", teamName: "Elms" })] },
      ],
      { unresolvedTies: [{ groupLabel: "Group B", fromPosition: 2, entryIds: ["e2", "e3"] }] },
    );

  it("a tied group says how many teams it has and carries the Tie unresolved chip; an untied group does not", async () => {
    vi.mocked(getStandings).mockResolvedValue(tied());
    open();
    await pickArea();
    const groupB = (await screen.findByRole("table", { name: "Group B table" })).closest("section")!;
    expect(within(groupB).getByText("3 teams")).not.toBeNull();
    expect(within(groupB).getByTestId("tie-chip").textContent).toBe("Tie unresolved");
    const groupC = screen.getByRole("table", { name: "Group C table" }).closest("section")!;
    expect(within(groupC).getByText("2 teams")).not.toBeNull();
    expect(within(groupC).queryByTestId("tie-chip")).toBeNull();
  });

  it("level teams share a place marked with =, and the Set order control stays on them for the roles that may use it", async () => {
    vi.mocked(getStandings).mockResolvedValue(tied());
    open();
    await pickArea();
    const rows = within(await screen.findByRole("table", { name: "Group B table" })).getAllByRole("row");
    expect(within(rows[1]).getAllByRole("cell")[0].textContent).toBe("1");
    expect(within(rows[2]).getAllByRole("cell")[0].textContent).toBe("2=");
    expect(within(rows[3]).getAllByRole("cell")[0].textContent).toBe("2=");
    expect(screen.getAllByRole("button", { name: /Set order for/ })).toHaveLength(2);
  });

  it("GF, GA and Form keep a class each, so a narrower window can give them up without the page losing the data", async () => {
    vi.mocked(getStandings).mockResolvedValue(standings(tables(1, 3)));
    open();
    await pickArea();
    const table = await screen.findByRole("table", { name: "Group A table" });
    const head = within(table).getAllByRole("columnheader");
    const byName = (n: string) => head.find((h) => h.textContent === n)!;
    expect(byName("GF").className).toContain("tm-col-gf");
    expect(byName("GA").className).toContain("tm-col-ga");
    expect(byName("Form").className).toContain("tm-col-form");
    for (const n of ["P", "W", "D", "L", "GD", "Pts"]) expect(byName(n).className).not.toMatch(/tm-col-/);
    const cells = within(within(table).getAllByRole("row")[1]).getAllByRole("cell");
    expect(cells.filter((c) => c.className.includes("tm-col-"))).toHaveLength(3);
  });

  it("says which columns show on a wider screen (the narrow note and the tablet note; CSS shows one at a time)", async () => {
    vi.mocked(getStandings).mockResolvedValue(standings(tables(1, 3)));
    open();
    await pickArea();
    await screen.findByRole("table");
    expect(screen.getByText("GF, GA and Form show on a wider screen.")).not.toBeNull();
    expect(screen.getByText("Form shows on a wider screen.")).not.toBeNull();
  });
});
