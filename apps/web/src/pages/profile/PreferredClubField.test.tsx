// Decision Log #904: Edit Profile's Preferred Club field. The field states (empty, chosen, legacy
// text, picker open with loading / results / no match / load more / load failed) and what the
// modal's Save sends. Plain DOM assertions, api modules mocked, the same pattern as
// ClubPickerStep.test.tsx.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import EditProfileModal from "./EditProfileModal";
import type { UserProfile } from "../../api/users";
import type { ClubSummary } from "../../api/clubs";

vi.mock("../../api/clubs", async () => {
  const actual = await vi.importActual<typeof import("../../api/clubs")>("../../api/clubs");
  return { ...actual, listClubs: vi.fn() };
});
vi.mock("../../api/users", async () => {
  const actual = await vi.importActual<typeof import("../../api/users")>("../../api/users");
  return { ...actual, updateUser: vi.fn() };
});

import { listClubs, ClubsApiError } from "../../api/clubs";
import { updateUser } from "../../api/users";

const club = (id: string, name: string): ClubSummary => ({
  id,
  name,
  league: "Lagos League",
  country: "Nigeria",
  logoUrl: null,
  memberCount: 12,
  joined: false,
});
const IKOYI = club("c1", "Ikoyi Rovers");
const DOCK = club("c2", "Dock Street FC");

const USER: UserProfile = {
  id: "user-1",
  email: "a@example.com",
  phone: null,
  displayName: "Ada Obi",
  username: "ada_obi",
  publicName: "ada_obi",
  dateOfBirth: "1997-11-08",
  isMinor: false,
  role: "fan",
  verificationStatus: "verified",
  profileComplete: true,
  guardianConsentStatus: "not_applicable",
  nextStep: "none",
  createdAt: "2026-01-15T00:00:00.000Z",
  clubAffiliationId: null,
  isTeamOrganiser: false,
  representedClub: null,
  bio: null,
  preferredClub: null,
  preferredClubPage: null,
  profileCountry: null,
  avatar: null,
  cover: null,
};

function renderModal(user: UserProfile) {
  render(
    <MemoryRouter>
      <EditProfileModal accessToken="token-abc" user={user} onClose={vi.fn()} onSaved={vi.fn()} />
    </MemoryRouter>,
  );
}
const save = () => fireEvent.click(screen.getByRole("button", { name: "Update Profile" }));

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(listClubs).mockReset();
  vi.mocked(updateUser).mockReset();
  vi.mocked(updateUser).mockResolvedValue(USER);
});

describe("Preferred Club field states", () => {
  it("empty: says so and offers 'Choose a club'", () => {
    renderModal(USER);
    expect(screen.getByTestId("preferred-club-empty")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Choose a club" })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    expect(screen.getByText(/Only you can see this/)).not.toBeNull();
  });

  it("chosen: shows the club with Change and Remove", () => {
    renderModal({ ...USER, preferredClubPage: { id: "c1", name: "Ikoyi Rovers", logoUrl: null } });
    expect(screen.getByTestId("preferred-club-chosen").textContent).toContain("Ikoyi Rovers");
    expect(screen.getByRole("button", { name: "Change" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Remove" })).not.toBeNull();
  });

  it("legacy text: shows 'Current: <text>' with a prompt to choose from the list", () => {
    renderModal({ ...USER, preferredClub: "Some Local Side" });
    expect(screen.getByText("Current: Some Local Side")).not.toBeNull();
    expect(screen.getByText(/Choose your club from the list/)).not.toBeNull();
    expect(screen.getByRole("button", { name: "Choose a club" })).not.toBeNull();
  });
});

describe("Preferred Club picker", () => {
  it("opens the picker, lists clubs, and choosing one closes it and shows the club (nothing saved yet)", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [IKOYI, DOCK], nextCursor: null });
    renderModal(USER);
    fireEvent.click(screen.getByRole("button", { name: "Choose a club" }));
    expect(await screen.findByText("Dock Street FC")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Choose Ikoyi Rovers" }));
    expect(screen.queryByTestId("preferred-club-picker")).toBeNull();
    expect(screen.getByTestId("preferred-club-chosen").textContent).toContain("Ikoyi Rovers");
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("shows 'No clubs match that search.' for a search with no results", async () => {
    vi.mocked(listClubs).mockResolvedValue({ items: [], nextCursor: null });
    renderModal(USER);
    fireEvent.click(screen.getByRole("button", { name: "Choose a club" }));
    await screen.findByText("No clubs available yet.");
    fireEvent.change(screen.getByLabelText("Search clubs by name"), { target: { value: "zzz" } });
    expect(await screen.findByText("No clubs match that search.")).not.toBeNull();
  });

  it("shows a loading state while the list loads", () => {
    vi.mocked(listClubs).mockReturnValue(new Promise(() => {}));
    renderModal(USER);
    fireEvent.click(screen.getByRole("button", { name: "Choose a club" }));
    expect(screen.getByText("Loading clubs…")).not.toBeNull();
  });

  it("load more appends the next page with the same cursor", async () => {
    vi.mocked(listClubs)
      .mockResolvedValueOnce({ items: [IKOYI], nextCursor: "next-1" })
      .mockResolvedValueOnce({ items: [DOCK], nextCursor: null });
    renderModal(USER);
    fireEvent.click(screen.getByRole("button", { name: "Choose a club" }));
    await screen.findByText("Ikoyi Rovers");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Dock Street FC")).not.toBeNull();
    expect(vi.mocked(listClubs).mock.calls[1][1]).toBe("next-1");
  });

  it("load failed: shows the message and 'Try again' loads the list", async () => {
    vi.mocked(listClubs)
      .mockRejectedValueOnce(new ClubsApiError("Couldn't load clubs."))
      .mockResolvedValueOnce({ items: [IKOYI], nextCursor: null });
    renderModal(USER);
    fireEvent.click(screen.getByRole("button", { name: "Choose a club" }));
    expect(await screen.findByRole("alert")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ikoyi Rovers")).not.toBeNull();
  });

  it("Cancel closes the picker and changes nothing", async () => {
    vi.mocked(listClubs).mockResolvedValue({ items: [IKOYI], nextCursor: null });
    renderModal(USER);
    fireEvent.click(screen.getByRole("button", { name: "Choose a club" }));
    await screen.findByText("Ikoyi Rovers");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("preferred-club-picker")).toBeNull();
    expect(screen.getByTestId("preferred-club-empty")).not.toBeNull();
  });
});

describe("what Save sends", () => {
  it("a picked club goes as preferredClubId, never as free text", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [IKOYI], nextCursor: null });
    renderModal(USER);
    fireEvent.click(screen.getByRole("button", { name: "Choose a club" }));
    fireEvent.click(await screen.findByRole("button", { name: "Choose Ikoyi Rovers" }));
    save();
    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1));
    const body = vi.mocked(updateUser).mock.calls[0][2];
    expect(body).toMatchObject({ preferredClubId: "c1" });
    expect(body).not.toHaveProperty("preferredClub");
  });

  it("removing the chosen club sends null", async () => {
    renderModal({ ...USER, preferredClubPage: { id: "c1", name: "Ikoyi Rovers", logoUrl: null } });
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getByTestId("preferred-club-empty")).not.toBeNull();
    save();
    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateUser).mock.calls[0][2]).toMatchObject({ preferredClubId: null });
  });

  it("removing legacy text sends null (the server clears the text), and the text is gone from the field at once", async () => {
    renderModal({ ...USER, preferredClub: "Some Local Side" });
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.queryByText(/Some Local Side/)).toBeNull();
    save();
    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateUser).mock.calls[0][2]).toMatchObject({ preferredClubId: null });
  });

  it("choosing the club already chosen sends nothing for the club", async () => {
    vi.mocked(listClubs).mockResolvedValueOnce({ items: [IKOYI], nextCursor: null });
    renderModal({ ...USER, preferredClubPage: { id: "c1", name: "Ikoyi Rovers", logoUrl: null } });
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    fireEvent.click(await screen.findByRole("button", { name: "Choose Ikoyi Rovers" }));
    save();
    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateUser).mock.calls[0][2]).not.toHaveProperty("preferredClubId");
  });
});
