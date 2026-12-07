import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import SchedulePage from "./SchedulePage";
import { scheduleMatches, type ScheduleResult } from "../../../api/tournamentMatches";
import { getTournament } from "../../../api/tournaments";
import { AdminApiError } from "../../../api/adminClient";
import { useAdminAuth } from "../../../auth/AdminAuthContext";
import { running } from "./matchTestData";

vi.mock("../../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../../api/tournaments", async (original) => ({ ...(await original<typeof import("../../../api/tournaments")>()), getTournament: vi.fn() }));
vi.mock("../../../api/tournamentMatches", async (original) => ({ ...(await original<typeof import("../../../api/tournamentMatches")>()), scheduleMatches: vi.fn() }));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const open = () =>
  render(
    <MemoryRouter initialEntries={["/tournaments/t1/schedule"]}>
      <Routes>
        <Route path="/tournaments/:id/schedule" element={<SchedulePage />} />
      </Routes>
    </MemoryRouter>,
  );
const start = async (value = "2027-03-14T10:00") => {
  await screen.findByRole("button", { name: "Preview" });
  fireEvent.change(screen.getByLabelText(/First kick-off/), { target: { value } });
};

const placed = (n: number, tz = "Europe/London"): ScheduleResult => ({
  preview: true, stageId: "s1", areaId: null, timezone: tz,
  placed: Array.from({ length: n }, (_, i) => ({ id: `m${i}`, matchNumber: i + 1, scheduledAt: new Date(Date.UTC(2027, 2, 14, 10 + i, 0)).toISOString(), venueName: i % 2 ? "Pitch 2" : "Pitch 1" })),
  unplaced: [],
});

beforeEach(() => {
  as("tournament_coordinator");
  vi.mocked(getTournament).mockResolvedValue(running());
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("Schedule matches", () => {
  it("labels the time with the tournament's zone and sends the wall time with no offset", async () => {
    vi.mocked(scheduleMatches).mockResolvedValue(placed(2));
    open();
    await start();
    expect(screen.getByLabelText(/First kick-off \(Europe\/London\)/)).not.toBeNull();
    fireEvent.change(screen.getByLabelText("Grounds (one per line, optional)"), { target: { value: "Pitch 1\n\n Pitch 2 " } });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    await screen.findByTestId("schedule-result");
    expect(scheduleMatches).toHaveBeenCalledWith("t1", { stageId: "s1", startsAt: "2027-03-14T10:00", intervalMinutes: 90, venues: ["Pitch 1", "Pitch 2"], slotsPerVenue: 1, preview: true });
  });

  it("shows placed times in the tournament zone, not the browser's", async () => {
    vi.mocked(scheduleMatches).mockResolvedValue({ ...placed(1, "Africa/Nairobi"), placed: [{ id: "m0", matchNumber: 1, scheduledAt: "2027-03-14T10:00:00.000Z", venueName: null }] });
    open();
    await start();
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    const result = await screen.findByTestId("schedule-result");
    expect(result.textContent).toContain("14 Mar 2027, 13:00");
    expect(result.textContent).toContain("Times are in Africa/Nairobi.");
  });

  it("applies only after a preview and offers the way back to the matches", async () => {
    vi.mocked(scheduleMatches).mockResolvedValueOnce(placed(3)).mockResolvedValueOnce({ ...placed(3), preview: false });
    open();
    await start();
    const apply = screen.getByRole("button", { name: "Apply schedule" }) as HTMLButtonElement;
    expect(apply.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    await screen.findByText("3 matches placed.", { exact: false });
    fireEvent.click(apply);
    expect(await screen.findByText("Schedule applied")).not.toBeNull();
    expect(scheduleMatches).toHaveBeenLastCalledWith("t1", expect.objectContaining({ preview: false }));
    expect(screen.getByRole("link", { name: "Back to the matches" }).getAttribute("href")).toBe("/tournaments/t1/matches");
  });

  it("lists the matches that could not be placed with the API's reason", async () => {
    vi.mocked(scheduleMatches).mockResolvedValue({ ...placed(2), unplaced: [{ id: "x", matchNumber: 9, reason: "No ground free before the end of the day." }] });
    open();
    await start();
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    const unplaced = await screen.findByTestId("schedule-unplaced");
    expect(within(unplaced).getByText("No ground free before the end of the day.")).not.toBeNull();
    expect((await screen.findByTestId("schedule-result")).textContent).toContain("2 matches placed, 1 could not be placed.");
  });

  it("checks the interval and slots against the API's bounds before sending", async () => {
    open();
    await start();
    const interval = screen.getByLabelText("Minutes between kick-offs");
    fireEvent.change(interval, { target: { value: "0" } });
    expect((screen.getByRole("button", { name: "Preview" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/^Enter \d+ to \d+\.$/)).not.toBeNull();
    fireEvent.change(interval, { target: { value: "60" } });
    fireEvent.change(screen.getByLabelText("Matches at once on each ground"), { target: { value: "x" } });
    expect((screen.getByRole("button", { name: "Preview" }) as HTMLButtonElement).disabled).toBe(true);
    expect(scheduleMatches).not.toHaveBeenCalled();
  });

  it("will not preview until a kick-off time is typed", async () => {
    open();
    await screen.findByRole("button", { name: "Preview" });
    expect((screen.getByRole("button", { name: "Preview" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it.each([
    ["schedule_nothing_to_place", "There are no matches to place for this stage."],
    ["schedule_start_invalid", "That start time does not exist in this tournament’s time zone."],
  ])("shows the API's refusal for %s", async (code, message) => {
    vi.mocked(scheduleMatches).mockRejectedValue(new AdminApiError(400, message, { code }));
    open();
    await start();
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(await screen.findByText(message)).not.toBeNull();
    await waitFor(() => expect(screen.queryByTestId("schedule-result")).toBeNull());
  });

  it("offers the area picker for a per-area stage and sends the chosen area", async () => {
    vi.mocked(scheduleMatches).mockResolvedValue(placed(1));
    open();
    await start();
    fireEvent.change(screen.getByLabelText("Area"), { target: { value: "a-c" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    await screen.findByTestId("schedule-result");
    expect(scheduleMatches).toHaveBeenCalledWith("t1", expect.objectContaining({ areaId: "a-c" }));
  });

  it("is closed to a moderator", async () => {
    as("moderator");
    open();
    expect(await screen.findByText("Your role cannot schedule matches.")).not.toBeNull();
  });
});
