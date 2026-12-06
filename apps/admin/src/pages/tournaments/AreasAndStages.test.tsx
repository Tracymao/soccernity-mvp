// The Areas and Stages panels on the Tournament detail page (TRN-2D3). The API module is mocked; the specs run on a
// 3-area "Area" tournament and a 20-area "County" one, so nothing passes by relying on one place, count or label.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import TournamentDetailPage from "./TournamentDetailPage";
import {
  addAreas,
  addStage,
  deleteArea,
  deleteStage,
  getTournament,
  updateArea,
  updateStage,
  MAX_AREAS,
  MAX_STAGES,
  type TournamentDetail,
  type TournamentStatus,
} from "../../api/tournaments";
import { AdminApiError } from "../../api/adminClient";
import { useAdminAuth } from "../../auth/AdminAuthContext";
import { LARGE, SMALL } from "./testData";

vi.mock("../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../api/tournaments", async (original) => ({
  ...(await original<typeof import("../../api/tournaments")>()),
  getTournament: vi.fn(),
  addAreas: vi.fn(),
  updateArea: vi.fn(),
  deleteArea: vi.fn(),
  addStage: vi.fn(),
  updateStage: vi.fn(),
  deleteStage: vi.fn(),
}));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const show = (t: TournamentDetail) => vi.mocked(getTournament).mockResolvedValue(t);
const open = (path = "/tournaments/t1") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/tournaments/:id" element={<TournamentDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
const withStatus = (t: TournamentDetail, status: TournamentStatus): TournamentDetail => ({ ...t, status });
const manyAreas = (count: number): TournamentDetail => ({
  ...SMALL,
  areas: Array.from({ length: count }, (_, i) => ({
    id: `m-${i}`,
    name: `Place ${i + 1}`,
    position: i,
    entryCounts: { submitted: 0, approved: 0, rejected: 0, withdrawn: 0 },
  })),
});

beforeEach(() => {
  as("editor");
  show(withStatus(SMALL, "draft"));
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const AREA_CONTROLS = [/^Move .* (up|down)$/, /^Rename /, /^Delete /];

describe("Areas panel: which controls show", () => {
  it.each(["draft", "open"] as const)("shows every area control while the tournament is %s", async (status) => {
    show(withStatus(SMALL, status));
    open();
    await screen.findByText("Teams by area");
    expect(screen.getAllByRole("button", { name: /^Rename / })).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: /^Delete (North|Central|South)$/ })).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Add area" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Paste many" })).not.toBeNull();
    expect(screen.getByText("3 of 200 added")).not.toBeNull();
  });

  it.each(["running", "finished", "cancelled"] as const)("shows the table and one line, and no control, when %s", async (status) => {
    show(withStatus(SMALL, status));
    open();
    await screen.findByText("Teams by area");
    expect(screen.getByText(`This tournament is ${status}, so nothing here can be changed.`)).not.toBeNull();
    for (const name of [...AREA_CONTROLS, "Add area", "Paste many"]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    expect(screen.getAllByRole("link", { name: /^View entries for/ })).toHaveLength(3);
  });

  it("shows a moderator the lists and no control at all, in any status", async () => {
    as("moderator");
    for (const status of ["draft", "open", "running"] as const) {
      show(withStatus(SMALL, status));
      open();
      await screen.findByText("Teams by area");
      expect(screen.getAllByRole("link", { name: /^View entries for/ })).toHaveLength(3);
      expect(screen.getByText("Area knockout")).not.toBeNull();
      for (const name of [...AREA_CONTROLS, /^Name of /, "Add area", "Paste many", "Add stage", "Save changes"]) {
        expect(screen.queryByRole("button", { name })).toBeNull();
      }
      expect(screen.queryByLabelText(/^Name of stage/)).toBeNull();
      expect(screen.queryByText("Stages can only be changed while the tournament is a draft.")).toBeNull();
      cleanup();
    }
  });

  it("uses the tournament's own word on a 20-area sample", async () => {
    show(LARGE);
    open("/tournaments/t2");
    await screen.findByText("Teams by county");
    expect(screen.getAllByRole("button", { name: /^Rename County/ })).toHaveLength(20);
    expect(screen.getByRole("button", { name: "Add county" })).not.toBeNull();
    expect(screen.getByPlaceholderText("County name")).not.toBeNull();
    expect(screen.getByText("20 of 200 added")).not.toBeNull();
  });

  it("disables the first up and the last down arrow", async () => {
    open();
    await screen.findByText("Teams by area");
    expect((screen.getByRole("button", { name: "Move North up" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Move North down" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Move South down" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("Areas panel: changes", () => {
  it("adds one area and shows what the API returned", async () => {
    const next = { ...SMALL, status: "draft" as const, areas: [...SMALL.areas, { id: "a-w", name: "West", position: 3, entryCounts: SMALL.entryCounts }] };
    vi.mocked(addAreas).mockResolvedValue(next);
    open();
    const input = await screen.findByPlaceholderText("Area name");
    const add = screen.getByRole("button", { name: "Add area" }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    fireEvent.change(input, { target: { value: "  West  " } });
    fireEvent.click(add);
    expect(await screen.findByRole("link", { name: "View entries for West" })).not.toBeNull();
    expect(addAreas).toHaveBeenCalledWith("t1", ["West"]);
    expect(screen.getByText("4 of 200 added")).not.toBeNull();
    expect((input as HTMLInputElement).value).toBe("");
  });

  it("shows the API's duplicate refusal as it comes and keeps the typed name", async () => {
    vi.mocked(addAreas).mockRejectedValue(new AdminApiError(409, "There is already an area called “North”"));
    open();
    const input = await screen.findByPlaceholderText("Area name");
    fireEvent.change(input, { target: { value: "north" } });
    fireEvent.click(screen.getByRole("button", { name: "Add area" }));
    expect((await screen.findByRole("alert")).textContent).toBe("There is already an area called “North”");
    expect((input as HTMLInputElement).value).toBe("north");
  });

  it("renames inline, with the API's refusal under the row for a duplicate", async () => {
    vi.mocked(updateArea).mockRejectedValueOnce(new AdminApiError(409, "There is already an area called “Central”"));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Rename North" }));
    const field = screen.getByLabelText("New name for North");
    fireEvent.change(field, { target: { value: "Central" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe("There is already an area called “Central”");
    // Still renaming, so the admin can fix it.
    expect(screen.getByLabelText("New name for North")).not.toBeNull();
    const renamed = { ...SMALL, status: "draft" as const, areas: SMALL.areas.map((a) => (a.id === "a-n" ? { ...a, name: "Northern" } : a)) };
    vi.mocked(updateArea).mockResolvedValueOnce(renamed);
    fireEvent.change(screen.getByLabelText("New name for North"), { target: { value: " Northern " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("link", { name: "View entries for Northern" })).not.toBeNull();
    expect(updateArea).toHaveBeenLastCalledWith("t1", "a-n", { name: "Northern" });
    expect(screen.queryByLabelText(/^New name for/)).toBeNull();
  });

  it("cancels a rename without a call", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Rename North" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText(/^New name for/)).toBeNull();
    expect(updateArea).not.toHaveBeenCalled();
  });

  it("moves an area by one place", async () => {
    const reordered = { ...SMALL, status: "draft" as const, areas: [SMALL.areas[1], SMALL.areas[0], SMALL.areas[2]] };
    vi.mocked(updateArea).mockResolvedValue(reordered);
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Move North down" }));
    await waitFor(() => expect(updateArea).toHaveBeenCalledWith("t1", "a-n", { position: 1 }));
    await waitFor(() =>
      expect(screen.getAllByRole("link", { name: /^View entries for/ }).map((a) => a.getAttribute("aria-label"))).toEqual([
        "View entries for Central",
        "View entries for North",
        "View entries for South",
      ]),
    );
  });

  it("deletes an area, and shows the API's refusal when it has entries", async () => {
    vi.mocked(deleteArea).mockRejectedValueOnce(new AdminApiError(409, "This area has entries, so it can’t be deleted"));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Delete Central" }));
    expect((await screen.findByRole("alert")).textContent).toBe("This area has entries, so it can’t be deleted");
    expect(screen.getByRole("link", { name: "View entries for Central" })).not.toBeNull();
    vi.mocked(deleteArea).mockResolvedValueOnce({ ...SMALL, status: "draft", areas: [SMALL.areas[0], SMALL.areas[1]] });
    fireEvent.click(screen.getByRole("button", { name: "Delete South" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "View entries for South" })).toBeNull());
    expect(deleteArea).toHaveBeenLastCalledWith("t1", "a-s");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the API's lock refusal if the status moved under the page", async () => {
    vi.mocked(deleteArea).mockRejectedValue(new AdminApiError(409, "Areas can only be deleted while the tournament is a draft or open"));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Delete North" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Areas can only be deleted while the tournament is a draft or open");
  });
});

describe("Areas panel: the limit and paste many", () => {
  it("stops adding at the API's limit and says why", async () => {
    show(manyAreas(MAX_AREAS));
    open();
    await screen.findByText(`${MAX_AREAS} of ${MAX_AREAS} added`);
    expect((screen.getByRole("button", { name: "Add area" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Paste many" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(`A tournament can have at most ${MAX_AREAS} areas.`)).not.toBeNull();
    expect(screen.getAllByRole("button", { name: /^Rename Place/ })).toHaveLength(MAX_AREAS);
  });

  it("pastes many: skips blanks and repeats, then adds in the order pasted", async () => {
    const next = { ...SMALL, status: "draft" as const, areas: [...SMALL.areas, { id: "x1", name: "West", position: 3, entryCounts: SMALL.entryCounts }, { id: "x2", name: "East", position: 4, entryCounts: SMALL.entryCounts }] };
    vi.mocked(addAreas).mockResolvedValue(next);
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Paste many" }));
    const dialog = screen.getByRole("dialog", { name: "Paste area names" });
    fireEvent.change(within(dialog).getByLabelText("Names"), { target: { value: "West\n\nnorth\nEast\nWest\n" } });
    expect(within(dialog).getByText(/2 names found\./)).not.toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Add 2 names" }));
    await waitFor(() => expect(addAreas).toHaveBeenCalledWith("t1", ["West", "East"]));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("link", { name: "View entries for East" })).not.toBeNull();
  });

  it("shows the API's refusal inside the dialog when the paste goes over the limit, and keeps it open", async () => {
    show(manyAreas(MAX_AREAS - 5));
    vi.mocked(addAreas).mockRejectedValue(new AdminApiError(400, `A tournament can have at most ${MAX_AREAS} areas`));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Paste many" }));
    const dialog = screen.getByRole("dialog");
    const names = Array.from({ length: 12 }, (_, i) => `New ${i + 1}`).join("\n");
    fireEvent.change(within(dialog).getByLabelText("Names"), { target: { value: names } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add 12 names" }));
    expect((await within(dialog).findByRole("alert")).textContent).toBe(`A tournament can have at most ${MAX_AREAS} areas`);
    expect(screen.getByRole("dialog")).not.toBeNull();
  });
});

describe("Stages panel", () => {
  it("shows editable cards while the tournament is a draft, with the counter", async () => {
    show(LARGE);
    open("/tournaments/t2");
    await screen.findByText("Teams by county");
    expect(screen.getByLabelText("Name of stage 1")).toHaveProperty("value", "County knockout");
    expect(screen.getByLabelText("Name of stage 2")).toHaveProperty("value", "Final stage");
    expect(screen.getByText("2 of 20 added")).not.toBeNull();
    expect(screen.getByText("The order here is the order the stages are played in. Stages can be changed while the tournament is a draft.")).not.toBeNull();
    // Nothing to save until something changes.
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
  });

  it.each(["open", "running", "finished", "cancelled"] as const)("is a read-only list with one line when %s", async (status) => {
    show(withStatus(SMALL, status));
    open();
    await screen.findByText("Area knockout");
    expect(screen.getByText("Stages can only be changed while the tournament is a draft.")).not.toBeNull();
    expect(screen.getByText("Per area · Knockout")).not.toBeNull();
    expect(screen.queryByLabelText("Name of stage 1")).toBeNull();
    expect(screen.queryByRole("button", { name: "Add stage" })).toBeNull();
  });

  it("saves one card on its own, sending only what changed", async () => {
    vi.mocked(updateStage).mockResolvedValue({
      ...SMALL,
      status: "draft",
      stages: [{ ...SMALL.stages[0], scope: "overall", name: "Area knockout" }],
    });
    open();
    await screen.findByLabelText("Name of stage 1");
    fireEvent.click(screen.getByRole("button", { name: "Overall" }));
    expect(screen.getByText("Unsaved changes")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(updateStage).toHaveBeenCalledWith("t1", "s1", { scope: "overall" }));
    await waitFor(() => expect(screen.queryByText("Unsaved changes")).toBeNull());
  });

  it("cancels an edit and goes back to what is stored", async () => {
    open();
    const name = await screen.findByLabelText("Name of stage 1");
    fireEvent.change(name, { target: { value: "Something else" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText("Name of stage 1")).toHaveProperty("value", "Area knockout");
    expect(updateStage).not.toHaveBeenCalled();
  });

  it("asks for a name before calling the API", async () => {
    open();
    fireEvent.change(await screen.findByLabelText("Name of stage 1"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Give this stage a name.");
    expect(updateStage).not.toHaveBeenCalled();
  });

  it("adds a stage as a card that is stored only when saved, and can be dropped", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Add stage" }));
    expect((screen.getByRole("button", { name: "Add stage" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Name of stage 2")).toBeNull();
    expect(addStage).not.toHaveBeenCalled();

    vi.mocked(addStage).mockResolvedValue({
      ...SMALL,
      status: "draft",
      stages: [...SMALL.stages, { id: "s2", name: "Final", scope: "overall", format: "groups_knockout", status: "pending", position: 1 }],
    });
    fireEvent.click(screen.getByRole("button", { name: "Add stage" }));
    fireEvent.change(screen.getByLabelText("Name of stage 2"), { target: { value: " Final " } });
    fireEvent.click(within(screen.getByRole("group", { name: "Scope of stage 2" })).getByRole("button", { name: "Overall" }));
    fireEvent.change(screen.getByLabelText("Format of stage 2"), { target: { value: "groups_knockout" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(addStage).toHaveBeenCalledWith("t1", { name: "Final", scope: "overall", format: "groups_knockout" }));
    await waitFor(() => expect(screen.getByText("2 of 20 added")).not.toBeNull());
  });

  it("moves and deletes a stage at once, and shows the API's refusal as it comes", async () => {
    show(LARGE);
    vi.mocked(updateStage).mockRejectedValueOnce(new AdminApiError(409, "Stages can only be changed while the tournament is a draft"));
    open("/tournaments/t2");
    fireEvent.click(await screen.findByRole("button", { name: "Move County knockout down" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Stages can only be changed while the tournament is a draft");
    expect(updateStage).toHaveBeenCalledWith("t2", "s1", { position: 1 });

    vi.mocked(deleteStage).mockResolvedValueOnce({ ...LARGE, stages: [LARGE.stages[1]] });
    fireEvent.click(screen.getByRole("button", { name: "Delete County knockout" }));
    await waitFor(() => expect(screen.queryByLabelText("Name of stage 2")).toBeNull());
    expect(deleteStage).toHaveBeenCalledWith("t2", "s1");
  });

  it("stops adding at the API's limit", async () => {
    show({
      ...SMALL,
      status: "draft",
      stages: Array.from({ length: MAX_STAGES }, (_, i) => ({
        id: `st-${i}`,
        name: `Stage ${i + 1}`,
        scope: "overall" as const,
        format: "knockout" as const,
        status: "pending" as const,
        position: i,
      })),
    });
    open();
    await screen.findByText(`${MAX_STAGES} of ${MAX_STAGES} added`);
    expect((screen.getByRole("button", { name: "Add stage" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(`A tournament can have at most ${MAX_STAGES} stages.`)).not.toBeNull();
  });
});
