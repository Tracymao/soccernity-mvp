// sprint-6/user-invitations (Decision Log #865): the address reader, the invite screen (one person, many people, file preview, the
// 500 limit, the attestation, the result summary, errors) and the invitations list. Also reads the CSS these screens use.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import fs from "node:fs";
import path from "node:path";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/adminInvitations", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminInvitations")>();
  return { ...actual, sendInvitations: vi.fn(), listInvitations: vi.fn(), resendInvitation: vi.fn(), cancelInvitation: vi.fn() };
});
vi.mock("read-excel-file/browser", () => ({
  readSheet: vi.fn(async () => [
    ["Name", "Email"],
    ["Ada", "ada@example.com"],
    ["Bo", "BO@example.com"],
  ]),
}));

import { cancelInvitation, listInvitations, resendInvitation, sendInvitations, type InvitationListItem } from "../../api/adminInvitations";
import { addressesFromRows, analyseAddresses, parseCsv, readAddressFile, rowsToCsv, splitAddressText } from "./invitationAddresses";
import InviteMembersPage from "./InviteMembersPage";
import InvitationsPage from "./InvitationsPage";

const send = vi.mocked(sendInvitations);
const list = vi.mocked(listInvitations);

beforeEach(() => {
  send.mockReset();
  list.mockReset();
  vi.mocked(resendInvitation).mockReset();
  vi.mocked(cancelInvitation).mockReset();
});
afterEach(cleanup);

const file = (name: string, content: string | ArrayBuffer, size?: number) => {
  const f = new File([content], name);
  if (size !== undefined) Object.defineProperty(f, "size", { value: size });
  return f;
};

describe("reading addresses", () => {
  it("splits typed text on lines, commas and semicolons", () => {
    expect(splitAddressText("a@b.com, c@d.com\n e@f.com;g@h.com\r\n\n")).toEqual(["a@b.com", "c@d.com", "e@f.com", "g@h.com"]);
  });
  it("normalises, removes repeats and says why an entry cannot be used", () => {
    const r = analyseAddresses(["Ada@Example.com", "ada@example.com ", "nope", "x@y", "z@w.org"]);
    expect(r.valid).toEqual(["ada@example.com", "z@w.org"]);
    expect(r.duplicatesRemoved).toBe(1);
    expect(r.invalid.map((i) => i.reason)).toEqual(["Not an email address", "Not an email address"]);
  });
  it("uses the column headed email in any case, else the first column that looks like addresses", () => {
    expect(addressesFromRows([["Name", "EMAIL"], ["Ada", "a@b.com"], ["Bo", "c@d.com"]]).addresses).toEqual(["a@b.com", "c@d.com"]);
    expect(addressesFromRows([["Ada", "a@b.com"], ["Bo", "c@d.com"]]).addresses).toEqual(["a@b.com", "c@d.com"]);
    expect(addressesFromRows([["Ada", "x"], ["Bo", "y"]]).addresses).toEqual([]);
  });
  it("scans at most 5,000 rows", () => {
    const rows = [["email"], ...Array.from({ length: 6000 }, (_, i) => [`p${i}@x.com`])];
    const r = addressesFromRows(rows);
    expect(r.addresses).toHaveLength(4999);
    expect(r.truncated).toBe(true);
  });
  it("reads quoted CSV cells and a byte-order mark", () => {
    expect(parseCsv('﻿name,email\r\n"Smith, Ada","a@b.com"\n')).toEqual([["name", "email"], ["Smith, Ada", "a@b.com"]]);
  });
  it("reads a .csv and an .xlsx, and refuses .xlsm, other types and files over 1 MB", async () => {
    await expect(readAddressFile(file("p.csv", "email\na@b.com\nc@d.com\n"))).resolves.toMatchObject({ ok: true, addresses: ["a@b.com", "c@d.com"] });
    await expect(readAddressFile(file("p.xlsx", "x"))).resolves.toMatchObject({ ok: true, addresses: ["ada@example.com", "BO@example.com"] });
    const macro = await readAddressFile(file("p.xlsm", "x"));
    expect(macro.ok).toBe(false);
    expect(!macro.ok && macro.message).toMatch(/macros/);
    expect((await readAddressFile(file("p.pdf", "x"))).ok).toBe(false);
    const big = await readAddressFile(file("p.csv", "email\na@b.com", 2 * 1024 * 1024));
    expect(!big.ok && big.message).toMatch(/1 MB/);
  });
  it("guards a downloaded cell that could start a formula", () => {
    expect(rowsToCsv([{ email: "=cmd|x", detail: 'Said "no", twice' }])).toBe('email,reason\r\n\'=cmd|x,"Said ""no"", twice"\r\n');
  });
});

function renderInvite() {
  return render(
    <MemoryRouter>
      <InviteMembersPage />
    </MemoryRouter>,
  );
}
const sendButton = () => screen.getByRole("button", { name: /^Send|^Sending/ });
const tick = () => fireEvent.click(screen.getByRole("checkbox"));
const counts = (over: object = {}) => ({ sent: 0, skipped_existing_user: 0, skipped_already_invited: 0, skipped_opted_out: 0, invalid: 0, failed: 0, ...over });

describe("InviteMembersPage", () => {
  it("one person: Send stays disabled until there is an address and the box is ticked, then sends one address with attested true", async () => {
    send.mockResolvedValue({ batchId: "b1", results: [{ email: "ada@example.com", result: "sent" }], counts: counts({ sent: 1 }), duplicatesRemoved: 0 });
    renderInvite();
    expect(sendButton().hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "Ada@Example.com" } });
    expect(sendButton().hasAttribute("disabled")).toBe(true);
    tick();
    expect(sendButton().hasAttribute("disabled")).toBe(false);
    fireEvent.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenCalledWith(["ada@example.com"], true));
    expect((await screen.findByTestId("invite-summary")).textContent).toMatch(/1 invitation sent/);
  });

  it("many people: the preview counts valid, invalid and repeated, shows the first 20, and the button names the count", () => {
    renderInvite();
    fireEvent.click(screen.getByRole("tab", { name: "Many people" }));
    const lines = Array.from({ length: 25 }, (_, i) => `p${i}@example.com`);
    fireEvent.change(screen.getByLabelText("Email addresses"), { target: { value: [...lines, "p0@example.com", "bad"].join("\n") } });
    const preview = screen.getByTestId("preview");
    expect(preview.textContent).toMatch(/25 ready/);
    expect(preview.textContent).toMatch(/1 can't be used/);
    expect(preview.textContent).toMatch(/1 repeated, removed/);
    expect(within(preview).getAllByRole("row")).toHaveLength(21); // header + the first 20
    tick();
    expect(sendButton().textContent).toBe("Send 25 invitations");
    expect(sendButton().hasAttribute("disabled")).toBe(false);
  });

  it("more than 500 addresses is refused with the plain message and cannot be sent", () => {
    renderInvite();
    fireEvent.click(screen.getByRole("tab", { name: "Many people" }));
    fireEvent.change(screen.getByLabelText("Email addresses"), { target: { value: Array.from({ length: 501 }, (_, i) => `p${i}@example.com`).join("\n") } });
    tick();
    expect(screen.getByTestId("too-many").textContent).toBe("That's more than 500 addresses. Split it into files of up to 500.");
    expect(sendButton().hasAttribute("disabled")).toBe(true);
    expect(send).not.toHaveBeenCalled();
  });

  it("exactly 500 can be sent", () => {
    renderInvite();
    fireEvent.click(screen.getByRole("tab", { name: "Many people" }));
    fireEvent.change(screen.getByLabelText("Email addresses"), { target: { value: Array.from({ length: 500 }, (_, i) => `p${i}@example.com`).join("\n") } });
    tick();
    expect(sendButton().hasAttribute("disabled")).toBe(false);
    expect(screen.queryByTestId("too-many")).toBeNull();
  });

  it("reads a dropped file in the browser and previews it before anything is sent", async () => {
    renderInvite();
    fireEvent.click(screen.getByRole("tab", { name: "Many people" }));
    fireEvent.drop(screen.getByTestId("drop-zone"), { dataTransfer: { files: [file("list.csv", "email\na@b.com\nc@d.com\n")] } });
    await waitFor(() => expect(screen.getByTestId("preview").textContent).toMatch(/2 ready/));
    expect(send).not.toHaveBeenCalled();
  });

  it("shows a plain error for a file that is refused", async () => {
    renderInvite();
    fireEvent.click(screen.getByRole("tab", { name: "Many people" }));
    fireEvent.change(screen.getByLabelText("Choose a .csv or .xlsx file"), { target: { files: [file("macro.xlsm", "x")] } });
    expect((await screen.findByRole("alert")).textContent).toMatch(/macros/);
  });

  it("shows the summary by reason, offers the failed and skipped rows as a download, and Try again re-sends only the failed ones", async () => {
    send.mockResolvedValueOnce({
      batchId: "b1",
      results: [
        { email: "a@b.com", result: "sent" },
        { email: "old@b.com", result: "skipped_existing_user" },
        { email: "bad@b.com", result: "failed", error: "postmark_406" },
      ],
      counts: counts({ sent: 1, skipped_existing_user: 1, failed: 1 }),
      duplicatesRemoved: 0,
    });
    renderInvite();
    fireEvent.click(screen.getByRole("tab", { name: "Many people" }));
    fireEvent.change(screen.getByLabelText("Email addresses"), { target: { value: "a@b.com\nold@b.com\nbad@b.com" } });
    tick();
    fireEvent.click(sendButton());
    const summary = await screen.findByTestId("invite-summary");
    expect(summary.textContent).toMatch(/Already has an account/);
    expect(summary.textContent).toMatch(/Could not be sent/);
    expect(screen.getByRole("button", { name: "Download the failed and skipped rows (.csv)" })).not.toBeNull();
    send.mockResolvedValueOnce({ batchId: "b2", results: [{ email: "bad@b.com", result: "sent" }], counts: counts({ sent: 1 }), duplicatesRemoved: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByTestId("retry-note").textContent).toMatch(/1 address/);
    fireEvent.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenLastCalledWith(["bad@b.com"], true));
  });

  it("shows the API's message with Try again when sending fails, and the button shows progress while it runs", async () => {
    let fail!: (e: Error) => void;
    send.mockReturnValueOnce(new Promise((_, rej) => { fail = rej; }));
    renderInvite();
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "a@b.com" } });
    tick();
    fireEvent.click(sendButton());
    expect(await screen.findByRole("button", { name: "Sending…" })).toHaveProperty("disabled", true);
    fail(new AdminApiError(429, "You can send up to 1000 invitations in 24 hours."));
    expect((await screen.findByRole("alert")).textContent).toMatch(/1000 invitations in 24 hours/);
    send.mockResolvedValueOnce({ batchId: "b", results: [{ email: "a@b.com", result: "sent" }], counts: counts({ sent: 1 }), duplicatesRemoved: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  });

  it("carries the attestation wording", () => {
    renderInvite();
    expect(screen.getByRole("checkbox", { name: "These people have asked to hear from Soccernity or are expecting this invitation." })).not.toBeNull();
  });
});

function inv(over: Partial<InvitationListItem> = {}): InvitationListItem {
  return { id: "i1", email: "ada@example.com", status: "pending", createdAt: "2026-12-01T10:00:00.000Z", lastSentAt: "2026-12-01T10:00:00.000Z", expiresAt: "2026-12-08T10:00:00.000Z", sendError: null, canResend: true, canCancel: true, ...over };
}
const renderList = () => render(<MemoryRouter><InvitationsPage /></MemoryRouter>);

describe("InvitationsPage", () => {
  it("lists email, dates and a capitalised status pill, and shows the empty state", async () => {
    list.mockResolvedValueOnce({ items: [inv(), inv({ id: "i2", email: "bo@example.com", status: "expired", canCancel: false })], nextCursor: null });
    renderList();
    expect(await screen.findByText("ada@example.com")).not.toBeNull();
    expect(screen.getByText("expired").className).toContain("us-pill--soft");
    cleanup();
    list.mockResolvedValueOnce({ items: [], nextCursor: null });
    renderList();
    expect(await screen.findByTestId("empty")).not.toBeNull();
  });
  it("shows a load error with Try again", async () => {
    list.mockRejectedValueOnce(new AdminApiError(500, "Server error"));
    renderList();
    expect((await screen.findByRole("alert")).textContent).toMatch(/Server error/);
    list.mockResolvedValueOnce({ items: [], nextCursor: null });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("empty")).not.toBeNull();
  });
  it("Resend updates the row; a refused resend shows the API's message; Resend is disabled inside the cooldown", async () => {
    list.mockResolvedValue({ items: [inv(), inv({ id: "i2", email: "cool@example.com", canResend: false })], nextCursor: null });
    vi.mocked(resendInvitation).mockRejectedValueOnce(new AdminApiError(429, "This invitation was sent less than 24 hours ago."));
    renderList();
    await screen.findByText("ada@example.com");
    const resends = screen.getAllByRole("button", { name: "Resend" });
    expect(resends[1].hasAttribute("disabled")).toBe(true);
    fireEvent.click(resends[0]);
    expect((await screen.findByRole("alert")).textContent).toMatch(/less than 24 hours/);
  });
  it("Cancel asks first, then cancels", async () => {
    list.mockResolvedValue({ items: [inv()], nextCursor: null });
    vi.mocked(cancelInvitation).mockResolvedValue(inv({ status: "cancelled", canCancel: false, canResend: false }));
    renderList();
    await screen.findByText("ada@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(cancelInvitation).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel invitation" }));
    await waitFor(() => expect(cancelInvitation).toHaveBeenCalledWith("i1"));
    expect(await screen.findByText("cancelled")).not.toBeNull();
  });
});

describe("invitations.css", () => {
  // eslint-disable-next-line no-undef -- Node global in a vitest file.
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/pages/users/invitations.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  it("uses only tokens for colour and the allowed radius values, and no raw colours", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/);
    const radii = [...css.matchAll(/border-radius:\s*([^;]+);/g)].map((m) => m[1].trim());
    for (const r of radii) expect(r).toMatch(/^var\(--sn-radius-(sm|md|lg|full)\)$/);
  });
  it("has no font size under 12px", () => {
    for (const m of css.matchAll(/font-size:\s*(\d+)px/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(12);
  });
  it("has a prefers-reduced-motion block wherever there is a transition", () => {
    expect(css).toMatch(/transition:/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition: none/);
  });
  it("has :focus-visible rules for the interactive classes", () => {
    for (const cls of [".inv-btn", ".inv-link", ".inv-tab", ".inv-input"]) expect(css).toMatch(new RegExp(`${cls.replace(".", "\\.")}:focus-visible`));
  });
  it("fields are 48 high and inline buttons 40, and no text is red or green", () => {
    expect(css).toMatch(/\.inv-input \{[^}]*height: 48px/);
    expect(css).toMatch(/\.inv-btn \{[^}]*height: 40px/);
    expect(css).not.toMatch(/\bcolor:\s*var\(--sn-(semantic-alert|brand-green)/);
  });
});
