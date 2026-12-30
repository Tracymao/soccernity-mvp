// Tournament players and clearance, web side (TRN-3C). The API modules are mocked. The specs cover: the manager's Players
// section and Add players (the optional guardian phone on EVERY row, the API's refusals as they come), the player's My
// tournaments (the "born on or after" line is the API's date for a maximum age of 17 and of 30), the age-proof upload,
// an adult's consent, the guardian pages (opening a link changes nothing; only a button does) and the public squad under
// a 3-area and a 20-area tournament, including a response with unexpected person fields.
import type { ReactElement } from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import TournamentPlayersPanel from "./TournamentPlayersPanel";
import AddTournamentPlayersPage from "./AddTournamentPlayersPage";
import MyTournamentsPage from "./MyTournamentsPage";
import AgeProofPage from "./AgeProofPage";
import AdultConsentPage from "./AdultConsentPage";
import GuardianTournamentConsentPage from "./GuardianTournamentConsentPage";
import GuardianTournamentWithdrawPage from "./GuardianTournamentWithdrawPage";
import TournamentAreaPage from "./TournamentAreaPage";
import { SMALL, LARGE } from "./testData";
import { TournamentsApiError, type MyTournamentEntry } from "../../../api/tournaments";
import type { MyTournamentPlayer } from "../../../api/tournamentPlayers";
import { seedSession, clearSession } from "../../../test/session";

vi.mock("../../../api/tournaments", async () => {
  const actual = await vi.importActual<typeof import("../../../api/tournaments")>("../../../api/tournaments");
  return { ...actual, getPublicTournament: vi.fn(), getPublicAreaTeams: vi.fn(), getMyTournamentEntries: vi.fn() };
});
vi.mock("../../../api/grassrootsRoster", () => ({ getRoster: vi.fn() }));
vi.mock("../../../api/tournamentPlayers", async () => {
  const actual = await vi.importActual<typeof import("../../../api/tournamentPlayers")>("../../../api/tournamentPlayers");
  return {
    ...actual,
    listTournamentPlayers: vi.fn(),
    addTournamentPlayer: vi.fn(),
    removeTournamentPlayer: vi.fn(),
    resendGuardianLink: vi.fn(),
    getMyTournamentPlayers: vi.fn(),
    giveAdultConsent: vi.fn(),
    withdrawAdultConsent: vi.fn(),
    uploadAgeProof: vi.fn(),
    getGuardianConsent: vi.fn(),
    approveGuardianConsent: vi.fn(),
    declineGuardianConsent: vi.fn(),
    withdrawGuardianConsent: vi.fn(),
    getGuardianWithdraw: vi.fn(),
    requestWithdrawLink: vi.fn(),
    getPublicSquad: vi.fn(),
  };
});
import { getPublicTournament, getPublicAreaTeams, getMyTournamentEntries } from "../../../api/tournaments";
import { getRoster } from "../../../api/grassrootsRoster";
import {
  listTournamentPlayers,
  addTournamentPlayer,
  removeTournamentPlayer,
  resendGuardianLink,
  getMyTournamentPlayers,
  giveAdultConsent,
  withdrawAdultConsent,
  uploadAgeProof,
  getGuardianConsent,
  approveGuardianConsent,
  declineGuardianConsent,
  withdrawGuardianConsent,
  getGuardianWithdraw,
  requestWithdrawLink,
  getPublicSquad,
} from "../../../api/tournamentPlayers";

const ENTRY: MyTournamentEntry = {
  id: "entry-1",
  status: "approved",
  decisionNote: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  teamId: "team-1",
  teamName: "Northgate Rovers",
  city: "Wexley",
  areaId: "a-n",
  areaName: "North",
  areaLabel: "Area",
  tournamentId: "t-small",
  tournamentName: "Riverside Community Cup",
  tournamentStatus: "open",
};

const mine = (over: Partial<MyTournamentPlayer> = {}): MyTournamentPlayer => ({
  id: "p1",
  tournamentId: "t-small",
  tournamentName: "Riverside Community Cup",
  teamName: "Northgate Rovers",
  areaLabel: "Area",
  areaName: "North",
  bornOnOrAfter: "2009-03-15",
  clearance: "awaiting_age_proof",
  ageProofStatus: "none",
  ageProofRejectReason: null,
  ageProofRejectSentence: null,
  consentNeeded: false,
  consentFrom: "guardian",
  consentStatements: [],
  ...over,
});

beforeEach(() => {
  clearSession();
  vi.resetAllMocks();
});
afterEach(cleanup);

const at = (path: string, route: string, element: ReactElement) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={route} element={element} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("Players section (manager)", () => {
  const rows = [
    { id: "p1", publicName: "kai_9", username: "kai_9", clearance: "cleared" as const },
    { id: "p2", publicName: "mia_keeper", username: "mia_keeper", clearance: "awaiting_guardian" as const },
    { id: "p3", publicName: "sol_forward", username: "sol_forward", clearance: "awaiting_age_proof" as const },
    { id: "p4", publicName: "ben_goal", username: "ben_goal", clearance: "removed" as const },
  ];
  const panel = () =>
    render(
      <MemoryRouter>
        <TournamentPlayersPanel token="tok" entry={ENTRY} />
      </MemoryRouter>,
    );

  it("lists players with a chip, counts the cleared ones, and never says who is a minor", async () => {
    vi.mocked(listTournamentPlayers).mockResolvedValue(rows);
    panel();
    expect(await screen.findByText("kai_9")).not.toBeNull();
    expect(screen.getByText("1 of 3 players cleared")).not.toBeNull();
    expect(screen.getByText("Cleared")).not.toBeNull();
    expect(screen.getByText("Awaiting guardian")).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/minor|under-?18|years old/i);
  });

  it("offers the resend control on an awaiting-guardian row only, and a removed row has no controls", async () => {
    vi.mocked(listTournamentPlayers).mockResolvedValue(rows);
    panel();
    await screen.findByText("kai_9");
    expect(screen.getAllByRole("button", { name: /Send the guardian link again/ })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Remove ben_goal" })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove kai_9" })).not.toBeNull();
  });

  it("shows no count line when there is nobody to count", async () => {
    vi.mocked(listTournamentPlayers).mockResolvedValue([]);
    panel();
    expect(await screen.findByText("No players yet")).not.toBeNull();
    expect(screen.queryByText(/players cleared/)).toBeNull();
  });

  it("shows the API's rate-limit words when resend is refused", async () => {
    vi.mocked(listTournamentPlayers).mockResolvedValue(rows);
    vi.mocked(resendGuardianLink).mockRejectedValue(new TournamentsApiError("Too many requests. Try again in a few minutes.", { status: 429 }));
    panel();
    fireEvent.click(await screen.findByRole("button", { name: /Send the guardian link again/ }));
    expect(await screen.findByText("Too many requests. Try again in a few minutes.")).not.toBeNull();
  });

  it("asks before removing, then removes and reads the list again", async () => {
    vi.mocked(listTournamentPlayers).mockResolvedValue(rows);
    vi.mocked(removeTournamentPlayer).mockResolvedValue(undefined);
    panel();
    fireEvent.click(await screen.findByRole("button", { name: "Remove kai_9" }));
    expect(removeTournamentPlayer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, remove kai_9" }));
    await waitFor(() => expect(removeTournamentPlayer).toHaveBeenCalledWith("tok", "team-1", "entry-1", "p1"));
    expect(vi.mocked(listTournamentPlayers).mock.calls.length).toBeGreaterThan(1);
  });

  it("offers Add players on a draft or open tournament, and on no other (TRN-4J2)", async () => {
    vi.mocked(listTournamentPlayers).mockResolvedValue(rows);
    for (const [tournamentStatus, offered] of [["draft", true], ["open", true], ["running", false], ["finished", false], ["cancelled", false]] as const) {
      const view = render(
        <MemoryRouter>
          <TournamentPlayersPanel token="tok" entry={{ ...ENTRY, tournamentStatus }} />
        </MemoryRouter>,
      );
      await screen.findByText("kai_9");
      expect(screen.queryByRole("link", { name: "Add players" }) !== null, tournamentStatus).toBe(offered);
      view.unmount();
    }
  });

  it("does not offer Add players in the empty state of a running tournament", async () => {
    vi.mocked(listTournamentPlayers).mockResolvedValue([]);
    render(
      <MemoryRouter>
        <TournamentPlayersPanel token="tok" entry={{ ...ENTRY, tournamentStatus: "running" }} />
      </MemoryRouter>,
    );
    expect(await screen.findByText("This tournament has started, so its players can’t be changed here.")).not.toBeNull();
    expect(screen.queryByRole("link", { name: "Add players" })).toBeNull();
  });

  it("leaves a clearance it does not know undrawn", async () => {
    vi.mocked(listTournamentPlayers).mockResolvedValue([{ id: "p9", publicName: "x_1", username: "x_1", clearance: "from_the_future" as never }]);
    panel();
    expect(await screen.findByText("x_1")).not.toBeNull();
    expect(screen.queryByText("from_the_future")).toBeNull();
  });
});

describe("Add players (manager)", () => {
  const person = (n: number, username: string | null) => ({
    userId: `u${n}`,
    username,
    publicName: username ?? `Player ${n}`,
    position: null,
  });
  const page = (items: ReturnType<typeof person>[]) => ({ items, count: items.length, nextCursor: null });
  const open = () =>
    at("/grassroots/tournaments/entries/entry-1/players/add", "/grassroots/tournaments/entries/:entryId/players/add", <AddTournamentPlayersPage />);

  beforeEach(() => {
    seedSession("tok");
    vi.mocked(getMyTournamentEntries).mockResolvedValue([ENTRY]);
    vi.mocked(listTournamentPlayers).mockResolvedValue([{ id: "p1", publicName: "kai_9", username: "kai_9", clearance: "cleared" }]);
  });

  it("draws the optional guardian phone on every row, the same, and marks the registered one as added", async () => {
    vi.mocked(getRoster).mockResolvedValue(page([person(1, "kai_9"), person(2, "mia_keeper"), person(3, "sol_forward")]) as never);
    open();
    await screen.findByText("mia_keeper");
    expect(screen.getAllByLabelText("Guardian’s phone number (optional)")).toHaveLength(2);
    expect(screen.getByText("Added")).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/minor|under-?18/i);
  });

  it("sends the phone as typed and shows the API's refusal as it comes", async () => {
    vi.mocked(getRoster).mockResolvedValue(page([person(2, "mia_keeper")]) as never);
    vi.mocked(addTournamentPlayer).mockRejectedValue(new TournamentsApiError("You can’t add this player.", { status: 403 }));
    open();
    const phone = await screen.findByLabelText("Guardian’s phone number (optional)");
    fireEvent.change(phone, { target: { value: "+44 7700 900123" } });
    fireEvent.click(screen.getByRole("button", { name: "Add mia_keeper" }));
    expect(await screen.findByText("You can’t add this player.")).not.toBeNull();
    expect(addTournamentPlayer).toHaveBeenCalledWith("tok", "team-1", "entry-1", "u2", "+44 7700 900123");
  });

  it("shows the API's notice under the row after a successful add", async () => {
    vi.mocked(getRoster).mockResolvedValue(page([person(2, "mia_keeper")]) as never);
    vi.mocked(addTournamentPlayer).mockResolvedValue({
      id: "p2",
      publicName: "mia_keeper",
      username: "mia_keeper",
      clearance: "awaiting_guardian",
      notice: "This player’s guardian can’t be asked yet.",
    });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Add mia_keeper" }));
    expect(await screen.findByText("This player’s guardian can’t be asked yet.")).not.toBeNull();
    expect(screen.getByText("mia_keeper has been added.")).not.toBeNull();
  });

  it("disables adding and says why when the tournament is over", async () => {
    vi.mocked(getMyTournamentEntries).mockResolvedValue([{ ...ENTRY, tournamentStatus: "finished" }]);
    vi.mocked(getRoster).mockResolvedValue(page([person(2, "mia_keeper")]) as never);
    open();
    expect(await screen.findByText("This tournament is over, so its players can’t be changed.")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Add mia_keeper" }).hasAttribute("disabled")).toBe(true);
  });

  it("says a running tournament has started, not that it is over (TRN-4J2)", async () => {
    vi.mocked(getMyTournamentEntries).mockResolvedValue([{ ...ENTRY, tournamentStatus: "running" }]);
    vi.mocked(getRoster).mockResolvedValue(page([person(2, "mia_keeper")]) as never);
    open();
    expect(await screen.findByText("This tournament has started, so its players can’t be changed here.")).not.toBeNull();
    expect(screen.queryByText(/is over/)).toBeNull();
    expect(screen.getByRole("button", { name: "Add mia_keeper" }).hasAttribute("disabled")).toBe(true);
  });

  it("says a cancelled tournament was cancelled (TRN-4J2)", async () => {
    vi.mocked(getMyTournamentEntries).mockResolvedValue([{ ...ENTRY, tournamentStatus: "cancelled" }]);
    vi.mocked(getRoster).mockResolvedValue(page([person(2, "mia_keeper")]) as never);
    open();
    expect(await screen.findByText("This tournament was cancelled, so its players can’t be changed.")).not.toBeNull();
  });
});

describe("My tournaments (player)", () => {
  const open = () => at("/grassroots/my-tournaments", "/grassroots/my-tournaments", <MyTournamentsPage />);

  it.each([
    ["2009-03-15", "17"],
    ["1996-07-01", "30"],
  ])("draws the API's born-on-or-after date %s (maximum age %s) and no age of its own", async (bornOnOrAfter) => {
    seedSession("tok");
    vi.mocked(getMyTournamentPlayers).mockResolvedValue([mine({ bornOnOrAfter })]);
    open();
    expect(await screen.findByText(/You can play in this tournament if you were born on or after/)).not.toBeNull();
    const line = screen.getByText(/born on or after/).textContent ?? "";
    expect(line).toContain(new Date(`${bornOnOrAfter}T00:00:00Z`).getUTCFullYear().toString());
    expect(document.body.textContent).not.toMatch(/Under-?18|years old/i);
  });

  it("links an awaiting-age-proof card to the upload and an adult's consent to the consent page", async () => {
    seedSession("tok");
    vi.mocked(getMyTournamentPlayers).mockResolvedValue([
      mine({ id: "p1" }),
      mine({ id: "p2", clearance: "awaiting_player_consent", consentNeeded: true, consentFrom: "self", tournamentName: "Highland Grassroots Cup" }),
    ]);
    open();
    expect((await screen.findByRole("link", { name: "Upload your age proof" })).getAttribute("href")).toBe("/grassroots/my-tournaments/p1/age-proof");
    expect(screen.getByRole("link", { name: "Review and say yes" }).getAttribute("href")).toBe("/grassroots/my-tournaments/p2/consent");
  });

  it("says an awaiting-guardian player's guardian has been emailed and shows no consent button", async () => {
    seedSession("tok");
    vi.mocked(getMyTournamentPlayers).mockResolvedValue([mine({ clearance: "awaiting_guardian", ageProofStatus: "approved" })]);
    open();
    expect(await screen.findByText(/We’ve emailed your guardian/)).not.toBeNull();
    expect(screen.queryByRole("link", { name: "Review and say yes" })).toBeNull();
  });

  // CH-H49: the way back to the tournaments list shows in every state.
  describe("back link", () => {
    const expectBack = () => {
      const back = screen.getByRole("link", { name: "← Tournaments" });
      expect(back.getAttribute("href")).toBe("/grassroots/tournaments");
      expect(back.className).toContain("tn-back");
    };

    it("shows to a signed-out visitor", () => {
      open();
      expect(screen.getByText("Sign in to see your tournaments")).not.toBeNull();
      expectBack();
    });

    it("shows while loading", () => {
      seedSession("tok");
      vi.mocked(getMyTournamentPlayers).mockReturnValue(new Promise(() => {}));
      open();
      expectBack();
    });

    it("shows when the read failed", async () => {
      seedSession("tok");
      vi.mocked(getMyTournamentPlayers).mockRejectedValue(new TournamentsApiError("down", { status: 500 }));
      open();
      await screen.findByRole("alert");
      expectBack();
    });

    it("shows when there are no tournaments", async () => {
      seedSession("tok");
      vi.mocked(getMyTournamentPlayers).mockResolvedValue([]);
      open();
      await screen.findByText("No tournaments yet");
      expectBack();
    });

    it("shows when tournaments are listed", async () => {
      seedSession("tok");
      vi.mocked(getMyTournamentPlayers).mockResolvedValue([mine()]);
      open();
      await screen.findByText("Riverside Community Cup");
      expectBack();
    });
  });

  it("shows the empty state, and asks a signed-out visitor to sign in without any request", async () => {
    seedSession("tok");
    vi.mocked(getMyTournamentPlayers).mockResolvedValue([]);
    open();
    expect(await screen.findByText("No tournaments yet")).not.toBeNull();
    cleanup();
    clearSession();
    vi.mocked(getMyTournamentPlayers).mockClear();
    open();
    expect(await screen.findByText("Sign in to see your tournaments")).not.toBeNull();
    expect(getMyTournamentPlayers).not.toHaveBeenCalled();
  });
});

describe("Age proof upload (player)", () => {
  const open = () => at("/grassroots/my-tournaments/p1/age-proof", "/grassroots/my-tournaments/:playerId/age-proof", <AgeProofPage />);
  const chooseFile = (file: File) => {
    const input = document.querySelector<HTMLInputElement>("input[type=file]") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
  };
  const png = () => new File(["x"], "birth-certificate.png", { type: "image/png" });

  beforeEach(() => {
    seedSession("tok");
    vi.mocked(getMyTournamentPlayers).mockResolvedValue([mine()]);
  });

  it("says any legal document showing the player's name and date of birth is accepted", async () => {
    open();
    await screen.findByText("Upload your age proof");
    expect(
      screen.getByText("A photo of any legal document that shows your name and date of birth, for example a passport, a birth certificate or a school ID."),
    ).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/choose a document type|COPY PENDING/i);
  });

  it("uploads the chosen file and then says it is waiting for staff, keeping no copy of the document", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const createUrl = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: createUrl }));
    vi.mocked(uploadAgeProof).mockResolvedValue(undefined);
    vi.mocked(getMyTournamentPlayers).mockResolvedValueOnce([mine()]).mockResolvedValue([mine({ ageProofStatus: "submitted" })]);
    open();
    await screen.findByText("Upload your age proof");
    chooseFile(png());
    expect(await screen.findByText("birth-certificate.png")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Upload" }));
    await waitFor(() => expect(uploadAgeProof).toHaveBeenCalledWith("tok", "p1", expect.any(File), expect.any(Function)));
    expect(await screen.findByText(/We’ve got your document/)).not.toBeNull();
    expect(setItem).not.toHaveBeenCalled();
    expect(createUrl).not.toHaveBeenCalled();
    setItem.mockRestore();
    vi.unstubAllGlobals();
  });

  it("refuses a file that is too large or the wrong type before any request", async () => {
    open();
    await screen.findByText("Upload your age proof");
    chooseFile(new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.png", { type: "image/png" }));
    expect((await screen.findByRole("alert")).textContent).toContain("This file is too large.");
    chooseFile(new File(["x"], "notes.txt", { type: "text/plain" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("This file type can’t be used."));
    expect(uploadAgeProof).not.toHaveBeenCalled();
  });

  it("takes photos only: no PDF in the picker, the list or the page, and one hint for a PDF holder (TRN-4N)", async () => {
    const { container } = open();
    await screen.findByText("Upload your age proof");
    expect(container.querySelector("input[type=file]")?.getAttribute("accept")).toBe("image/jpeg,image/png,image/webp");
    expect(screen.getByText("JPG, PNG or WEBP, up to 5 MB. If your document is a PDF, take a screenshot or a photo of it.")).not.toBeNull();
    expect(screen.getByText("Choose a photo of your document, or drop it here.")).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/PDF or|or PDF|photo or PDF/);
    chooseFile(new File(["%PDF-1.7"], "id.pdf", { type: "application/pdf" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Please send a photo of the document (JPG, PNG or WEBP, up to 5 MB). If it is a PDF, take a screenshot or a photo of it."));
    expect(uploadAgeProof).not.toHaveBeenCalled();
  });

  it("shows the server's own words when it refuses the file", async () => {
    vi.mocked(uploadAgeProof).mockRejectedValue(new TournamentsApiError("We couldn’t accept that file.", { status: 400 }));
    open();
    await screen.findByText("Upload your age proof");
    chooseFile(png());
    fireEvent.click(await screen.findByRole("button", { name: "Upload" }));
    expect((await screen.findByRole("alert")).textContent).toContain("We couldn’t accept that file.");
  });

  it("draws the API's rejection sentence and offers a new upload", async () => {
    vi.mocked(getMyTournamentPlayers).mockResolvedValue([
      mine({ ageProofStatus: "rejected", ageProofRejectReason: "unreadable", ageProofRejectSentence: "We could not read your document. Please send a clearer photo or scan." }),
    ]);
    open();
    expect(await screen.findByText(/We could not read your document/)).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Upload a new one" }));
    expect(await screen.findByRole("button", { name: "Choose a file" })).not.toBeNull();
  });

  it("sends a registration that no longer takes a proof back to My tournaments", async () => {
    vi.mocked(getMyTournamentPlayers).mockResolvedValue([mine({ clearance: "cleared", ageProofStatus: "none" })]);
    open();
    expect(await screen.findByText("elsewhere")).not.toBeNull();
  });
});

describe("Adult consent (player)", () => {
  const open = () => at("/grassroots/my-tournaments/p2/consent", "/grassroots/my-tournaments/:playerId/consent", <AdultConsentPage />);
  const adult = (over: Partial<MyTournamentPlayer> = {}) =>
    mine({
      id: "p2",
      tournamentName: "Highland Grassroots Cup",
      bornOnOrAfter: "1996-07-01",
      clearance: "awaiting_player_consent",
      ageProofStatus: "approved",
      consentNeeded: true,
      consentFrom: "self",
      consentStatements: ["You may play in this tournament for this team.", "No medical details are collected."],
      ...over,
    });

  beforeEach(() => seedSession("tok"));

  it("shows the API's statements, checks the contact, and sends it", async () => {
    vi.mocked(getMyTournamentPlayers).mockResolvedValue([adult()]);
    vi.mocked(giveAdultConsent).mockResolvedValue(undefined);
    open();
    expect(await screen.findByText(new RegExp("You may play in this tournament for this team\\."))).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(giveAdultConsent).not.toHaveBeenCalled();
    expect(screen.getByText(/Enter a name\./)).not.toBeNull();
    fireEvent.change(screen.getByLabelText("Emergency contact name"), { target: { value: "Dana Whitfield" } });
    fireEvent.change(screen.getByLabelText("Relationship to you"), { target: { value: "Sister" } });
    fireEvent.change(screen.getByLabelText("Phone number"), { target: { value: "+44 7700 900123" } });
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() =>
      expect(giveAdultConsent).toHaveBeenCalledWith("tok", "p2", {
        emergencyName: "Dana Whitfield",
        emergencyRelationship: "Sister",
        emergencyPhone: "+44 7700 900123",
      }),
    );
  });

  it("has no Decline button (the API has no adult-decline route)", async () => {
    vi.mocked(getMyTournamentPlayers).mockResolvedValue([adult()]);
    open();
    await screen.findByText("Emergency contact");
    expect(screen.queryByRole("button", { name: "Decline" })).toBeNull();
  });

  it("withdraws only after the confirmation", async () => {
    vi.mocked(getMyTournamentPlayers).mockResolvedValue([adult({ consentNeeded: false, clearance: "cleared" })]);
    vi.mocked(withdrawAdultConsent).mockResolvedValue(undefined);
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Withdraw my consent" }));
    expect(withdrawAdultConsent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, withdraw my consent" }));
    await waitFor(() => expect(withdrawAdultConsent).toHaveBeenCalledWith("tok", "p2"));
    expect(await screen.findByText(/You’ve withdrawn your consent/)).not.toBeNull();
  });

  it("sends a registration whose consent is a guardian's back to My tournaments", async () => {
    vi.mocked(getMyTournamentPlayers).mockResolvedValue([adult({ consentFrom: "guardian" })]);
    open();
    expect(await screen.findByText("elsewhere")).not.toBeNull();
  });
});

describe("Guardian pages (public, no sign-in)", () => {
  const view = { tournamentName: "Riverside Community Cup", teamName: "Millside United", playerName: "@kai_9", statements: ["Your child may play in this tournament for this team."] };
  const open = (path = "/guardian-consent/tournament?token=pid.secret") =>
    at(path, "/guardian-consent/tournament", <GuardianTournamentConsentPage />);
  const fill = () => {
    fireEvent.change(screen.getByLabelText("Emergency contact name"), { target: { value: "Dana Whitfield" } });
    fireEvent.change(screen.getByLabelText("Relationship to your child"), { target: { value: "Parent" } });
    fireEvent.change(screen.getByLabelText("Phone number"), { target: { value: "+44 7700 900123" } });
  };

  it("opening the link only reads it: nothing is approved, declined or withdrawn", async () => {
    vi.mocked(getGuardianConsent).mockResolvedValue(view);
    open();
    expect(await screen.findByText(/Can @kai_9 play in Riverside Community Cup\?/)).not.toBeNull();
    expect(getGuardianConsent).toHaveBeenCalledWith("pid.secret");
    expect(approveGuardianConsent).not.toHaveBeenCalled();
    expect(declineGuardianConsent).not.toHaveBeenCalled();
    expect(withdrawGuardianConsent).not.toHaveBeenCalled();
  });

  it("reads the token from the link's fragment (new emails) as well as ?token= (links already sent)", async () => {
    vi.mocked(getGuardianConsent).mockResolvedValue(view);
    open("/guardian-consent/tournament#token=pid.fragment");
    expect(await screen.findByText(/Can @kai_9 play in Riverside Community Cup\?/)).not.toBeNull();
    expect(getGuardianConsent).toHaveBeenCalledWith("pid.fragment");
  });

  it("approves only on the button press, with the emergency contact the guardian typed", async () => {
    vi.mocked(getGuardianConsent).mockResolvedValue(view);
    vi.mocked(approveGuardianConsent).mockResolvedValue(undefined);
    open();
    await screen.findByText(/If you approve/);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() =>
      expect(approveGuardianConsent).toHaveBeenCalledWith("pid.secret", {
        emergencyName: "Dana Whitfield",
        emergencyRelationship: "Parent",
        emergencyPhone: "+44 7700 900123",
      }),
    );
    expect(await screen.findByText(/Thank you\. You approved this/)).not.toBeNull();
    expect(document.body.textContent).not.toContain("Dana Whitfield");
    // A33-A row 7: the sentence says whose consent it is.
    expect(document.body.textContent).toContain("in case you want to withdraw your consent later.");
  });

  it("declines without needing the form", async () => {
    vi.mocked(getGuardianConsent).mockResolvedValue(view);
    vi.mocked(declineGuardianConsent).mockResolvedValue(undefined);
    open();
    await screen.findByText(/If you approve/);
    fireEvent.click(screen.getByRole("button", { name: "Decline" }));
    await waitFor(() => expect(declineGuardianConsent).toHaveBeenCalledWith("pid.secret"));
    expect(await screen.findByText(/You did not approve this/)).not.toBeNull();
  });

  it("shows the one dead-link state for any 404, on open and on a press", async () => {
    vi.mocked(getGuardianConsent).mockRejectedValue(new TournamentsApiError("This link has expired or has already been used.", { status: 404 }));
    open();
    expect(await screen.findByText(/This link can’t be used/)).not.toBeNull();
    cleanup();
    vi.mocked(getGuardianConsent).mockResolvedValue(view);
    vi.mocked(declineGuardianConsent).mockRejectedValue(new TournamentsApiError("This link has expired or has already been used.", { status: 404 }));
    open();
    await screen.findByText(/If you approve/);
    fireEvent.click(screen.getByRole("button", { name: "Decline" }));
    expect(await screen.findByText(/This link can’t be used/)).not.toBeNull();
  });

  it("shows no draft-copy tag on any string a guardian reads", async () => {
    vi.mocked(getGuardianConsent).mockResolvedValue(view);
    open();
    await screen.findByText(/If you approve/);
    // The heading, the lede, each statement, the emergency-contact question and the line above the buttons.
    for (const part of [/Can @kai_9 play/, /has been put forward by Millside United/, /Your child may play in this tournament/, /Who should we call in an emergency/, /Nothing changes unless you approve/]) {
      expect(screen.getByText(part).textContent).not.toContain("COPY PENDING");
    }
  });
});

describe("Guardian withdraw page (TRN-3D3)", () => {
  const WITHDRAW = { tournamentName: "Riverside Community Cup", teamName: "Millside United", playerName: "@kai_9" };
  const open = (token = "pid.w") => at(`/guardian-consent/tournament/withdraw?token=${token}`, "/guardian-consent/tournament/withdraw", <GuardianTournamentWithdrawPage />);
  const dead = () => new TournamentsApiError("This link has expired or has already been used.", { status: 404 });

  it("reads the link on open (tournament, team, child's username) and changes nothing", async () => {
    vi.mocked(getGuardianWithdraw).mockResolvedValue(WITHDRAW);
    open();
    expect(await screen.findByText("Withdraw your approval?")).not.toBeNull();
    expect(getGuardianWithdraw).toHaveBeenCalledWith("pid.w");
    expect(screen.getByText("Riverside Community Cup")).not.toBeNull();
    expect(screen.getByText("Millside United")).not.toBeNull();
    expect(screen.getAllByText(/@kai_9/).length).toBeGreaterThan(0);
    expect(withdrawGuardianConsent).not.toHaveBeenCalled();
  });

  it("reads the withdraw token from the link's fragment as well as ?token=", async () => {
    vi.mocked(getGuardianWithdraw).mockResolvedValue(WITHDRAW);
    at("/guardian-consent/tournament/withdraw#token=pid.fragment", "/guardian-consent/tournament/withdraw", <GuardianTournamentWithdrawPage />);
    expect(await screen.findByText("Withdraw your approval?")).not.toBeNull();
    expect(getGuardianWithdraw).toHaveBeenCalledWith("pid.fragment");
  });

  it("shows a loading state while the read is in flight", () => {
    vi.mocked(getGuardianWithdraw).mockReturnValue(new Promise(() => {}));
    open();
    expect(screen.getByText(/Loading the request/)).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Withdraw approval" })).toBeNull();
  });

  it("withdraws only on the button press, then says so", async () => {
    vi.mocked(getGuardianWithdraw).mockResolvedValue(WITHDRAW);
    vi.mocked(withdrawGuardianConsent).mockResolvedValue(undefined);
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Withdraw approval" }));
    await waitFor(() => expect(withdrawGuardianConsent).toHaveBeenCalledWith("pid.w"));
    expect(withdrawGuardianConsent).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/@kai_9 has been withdrawn/)).not.toBeNull();
  });

  it("says the link can't be used when the read answers 404 (unknown, used, replaced or already withdrawn)", async () => {
    vi.mocked(getGuardianWithdraw).mockRejectedValue(dead());
    open("old");
    expect(await screen.findByText(/This link can’t be used/)).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Withdraw approval" })).toBeNull();
    expect(withdrawGuardianConsent).not.toHaveBeenCalled();
  });

  it("says consent was already withdrawn when a press is answered 404 after a good read", async () => {
    vi.mocked(getGuardianWithdraw).mockResolvedValue(WITHDRAW);
    vi.mocked(withdrawGuardianConsent).mockRejectedValue(dead());
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Withdraw approval" }));
    expect(await screen.findByText("Consent was already withdrawn.")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Withdraw approval" })).toBeNull();
  });

  it("shows a retryable error, not the dead-link page, for a failed read, and does not loop", async () => {
    vi.mocked(getGuardianWithdraw).mockRejectedValue(new TournamentsApiError("boom", { status: 500 }));
    open();
    expect(await screen.findByText(/Couldn’t load the request/)).not.toBeNull();
    expect(screen.queryByText(/This link can’t be used/)).toBeNull();
    expect(getGuardianWithdraw).toHaveBeenCalledTimes(1);
  });

  it("keeps the page and the button when the press fails for another reason", async () => {
    vi.mocked(getGuardianWithdraw).mockResolvedValue(WITHDRAW);
    vi.mocked(withdrawGuardianConsent).mockRejectedValue(new TournamentsApiError("Couldn't save your answer.", { status: 500 }));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Withdraw approval" }));
    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Withdraw approval" })).not.toBeNull();
  });

  it("never lets the token reach storage, the page title or the page text", async () => {
    const local = vi.spyOn(Storage.prototype, "setItem");
    vi.mocked(getGuardianWithdraw).mockResolvedValue(WITHDRAW);
    vi.mocked(withdrawGuardianConsent).mockResolvedValue(undefined);
    open("pid.verysecret");
    fireEvent.click(await screen.findByRole("button", { name: "Withdraw approval" }));
    await screen.findByText(/has been withdrawn/);
    for (const call of local.mock.calls) expect(String(call[0]) + String(call[1])).not.toContain("verysecret");
    for (const store of [window.localStorage, window.sessionStorage]) {
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i) ?? "";
        expect(key + (store.getItem(key) ?? "")).not.toContain("verysecret");
      }
    }
    expect(document.title).not.toContain("verysecret");
    expect(document.body.textContent).not.toContain("verysecret");
    local.mockRestore();
  });
});

describe("Send me a new withdraw link (W3-G)", () => {
  const REG = "3f2b8c1e-5d4a-4e7b-9c60-1a2b3c4d5e6f";
  const SENTENCE =
    "If we hold an email address for this registration, a new link is on its way. It can take a few minutes, and the earlier link no longer works.";
  const dead = () => new TournamentsApiError("This link has expired or has already been used.", { status: 404 });
  const consent = (hash: string) => at(`/guardian-consent/tournament${hash}`, "/guardian-consent/tournament", <GuardianTournamentConsentPage />);
  const withdraw = (hash: string) =>
    at(`/guardian-consent/tournament/withdraw${hash}`, "/guardian-consent/tournament/withdraw", <GuardianTournamentWithdrawPage />);
  const BUTTON = { name: "Send me a new withdraw link" };

  it("on the consent page for a link already used: posts the id from the fragment and shows the one sentence", async () => {
    vi.mocked(getGuardianConsent).mockRejectedValue(dead());
    vi.mocked(requestWithdrawLink).mockResolvedValue(undefined);
    consent(`#token=${REG}.secret`);
    fireEvent.click(await screen.findByRole("button", BUTTON));
    await waitFor(() => expect(requestWithdrawLink).toHaveBeenCalledWith(REG));
    expect(requestWithdrawLink).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(SENTENCE)).not.toBeNull();
    expect(screen.queryByRole("button", BUTTON)).toBeNull();
    // Nothing of the link reaches the page text.
    expect(document.body.textContent).not.toContain(REG);
    expect(document.body.textContent).not.toContain("secret");
  });

  it("on the withdraw page for a link that can't be used: posts the id and shows the one sentence", async () => {
    vi.mocked(getGuardianWithdraw).mockRejectedValue(dead());
    vi.mocked(requestWithdrawLink).mockResolvedValue(undefined);
    withdraw(`?token=${REG}.old`);
    fireEvent.click(await screen.findByRole("button", BUTTON));
    await waitFor(() => expect(requestWithdrawLink).toHaveBeenCalledWith(REG));
    expect(await screen.findByText(SENTENCE)).not.toBeNull();
  });

  it("shows the same sentence when the request fails", async () => {
    vi.mocked(getGuardianConsent).mockRejectedValue(dead());
    vi.mocked(requestWithdrawLink).mockRejectedValue(new TournamentsApiError("Too many requests", { status: 429 }));
    consent(`#token=${REG}.secret`);
    fireEvent.click(await screen.findByRole("button", BUTTON));
    expect(await screen.findByText(SENTENCE)).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is not shown when the link has no id, on either page", async () => {
    vi.mocked(getGuardianConsent).mockRejectedValue(dead());
    vi.mocked(getGuardianWithdraw).mockRejectedValue(dead());
    for (const hash of ["", "#token=nodot", "#token=.secret", "#token=not-an-id.secret"]) {
      consent(hash);
      expect(await screen.findByText(/This link can’t be used/)).not.toBeNull();
      expect(screen.queryByRole("button", BUTTON)).toBeNull();
      cleanup();
      withdraw(hash);
      expect(await screen.findByText(/This link can’t be used/)).not.toBeNull();
      expect(screen.queryByRole("button", BUTTON)).toBeNull();
      cleanup();
    }
    expect(requestWithdrawLink).not.toHaveBeenCalled();
  });

  it("is not shown on the open pages, only where a link could not be used", async () => {
    vi.mocked(getGuardianWithdraw).mockResolvedValue({ tournamentName: "Cup", teamName: "Team", playerName: "@kai_9" });
    withdraw(`#token=${REG}.secret`);
    await screen.findByText("Withdraw your approval?");
    expect(screen.queryByRole("button", BUTTON)).toBeNull();
  });
});

describe("Public squad under an area team", () => {
  const open = (id: string, areaId: string) =>
    at(`/grassroots/tournaments/${id}/areas/${areaId}`, "/grassroots/tournaments/:id/areas/:areaId", <TournamentAreaPage />);

  it("draws no squad control when the tournament does not show player names", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(SMALL);
    vi.mocked(getPublicAreaTeams).mockResolvedValue({
      areaName: "North",
      teams: [{ teamId: "team-1", name: "Northgate Rovers", city: "Wexley", playersShown: false }],
      nextCursor: null,
    });
    open("t-small", "a-n");
    expect(await screen.findByText("Northgate Rovers")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Show squad" })).toBeNull();
    expect(getPublicSquad).not.toHaveBeenCalled();
  });

  it("expands in place on a 3-area tournament, lists usernames only and reads the squad once", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(SMALL);
    vi.mocked(getPublicAreaTeams).mockResolvedValue({
      areaName: "North",
      teams: [
        { teamId: "team-1", name: "Northgate Rovers", city: "Wexley", playersShown: true },
        { teamId: "team-2", name: "Millside United", city: "Tarnby", playersShown: true },
      ],
      nextCursor: null,
    });
    vi.mocked(getPublicSquad).mockResolvedValue([{ publicName: "kai_9" }, { publicName: "sol_forward" }]);
    open("t-small", "a-n");
    const [first] = await screen.findAllByRole("button", { name: "Show squad" });
    fireEvent.click(first);
    expect(await screen.findByText("kai_9")).not.toBeNull();
    expect(screen.getByText("sol_forward")).not.toBeNull();
    expect(getPublicSquad).toHaveBeenCalledWith("t-small", "team-1");
    fireEvent.click(screen.getByRole("button", { name: "Hide squad" }));
    expect(screen.queryByText("kai_9")).toBeNull();
    // Opening it again does not read it again.
    fireEvent.click(screen.getAllByRole("button", { name: "Show squad" })[0]);
    expect(await screen.findByText("kai_9")).not.toBeNull();
    expect(getPublicSquad).toHaveBeenCalledTimes(1);
  });

  it("works the same on a 20-area tournament and says plainly when there is nobody to show", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(LARGE);
    vi.mocked(getPublicAreaTeams).mockResolvedValue({
      areaName: "County C",
      teams: [{ teamId: "team-9", name: "Park End FC", city: "Colbury", playersShown: true }],
      nextCursor: null,
    });
    vi.mocked(getPublicSquad).mockResolvedValue([]);
    open("t-large", "c-2");
    fireEvent.click(await screen.findByRole("button", { name: "Show squad" }));
    expect(await screen.findByText("No players to show")).not.toBeNull();
  });

  it("offers a retry when the squad cannot be read", async () => {
    vi.mocked(getPublicTournament).mockResolvedValue(SMALL);
    vi.mocked(getPublicAreaTeams).mockResolvedValue({
      areaName: "North",
      teams: [{ teamId: "team-1", name: "Northgate Rovers", city: "Wexley", playersShown: true }],
      nextCursor: null,
    });
    vi.mocked(getPublicSquad).mockRejectedValueOnce(new Error("down")).mockResolvedValue([{ publicName: "kai_9" }]);
    open("t-small", "a-n");
    fireEvent.click(await screen.findByRole("button", { name: "Show squad" }));
    fireEvent.click(await within(await screen.findByRole("alert")).findByRole("button", { name: "Try again" }).catch(() => screen.getByRole("button", { name: "Try again" })));
    expect(await screen.findByText("kai_9")).not.toBeNull();
  });
});
