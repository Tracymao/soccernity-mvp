import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import GenerateFixturesPage from "./GenerateFixturesPage";
import { generateAllFixtures, generateFixtures, type GenerateResult } from "../../../api/tournamentMatches";
import { getTournament } from "../../../api/tournaments";
import { AdminApiError } from "../../../api/adminClient";
import { useAdminAuth } from "../../../auth/AdminAuthContext";
import { running, stage } from "./matchTestData";

vi.mock("../../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../../api/tournaments", async (original) => ({ ...(await original<typeof import("../../../api/tournaments")>()), getTournament: vi.fn() }));
vi.mock("../../../api/tournamentMatches", async (original) => ({ ...(await original<typeof import("../../../api/tournamentMatches")>()), generateFixtures: vi.fn(), generateAllFixtures: vi.fn() }));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const open = () =>
  render(
    <MemoryRouter initialEntries={["/tournaments/t1/generate"]}>
      <Routes>
        <Route path="/tournaments/:id/generate" element={<GenerateFixturesPage />} />
      </Routes>
    </MemoryRouter>,
  );

const result = (over: Partial<GenerateResult["summary"]> = {}, matchCount = 3): GenerateResult => ({
  preview: true,
  stageId: "s1",
  areaId: "a-n",
  format: "groups_knockout",
  seed: null,
  replaced: 0,
  summary: { entries: 8, matches: matchCount, rounds: 3, byes: 0, groups: [4, 4], qualifiers: 4, knockoutSize: 4, ...over },
  matches: Array.from({ length: matchCount }, (_, i) => ({
    matchNumber: i + 1, groupLabel: "Group A", round: 1, roundLabel: null, tieNumber: null, leg: null, mustHaveWinner: false,
    home: { entryId: `e${i * 2}`, teamName: `Team ${i * 2 + 1}`, slot: null },
    away: { entryId: `e${i * 2 + 1}`, teamName: `Team ${i * 2 + 2}`, slot: null },
  })) as GenerateResult["matches"],
});

beforeEach(() => {
  as("tournament_coordinator");
  vi.mocked(getTournament).mockResolvedValue(running());
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Generate fixtures", () => {
  it("previews, then saves, and only enables Generate after a preview", async () => {
    vi.mocked(generateFixtures).mockResolvedValue(result());
    open();
    const save = await screen.findByRole("button", { name: "Generate fixtures" });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Area"), { target: { value: "a-n" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect((await screen.findByTestId("generate-summary")).textContent).toBe("8 teams, 3 matches, 3 rounds. Groups of 4, 4. Knockout field of 4 (4 qualify).");
    expect(generateFixtures).toHaveBeenLastCalledWith("t1", "s1", { preview: true, areaId: "a-n" });
    expect((save as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(save);
    await screen.findByTestId("generate-success");
    expect(generateFixtures).toHaveBeenLastCalledWith("t1", "s1", { preview: false, areaId: "a-n" });
  });

  it.each([
    ["3 teams, one table", { entries: 3, matches: 3, rounds: 3, byes: 0, groups: [3], qualifiers: null, knockoutSize: null }, "3 teams, 3 matches, 3 rounds. Groups of 3."],
    ["20 teams in 6 groups", { entries: 20, matches: 36, rounds: 5, byes: 0, groups: [4, 4, 3, 3, 3, 3], qualifiers: 8, knockoutSize: 8 }, "20 teams, 36 matches, 5 rounds. Groups of 4, 4, 3, 3, 3, 3. Knockout field of 8 (8 qualify)."],
    ["a knockout of 5 with byes", { entries: 5, matches: 4, rounds: 3, byes: 3, groups: [], qualifiers: null, knockoutSize: 8 }, "5 teams, 4 matches, 3 rounds, 3 byes. Knockout field of 8."],
    ["a knockout of 13", { entries: 13, matches: 12, rounds: 4, byes: 3, groups: [], qualifiers: null, knockoutSize: 16 }, "13 teams, 12 matches, 4 rounds, 3 byes. Knockout field of 16."],
    ["a knockout of 4", { entries: 4, matches: 3, rounds: 2, byes: 0, groups: [], qualifiers: null, knockoutSize: 4 }, "4 teams, 3 matches, 2 rounds. Knockout field of 4."],
    ["a single bye", { entries: 7, matches: 6, rounds: 3, byes: 1, groups: [], qualifiers: null, knockoutSize: 8 }, "7 teams, 6 matches, 3 rounds, 1 bye. Knockout field of 8."],
  ])("describes %s from the API summary, computing nothing itself", async (_n, summary, text) => {
    vi.mocked(generateFixtures).mockResolvedValue(result(summary, Math.min(summary.matches, 5)));
    open();
    await screen.findByRole("button", { name: "Preview" });
    fireEvent.change(screen.getByLabelText("Area"), { target: { value: "a-n" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect((await screen.findByTestId("generate-summary")).textContent).toBe(text);
  });

  it("with no area chosen draws every area and lists each area's result or its refusal", async () => {
    vi.mocked(generateAllFixtures).mockResolvedValue({
      preview: true, stageId: "s1", matches: 6,
      areas: [
        { ...result(), areaName: "North", ok: true },
        { areaId: "a-s", areaName: "South", ok: false, code: "fixtures_too_few_entries", message: "South has only 1 approved team." },
      ],
    });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Preview" }));
    expect(await screen.findByText("6 matches in all.")).not.toBeNull();
    expect(screen.getByRole("heading", { name: "North" })).not.toBeNull();
    expect(screen.getByText("South has only 1 approved team.")).not.toBeNull();
    expect(generateAllFixtures).toHaveBeenCalledWith("t1", "s1", { preview: true });
  });

  it("sends the seed, and refuses a seed with odd characters before calling the API", async () => {
    vi.mocked(generateFixtures).mockResolvedValue(result());
    open();
    await screen.findByLabelText(/Seed \(optional\)/);
    fireEvent.change(screen.getByLabelText("Area"), { target: { value: "a-n" } });
    fireEvent.change(screen.getByLabelText(/Seed \(optional\)/), { target: { value: "bad/seed!" } });
    expect((screen.getByRole("button", { name: "Preview" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Seed \(optional\)/), { target: { value: "spring 27" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    await waitFor(() => expect(generateFixtures).toHaveBeenCalledWith("t1", "s1", { preview: true, areaId: "a-n", seed: "spring 27" }));
  });

  it("asks before replacing when fixtures exist, and repeats the same request with replace on", async () => {
    vi.mocked(generateFixtures)
      .mockRejectedValueOnce(new AdminApiError(409, "Fixtures already exist.", { code: "fixtures_exist" }))
      .mockResolvedValueOnce({ ...result(), preview: true, replaced: 2 });
    open();
    await screen.findByRole("button", { name: "Preview" });
    fireEvent.change(screen.getByLabelText("Area"), { target: { value: "a-n" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Matches with a result are never replaced/)).not.toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Replace fixtures" }));
    await waitFor(() => expect(generateFixtures).toHaveBeenLastCalledWith("t1", "s1", { preview: true, areaId: "a-n", replace: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("'Keep the existing fixtures' closes the dialog without a second call", async () => {
    vi.mocked(generateFixtures).mockRejectedValue(new AdminApiError(409, "Fixtures already exist.", { code: "fixtures_exist" }));
    open();
    await screen.findByRole("button", { name: "Preview" });
    fireEvent.change(screen.getByLabelText("Area"), { target: { value: "a-n" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Keep the existing fixtures" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(generateFixtures).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["fixtures_replace_blocked", "Results already exist, so the fixtures cannot be replaced", "Results are already in."],
    ["fixtures_too_few_entries", "There are fewer than two teams to draw", "Only 1 team is approved."],
    ["fixtures_qualifiers_too_many", "The stage settings do not work for this many teams", "5 qualifiers is more than a group of 4 holds."],
  ])("shows %s with its title and the API's words", async (code, title, message) => {
    vi.mocked(generateFixtures).mockRejectedValue(new AdminApiError(409, message, { code }));
    open();
    await screen.findByRole("button", { name: "Preview" });
    fireEvent.change(screen.getByLabelText("Area"), { target: { value: "a-n" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    const refused = await screen.findByTestId("generate-refused");
    expect(within(refused).getByText(title)).not.toBeNull();
    expect(within(refused).getByText(message)).not.toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("says a stage must be added first, and hides itself from a moderator", async () => {
    vi.mocked(getTournament).mockResolvedValue(running({ stages: [] }));
    open();
    expect(await screen.findByText("No stages yet")).not.toBeNull();
    cleanup();
    as("moderator");
    vi.mocked(getTournament).mockResolvedValue(running({ stages: [stage()] }));
    open();
    expect(await screen.findByText("Your role cannot generate fixtures.")).not.toBeNull();
  });
});
