import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import TournamentListPage from "./TournamentListPage";
import CreateTournamentPage from "./CreateTournamentPage";
import { createTournament, listTournaments } from "../../api/tournaments";
import { AdminApiError } from "../../api/adminClient";
import { useAdminAuth } from "../../auth/AdminAuthContext";
import { asItem, LARGE, SMALL } from "./testData";

vi.mock("../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../api/tournaments", async (original) => ({
  ...(await original<typeof import("../../api/tournaments")>()),
  listTournaments: vi.fn(),
  createTournament: vi.fn(),
}));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/tournaments" element={<TournamentListPage />} />
        <Route path="/tournaments/new" element={<CreateTournamentPage />} />
        <Route path="/tournaments/:id" element={<div>DETAIL PAGE</div>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  as("editor");
  vi.mocked(listTournaments).mockResolvedValue({ items: [asItem(SMALL), asItem(LARGE)], nextCursor: null });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Tournaments list", () => {
  it("shows a row per tournament with every column, whatever the area label", async () => {
    at("/tournaments");
    expect(screen.getByText("Loading tournaments…")).not.toBeNull();
    expect(await screen.findByText("Riverside Community Cup")).not.toBeNull();
    const cells = screen.getAllByRole("cell").map((c) => c.textContent);
    expect(cells.slice(0, 8)).toEqual([
      "Riverside Community Cup",
      "United Kingdom",
      "Riverside State",
      "Open",
      "14 March 2999",
      "3",
      "12",
      "View ›",
    ]);
    expect(cells.slice(8, 15)).toEqual(["Highland Grassroots Cup", "Kenya", "Highland Province", "Draft", "Not set", "20", "12"]);
    expect(screen.getByRole("link", { name: "View Highland Grassroots Cup" }).getAttribute("href")).toBe("/tournaments/t2");
  });

  it.each(["editor", "superadmin"])("offers Create tournament to %s", async (role) => {
    as(role);
    at("/tournaments");
    expect((await screen.findByRole("link", { name: "Create tournament" })).getAttribute("href")).toBe("/tournaments/new");
  });

  it("offers a moderator no create control", async () => {
    as("moderator");
    at("/tournaments");
    await screen.findByText("Riverside Community Cup");
    expect(screen.queryByRole("link", { name: "Create tournament" })).toBeNull();
  });

  it("has an empty state, and a different one when filtered", async () => {
    vi.mocked(listTournaments).mockResolvedValue({ items: [], nextCursor: null });
    at("/tournaments");
    expect(await screen.findByText("No tournaments yet")).not.toBeNull();
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "finished" } });
    expect(await screen.findByText("No tournaments match")).not.toBeNull();
    expect(listTournaments).toHaveBeenLastCalledWith({ status: "finished", cursor: undefined });
  });

  it("pages with the API's cursor and appends", async () => {
    vi.mocked(listTournaments)
      .mockResolvedValueOnce({ items: [asItem(SMALL)], nextCursor: "next-1" })
      .mockResolvedValueOnce({ items: [asItem(LARGE)], nextCursor: null });
    at("/tournaments");
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Highland Grassroots Cup")).not.toBeNull();
    expect(screen.getByText("Riverside Community Cup")).not.toBeNull();
    expect(listTournaments).toHaveBeenLastCalledWith({ status: "", cursor: "next-1" });
  });

  it("shows the API's error and retries", async () => {
    vi.mocked(listTournaments).mockRejectedValueOnce(new AdminApiError(500, "Server fell over"));
    at("/tournaments");
    expect((await screen.findByRole("alert")).textContent).toContain("Server fell over");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Riverside Community Cup")).not.toBeNull();
  });
});

const fillBasics = () => {
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Highland Grassroots Cup" } });
  fireEvent.change(screen.getByLabelText("Country"), { target: { value: "KE" } });
  fireEvent.change(screen.getByLabelText(/^Region name/), { target: { value: "Highland Province" } });
  fireEvent.change(screen.getByLabelText("Time zone"), { target: { value: "Africa/Nairobi" } });
};

describe("Create tournament", () => {
  it("is not drawn for a moderator", () => {
    as("moderator");
    at("/tournaments/new");
    expect(screen.getByText("You can’t create tournaments")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Create tournament" })).toBeNull();
  });

  it("starts empty with the suggested age, no forced areas or stages, and no Plural field", () => {
    at("/tournaments/new");
    expect((screen.getByLabelText(/^Maximum player age/) as HTMLInputElement).value).toBe("17");
    expect(screen.getByText("None yet. Add one, or paste many.")).not.toBeNull();
    expect(screen.getByText("No stages yet. Add one, or use the suggested stages.")).not.toBeNull();
    expect(screen.queryByLabelText("Plural")).toBeNull();
  });

  it("marks the empty required fields and sends nothing", async () => {
    at("/tournaments/new");
    fireEvent.click(screen.getByRole("button", { name: "Create tournament" }));
    expect(await screen.findByText("Enter a name for the tournament.")).not.toBeNull();
    expect(screen.getByText("Enter a country.")).not.toBeNull();
    expect(screen.getByText("Enter a region name.")).not.toBeNull();
    expect(screen.getByText("Choose a time zone.")).not.toBeNull();
    expect(createTournament).not.toHaveBeenCalled();
  });

  it("creates a small tournament with 3 areas and a stage, then opens its detail page", async () => {
    vi.mocked(createTournament).mockResolvedValue({ ...SMALL, id: "t9" });
    at("/tournaments/new");
    fillBasics();
    for (const name of ["North", "Central", "South"]) {
      fireEvent.click(screen.getByRole("button", { name: "Add area" }));
      const boxes = screen.getAllByLabelText(/^Name of area \d/);
      fireEvent.change(boxes[boxes.length - 1], { target: { value: name } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Add stage" }));
    fireEvent.change(screen.getByLabelText("Name of stage 1"), { target: { value: "Area knockout" } });
    fireEvent.click(screen.getByRole("button", { name: "Create tournament" }));
    expect(await screen.findByText("DETAIL PAGE")).not.toBeNull();
    expect(createTournament).toHaveBeenCalledWith({
      name: "Highland Grassroots Cup",
      country: "KE",
      regionName: "Highland Province",
      timezone: "Africa/Nairobi",
      areaLabel: "Area",
      maxAgeYears: 17,
      areas: ["North", "Central", "South"],
      stages: [{ name: "Area knockout", scope: "per_area", format: "knockout" }],
    });
  });

  it("pastes 20 names under the admin's own word, offers the suggested stages, and sends them in order", async () => {
    vi.mocked(createTournament).mockResolvedValue({ ...LARGE, id: "t9" });
    at("/tournaments/new");
    fillBasics();
    fireEvent.change(screen.getByLabelText(/^Word for one area/), { target: { value: "County" } });
    expect(screen.getByRole("button", { name: "Add county" })).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Paste many" }));
    const dialog = screen.getByRole("dialog", { name: "Paste county names" });
    const names = Array.from({ length: 20 }, (_, i) => `County ${i + 1}`);
    fireEvent.change(within(dialog).getByLabelText("Names"), { target: { value: `${names.join("\n")}\n\ncounty 1` } });
    expect(within(dialog).getByText(/20 names found/)).not.toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Add 20 names" }));
    expect(screen.getAllByLabelText(/^Name of county \d/)).toHaveLength(20);
    expect(screen.getByText("20 added")).not.toBeNull();

    expect(screen.getByText(/A knockout in each county/)).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Use suggested stages" }));
    expect((screen.getByLabelText("Name of stage 1") as HTMLInputElement).value).toBe("County knockout");
    expect((screen.getByLabelText("Name of stage 2") as HTMLInputElement).value).toBe("Final stage");
    expect(screen.getAllByRole("button", { name: "Per county" })[0].getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Create tournament" }));
    await waitFor(() => expect(createTournament).toHaveBeenCalled());
    const body = vi.mocked(createTournament).mock.calls[0][0];
    expect(body.areaLabel).toBe("County");
    expect(body.areas).toEqual(names);
    expect(body.stages?.map((s) => [s.name, s.scope, s.format])).toEqual([
      ["County knockout", "per_area", "knockout"],
      ["Final stage", "overall", "groups_knockout"],
    ]);
  });

  it("reorders and removes areas with the buttons", () => {
    at("/tournaments/new");
    for (const name of ["A", "B", "C"]) {
      fireEvent.click(screen.getByRole("button", { name: "Add area" }));
      const boxes = screen.getAllByLabelText(/^Name of area \d/);
      fireEvent.change(boxes[boxes.length - 1], { target: { value: name } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Move C up" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove A" }));
    expect(screen.getAllByLabelText(/^Name of area \d/).map((b) => (b as HTMLInputElement).value)).toEqual(["C", "B"]);
    expect((screen.getByRole("button", { name: "Move C up" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("flags a repeated area name next to the second one", async () => {
    at("/tournaments/new");
    for (const name of ["Central", "Central"]) {
      fireEvent.click(screen.getByRole("button", { name: "Add area" }));
      const boxes = screen.getAllByLabelText(/^Name of area \d/);
      fireEvent.change(boxes[boxes.length - 1], { target: { value: name } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Create tournament" }));
    expect(await screen.findByText("“Central” is listed twice. Rename one.")).not.toBeNull();
  });

  it("shows the API's refusal as it comes and keeps the form", async () => {
    vi.mocked(createTournament).mockRejectedValue(new AdminApiError(400, "The start date must be in the future"));
    at("/tournaments/new");
    fillBasics();
    fireEvent.click(screen.getByRole("button", { name: "Create tournament" }));
    expect((await screen.findAllByRole("alert"))[0].textContent).toContain("The start date must be in the future");
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Highland Grassroots Cup");
  });

  it("puts a start date that is not ahead next to the date field and moves focus there (TRN-4J2)", async () => {
    at("/tournaments/new");
    fillBasics();
    const date = screen.getByLabelText(/Start date/) as HTMLInputElement;
    fireEvent.change(date, { target: { value: "2020-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Create tournament" }));
    const message = await screen.findByText(/The start date must be in the future/);
    expect(message.closest("label")?.contains(date)).toBe(true);
    expect(document.activeElement).toBe(date);
    expect(date.getAttribute("aria-invalid")).toBe("true");
    expect(createTournament).not.toHaveBeenCalled();
  });

  it("puts the API's start-date refusal by the date field too, and moves focus there (TRN-4J2)", async () => {
    vi.mocked(createTournament).mockRejectedValue(new AdminApiError(400, "The start date must be in the future"));
    at("/tournaments/new");
    fillBasics();
    const date = screen.getByLabelText(/Start date/) as HTMLInputElement;
    fireEvent.click(screen.getByRole("button", { name: "Create tournament" }));
    const message = await screen.findByText(/The start date must be in the future/);
    expect(message.closest("label")?.contains(date)).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(date));
  });
});
