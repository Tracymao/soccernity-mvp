import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import CompetitionManagePage from "./CompetitionManagePage";
import * as api from "../../api/competitions";
import { AdminApiError } from "../../api/adminClient";
import { useAdminAuth } from "../../auth/AdminAuthContext";
import { competition, FIXTURE } from "./testData";

vi.mock("../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../api/competitions", async (original) => ({
  ...(await original<typeof import("../../api/competitions")>()),
  getCompetition: vi.fn(),
  updateCompetition: vi.fn(),
  attachFixtures: vi.fn(),
  detachFixture: vi.fn(),
  transitionCompetition: vi.fn(),
  listSportsLeagues: vi.fn(),
  listSportsFixtures: vi.fn(),
  getCompetitionResults: vi.fn(),
}));

const as = (role: string) =>
  vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/competitions/c1"]}>
      <Routes>
        <Route path="/competitions/:id" element={<CompetitionManagePage />} />
      </Routes>
    </MemoryRouter>,
  );

async function open(over: Parameters<typeof competition>[0] = {}) {
  vi.mocked(api.getCompetition).mockResolvedValue(competition(over));
  renderPage();
  await screen.findByRole("region", { name: "Summary" });
}

const button = (name: string) => screen.queryByRole("button", { name });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const field = (label: string) => screen.getByLabelText(new RegExp(`^${label}`)) as HTMLInputElement;
const fill = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const inDialog = () => within(screen.getByRole("dialog"));
const form = (name: string) => screen.queryByRole("form", { name });

const voted = {
  type: "commentary" as const,
  mechanism: "community_vote" as const,
  votingClosesAt: "2027-06-23T17:00:00.000Z",
};

const match = (id: string, home: string, away: string) => ({
  id,
  competition: "Premier League",
  league: { id: "39", name: "Premier League" },
  kickoffTime: "2027-06-06T14:00:00.000Z",
  status: "scheduled",
  homeTeam: { name: home },
  awayTeam: { name: away },
});

beforeEach(() => {
  as("editor");
  vi.mocked(api.getCompetitionResults).mockResolvedValue({
    competitionId: "c1",
    status: "scored",
    mechanism: "accuracy",
    metric: "accuracy",
    items: [],
    nextCursor: null,
  });
  vi.mocked(api.listSportsLeagues).mockResolvedValue({
    items: [{ id: "39", name: "Premier League", country: "England" }],
  });
  vi.mocked(api.listSportsFixtures).mockResolvedValue({
    items: [match("m2", "Leeds", "Everton"), match("m3", "Fulham", "Brentford")],
    nextCursor: null,
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("controls by status", () => {
  it("Draft: edit form, fixture search, Open and Cancel; no Close, no extend", async () => {
    await open({ fixtures: [FIXTURE] });
    expect(form("Edit draft")).not.toBeNull();
    expect(button("Open competition")).not.toBeNull();
    expect(button("Cancel competition")).not.toBeNull();
    expect(button("Close entries")).toBeNull();
    expect(button("Remove Arsenal v Chelsea")).not.toBeNull();
    expect(button("Find matches")).not.toBeNull();
    expect(form("Extend dates")).toBeNull();
  });

  it("Open: extend dates, Close and Cancel; everything else read-only", async () => {
    await open({ ...voted, status: "open" });
    expect(form("Edit draft")).toBeNull();
    const extend = within(screen.getByRole("form", { name: "Extend dates" }));
    expect(extend.getByLabelText(/^Closes/)).not.toBeNull();
    expect(extend.getByLabelText(/^Voting closes/)).not.toBeNull();
    expect(button("Close entries")).not.toBeNull();
    expect(button("Cancel competition")).not.toBeNull();
    expect(button("Open competition")).toBeNull();
    expect(screen.queryByLabelText(/^Competition name/)).toBeNull();
  });

  it("Open prediction: fixtures are shown with kickoff times but cannot be changed", async () => {
    await open({ status: "open", fixtures: [FIXTURE] });
    expect(screen.getByText("Arsenal v Chelsea")).not.toBeNull();
    expect(screen.getByText("5 Jun 2027, 15:00")).not.toBeNull();
    expect(button("Remove Arsenal v Chelsea")).toBeNull();
    expect(button("Find matches")).toBeNull();
    expect(screen.queryByLabelText(/^Voting closes/)).toBeNull();
  });

  it("Closed: only voting can be extended while it runs, plus Cancel", async () => {
    await open({ ...voted, status: "closed" });
    const extend = within(screen.getByRole("form", { name: "Extend dates" }));
    expect(extend.queryByLabelText(/^Closes/)).toBeNull();
    expect(extend.getByLabelText(/^Voting closes/)).not.toBeNull();
    expect(button("Cancel competition")).not.toBeNull();
    expect(button("Close entries")).toBeNull();
  });

  it("Closed with voting over: no extend", async () => {
    await open({
      ...voted,
      status: "closed",
      closesAt: "2020-01-01T00:00:00Z",
      votingClosesAt: "2020-01-04T00:00:00Z",
    });
    expect(form("Extend dates")).toBeNull();
    expect(button("Cancel competition")).not.toBeNull();
  });

  it.each(["published", "cancelled"] as const)("%s: read-only", async (status) => {
    await open({ status, fixtures: [FIXTURE] });
    expect(screen.queryByRole("button")).toBeNull();
    expect(form("Edit draft")).toBeNull();
    expect(form("Extend dates")).toBeNull();
  });

  it.each(["draft", "open", "closed"] as const)("moderator sees a %s competition with no write control", async (status) => {
    as("moderator");
    await open({ status, fixtures: [FIXTURE], entryCount: 4 });
    expect(screen.getByText("Entries: 4")).not.toBeNull();
    expect(screen.getByText("Predict every score.")).not.toBeNull();
    expect(screen.getByText("Arsenal v Chelsea")).not.toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(form("Edit draft")).toBeNull();
    expect(form("Extend dates")).toBeNull();
    // The only input left is the header's search.
    expect(screen.getAllByRole("textbox").map((t) => t.getAttribute("aria-label"))).toEqual(["Search Soccernity"]);
    expect(api.listSportsLeagues).not.toHaveBeenCalled();
  });
});

describe("draft writes", () => {
  it("saves only the changed fields, and Open waits for the save", async () => {
    vi.mocked(api.updateCompetition).mockResolvedValue(competition({ name: "Renamed" }));
    await open();
    expect(button("Save changes")).toHaveProperty("disabled", true);
    fill("Competition name", "Renamed");
    expect(button("Open competition")).toHaveProperty("disabled", true);
    press("Save changes");
    expect(await screen.findByText("Saved.")).not.toBeNull();
    expect(api.updateCompetition).toHaveBeenCalledWith("c1", { name: "Renamed" });
    expect(button("Open competition")).toHaveProperty("disabled", false);
  });

  it("finds matches by date and league, filters by team and attaches by public id", async () => {
    vi.mocked(api.attachFixtures).mockResolvedValue(competition({ fixtures: [FIXTURE] }));
    await open();
    await screen.findByRole("option", { name: "Premier League (England)" });
    fill("Match date", "2027-06-06");
    fill("League", "39");
    press("Find matches");
    expect(await screen.findByText("Leeds v Everton")).not.toBeNull();
    expect(api.listSportsFixtures).toHaveBeenCalledWith({ date: "2027-06-06", league: "39", cursor: undefined });
    fill("Team", "lee");
    expect(screen.queryByText("Fulham v Brentford")).toBeNull();
    press("Attach Leeds v Everton");
    expect(await screen.findByText("Arsenal v Chelsea")).not.toBeNull();
    expect(api.attachFixtures).toHaveBeenCalledWith("c1", ["m2"]);
  });

  it("detaches a fixture", async () => {
    vi.mocked(api.detachFixture).mockResolvedValue(competition());
    await open({ fixtures: [FIXTURE] });
    press("Remove Arsenal v Chelsea");
    expect(await screen.findByText(/No fixtures attached/)).not.toBeNull();
    expect(api.detachFixture).toHaveBeenCalledWith("c1", "m1");
  });

  it("shows the API's message when a fixture is refused", async () => {
    vi.mocked(api.attachFixtures).mockRejectedValue(
      new AdminApiError(400, "Every match must kick off after the competition opens"),
    );
    await open();
    press("Find matches");
    await screen.findByText("Leeds v Everton");
    press("Attach Leeds v Everton");
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Every match must kick off after the competition opens",
    );
  });
});

describe("transitions", () => {
  it.each([
    ["Open competition", "open", "draft", "Open this competition?"],
    ["Close entries", "close", "open", "Close entries?"],
    ["Cancel competition", "cancel", "open", "Cancel this competition?"],
  ] as const)("%s asks first, then calls %s", async (control, action, status, title) => {
    vi.mocked(api.transitionCompetition).mockResolvedValue(competition({ status: "cancelled" }));
    await open({ status });
    press(control);
    expect(inDialog().getByRole("heading", { name: title })).not.toBeNull();
    fireEvent.click(inDialog().getByRole("button", { name: "Go back" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.transitionCompetition).not.toHaveBeenCalled();

    press(control);
    fireEvent.click(inDialog().getByRole("button", { name: control }));
    await waitFor(() => expect(api.transitionCompetition).toHaveBeenCalledWith("c1", action));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("shows the API's message when Open is refused", async () => {
    vi.mocked(api.transitionCompetition).mockRejectedValue(
      new AdminApiError(409, "A prediction competition needs 1 to 10 fixtures to open"),
    );
    await open();
    press("Open competition");
    fireEvent.click(inDialog().getByRole("button", { name: "Open competition" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "A prediction competition needs 1 to 10 fixtures to open",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(form("Edit draft")).not.toBeNull();
  });
});

describe("extending dates", () => {
  it("sends only a later closing date, with its offset", async () => {
    vi.mocked(api.updateCompetition).mockResolvedValue(
      competition({ status: "open", closesAt: "2027-06-25T17:00:00.000Z" }),
    );
    await open({ status: "open" });
    expect(button("Save new dates")).toHaveProperty("disabled", true);
    fill("Closes", "2027-06-10T18:00");
    expect(screen.getByText(/can only move later, to a time in the future/)).not.toBeNull();
    expect(button("Save new dates")).toHaveProperty("disabled", true);
    fill("Closes", "2027-06-25T18:00");
    press("Save new dates");
    expect(await screen.findByText("New dates saved.")).not.toBeNull();
    expect(api.updateCompetition).toHaveBeenCalledWith("c1", { closesAt: "2027-06-25T18:00:00+01:00" });
    expect(field("Closes").value).toBe("2027-06-25T18:00");
  });

  it("will not let closing pass voting", async () => {
    await open({ ...voted, status: "open" });
    fill("Closes", "2027-06-24T18:00");
    expect(screen.getByText("Voting must close after entries close.")).not.toBeNull();
    fill("Voting closes", "2027-06-28T18:00");
    expect(button("Save new dates")).toHaveProperty("disabled", false);
  });
});

describe("loading", () => {
  it("says when there is no such competition", async () => {
    vi.mocked(api.getCompetition).mockRejectedValue(new AdminApiError(404, "Competition not found"));
    renderPage();
    expect(await screen.findByRole("heading", { name: "Competition not found" })).not.toBeNull();
  });
});
