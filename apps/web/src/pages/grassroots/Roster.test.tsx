// CH-H35: the roster section, "My teams and invitations" and the guardian's membership page. Invented names only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import TeamRoster from "./TeamRoster";
import MyTeamsSection from "./MyTeamsSection";
import GuardianTeamPage from "./GuardianTeamPage";
import * as api from "../../api/grassrootsRoster";
import { GrassrootsApiError } from "../../api/grassroots";
import { searchUsers } from "../../api/search";

vi.mock("../../api/grassrootsRoster", async () => {
  const actual = await vi.importActual<typeof import("../../api/grassrootsRoster")>("../../api/grassrootsRoster");
  const mocked = Object.fromEntries(
    Object.entries(actual).map(([key, value]) => [key, typeof value === "function" ? vi.fn() : value]),
  );
  return mocked;
});
vi.mock("../../api/search", () => ({ searchUsers: vi.fn() }));

const PLAYER = {
  userId: "u-2",
  publicName: "sample_player",
  username: "sample_player",
  avatarUrl: null,
  position: "defender" as const,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.getRoster).mockResolvedValue({ items: [PLAYER], count: 1, nextCursor: null });
  vi.mocked(api.getMyMembership).mockResolvedValue({ membership: null, needsGuardian: false });
  vi.mocked(api.getPending).mockResolvedValue({ items: [] });
});
afterEach(cleanup);

function renderRoster(isOrganiser = false) {
  render(
    <MemoryRouter>
      <TeamRoster
        token="t"
        teamId="team-1"
        teamName="Sample Rovers"
        myId="me"
        isOrganiser={isOrganiser}
        hasOrganiser
      />
    </MemoryRouter>,
  );
}

describe("TeamRoster", () => {
  it("lists players with their position and the count", async () => {
    renderRoster();
    expect(await screen.findByText("sample_player")).toBeTruthy();
    expect(screen.getByText("Defender")).toBeTruthy();
    expect(screen.getByText("1 player")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /remove/i })).toBeNull();
    expect(api.getPending).not.toHaveBeenCalled();
  });

  it("asks to join, and tells an under-18 their guardian will be asked", async () => {
    vi.mocked(api.getMyMembership).mockResolvedValue({ membership: null, needsGuardian: true });
    renderRoster();
    const join = await screen.findByRole("button", { name: "Join this team" });
    expect(screen.getByText(/we will ask your parent or guardian/)).toBeTruthy();
    fireEvent.click(join);
    await waitFor(() => expect(api.requestToJoin).toHaveBeenCalledWith("t", "team-1"));
  });

  it("shows the server's refusal", async () => {
    vi.mocked(api.requestToJoin).mockRejectedValue(new GrassrootsApiError("You can’t join this team right now."));
    renderRoster();
    fireEvent.click(await screen.findByRole("button", { name: "Join this team" }));
    expect(await screen.findByText("You can’t join this team right now.")).toBeTruthy();
  });

  it("lets a member set a position and leave", async () => {
    vi.mocked(api.getMyMembership).mockResolvedValue({
      membership: { id: "m-1", status: "active", position: null },
      needsGuardian: false,
    });
    renderRoster();
    fireEvent.change(await screen.findByLabelText("Your position (optional)"), { target: { value: "forward" } });
    await waitFor(() => expect(api.setMyPosition).toHaveBeenCalledWith("t", "team-1", "forward"));
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Leave team" }) as HTMLButtonElement).disabled).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: "Leave team" }));
    await waitFor(() => expect(api.removeMember).toHaveBeenCalledWith("t", "team-1", "me"));
  });

  it("gives the organiser approve, decline, a two-step remove and invite by username", async () => {
    vi.mocked(api.getPending).mockResolvedValue({
      items: [{ ...PLAYER, userId: "u-3", publicName: "asker", membershipId: "m-3", status: "requested" }],
    });
    vi.mocked(searchUsers).mockResolvedValue({ items: [{ id: "u-4", publicName: "new_one" }], nextCursor: null });
    renderRoster(true);

    fireEvent.click(await screen.findByRole("button", { name: "Approve asker" }));
    await waitFor(() => expect(api.approveRequest).toHaveBeenCalledWith("t", "team-1", "u-3"));
    const decline = screen.getByRole("button", { name: "Decline asker" }) as HTMLButtonElement;
    await waitFor(() => expect(decline.disabled).toBe(false));
    fireEvent.click(decline);
    await waitFor(() => expect(api.declineRequest).toHaveBeenCalledWith("t", "team-1", "u-3"));

    const remove = screen.getByRole("button", { name: "Remove sample_player" }) as HTMLButtonElement;
    await waitFor(() => expect(remove.disabled).toBe(false));
    fireEvent.click(remove);
    expect(api.removeMember).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, remove sample_player" }));
    await waitFor(() => expect(api.removeMember).toHaveBeenCalledWith("t", "team-1", "u-2"));

    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "new" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    const invite = (await screen.findByRole("button", { name: "Invite new_one" })) as HTMLButtonElement;
    await waitFor(() => expect(invite.disabled).toBe(false));
    fireEvent.click(invite);
    await waitFor(() => expect(api.invitePlayer).toHaveBeenCalledWith("t", "team-1", "new_one"));
  });

  it("offers a retry when the players cannot be read", async () => {
    vi.mocked(api.getRoster).mockRejectedValue(new GrassrootsApiError("boom"));
    renderRoster();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
});

describe("MyTeamsSection", () => {
  const team = { id: "team-1", name: "Sample Rovers", city: "Sample City", leagueType: "informal" as const };

  it("is hidden when there is nothing to show", async () => {
    vi.mocked(api.getMyTeams).mockResolvedValue({ running: [], playing: [], invitations: [], requests: [] });
    const { container } = render(<MyTeamsSection token="t" />);
    await waitFor(() => expect(api.getMyTeams).toHaveBeenCalled());
    expect(container.innerHTML).toBe("");
  });

  it("shows an invitation and accepts it", async () => {
    vi.mocked(api.getMyTeams).mockResolvedValue({
      running: [],
      playing: [],
      requests: [],
      invitations: [{ membershipId: "m-1", status: "invited", position: null, team }],
    });
    render(
      <MemoryRouter>
        <MyTeamsSection token="t" />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Accept invitation from Sample Rovers" }));
    await waitFor(() => expect(api.acceptInvitation).toHaveBeenCalledWith("t", "team-1", "m-1"));
  });
});

describe("GuardianTeamPage", () => {
  const VIEW = {
    childName: "@sample_child",
    teamName: "Sample Rovers",
    teamCity: "Sample City",
    organiserName: "@sample_organiser",
  };
  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={["/guardian-consent/team?token=abc.def"]}>
        <GuardianTeamPage />
      </MemoryRouter>,
    );

  it.each([
    ["approve", "Approve", "approved", "Thank you. You approved this"],
    ["cancel", "I didn’t expect this", "declined", "The request has been cancelled"],
  ] as const)("%s changes nothing until pressed, then says what happened", async (decision, button, status, heading) => {
    vi.mocked(api.getGuardianRosterRequest).mockResolvedValue(VIEW);
    vi.mocked(api.decideGuardianRosterRequest).mockResolvedValue({ status });
    renderPage();
    const press = await screen.findByRole("button", { name: button });
    expect(api.decideGuardianRosterRequest).not.toHaveBeenCalled();
    fireEvent.click(press);
    expect(await screen.findByRole("heading", { name: heading })).toBeTruthy();
    expect(api.decideGuardianRosterRequest).toHaveBeenCalledWith("abc.def", decision);
  });

  it("says an expired or used link no longer works", async () => {
    vi.mocked(api.getGuardianRosterRequest).mockRejectedValue(new GrassrootsApiError("gone", { status: 404 }));
    renderPage();
    expect(await screen.findByRole("heading", { name: "This link no longer works" })).toBeTruthy();
  });
});
