import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import CompetitionListPage from "./CompetitionListPage";
import { listCompetitions } from "../../api/competitions";
import { AdminApiError } from "../../api/adminClient";
import { useAdminAuth } from "../../auth/AdminAuthContext";
import { competition } from "./testData";

vi.mock("../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../api/competitions", async (original) => ({
  ...(await original<typeof import("../../api/competitions")>()),
  listCompetitions: vi.fn(),
}));

const as = (role: string) =>
  vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const item = (over = {}) => ({ ...competition(), fixtureCount: 0, entryCount: 3, ...over });
const renderPage = () =>
  render(
    <MemoryRouter>
      <CompetitionListPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  as("editor");
  vi.mocked(listCompetitions).mockResolvedValue({ items: [item()], nextCursor: null });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Competitions list", () => {
  it("shows loading, then a row with every column", async () => {
    renderPage();
    expect(screen.getByText("Loading competitions…")).not.toBeNull();
    expect(await screen.findByText("Matchday Predictions")).not.toBeNull();
    for (const heading of ["Name", "Type", "Status", "Opens", "Closes", "Entries"]) {
      expect(screen.getByRole("columnheader", { name: heading })).not.toBeNull();
    }
    const cells = screen.getAllByRole("cell").map((c) => c.textContent);
    expect(cells.slice(0, 6)).toEqual([
      "Matchday Predictions",
      "Prediction",
      "Draft",
      "1 Jun 2027, 09:00",
      "20 Jun 2027, 18:00",
      "3",
    ]);
    expect(screen.getByRole("link", { name: "View Matchday Predictions" }).getAttribute("href")).toBe(
      "/competitions/c1",
    );
  });

  it.each(["editor", "superadmin"])("offers Create competition to %s", async (role) => {
    as(role);
    renderPage();
    expect((await screen.findByRole("link", { name: "Create competition" })).getAttribute("href")).toBe(
      "/competitions/new",
    );
  });

  it("offers no create control to a moderator", async () => {
    as("moderator");
    renderPage();
    await screen.findByText("Matchday Predictions");
    expect(screen.queryByRole("link", { name: "Create competition" })).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("has an empty state, and a different one when filtered", async () => {
    vi.mocked(listCompetitions).mockResolvedValue({ items: [], nextCursor: null });
    renderPage();
    expect(await screen.findByText("No competitions yet")).not.toBeNull();
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "open" } });
    expect(await screen.findByText("No competitions match")).not.toBeNull();
  });

  it("sends the status and type filters", async () => {
    renderPage();
    await screen.findByText("Matchday Predictions");
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "closed" } });
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "commentary" } });
    await waitFor(() =>
      expect(listCompetitions).toHaveBeenLastCalledWith({ status: "closed", type: "commentary", cursor: undefined }),
    );
  });

  it("pages with the API's cursor and appends", async () => {
    vi.mocked(listCompetitions)
      .mockResolvedValueOnce({ items: [item()], nextCursor: "next-1" })
      .mockResolvedValueOnce({ items: [item({ id: "c2", name: "Older one" })], nextCursor: null });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Older one")).not.toBeNull();
    expect(screen.getByText("Matchday Predictions")).not.toBeNull();
    expect(listCompetitions).toHaveBeenLastCalledWith({ status: "", type: "", cursor: "next-1" });
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("shows the API's error and retries", async () => {
    vi.mocked(listCompetitions).mockRejectedValueOnce(new AdminApiError(500, "Server fell over"));
    renderPage();
    expect((await screen.findByRole("alert")).textContent).toContain("Server fell over");
    expect(screen.queryByText("No competitions yet")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Matchday Predictions")).not.toBeNull();
  });
});
