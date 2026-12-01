import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import CreateCompetitionPage from "./CreateCompetitionPage";
import { createCompetition } from "../../api/competitions";
import { AdminApiError } from "../../api/adminClient";
import { useAdminAuth } from "../../auth/AdminAuthContext";
import { competition } from "./testData";

vi.mock("../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../api/competitions", async (original) => ({
  ...(await original<typeof import("../../api/competitions")>()),
  createCompetition: vi.fn(),
}));

const as = (role: string) =>
  vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/competitions/new"]}>
      <Routes>
        <Route path="/competitions/new" element={<CreateCompetitionPage />} />
        <Route path="/competitions/:id" element={<p>Manage page</p>} />
      </Routes>
    </MemoryRouter>,
  );

// A field's label wraps its hint and error too, so match on the start of the label text.
const field = (label: string) =>
  screen.getByLabelText(new RegExp(`^${label}`)) as HTMLInputElement & HTMLSelectElement;
const fill = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Create Competition" }));
const options = (label: string) => Array.from(field(label).options).map((o) => o.textContent);

function fillRequired() {
  fill("Competition name", "June challenge");
  fill("Entry brief", "Do the thing.");
  fill("Opens", "2027-06-01T09:00");
  fill("Closes", "2027-06-20T18:00");
}

beforeEach(() => {
  as("editor");
  vi.mocked(createCompetition).mockResolvedValue(competition({ id: "new-1" }));
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Create competition", () => {
  it("has no stub banner and no points, prize or money field", () => {
    const { container } = renderPage();
    expect(container.textContent).not.toMatch(/can.t be created|not available/i);
    expect(container.textContent).not.toMatch(/points|prize|money|£/i);
    expect(field("Entries allowed per player").value).toBe("1");
  });

  it("limits the mechanism choices by type and needs the custom text", () => {
    renderPage();
    expect(options("Mechanism")).toEqual(["Accuracy-scored", "Custom"]);
    expect(field("Custom scoring method").disabled).toBe(true);
    expect(screen.queryByLabelText(/^Voting closes/)).toBeNull();

    fill("Competition type", "commentary");
    expect(options("Mechanism")).toEqual(["Community vote", "Custom"]);
    expect(screen.getByLabelText(/^Voting closes/)).not.toBeNull();

    fill("Mechanism", "custom");
    expect(screen.queryByLabelText(/^Voting closes/)).toBeNull();
    fillRequired();
    submit();
    expect(screen.getByText("Describe the custom scoring method.")).not.toBeNull();
    expect(createCompetition).not.toHaveBeenCalled();
  });

  it("shows inline errors and sends nothing", () => {
    renderPage();
    submit();
    expect(screen.getByText("Enter a name.")).not.toBeNull();
    expect(screen.getByText("Enter the entry brief.")).not.toBeNull();
    expect(screen.getAllByText("Enter a date and time.")).toHaveLength(2);

    fillRequired();
    fill("Competition name", "x".repeat(81));
    fill("Closes", "2027-05-01T18:00");
    fill("Entries allowed per player", "6");
    expect(screen.getByText("Use 80 characters or fewer.")).not.toBeNull();
    expect(screen.getByText("Closing must be after opening.")).not.toBeNull();
    expect(screen.getByText("Enter a whole number from 1 to 5.")).not.toBeNull();
    submit();
    expect(createCompetition).not.toHaveBeenCalled();
  });

  it("prefills voting closes at closing + 72 hours, follows closing until edited, and checks it", () => {
    renderPage();
    fill("Competition type", "commentary");
    fillRequired();
    expect(field("Voting closes").value).toBe("2027-06-23T18:00");
    fill("Closes", "2027-06-21T12:00");
    expect(field("Voting closes").value).toBe("2027-06-24T12:00");

    fill("Voting closes", "2027-06-21T11:00");
    submit();
    expect(screen.getByText("Voting must close after entries close.")).not.toBeNull();

    fill("Voting closes", "2027-06-30T12:00");
    fill("Closes", "2027-06-22T12:00");
    expect(field("Voting closes").value).toBe("2027-06-30T12:00");
  });

  it("submits times with their London offset and goes to the new draft", async () => {
    renderPage();
    fill("Competition type", "commentary");
    fillRequired();
    fill("Opens", "2027-01-10T09:00");
    fill("Entries allowed per player", "3");
    fireEvent.click(screen.getByRole("checkbox"));
    submit();

    expect(await screen.findByText("Manage page")).not.toBeNull();
    expect(createCompetition).toHaveBeenCalledWith({
      name: "June challenge",
      type: "commentary",
      mechanism: "community_vote",
      entryBrief: "Do the thing.",
      opensAt: "2027-01-10T09:00:00+00:00",
      closesAt: "2027-06-20T18:00:00+01:00",
      votingClosesAt: "2027-06-23T18:00:00+01:00",
      maxEntriesPerUser: 3,
      leaderboardVisible: false,
    });
  });

  it("sends no voting date or custom text for an accuracy prediction", async () => {
    renderPage();
    fillRequired();
    submit();
    await waitFor(() => expect(createCompetition).toHaveBeenCalled());
    expect(vi.mocked(createCompetition).mock.calls[0][0]).not.toHaveProperty("votingClosesAt");
    expect(vi.mocked(createCompetition).mock.calls[0][0]).not.toHaveProperty("customScoringText");
  });

  it("shows the API's error and stays", async () => {
    vi.mocked(createCompetition).mockRejectedValue(new AdminApiError(400, "closesAt must be after opensAt"));
    renderPage();
    fillRequired();
    submit();
    expect((await screen.findByRole("alert")).textContent).toContain("closesAt must be after opensAt");
    expect(screen.queryByText("Manage page")).toBeNull();
  });

  it("shows a moderator no form", () => {
    as("moderator");
    renderPage();
    expect(screen.getByText("You can’t create competitions")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Create Competition" })).toBeNull();
    expect(screen.queryByLabelText(/^Competition name/)).toBeNull();
  });
});
