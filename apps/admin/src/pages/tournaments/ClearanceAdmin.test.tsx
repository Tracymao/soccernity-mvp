// Age proofs, Review, Players on an entry and the Show player names switch (TRN-3C). The API modules are mocked. The
// specs cover the role rules (a moderator and a superadmin review; an editor gets no tab and the "not allowed" card and no
// request; only a superadmin has the switch), the document viewer (loaded through the API's file route, its object URL
// revoked on leaving, nothing stored), the date of birth beside it, the API's 409 words, and responses that carry person
// fields the screens must not draw.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import AgeProofsQueuePage from "./AgeProofsQueuePage";
import AgeProofReviewPage from "./AgeProofReviewPage";
import EntryPlayersPage from "./EntryPlayersPage";
import TournamentListPage from "./TournamentListPage";
import TournamentDetailPage from "./TournamentDetailPage";
import {
  approveAgeProof,
  getAgeProof,
  getTournament,
  listAgeProofs,
  listEntryPlayers,
  listTournaments,
  rejectAgeProof,
  setPlayerNames,
  type AgeProofDetail,
  type TournamentDetail,
} from "../../api/tournaments";
import { AdminApiError, adminFetchBlob } from "../../api/adminClient";
import { useAdminAuth } from "../../auth/AdminAuthContext";
import { asItem, LARGE, SMALL } from "./testData";

vi.mock("../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn(), useOptionalAdminAuth: vi.fn() }));
vi.mock("../../api/adminClient", async (original) => ({
  ...(await original<typeof import("../../api/adminClient")>()),
  adminFetchBlob: vi.fn(),
}));
vi.mock("../../api/tournaments", async (original) => ({
  ...(await original<typeof import("../../api/tournaments")>()),
  listAgeProofs: vi.fn(),
  getAgeProof: vi.fn(),
  approveAgeProof: vi.fn(),
  rejectAgeProof: vi.fn(),
  setAsideAgeProof: vi.fn(),
  listEntryPlayers: vi.fn(),
  setPlayerNames: vi.fn(),
  listTournaments: vi.fn(),
  getTournament: vi.fn(),
}));

const COULD_NOT_SHOW = "We couldn’t show this document, so it can’t be approved. Try again, or reject it.";
const DOC_ALT = "Age proof document from kai_9";
// Approve waits until the browser has shown the document (TRN-4J1); jsdom never loads an image, so the specs say it did.
const showDocument = async () => fireEvent.load(await screen.findByAltText(DOC_ALT));
// Approve asks first: a tick-box in a small dialog, and only the dialog's own Approve sends the request.
const dialogApprove = () => within(screen.getByRole("dialog")).getByRole("button", { name: "Approve" });
const confirmApprove = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("checkbox"));
  fireEvent.click(dialogApprove());
};

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);

const item = (n: number, over: object = {}) => ({
  playerId: `p${n}`,
  publicName: `Player ${n}`,
  username: `player_${n}`,
  tournamentId: "t1",
  tournamentName: "Riverside Community Cup",
  teamName: "Millside United",
  status: "submitted" as const,
  submittedAt: "2026-12-01T09:05:00.000Z",
  removed: false,
  ...over,
});

const proof = (over: Partial<AgeProofDetail> = {}, maxAgeYears = 17): AgeProofDetail => ({
  playerId: "p1",
  publicName: "kai_9",
  username: "kai_9",
  accountName: "Jamie Carter",
  dateOfBirth: "2010-07-03",
  tournament: { id: "t1", name: "Riverside Community Cup", startDate: "2027-03-14", maxAgeYears },
  teamName: "Millside United",
  submittedAt: "2026-12-01T09:05:00.000Z",
  fileType: "image/png",
  ...over,
});

const page = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/tournaments" element={<TournamentListPage />} />
        <Route path="/tournaments/age-proofs" element={<AgeProofsQueuePage />} />
        <Route path="/tournaments/age-proofs/:playerId" element={<AgeProofReviewPage />} />
        <Route path="/tournaments/:id" element={<TournamentDetailPage />} />
        <Route path="/tournaments/:id/entries/:entryId/players" element={<EntryPlayersPage />} />
      </Routes>
    </MemoryRouter>,
  );

const created: string[] = [];
const revoked: string[] = [];

beforeEach(() => {
  as("moderator");
  created.length = 0;
  revoked.length = 0;
  let n = 0;
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: vi.fn(() => {
        const url = `blob:doc-${++n}`;
        created.push(url);
        return url;
      }),
      revokeObjectURL: vi.fn((url: string) => revoked.push(url)),
    }),
  );
  vi.mocked(listTournaments).mockResolvedValue({ items: [asItem(SMALL), asItem(LARGE)], nextCursor: null });
  vi.mocked(getTournament).mockResolvedValue(SMALL);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("Age proofs queue", () => {
  it.each(["moderator", "superadmin"])("lets a %s see the waiting proofs, oldest first, with a Review link each", async (role) => {
    as(role);
    vi.mocked(listAgeProofs).mockResolvedValue({ items: [item(1), item(2)], nextCursor: null });
    page("/tournaments/age-proofs");
    expect(await screen.findByText("player_1")).not.toBeNull();
    expect(screen.getByText("2 waiting")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Review the age proof from player_2" }).getAttribute("href")).toBe("/tournaments/age-proofs/p2");
    expect(screen.getByRole("link", { name: "Age proofs" })).not.toBeNull();
  });

  it("gives an editor the not-allowed card and makes no request", async () => {
    as("editor");
    page("/tournaments/age-proofs");
    expect(await screen.findByText("You aren’t allowed to review age proofs. Only moderators and superadmins can.")).not.toBeNull();
    expect(listAgeProofs).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: "Review the age proof from player_1" })).toBeNull();
  });

  it("shows the same card when the API answers 403", async () => {
    vi.mocked(listAgeProofs).mockRejectedValue(new AdminApiError(403, "Forbidden"));
    page("/tournaments/age-proofs");
    expect(await screen.findByText(/aren’t allowed to review age proofs/)).not.toBeNull();
  });

  it("filters by tournament through the API and says when nothing is waiting", async () => {
    vi.mocked(listAgeProofs).mockResolvedValue({ items: [], nextCursor: null });
    page("/tournaments/age-proofs");
    expect(await screen.findByText("No age proofs to review")).not.toBeNull();
    const select = await screen.findByLabelText("Tournament");
    await screen.findByRole("option", { name: "Highland Grassroots Cup" });
    fireEvent.change(select, { target: { value: "t2" } });
    await waitFor(() => expect(listAgeProofs).toHaveBeenLastCalledWith({ tournamentId: "t2", cursor: undefined }));
  });

  it("offers a retry on an error and loads more with the API's cursor", async () => {
    vi.mocked(listAgeProofs).mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce({ items: [item(1)], nextCursor: "c1" }).mockResolvedValue({ items: [item(2)], nextCursor: null });
    page("/tournaments/age-proofs");
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("1 waiting so far")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("player_2")).not.toBeNull();
    expect(listAgeProofs).toHaveBeenLastCalledWith({ tournamentId: undefined, cursor: "c1" });
  });

  it("draws no Review button on a removed player's row", async () => {
    vi.mocked(listAgeProofs).mockResolvedValue({ items: [item(1, { removed: true })], nextCursor: null });
    page("/tournaments/age-proofs");
    expect(await screen.findByText("Removed")).not.toBeNull();
    expect(screen.queryByRole("link", { name: /Review the age proof/ })).toBeNull();
  });
});

describe("Tournaments tab row", () => {
  beforeEach(() => vi.mocked(listTournaments).mockResolvedValue({ items: [asItem(SMALL)], nextCursor: null }));

  it("has an Age proofs tab for a moderator", async () => {
    page("/tournaments");
    expect(await screen.findByRole("link", { name: "Age proofs" })).not.toBeNull();
  });

  it("has no Age proofs tab for an editor (not drawn, not disabled)", async () => {
    as("editor");
    page("/tournaments");
    await screen.findByText("Riverside Community Cup");
    expect(screen.queryByRole("link", { name: "Age proofs" })).toBeNull();
    expect(screen.queryByText("Age proofs")).toBeNull();
  });
});

describe("Review", () => {
  const png = new Blob(["x"], { type: "image/png" });
  beforeEach(() => {
    vi.mocked(getAgeProof).mockResolvedValue(proof());
    vi.mocked(adminFetchBlob).mockResolvedValue({ blob: png, contentType: "image/png" });
  });

  it("shows the document from the API's file route beside the date of birth, and revokes the object URL on leaving", async () => {
    const view = page("/tournaments/age-proofs/p1");
    const image = await screen.findByAltText("Age proof document from kai_9");
    expect(image.getAttribute("src")).toBe("blob:doc-1");
    expect(adminFetchBlob).toHaveBeenCalledWith("/admin/tournaments/age-proofs/p1/file");
    expect(screen.getByText("Date of birth on the account")).not.toBeNull();
    expect(screen.getByText("3 July 2010")).not.toBeNull();
    expect(screen.getByText("14 March 2027")).not.toBeNull();
    expect(screen.getByText("Maximum age").nextElementSibling?.textContent).toBe("17");
    expect(revoked).toEqual([]);
    view.unmount();
    expect(revoked).toEqual(["blob:doc-1"]);
  });

  it("draws a maximum age of 30 as the API gives it", async () => {
    vi.mocked(getAgeProof).mockResolvedValue(proof({}, 30));
    page("/tournaments/age-proofs/p1");
    expect((await screen.findByText("Maximum age")).nextElementSibling?.textContent).toBe("30");
  });

  it("never renders a frame, even if the API sends a PDF (TRN-4N)", async () => {
    vi.mocked(adminFetchBlob).mockResolvedValue({ blob: new Blob(["%PDF"], { type: "application/pdf" }), contentType: "application/pdf" });
    const view = page("/tournaments/age-proofs/p1");
    expect(await screen.findByText(COULD_NOT_SHOW)).not.toBeNull();
    expect(view.container.querySelector("iframe, embed, object")).toBeNull();
    expect(screen.getByRole("button", { name: "Approve" }).hasAttribute("disabled")).toBe(true);
  });

  it("a legacy PDF proof gets the message, is not fetched, Approve stays off and Reject is on (TRN-4N)", async () => {
    vi.mocked(getAgeProof).mockResolvedValue(proof({ fileType: "application/pdf" }));
    const view = page("/tournaments/age-proofs/p1");
    expect(await screen.findByText("This is a PDF, which we no longer accept, so it can’t be approved. Reject it and ask for a photo.")).not.toBeNull();
    expect(adminFetchBlob).not.toHaveBeenCalled();
    expect(view.container.querySelector("iframe, embed, object, img.tn-viewer__image")).toBeNull();
    expect(screen.getByRole("button", { name: "Approve" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Reject" }).hasAttribute("disabled")).toBe(false);
  });

  it("never stores the document: no localStorage, no sessionStorage", async () => {
    const local = vi.spyOn(Storage.prototype, "setItem");
    page("/tournaments/age-proofs/p1");
    await screen.findByAltText("Age proof document from kai_9");
    expect(local).not.toHaveBeenCalled();
    local.mockRestore();
  });

  // TRN-3D3: the detail route's accountName is now read (the Name on the account row); no other person field is.
  it("copies the account's name from the detail response and no other person field", async () => {
    const { getAgeProof: real } = await vi.importActual<typeof import("../../api/tournaments")>("../../api/tournaments");
    const adminClient = await vi.importActual<typeof import("../../api/adminClient")>("../../api/adminClient");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          playerId: "p1",
          publicName: "kai_9",
          username: "kai_9",
          accountName: "Kai Adeyemi",
          dateOfBirth: "2010-07-03",
          guardianPhone: "+44 7700 900123",
          tournament: { id: "t1", name: "Cup", startDate: "2027-03-14", maxAgeYears: 17 },
          teamName: "Millside United",
          submittedAt: "2026-12-01T09:05:00.000Z",
          fileType: "image/png",
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    void adminClient;
    const detail = await real("p1");
    expect(detail.accountName).toBe("Kai Adeyemi");
    expect(JSON.stringify(detail)).not.toMatch(/7700|guardianPhone/);
  });

  it("approves after the confirm step and goes back to the queue", async () => {
    vi.mocked(approveAgeProof).mockResolvedValue({ ageProofStatus: "approved" });
    vi.mocked(listAgeProofs).mockResolvedValue({ items: [], nextCursor: null });
    page("/tournaments/age-proofs/p1");
    await showDocument();
    await confirmApprove();
    await waitFor(() => expect(approveAgeProof).toHaveBeenCalledWith("p1"));
    expect(await screen.findByText("No age proofs to review")).not.toBeNull();
  });

  it("the confirm step: Approve in the dialog stays off until the box is ticked, Cancel and Escape send nothing and give focus back", async () => {
    page("/tournaments/age-proofs/p1");
    await showDocument();
    const pageApprove = await screen.findByRole("button", { name: "Approve" });
    fireEvent.click(pageApprove);
    const dialog = await screen.findByRole("dialog");
    const box = within(dialog).getByRole("checkbox", {
      name: "I have looked at the document. The name and date of birth on it match this player.",
    });
    expect(document.activeElement).toBe(box);
    expect(dialogApprove().hasAttribute("disabled")).toBe(true);
    fireEvent.click(box);
    expect(dialogApprove().hasAttribute("disabled")).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Approve" }));
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Approve" }));
    expect(approveAgeProof).not.toHaveBeenCalled();
  });

  it("rejects with the chosen reason and the optional staff note", async () => {
    vi.mocked(rejectAgeProof).mockResolvedValue({ ageProofStatus: "rejected" });
    vi.mocked(listAgeProofs).mockResolvedValue({ items: [], nextCursor: null });
    page("/tournaments/age-proofs/p1");
    fireEvent.click(await screen.findByRole("button", { name: "Reject" }));
    fireEvent.change(screen.getByLabelText("Reason shown to the player and guardian"), { target: { value: "dob_mismatch" } });
    fireEvent.change(screen.getByLabelText("Staff note (optional)"), { target: { value: "Certificate shows 3 July 2009." } });
    fireEvent.click(screen.getByRole("button", { name: "Reject age proof" }));
    await waitFor(() => expect(rejectAgeProof).toHaveBeenCalledWith("p1", "dob_mismatch", "Certificate shows 3 July 2009."));
  });

  it("shows the API's words and switches the decision off when someone else decided first", async () => {
    vi.mocked(approveAgeProof).mockRejectedValue(new AdminApiError(409, "This age proof is no longer waiting for a decision."));
    page("/tournaments/age-proofs/p1");
    await showDocument();
    await confirmApprove();
    expect(await screen.findByText("This age proof is no longer waiting for a decision.")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Approve" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Reject" }).hasAttribute("disabled")).toBe(true);
  });

  it("says the file could not be loaded and tries again", async () => {
    vi.mocked(adminFetchBlob).mockRejectedValueOnce(new Error("down")).mockResolvedValue({ blob: png, contentType: "image/png" });
    page("/tournaments/age-proofs/p1");
    expect(await screen.findByText(COULD_NOT_SHOW)).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByAltText("Age proof document from kai_9")).not.toBeNull();
  });

  it("treats a type it does not know as a file that could not be shown", async () => {
    vi.mocked(adminFetchBlob).mockResolvedValue({ blob: new Blob(["x"]), contentType: "text/html" });
    page("/tournaments/age-proofs/p1");
    expect(await screen.findByText(COULD_NOT_SHOW)).not.toBeNull();
    expect(created).toEqual([]);
    expect(screen.getByRole("button", { name: "Approve" }).hasAttribute("disabled")).toBe(true);
  });

  it("gives an editor the not-allowed card and makes no request, not even for the file", async () => {
    as("editor");
    page("/tournaments/age-proofs/p1");
    expect(await screen.findByText(/aren’t allowed to review age proofs/)).not.toBeNull();
    expect(getAgeProof).not.toHaveBeenCalled();
    expect(adminFetchBlob).not.toHaveBeenCalled();
  });

  it("shows the API's words when the proof is no longer waiting (404)", async () => {
    vi.mocked(getAgeProof).mockRejectedValue(new AdminApiError(404, "Not found."));
    page("/tournaments/age-proofs/p1");
    expect(await screen.findByText("Not found.")).not.toBeNull();
    expect(adminFetchBlob).not.toHaveBeenCalled();
  });
});

// TRN-4J1: Approve deletes the file, so it waits until the document has actually displayed. On the Admin site the policy
// once blocked the object URL and the reviewer saw only alt text with Approve still on.
describe("Review: Approve waits for the document to display", () => {
  const png = new Blob(["x"], { type: "image/png" });
  const approve = () => screen.getByRole("button", { name: "Approve" });
  beforeEach(() => {
    vi.mocked(getAgeProof).mockResolvedValue(proof());
    vi.mocked(adminFetchBlob).mockResolvedValue({ blob: png, contentType: "image/png" });
  });

  it("is disabled while the file is loading and before the image has loaded, and enabled once it has", async () => {
    let finish: (v: { blob: Blob; contentType: string }) => void = () => undefined;
    vi.mocked(adminFetchBlob).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    page("/tournaments/age-proofs/p1");
    await screen.findByText("Loading the document…");
    expect(approve().hasAttribute("disabled")).toBe(true);
    finish({ blob: png, contentType: "image/png" });
    const image = await screen.findByAltText(DOC_ALT);
    expect(approve().hasAttribute("disabled")).toBe(true);
    fireEvent.load(image);
    await waitFor(() => expect(approve().hasAttribute("disabled")).toBe(false));
  });

  it("does not approve when pressed before the image has loaded", async () => {
    page("/tournaments/age-proofs/p1");
    await screen.findByAltText(DOC_ALT);
    fireEvent.click(approve());
    expect(approveAgeProof).not.toHaveBeenCalled();
  });

  it("goes off again, with the message and a Try again, when the image cannot display", async () => {
    page("/tournaments/age-proofs/p1");
    const image = await screen.findByAltText(DOC_ALT);
    fireEvent.load(image);
    await waitFor(() => expect(approve().hasAttribute("disabled")).toBe(false));
    fireEvent.error(image);
    expect(await screen.findByText(COULD_NOT_SHOW)).not.toBeNull();
    expect(approve().hasAttribute("disabled")).toBe(true);
    expect(screen.queryByAltText(DOC_ALT)).toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).not.toBeNull();
  });

  it("stays off when the image errors without ever loading, and Try again fetches it again and revokes the failed copy", async () => {
    page("/tournaments/age-proofs/p1");
    fireEvent.error(await screen.findByAltText(DOC_ALT));
    expect(await screen.findByText(COULD_NOT_SHOW)).not.toBeNull();
    expect(approve().hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    const again = await screen.findByAltText(DOC_ALT);
    expect(adminFetchBlob).toHaveBeenCalledTimes(2);
    expect(revoked).toEqual(["blob:doc-1"]);
    expect(approve().hasAttribute("disabled")).toBe(true);
    fireEvent.load(again);
    await waitFor(() => expect(approve().hasAttribute("disabled")).toBe(false));
  });

  it("stays off when the file cannot be fetched", async () => {
    vi.mocked(adminFetchBlob).mockRejectedValue(new Error("down"));
    page("/tournaments/age-proofs/p1");
    expect(await screen.findByText(COULD_NOT_SHOW)).not.toBeNull();
    expect(approve().hasAttribute("disabled")).toBe(true);
  });

  it("keeps Reject and Suspected illegal imagery available throughout, in every state", async () => {
    const open = () => {
      for (const name of ["Reject", "Suspected illegal imagery"]) {
        expect(screen.getByRole("button", { name }).hasAttribute("disabled")).toBe(false);
      }
    };
    let finish: (v: { blob: Blob; contentType: string }) => void = () => undefined;
    vi.mocked(adminFetchBlob).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    page("/tournaments/age-proofs/p1");
    await screen.findByText("Loading the document…");
    open();
    finish({ blob: png, contentType: "image/png" });
    const image = await screen.findByAltText(DOC_ALT);
    open();
    fireEvent.error(image);
    await screen.findByText(COULD_NOT_SHOW);
    open();
  });

  it("can still reject when the document could not be shown", async () => {
    vi.mocked(adminFetchBlob).mockRejectedValue(new Error("down"));
    vi.mocked(rejectAgeProof).mockResolvedValue({ ageProofStatus: "rejected" });
    vi.mocked(listAgeProofs).mockResolvedValue({ items: [], nextCursor: null });
    page("/tournaments/age-proofs/p1");
    await screen.findByText(COULD_NOT_SHOW);
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    fireEvent.click(screen.getByRole("button", { name: "Reject age proof" }));
    await waitFor(() => expect(rejectAgeProof).toHaveBeenCalledWith("p1", "unreadable", undefined));
  });

  it("drops the document on Back and stores nothing in storage", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const view = page("/tournaments/age-proofs/p1");
    fireEvent.load(await screen.findByAltText(DOC_ALT));
    view.unmount();
    expect(revoked).toEqual(["blob:doc-1"]);
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });
});

describe("Players on an entry", () => {
  const counts = (over: object = {}) => ({
    cleared: 0,
    awaiting_age_proof: 0,
    awaiting_guardian: 0,
    awaiting_player_consent: 0,
    consent_withdrawn: 0,
    not_eligible: 0,
    removed: 0,
    ...over,
  });

  it.each(["editor", "moderator", "superadmin"])("lets a %s see usernames, statuses and counts", async (role) => {
    as(role);
    vi.mocked(listEntryPlayers).mockResolvedValue({
      players: [
        { playerId: "p1", publicName: "kai_9", username: "kai_9", clearance: "cleared" },
        { playerId: "p2", publicName: "mia_keeper", username: "mia_keeper", clearance: "awaiting_guardian" },
        { playerId: "p3", publicName: "omar_cb", username: "omar_cb", clearance: "consent_withdrawn" },
      ],
      counts: { total: 3, cleared: 1, byClearance: counts({ cleared: 1, awaiting_guardian: 1, consent_withdrawn: 1 }) },
    });
    page("/tournaments/t1/entries/e1/players");
    expect(await screen.findByText("kai_9")).not.toBeNull();
    const tiles = screen.getByRole("list", { name: "Players by status" });
    expect(tiles.textContent).toContain("Consent withdrawn");
    expect(tiles.textContent).toContain("Awaiting player");
    expect(screen.getByText("This page shows usernames and statuses only. It shows no dates and no contact details.")).not.toBeNull();
  });

  it("draws the four standing tiles and the empty state for an entry with no players", async () => {
    vi.mocked(listEntryPlayers).mockResolvedValue({ players: [], counts: { total: 0, cleared: 0, byClearance: counts() } });
    page("/tournaments/t1/entries/e1/players");
    expect(await screen.findByText("No players on this entry yet")).not.toBeNull();
    const tiles = screen.getByRole("list", { name: "Players by status" });
    expect(tiles.querySelectorAll("li")).toHaveLength(4);
  });

  it("draws only the username and the status of a player even if the response has more", async () => {
    const { listEntryPlayers: real } = await vi.importActual<typeof import("../../api/tournaments")>("../../api/tournaments");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          players: [
            {
              playerId: "p1",
              publicName: "kai_9",
              username: "kai_9",
              clearance: "cleared",
              dateOfBirth: "2010-07-03",
              guardianPhone: "+44 7700 900123",
              email: "kai@example.com",
              accountName: "Kai Adeyemi",
            },
            { playerId: "p2", publicName: "x", username: "x", clearance: "from_the_future" },
          ],
          counts: { total: 2, cleared: 1, byClearance: counts({ cleared: 1 }) },
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await real("t1", "e1");
    expect(result.players).toEqual([{ playerId: "p1", publicName: "kai_9", username: "kai_9", clearance: "cleared" }]);
    expect(JSON.stringify(result)).not.toMatch(/2010|7700|example\.com|Adeyemi/);
  });

  it("offers a retry on an error", async () => {
    vi.mocked(listEntryPlayers).mockRejectedValueOnce(new Error("down")).mockResolvedValue({ players: [], counts: { total: 0, cleared: 0, byClearance: counts() } });
    page("/tournaments/t1/entries/e1/players");
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No players on this entry yet")).not.toBeNull();
  });
});

describe("Show player names", () => {
  const withNames = (on: boolean): TournamentDetail => ({ ...SMALL, showPlayerNames: on });

  it.each(["editor", "moderator"])("is not drawn for a %s", async (role) => {
    as(role);
    vi.mocked(getTournament).mockResolvedValue(withNames(false));
    page("/tournaments/t1");
    await screen.findByRole("heading", { name: "Riverside Community Cup" });
    expect(screen.queryByText("Show player names")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("asks before turning on, then turns on; turning off asks nothing", async () => {
    as("superadmin");
    vi.mocked(getTournament).mockResolvedValue(withNames(false));
    vi.mocked(setPlayerNames).mockResolvedValueOnce({ showPlayerNames: true }).mockResolvedValueOnce({ showPlayerNames: false });
    page("/tournaments/t1");
    const toggle = await screen.findByRole("switch", { name: "Show player names" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText(/Off\. The public pages show teams only/)).not.toBeNull();

    fireEvent.click(toggle);
    expect(await screen.findByText("Show player names publicly?")).not.toBeNull();
    expect(setPlayerNames).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Show player names" }));
    await waitFor(() => expect(setPlayerNames).toHaveBeenCalledWith("t1", true));
    await waitFor(() => expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true"));
    expect(screen.getByText(/On\. The public team page can show each team’s cleared players by username\./)).not.toBeNull();

    fireEvent.click(screen.getByRole("switch"));
    await waitFor(() => expect(setPlayerNames).toHaveBeenLastCalledWith("t1", false));
    expect(screen.queryByText("Show player names publicly?")).toBeNull();
  });

  it("Cancel in the confirmation changes nothing", async () => {
    as("superadmin");
    vi.mocked(getTournament).mockResolvedValue(withNames(false));
    page("/tournaments/t1");
    fireEvent.click(await screen.findByRole("switch"));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(setPlayerNames).not.toHaveBeenCalled();
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
  });

  it("shows the API's words when it refuses", async () => {
    as("superadmin");
    vi.mocked(getTournament).mockResolvedValue(withNames(true));
    vi.mocked(setPlayerNames).mockRejectedValue(new AdminApiError(403, "Only a superadmin can do this."));
    page("/tournaments/t1");
    fireEvent.click(await screen.findByRole("switch"));
    expect(await screen.findByText("Only a superadmin can do this.")).not.toBeNull();
  });
});
