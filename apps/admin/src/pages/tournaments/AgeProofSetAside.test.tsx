// TRN-3D3, Admin. The Review page's "Name on the account" row, the "Suspected illegal imagery" set-aside (button, the media
// review's dialog with this page's words, success, 409, 403 and the other refusals), the not-vetted full page on the queue,
// the detail and the file route, and the suspected-illegal record's tournament age proof variant. The API modules are mocked
// at their edge; the page components are real. Refusals are told apart by the API's `code`, never by its wording.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import AgeProofsQueuePage from "./AgeProofsQueuePage";
import AgeProofReviewPage from "./AgeProofReviewPage";
import SuspectedIllegalDetailPage from "../suspected-illegal/SuspectedIllegalDetailPage";
import { approveAgeProof, getAgeProof, listAgeProofs, listTournaments, rejectAgeProof, setAsideAgeProof, type AgeProofDetail } from "../../api/tournaments";
import { getSuspectedIllegal, type SuspectedIllegalDetail } from "../../api/suspectedIllegal";
import { AdminApiError, adminFetchBlob } from "../../api/adminClient";
import { useAdminAuth } from "../../auth/AdminAuthContext";

vi.mock("../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn(), useOptionalAdminAuth: vi.fn(() => null) }));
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
  listTournaments: vi.fn(),
}));
vi.mock("../../api/suspectedIllegal", async (original) => ({
  ...(await original<typeof import("../../api/suspectedIllegal")>()),
  getSuspectedIllegal: vi.fn(),
}));

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const VETTING = { code: "child_safety_vetting_required" };
const NAME = "Jamie Carter";
const REASON = "The file does not look like a document and may show a child in danger.";
const COULD_NOT_SHOW = "We couldn’t show this document, so it can’t be approved. Try again, or reject it.";
const RECORD_ID = "5a1b2c3d-0000-4000-8000-0000000000aa";

const proof = (over: Partial<AgeProofDetail> = {}, maxAgeYears = 17): AgeProofDetail => ({
  playerId: "p1",
  publicName: "kai_9",
  username: "kai_9",
  accountName: NAME,
  dateOfBirth: "2010-07-03",
  tournament: { id: "t1", name: "Riverside Community Cup", startDate: "2027-03-14", maxAgeYears },
  teamName: "Millside United",
  submittedAt: "2026-12-01T09:05:00.000Z",
  fileType: "image/png",
  ...over,
});

// Approve asks first (a tick-box in a small dialog); this ticks it and presses the dialog's own Approve.
async function confirmApprove() {
  fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("checkbox"));
  fireEvent.click(within(dialog).getByRole("button", { name: "Approve" }));
}

const created: string[] = [];
const revoked: string[] = [];
let where = "";
function Where() {
  const location = useLocation();
  where = `${location.pathname}${location.search}${location.hash}`;
  return null;
}

const page = (path = "/tournaments/age-proofs/p1") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>
        <Route path="/tournaments/age-proofs" element={<AgeProofsQueuePage />} />
        <Route path="/tournaments/age-proofs/:playerId" element={<AgeProofReviewPage />} />
        <Route path="/moderation/suspected-illegal/:id" element={<SuspectedIllegalDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  as("moderator");
  created.length = 0;
  revoked.length = 0;
  where = "";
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
  vi.mocked(getAgeProof).mockResolvedValue(proof());
  vi.mocked(adminFetchBlob).mockResolvedValue({ blob: new Blob(["x"], { type: "image/png" }), contentType: "image/png" });
  vi.mocked(listTournaments).mockResolvedValue({ items: [], nextCursor: null });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

async function openDialog() {
  page();
  fireEvent.click(await screen.findByRole("button", { name: "Suspected illegal imagery" }));
  return screen.getByRole("dialog");
}
const type = (dialog: HTMLElement, text: string) => fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: text } });
// Approve waits until the browser has shown the document (TRN-4J1); jsdom never loads an image, so the specs say it did.
const showDocument = async () => fireEvent.load(await screen.findByAltText("Age proof document from kai_9"));
const confirm = (dialog: HTMLElement) => within(dialog).getByRole("button", { name: /^(Confirm|Setting aside…)$/ });

describe("Review: Name on the account", () => {
  it("draws accountName from the detail response, with its hint, before the date of birth", async () => {
    page();
    const label = await screen.findByText("Name on the account");
    expect(label.nextElementSibling?.textContent).toBe(NAME);
    expect(screen.getByText("Check it matches the document.")).not.toBeNull();
    const terms = Array.from(document.querySelectorAll("dt")).map((dt) => dt.textContent);
    expect(terms.indexOf("Name on the account")).toBeLessThan(terms.indexOf("Date of birth on the account"));
  });

  it("says so plainly when the API sends no name", async () => {
    vi.mocked(getAgeProof).mockResolvedValue(proof({ accountName: null }));
    page();
    expect((await screen.findByText("Name on the account")).nextElementSibling?.textContent).toBe("Not on record");
  });

  it("is on the Review page only: the queue never shows it, even if a list item carried one", async () => {
    vi.mocked(listAgeProofs).mockResolvedValue({
      items: [
        {
          playerId: "p1", publicName: "kai_9", username: "kai_9", tournamentId: "t1", tournamentName: "Riverside Community Cup",
          teamName: "Millside United", status: "submitted", submittedAt: "2026-12-01T09:05:00.000Z", removed: false,
          accountName: NAME,
        } as never,
      ],
      nextCursor: null,
    });
    page("/tournaments/age-proofs");
    expect(await screen.findByText("kai_9")).not.toBeNull();
    expect(screen.queryByText("Name on the account")).toBeNull();
    expect(document.body.textContent).not.toContain(NAME);
  });

  it("is not put in a URL, the page title, an alt text, browser storage or the console", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    page();
    await screen.findByText(NAME);
    const image = await screen.findByAltText("Age proof document from kai_9");
    expect(image.getAttribute("alt")).not.toContain(NAME);
    expect(where).toBe("/tournaments/age-proofs/p1");
    expect(document.title).not.toContain(NAME);
    expect(setItem).not.toHaveBeenCalled();
    expect(JSON.stringify(localStorage)).not.toContain(NAME);
    expect(JSON.stringify(sessionStorage)).not.toContain(NAME);
    for (const spy of [log, warn, error]) expect(JSON.stringify(spy.mock.calls)).not.toContain(NAME);
    // Only the one row draws it.
    expect(document.body.textContent?.split(NAME).length).toBe(2);
    for (const spy of [setItem, log, warn, error]) spy.mockRestore();
  });

  it("an error message from a refused decision does not carry it", async () => {
    vi.mocked(approveAgeProof).mockRejectedValue(new AdminApiError(500, "Server error"));
    page();
    await showDocument();
    await confirmApprove();
    await screen.findByRole("alert");
    expect(screen.getByRole("alert").textContent).not.toContain(NAME);
  });
});

describe("Review: set aside as suspected illegal imagery", () => {
  it("draws a secondary button under Approve and Reject, and hides it while the Reject panel is open", async () => {
    page();
    const button = await screen.findByRole("button", { name: "Suspected illegal imagery" });
    expect(button.className).toContain("ct-btn--outline");
    expect(screen.getByRole("button", { name: "Approve" })).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(screen.queryByRole("button", { name: "Suspected illegal imagery" })).toBeNull();
  });

  it("opens the dialog with this page's words: the title, three effects, the 1 to 500 help line and a counter", async () => {
    const dialog = await openDialog();
    expect(within(dialog).getByRole("heading", { name: "Set this age proof aside as suspected illegal imagery?" })).not.toBeNull();
    expect(within(dialog).getByText("This is what will happen when you confirm:")).not.toBeNull();
    expect(within(dialog).getByText(/The file leaves normal review and the proof is marked rejected\. The player and guardian see the standard rejection message\./)).not.toBeNull();
    expect(within(dialog).getByText("The file is kept safely. Only child-safety-vetted staff can open it.")).not.toBeNull();
    expect(within(dialog).getByText(/Nothing is reported to anyone\./)).not.toBeNull();
    expect(within(dialog).getByText("1 to 500 characters. The reason is saved with the record and is never shown to the player or guardian.")).not.toBeNull();
    expect(within(dialog).getByText("0 / 500")).not.toBeNull();
    type(dialog, REASON);
    expect(within(dialog).getByText("70 / 500")).not.toBeNull();
    // The words that mean "illegal" and "imagery" stay on the staff screen: nothing here names a place, a count or an age.
    expect(dialog.textContent).not.toMatch(/Nigeria|Lagos|under 18/i);
  });

  it("requires a reason (1 to 500 characters) and sends nothing without one", async () => {
    const dialog = await openDialog();
    fireEvent.click(confirm(dialog));
    expect(await within(dialog).findByText("Enter a reason to continue.")).not.toBeNull();
    expect(setAsideAgeProof).not.toHaveBeenCalled();
    type(dialog, "x".repeat(501));
    fireEvent.click(confirm(dialog));
    expect(await within(dialog).findByText("Use at most 500 characters.")).not.toBeNull();
    expect(setAsideAgeProof).not.toHaveBeenCalled();
  });

  it("accepts a one-character reason (the age-proof rule is 1 to 500, not the media review's 10)", async () => {
    vi.mocked(setAsideAgeProof).mockResolvedValue({ id: RECORD_ID } as never);
    const dialog = await openDialog();
    type(dialog, "  x  ");
    fireEvent.click(confirm(dialog));
    await waitFor(() => expect(setAsideAgeProof).toHaveBeenCalledWith("p1", "x"));
  });

  it("success: revokes the document, takes the decision buttons away and links to the record", async () => {
    vi.mocked(setAsideAgeProof).mockResolvedValue({ id: RECORD_ID, status: "set_aside" } as never);
    const dialog = await openDialog();
    expect(created).toEqual(["blob:doc-1"]);
    expect(revoked).toEqual([]);
    type(dialog, REASON);
    fireEvent.click(confirm(dialog));
    await waitFor(() => expect(setAsideAgeProof).toHaveBeenCalledWith("p1", REASON));
    expect(await screen.findByText(/Set aside\. The file is kept and the proof is marked rejected\./)).not.toBeNull();
    expect(screen.getByRole("link", { name: "Open the record" }).getAttribute("href")).toBe(`/moderation/suspected-illegal/${RECORD_ID}`);
    expect(revoked).toEqual(["blob:doc-1"]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByAltText("Age proof document from kai_9")).toBeNull();
    expect(screen.getByText("The document is no longer available.")).not.toBeNull();
    for (const name of ["Approve", "Reject", "Suspected illegal imagery"]) expect(screen.queryByRole("button", { name })).toBeNull();
    // The reason went to the API and is not left on the page or in storage.
    expect(document.body.textContent).not.toContain(REASON);
    expect(JSON.stringify(sessionStorage) + JSON.stringify(localStorage)).not.toContain(REASON);
  });

  it("409 age_proof_already_decided: says so, keeps the dialog and switches Confirm off", async () => {
    vi.mocked(setAsideAgeProof).mockRejectedValue(new AdminApiError(409, "This age proof is no longer waiting for a decision.", { code: "age_proof_already_decided" }));
    const dialog = await openDialog();
    type(dialog, REASON);
    fireEvent.click(confirm(dialog));
    expect(await within(dialog).findByText("This age proof was already decided. Nothing was changed. Close this and reload the page to see the decision.")).not.toBeNull();
    expect((confirm(dialog) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText(/Set aside\. The file is kept/)).toBeNull();
    // Told apart by the code, not the wording: a 409 with other words and the same code reads the same.
    expect(setAsideAgeProof).toHaveBeenCalledTimes(1);
  });

  it("409 suspected_illegal_already_recorded: the file was already set aside, Confirm off", async () => {
    vi.mocked(setAsideAgeProof).mockRejectedValue(new AdminApiError(409, "words", { code: "suspected_illegal_already_recorded" }));
    const dialog = await openDialog();
    type(dialog, REASON);
    fireEvent.click(confirm(dialog));
    expect(await within(dialog).findByText("This file has already been set aside.")).not.toBeNull();
    expect((confirm(dialog) as HTMLButtonElement).disabled).toBe(true);
  });

  it("403 child_safety_vetting_required: closes the dialog and shows the full-page message", async () => {
    vi.mocked(setAsideAgeProof).mockRejectedValue(new AdminApiError(403, "Forbidden", VETTING));
    const dialog = await openDialog();
    type(dialog, REASON);
    fireEvent.click(confirm(dialog));
    expect(await screen.findByTestId("age-proofs-not-vetted")).not.toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("any other 403 is the server's own words in the dialog, not the vetting page", async () => {
    vi.mocked(setAsideAgeProof).mockRejectedValue(new AdminApiError(403, "Only moderators and superadmins can do this."));
    const dialog = await openDialog();
    type(dialog, REASON);
    fireEvent.click(confirm(dialog));
    expect(await within(dialog).findByText("Only moderators and superadmins can do this.")).not.toBeNull();
    expect(screen.queryByTestId("age-proofs-not-vetted")).toBeNull();
  });

  it("a failure with no words says nothing was changed, keeps the reason and lets the reviewer try again", async () => {
    vi.mocked(setAsideAgeProof).mockRejectedValueOnce(new AdminApiError(500, "Server error"));
    const dialog = await openDialog();
    type(dialog, REASON);
    fireEvent.click(confirm(dialog));
    expect(await within(dialog).findByText("Couldn’t set this aside. Nothing was changed. Please try again.")).not.toBeNull();
    expect((within(dialog).getByRole("textbox") as HTMLTextAreaElement).value).toBe(REASON);
    expect((confirm(dialog) as HTMLButtonElement).disabled).toBe(false);
    expect(revoked).toEqual([]);
    vi.mocked(setAsideAgeProof).mockResolvedValueOnce({ id: RECORD_ID } as never);
    fireEvent.click(confirm(dialog));
    expect(await screen.findByRole("link", { name: "Open the record" })).not.toBeNull();
  });

  it("Cancel closes the dialog and changes nothing", async () => {
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(setAsideAgeProof).not.toHaveBeenCalled();
    expect(revoked).toEqual([]);
  });
});

describe("Not vetted", () => {
  const NOTICE = "Reviewing age proofs needs a child-safety-vetted admin.";

  it("the queue: a coded 403 shows the full-page message under the tabs and the title, with no retry", async () => {
    vi.mocked(listAgeProofs).mockRejectedValue(new AdminApiError(403, "Forbidden", VETTING));
    page("/tournaments/age-proofs");
    expect(await screen.findByText(NOTICE)).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Age proofs" })).not.toBeNull();
    expect(screen.getByRole("link", { name: "Age proofs" })).not.toBeNull();
    expect(screen.getByText(/ask a superadmin to review your vetting status/)).not.toBeNull();
    expect(screen.queryByRole("button", { name: /try again|retry|load more/i })).toBeNull();
    expect(listAgeProofs).toHaveBeenCalledTimes(1);
  });

  it("the queue: any other 403 is still the role card, not the vetting page", async () => {
    vi.mocked(listAgeProofs).mockRejectedValue(new AdminApiError(403, "Forbidden"));
    page("/tournaments/age-proofs");
    expect(await screen.findByText(/You aren’t allowed to review age proofs/)).not.toBeNull();
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it("is read from the code, never guessed from the role: a superadmin with no refusal sees the page", async () => {
    as("superadmin");
    vi.mocked(listAgeProofs).mockResolvedValue({ items: [], nextCursor: null });
    page("/tournaments/age-proofs");
    expect(await screen.findByText("No age proofs to review")).not.toBeNull();
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it("is read from the code on a superadmin too: a coded 403 shows the message", async () => {
    as("superadmin");
    vi.mocked(listAgeProofs).mockRejectedValue(new AdminApiError(403, "Forbidden", VETTING));
    page("/tournaments/age-proofs");
    expect(await screen.findByText(NOTICE)).not.toBeNull();
  });

  it("Review: a coded 403 on the detail shows the message, asks for no file and makes one request", async () => {
    vi.mocked(getAgeProof).mockRejectedValue(new AdminApiError(403, "Forbidden", VETTING));
    page();
    expect(await screen.findByText(NOTICE)).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Review age proof" })).not.toBeNull();
    expect(screen.getByRole("link", { name: "‹ Back to age proofs" })).not.toBeNull();
    expect(adminFetchBlob).not.toHaveBeenCalled();
    expect(getAgeProof).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /try again|retry/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  it("Review: a coded 403 on the file route shows the message and no retry loop", async () => {
    vi.mocked(adminFetchBlob).mockRejectedValue(new AdminApiError(403, "Forbidden", VETTING));
    page();
    expect(await screen.findByText(NOTICE)).not.toBeNull();
    expect(adminFetchBlob).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /try again|retry/i })).toBeNull();
    expect(screen.queryByText(COULD_NOT_SHOW)).toBeNull();
  });

  it("Review: a coded 403 on Approve shows the message", async () => {
    vi.mocked(approveAgeProof).mockRejectedValue(new AdminApiError(403, "Forbidden", VETTING));
    page();
    await showDocument();
    await confirmApprove();
    expect(await screen.findByText(NOTICE)).not.toBeNull();
  });

  it("Review: a coded 403 on Reject shows the message", async () => {
    vi.mocked(rejectAgeProof).mockRejectedValue(new AdminApiError(403, "Forbidden", VETTING));
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Reject" }));
    fireEvent.click(screen.getByRole("button", { name: "Reject age proof" }));
    expect(await screen.findByText(NOTICE)).not.toBeNull();
  });

  it("Review: any other file failure keeps its own state and its retry", async () => {
    vi.mocked(adminFetchBlob).mockRejectedValue(new Error("down"));
    page();
    expect(await screen.findByText(COULD_NOT_SHOW)).not.toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Approve" }).hasAttribute("disabled")).toBe(true);
    expect(screen.queryByText(NOTICE)).toBeNull();
  });
});

describe("Suspected-illegal record: the tournament age proof variant", () => {
  const record = (over: Partial<SuspectedIllegalDetail> = {}): SuspectedIllegalDetail => ({
    id: RECORD_ID,
    mediaId: "player-1",
    uploaderId: "u1",
    postId: null,
    reportId: null,
    kind: "tournament_age_proof",
    reason: REASON,
    uploaderCountry: "GB",
    uploaderIsMinor: false,
    status: "set_aside",
    setAsideByAdminId: "a1",
    setAsideAt: "2026-12-06T14:12:00.000Z",
    preserveUntil: "2027-12-06T14:12:00.000Z",
    decidedByAdminId: null,
    decidedAt: null,
    bodyKey: null,
    bodyOther: null,
    reference: null,
    filedAt: null,
    note: null,
    notFiledReason: null,
    suggestedBodies: [],
    viewUrl: "https://storage.test/signed/x",
    viewUrlExpiresAt: "2026-12-06T14:30:00.000Z",
    ...over,
  });
  const open = () => page(`/moderation/suspected-illegal/${RECORD_ID}`);

  it("says 'Tournament age proof', links to no post or review item, and keeps the signed file link", async () => {
    vi.mocked(getSuspectedIllegal).mockResolvedValue(record());
    open();
    expect((await screen.findByText("Kind")).nextElementSibling?.textContent).toBe("Tournament age proof");
    expect(screen.queryByRole("link", { name: "Open the review item" })).toBeNull();
    expect(document.querySelector('a[href*="/moderation/media/"]')).toBeNull();
    expect(document.querySelector('a[href*="/posts/"]')).toBeNull();
    expect(screen.getByRole("link", { name: /View the file/ })).not.toBeNull();
    expect(screen.getByText("Uploader under 18")).not.toBeNull();
  });

  it("names the tournament and the team when the API sends them (it does not yet), and draws no empty row when it does not", async () => {
    vi.mocked(getSuspectedIllegal).mockResolvedValue(record({ tournamentName: "Riverside Community Cup", teamName: "Millside United" }));
    open();
    expect((await screen.findByText("Tournament")).nextElementSibling?.textContent).toBe("Riverside Community Cup");
    expect(screen.getByText("Team").nextElementSibling?.textContent).toBe("Millside United");
    cleanup();
    vi.mocked(getSuspectedIllegal).mockResolvedValue(record());
    open();
    await screen.findByText("Kind");
    expect(screen.queryByText("Tournament")).toBeNull();
    expect(screen.queryByText("Team")).toBeNull();
  });

  it("does not draw a tournament or team row on any other kind, even if the response carries them", async () => {
    vi.mocked(getSuspectedIllegal).mockResolvedValue(record({ kind: "image", postId: "post-1", mediaId: "media-1", tournamentName: "X", teamName: "Y" }));
    open();
    await screen.findByText("Kind");
    expect(screen.queryByText("Tournament")).toBeNull();
    expect(screen.queryByText("Team")).toBeNull();
  });

  it("keeps the current rendering for a picture and for an unknown kind: raw label and the review-item link", async () => {
    vi.mocked(getSuspectedIllegal).mockResolvedValue(record({ kind: "image", postId: "post-1", mediaId: "media-1" }));
    open();
    expect((await screen.findByText("Kind")).nextElementSibling?.textContent).toBe("Picture");
    expect(screen.getByRole("link", { name: "Open the review item" }).getAttribute("href")).toBe("/moderation/media/media-1");
    cleanup();
    vi.mocked(getSuspectedIllegal).mockResolvedValue(record({ kind: "something_else", mediaId: "media-2" }));
    open();
    expect((await screen.findByText("Kind")).nextElementSibling?.textContent).toBe("something_else");
    expect(screen.getByRole("link", { name: "Open the review item" }).getAttribute("href")).toBe("/moderation/media/media-2");
  });
});
