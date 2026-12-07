// Finish tournament (TRN-4F3; Decision Log #809, #810, frames 21a to 21i). Who is offered it, when, what the panel asks the API, what
// it shows for open matches, disputes, refusals and success, and that every match write is drawn disabled afterwards while the
// reopen stays. Every expectation follows TRN-4F1's API (docs/trn-4f1-report.md), not the frames, where the two differ.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import FinishTournament from "./FinishTournament";
import MatchesPage from "./MatchesPage";
import MatchPage from "./MatchPage";
import { AddMatchPage } from "./MatchFormPage";
import GenerateFixturesPage from "./GenerateFixturesPage";
import SchedulePage from "./SchedulePage";
import ProgressionPage from "./ProgressionPage";
import StandingsPage from "./StandingsPage";
import { finishTournament, getFinishCheck, getMatch, getStandings, listMatches, type FinishCheck } from "../../../api/tournamentMatches";
import { getTournament, listTournamentEntries, type TournamentDetail } from "../../../api/tournaments";
import { AdminApiError } from "../../../api/adminClient";
import { useAdminAuth } from "../../../auth/AdminAuthContext";
import { detail, match, matches, running, standings, tables } from "./matchTestData";

vi.mock("../../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../../api/tournaments", async (original) => ({ ...(await original<typeof import("../../../api/tournaments")>()), getTournament: vi.fn(), listTournamentEntries: vi.fn() }));
vi.mock("../../../api/tournamentMatches", async (original) => ({
  ...(await original<typeof import("../../../api/tournamentMatches")>()),
  getFinishCheck: vi.fn(),
  finishTournament: vi.fn(),
  listMatches: vi.fn(),
  getMatch: vi.fn(),
  getStandings: vi.fn(),
}));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);

const check = (over: Partial<FinishCheck> = {}, counts: Partial<FinishCheck["counts"]> = {}): FinishCheck => {
  const c = { scheduled: 0, postponed: 0, resultEntered: 0, disputed: 0, confirmed: 26, cancelled: 1, ...counts };
  const open = c.scheduled + c.postponed + c.resultEntered;
  return { canFinish: true, status: "running", counts: c, blockers: [], openMatches: open, needsAcknowledgement: open > 0, ...over };
};
const disputedCheck = (n: number): FinishCheck =>
  check(
    {
      canFinish: false,
      blockers: [{ code: "tournament_disputed_matches", message: `${n} matches are disputed. Resolve each one before finishing the tournament.`, count: n }],
    },
    { disputed: n, scheduled: 3 },
  );

const finished = (over: Partial<TournamentDetail> = {}) => running({ status: "finished", ...over });

const openAt = (path: string, element: ReactElement, route = "/tournaments/:id/matches") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={route} element={element} />
      </Routes>
    </MemoryRouter>,
  );
const openMatches = () => openAt("/tournaments/t1/matches", <MatchesPage />);

beforeEach(() => {
  as("admin");
  vi.mocked(getTournament).mockResolvedValue(running());
  vi.mocked(listMatches).mockResolvedValue({ items: matches(3), nextCursor: null, disputedCount: 0 });
  vi.mocked(getFinishCheck).mockResolvedValue(check());
  vi.mocked(listTournamentEntries).mockResolvedValue({ items: [], nextCursor: null });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const ROLES = ["admin", "superadmin", "editor", "moderator", "tournament_coordinator"] as const;
const FINISHERS = ["admin", "superadmin"];

describe("who is offered Finish tournament", () => {
  it.each(ROLES)("%s: the button is there for admin and superadmin only", (role) => {
    as(role);
    render(
      <MemoryRouter>
        <FinishTournament tournament={running()} onFinished={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("button", { name: "Finish tournament" }) !== null).toBe(FINISHERS.includes(role));
    // Looking at the page never asks the API anything: the check runs when the panel is opened, the finish when the button inside it is pressed.
    expect(getFinishCheck).not.toHaveBeenCalled();
    expect(finishTournament).not.toHaveBeenCalled();
  });

  it.each(["draft", "open", "finished", "cancelled"] as const)("a %s tournament has no button, whoever looks", (status) => {
    for (const role of FINISHERS) {
      as(role);
      const { unmount } = render(
        <MemoryRouter>
          <FinishTournament tournament={running({ status })} onFinished={vi.fn()} />
        </MemoryRouter>,
      );
      expect(screen.queryByRole("button", { name: "Finish tournament" })).toBeNull();
      unmount();
    }
  });

  it("on the Matches tab: the admin has it while running, the coordinator does not (and still has the other match controls)", async () => {
    openMatches();
    expect(await screen.findByRole("button", { name: "Finish tournament" })).not.toBeNull();
    cleanup();
    as("tournament_coordinator");
    openMatches();
    await screen.findByRole("link", { name: "Generate fixtures" });
    expect(screen.queryByRole("button", { name: "Finish tournament" })).toBeNull();
  });
});

describe("the panel", () => {
  const openPanel = async () => {
    openMatches();
    fireEvent.click(await screen.findByRole("button", { name: "Finish tournament" }));
    return screen.findByRole("dialog");
  };

  it("asks the check route only, shows the six counts and the plain effects, and finishes nothing by itself", async () => {
    const dialog = await openPanel();
    await within(dialog).findByText("Every match is decided.");
    expect(getFinishCheck).toHaveBeenCalledWith("t1");
    expect(finishTournament).not.toHaveBeenCalled();
    expect(within(dialog).getByRole("heading", { name: "Finish Riverside Community Cup?" })).not.toBeNull();
    expect(within(dialog).getByTestId("finish-count-confirmed").textContent).toBe("26");
    expect(within(dialog).getByTestId("finish-count-cancelled").textContent).toBe("1");
    for (const word of ["Scheduled", "Postponed", "Result entered", "Disputed", "Confirmed", "Cancelled"]) expect(within(dialog).getByText(word)).not.toBeNull();
    expect(within(dialog).getByText("Results can no longer be entered or changed.")).not.toBeNull();
    expect(within(dialog).getByText("Every stage is marked finished.")).not.toBeNull();
    // The API also releases the consent and withdraw links and the age-proof files; the panel says so (the API wins over the frame).
    expect(within(dialog).getByText(/consent and withdraw links and the age-proof files are deleted too/i)).not.toBeNull();
    expect(within(dialog).getByText(/never finishes by itself/)).not.toBeNull();
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
  });

  it("nothing open: Finish sends no acknowledgement, then the page reloads and shows the Finished chip with the writes disabled", async () => {
    vi.mocked(finishTournament).mockResolvedValue(finished());
    const dialog = await openPanel();
    await within(dialog).findByText("Every match is decided.");
    vi.mocked(getTournament).mockResolvedValue(finished());
    fireEvent.click(within(dialog).getByRole("button", { name: "Finish tournament" }));
    await waitFor(() => expect(finishTournament).toHaveBeenCalledWith("t1", false));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByText("Finished")).not.toBeNull();
    expect(screen.getByTestId("tournament-finished-notice").textContent).toContain("Results can no longer be entered or changed");
    expect(screen.queryByRole("button", { name: "Finish tournament" })).toBeNull();
    for (const name of ["Add a match", "Schedule matches", "Generate fixtures"]) {
      const control = screen.getByRole("button", { name });
      expect((control as HTMLButtonElement).disabled).toBe(true);
      expect(screen.queryByRole("link", { name })).toBeNull();
    }
  });

  it("open matches: says how many, needs the box ticked, and then sends the acknowledgement", async () => {
    vi.mocked(getFinishCheck).mockResolvedValue(check({}, { scheduled: 4, postponed: 1, resultEntered: 3, confirmed: 18 }));
    vi.mocked(finishTournament).mockResolvedValue(finished());
    const dialog = await openPanel();
    await within(dialog).findByText("8 matches are not finished yet.");
    expect(within(dialog).getByText("Some matches are still open")).not.toBeNull();
    expect(within(dialog).getByText(/They stay as they are/)).not.toBeNull();
    const button = within(dialog).getByRole("button", { name: "Finish tournament" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(finishTournament).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "I understand some matches are not finished" }));
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    await waitFor(() => expect(finishTournament).toHaveBeenCalledWith("t1", true));
  });

  it("one open match is worded in the singular", async () => {
    vi.mocked(getFinishCheck).mockResolvedValue(check({}, { postponed: 1 }));
    const dialog = await openPanel();
    expect(await within(dialog).findByText("1 match is not finished yet.")).not.toBeNull();
  });

  it("a disputed match blocks the button, has no box to tick, and links to the disputed matches", async () => {
    vi.mocked(getFinishCheck).mockResolvedValue(disputedCheck(2));
    const dialog = await openPanel();
    await within(dialog).findByText("2 matches are disputed.");
    expect(within(dialog).getByText("Settle the disputed matches first")).not.toBeNull();
    expect((within(dialog).getByRole("button", { name: "Finish tournament" }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
    const link = within(dialog).getByRole("link", { name: "See the 2 disputed matches" });
    expect(link.getAttribute("href")).toBe("/tournaments/t1/matches?status=disputed");
    expect(finishTournament).not.toHaveBeenCalled();
  });

  it("the disputed-matches link lands on the Disputed filter", async () => {
    vi.mocked(listMatches).mockResolvedValue({ items: matches(2, { status: "disputed" }), nextCursor: null, disputedCount: 2 });
    openAt("/tournaments/t1/matches?status=disputed", <MatchesPage />);
    await screen.findByText("Team 1");
    expect(listMatches).toHaveBeenCalledWith("t1", expect.objectContaining({ status: "disputed" }));
    expect((screen.getByLabelText("Status") as HTMLSelectElement).value).toBe("disputed");
  });

  it("shows the API's refusal as it comes, refreshes the counts, and offers Try again", async () => {
    const dialog = await openPanel();
    await within(dialog).findByText("Every match is decided.");
    const sentence = "2 matches have no confirmed result yet (1 scheduled, 0 postponed, 1 with a result not yet confirmed). Finishing leaves them as they are. Confirm that to finish anyway.";
    vi.mocked(finishTournament).mockRejectedValueOnce(new AdminApiError(409, sentence, { code: "tournament_open_matches" }));
    vi.mocked(getFinishCheck).mockResolvedValue(check({}, { scheduled: 1, resultEntered: 1, confirmed: 24 }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Finish tournament" }));
    const refusal = await within(dialog).findByTestId("finish-refusal");
    expect(refusal.textContent).toContain("We couldn’t finish the tournament");
    expect(refusal.textContent).toContain(sentence);
    // The counts were read again, so the person now sees the open matches and must tick the box.
    await within(dialog).findByText("2 matches are not finished yet.");
    expect(getFinishCheck).toHaveBeenCalledTimes(2);
    const retry = within(dialog).getByRole("button", { name: "Try again" }) as HTMLButtonElement;
    expect(retry.disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole("checkbox"));
    vi.mocked(finishTournament).mockResolvedValue(finished());
    fireEvent.click(retry);
    await waitFor(() => expect(finishTournament).toHaveBeenLastCalledWith("t1", true));
  });

  it("a refusal of the role is shown as the API says it, and the tournament stays running", async () => {
    const dialog = await openPanel();
    await within(dialog).findByText("Every match is decided.");
    vi.mocked(finishTournament).mockRejectedValueOnce(new AdminApiError(403, "Your role cannot do this."));
    fireEvent.click(within(dialog).getByRole("button", { name: "Finish tournament" }));
    expect((await within(dialog).findByTestId("finish-refusal")).textContent).toContain("Your role cannot do this.");
    expect(screen.getByRole("dialog")).not.toBeNull();
  });

  it("while finishing: says so, and the buttons are disabled", async () => {
    let release: (t: TournamentDetail) => void = () => {};
    vi.mocked(finishTournament).mockReturnValue(new Promise<TournamentDetail>((resolve) => (release = resolve)));
    const dialog = await openPanel();
    await within(dialog).findByText("Every match is decided.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Finish tournament" }));
    expect(await within(dialog).findByText("Finishing the tournament. Keep this page open.")).not.toBeNull();
    expect((within(dialog).getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(dialog).getByRole("button", { name: "Finishing…" }) as HTMLButtonElement).disabled).toBe(true);
    release(finished());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("Cancel closes it with nothing sent; a check that fails shows the API's words and can be retried", async () => {
    vi.mocked(getFinishCheck).mockRejectedValueOnce(new AdminApiError(500, "The matches could not be loaded."));
    const dialog = await openPanel();
    expect(await within(dialog).findByText("The matches could not be loaded.")).not.toBeNull();
    vi.mocked(getFinishCheck).mockResolvedValue(check());
    fireEvent.click(within(dialog).getByRole("button", { name: "Try again" }));
    await within(dialog).findByText("Every match is decided.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(finishTournament).not.toHaveBeenCalled();
  });

  it("a tournament that is no longer running is blocked with the API's sentence", async () => {
    vi.mocked(getFinishCheck).mockResolvedValue(check({ canFinish: false, status: "finished", blockers: [{ code: "tournament_not_running", message: "Only a running tournament can be finished." }] }));
    const dialog = await openPanel();
    expect(await within(dialog).findByText("Only a running tournament can be finished.")).not.toBeNull();
    expect((within(dialog).getByRole("button", { name: "Finish tournament" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("writes nothing about anyone to the browser", async () => {
    const local = vi.spyOn(Storage.prototype, "setItem");
    vi.mocked(finishTournament).mockResolvedValue(finished());
    const dialog = await openPanel();
    await within(dialog).findByText("Every match is decided.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Finish tournament" }));
    await waitFor(() => expect(finishTournament).toHaveBeenCalled());
    expect(local).not.toHaveBeenCalled();
    local.mockRestore();
  });
});

describe("after the finish, every match write is disabled in the Console", () => {
  beforeEach(() => {
    vi.mocked(getTournament).mockResolvedValue(finished());
  });

  it("the Add a match form, Generate fixtures, Schedule and Progression have every control disabled and say why", async () => {
    const pages: Array<[string, ReactElement, string, string[]]> = [
      ["/tournaments/t1/matches/new", <AddMatchPage />, "/tournaments/:id/matches/new", ["Add match"]],
      ["/tournaments/t1/generate", <GenerateFixturesPage />, "/tournaments/:id/generate", ["Preview", "Generate fixtures"]],
      ["/tournaments/t1/schedule", <SchedulePage />, "/tournaments/:id/schedule", ["Preview", "Apply schedule"]],
      ["/tournaments/t1/progression", <ProgressionPage />, "/tournaments/:id/progression", ["Preview", "Apply progression"]],
    ];
    for (const [path, element, route, buttons] of pages) {
      const { unmount } = openAt(path, element, route);
      expect((await screen.findByTestId("tournament-finished-notice")).textContent).toContain("This tournament is finished");
      // `:disabled` is what the browser applies, including to a control inside a disabled fieldset.
      for (const name of buttons) expect(screen.getByRole("button", { name }).matches(":disabled"), `${path} ${name}`).toBe(true);
      // Nothing is hidden, and nothing can be typed or chosen either: the whole body is one disabled fieldset.
      const fieldset = document.querySelector("fieldset.tm-closed") as HTMLFieldSetElement;
      expect(fieldset.disabled).toBe(true);
      expect(fieldset.querySelectorAll("button").length).toBeGreaterThan(0);
      unmount();
    }
  });

  it("the standings keep their tables, and the Set order and Progression controls are not offered", async () => {
    const t = tables(1, 3);
    t[0].rows[1].tiedUnresolved = true;
    t[0].rows[2].tiedUnresolved = true;
    vi.mocked(getStandings).mockResolvedValue(standings(t, { unresolvedTies: [{ groupLabel: "Group A", fromPosition: 2, entryIds: ["e2", "e3"] }] }));
    openAt("/tournaments/t1/standings", <StandingsPage />, "/tournaments/:id/standings");
    await screen.findByText(/Choose a/);
    fireEvent.change(screen.getByLabelText("Area"), { target: { value: "a-n" } });
    expect(await screen.findByText("Team 1")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /Set order for/ })).toBeNull();
    expect(screen.queryByRole("link", { name: "Progression" })).toBeNull();
  });

  it("a confirmed match: every action is disabled except the reopen, which stays for the admin and the super admin and is refused for the coordinator", async () => {
    vi.mocked(getMatch).mockResolvedValue(detail({ ...match({ status: "confirmed", result: null }), id: "m1" }));
    for (const role of ["admin", "superadmin", "tournament_coordinator"]) {
      as(role);
      const { unmount } = openAt("/tournaments/t1/matches/m1", <MatchPage />, "/tournaments/:id/matches/:matchId");
      await screen.findByRole("heading", { name: "Team 1 v Team 2" });
      expect(screen.getByTestId("tournament-finished-notice")).not.toBeNull();
      expect((screen.getByRole("button", { name: /^(Un)?[Pp]ublish$/ }) as HTMLButtonElement).disabled).toBe(true);
      const reopen = screen.queryByRole("button", { name: /^Reopen/ }) as HTMLButtonElement | null;
      if (role === "tournament_coordinator") expect(reopen).toBeNull();
      else expect(reopen?.disabled).toBe(false);
      unmount();
    }
  });

  it.each([
    ["scheduled", ["Enter result", "Postpone", "Cancel match", "Publish", "Edit"]],
    ["postponed", ["Reschedule", "Cancel match", "Publish", "Edit"]],
    ["result_entered", ["Correct result", "Confirm result", "Publish", "Edit"]],
    ["disputed", ["Keep the result", "Correct the result", "Publish", "Edit"]],
  ] as const)("a %s match: %j are all disabled", async (status, names) => {
    vi.mocked(getMatch).mockResolvedValue(detail({ ...match({ status, result: status === "scheduled" || status === "postponed" ? null : undefined }), id: "m1" }));
    openAt("/tournaments/t1/matches/m1", <MatchPage />, "/tournaments/:id/matches/:matchId");
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    for (const name of names) {
      const control = screen.getByRole("button", { name }) as HTMLButtonElement;
      expect(control.disabled, `${status}: ${name}`).toBe(true);
    }
    expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
  });

  it("a running tournament keeps every one of those controls enabled", async () => {
    vi.mocked(getTournament).mockResolvedValue(running());
    vi.mocked(getMatch).mockResolvedValue(detail({ ...match({ status: "scheduled" }), id: "m1" }));
    openAt("/tournaments/t1/matches/m1", <MatchPage />, "/tournaments/:id/matches/:matchId");
    await screen.findByRole("heading", { name: "Team 1 v Team 2" });
    expect(screen.queryByTestId("tournament-finished-notice")).toBeNull();
    for (const name of ["Enter result", "Postpone", "Cancel match", "Publish"]) expect((screen.getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole("link", { name: "Edit" }).getAttribute("href")).toBe("/tournaments/t1/matches/m1/edit");
  });

  it("the empty Matches list of a finished tournament does not invite anyone to generate fixtures", async () => {
    vi.mocked(listMatches).mockResolvedValue({ items: [], nextCursor: null, disputedCount: 0 });
    openMatches();
    expect(await screen.findByText("No matches yet")).not.toBeNull();
    expect(screen.queryByText("Generate fixtures from the entries, or add a match by hand.")).toBeNull();
  });
});
