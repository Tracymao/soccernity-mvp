// Audit log / My activity (Decision Log #464): both Figma variants, every state, the filters, paging, and that the
// page enforces nothing itself (the server decides which rows an admin gets).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/adminActionLog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminActionLog")>();
  return { ...actual, listActionLog: vi.fn() };
});
vi.mock("../../api/adminStaff", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/adminStaff")>();
  return { ...actual, listStaff: vi.fn() };
});
vi.mock("../../auth/AdminAuthContext", () => ({
  useOptionalAdminAuth: vi.fn(),
  useAdminAuth: vi.fn(),
}));

import { listActionLog, readableNotes, type ActionLogItem, type ActionLogPage } from "../../api/adminActionLog";
import { listStaff } from "../../api/adminStaff";
import { useOptionalAdminAuth } from "../../auth/AdminAuthContext";
import AuditLogPage from "./AuditLogPage";

const list = vi.mocked(listActionLog);
const staff = vi.mocked(listStaff);
const auth = vi.mocked(useOptionalAdminAuth);

function signInAs(role: string | null, extra: { childSafetyVetted?: boolean } = {}) {
  auth.mockReturnValue(
    role === null
      ? null
      : ({
          status: "authenticated",
          admin: { id: "me", email: "me@soccernity.com", fullName: "Me", role, ...extra },
        } as never),
  );
}

const STAFF_PAGE = {
  items: [
    { id: "a1", fullName: "Amara Okafor", email: "amara@soccernity.com", role: "moderator" },
    { id: "a2", fullName: "Dayo Adeleke", email: "dayo@soccernity.com", role: "superadmin" },
  ],
  nextCursor: null,
} as never;

beforeEach(() => {
  list.mockReset();
  staff.mockReset();
  staff.mockResolvedValue(STAFF_PAGE);
  signInAs("superadmin");
});
afterEach(cleanup);

function Where() {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/activity"]}>
      <Routes>
        <Route path="/activity" element={<AuditLogPage />} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );
}

function row(over: Partial<ActionLogItem> = {}): ActionLogItem {
  return {
    id: `log-${Math.random().toString(36).slice(2)}`,
    createdAt: "2026-11-02T14:05:00.000Z",
    actor: { id: "a1", displayName: "Amara Okafor" },
    action: "report.actioned",
    targetType: "report",
    targetId: "11111111-aaaa-4aaa-8aaa-111111111111",
    notes: "Content removed",
    ...over,
  };
}

const page = (items: ActionLogItem[], nextCursor: string | null = null): ActionLogPage => ({ items, nextCursor });

describe("Audit log (superadmin)", () => {
  it("title, nav-independent header, the four filters, ACTOR column and a row's cells", async () => {
    list.mockResolvedValue(page([row()]));
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Audit log" })).not.toBeNull();
    expect(await screen.findByRole("table", { name: "Audit log" })).not.toBeNull();
    for (const label of ["Action kind", "Actor", "From", "To"]) {
      expect(screen.getByLabelText(label)).not.toBeNull();
    }
    for (const header of ["Time", "Actor", "Action", "Target type", "Target", "Notes"]) {
      expect(screen.getByRole("columnheader", { name: header })).not.toBeNull();
    }
    const table = screen.getByRole("table", { name: "Audit log" });
    expect(within(table).getByText("Amara Okafor")).not.toBeNull();
    expect(within(table).getByText("Report actioned")).not.toBeNull();
    expect(within(table).getByText("Report", { selector: "span[role=cell]" })).not.toBeNull();
    expect(within(table).getByText("Content removed")).not.toBeNull();
    expect(within(table).getByText(/2 Nov 2026/)).not.toBeNull();
  });

  it("asks for the newest first page of 20 with no filter, and renders rows in the server's order", async () => {
    list.mockResolvedValue(
      page([row({ id: "r1", notes: "first" }), row({ id: "r2", notes: "second" }), row({ id: "r3", notes: "third" })]),
    );
    renderPage();
    await screen.findByRole("table");
    expect(list).toHaveBeenCalledWith({ limit: 20 });
    const notes = screen.getAllByRole("cell").filter((c) => ["first", "second", "third"].includes(c.textContent ?? ""));
    expect(notes.map((c) => c.textContent)).toEqual(["first", "second", "third"]);
  });

  it("each target links to the existing detail screen; a search row is plain text", async () => {
    list.mockResolvedValue(
      page([
        row({ id: "1", targetType: "report", targetId: "11111111-aaaa" }),
        row({ id: "2", targetType: "admin_user", targetId: "22222222-aaaa" }),
        row({ id: "3", targetType: "contact_enquiry", targetId: "33333333-aaaa" }),
        row({ id: "4", targetType: "post_media", targetId: "44444444-aaaa" }),
        row({ id: "5", targetType: "user", targetId: "55555555-aaaa" }),
        row({ id: "6", targetType: "contest_cycle", targetId: "66666666-aaaa" }),
        row({ id: "8", targetType: "profile_image", targetId: "88888888-aaaa", notes: "avatar" }),
        row({ id: "7", targetType: "search", targetId: "email", action: "admin.search_performed", notes: "kind=email results=2" }),
      ]),
    );
    renderPage();
    await screen.findByRole("table");
    const href = (name: string) => screen.getByRole("link", { name }).getAttribute("href");
    expect(href("Report #11111111")).toBe("/moderation/reports/11111111-aaaa");
    expect(href("Staff #22222222")).toBe("/settings/roles/edit/22222222-aaaa");
    expect(href("Contact enquiry #33333333")).toBe("/moderation/contact-enquiries/33333333-aaaa");
    expect(href("Media #44444444")).toBe("/moderation/media/44444444-aaaa");
    expect(href("User #55555555")).toBe("/users/55555555-aaaa");
    expect(href("Contest #66666666")).toBe("/contest/cycles/66666666-aaaa");
    // B-037: an avatar / cover decision names a person (its target id is their user id); it opens that person's
    // user detail and is labelled as a user, not as a picture.
    expect(href("User #88888888")).toBe("/users/88888888-aaaa");
    expect(screen.getByText("Email search").closest("a")).toBeNull();
    expect(within(screen.getByRole("table")).getByText("Search performed")).not.toBeNull();
  });

  it("profile-picture decisions read plainly: the file, the verb, the person, and the reason when there is one", async () => {
    list.mockResolvedValue(
      page([
        row({ id: "p1", action: "media.approved", targetType: "profile_image", targetId: "aaaa1111-0000", notes: "avatar" }),
        row({ id: "p2", action: "media.rejected", targetType: "profile_image", targetId: "bbbb2222-0000", notes: "cover: Not appropriate." }),
        row({ id: "p3", action: "media.rejected", targetType: "profile_image", targetId: "cccc3333-0000", notes: "avatar: Not a photo: of you" }),
        row({ id: "m1", action: "media.rejected", targetType: "post_media", targetId: "dddd4444-0000", notes: "Off topic" }),
      ]),
    );
    renderPage();
    await screen.findByRole("table");
    const rows = screen.getAllByRole("row").slice(1);
    const cells = (i: number) => within(rows[i]).getAllByRole("cell").map((c) => c.textContent);
    // [time, actor, action, target type, target, notes]
    expect(cells(0).slice(2)).toEqual(["Profile picture approved", "Profile picture", "User #aaaa1111", "—"]);
    expect(cells(1).slice(2)).toEqual(["Cover photo rejected", "Cover photo", "User #bbbb2222", "Reason: Not appropriate."]);
    // Only the first colon splits the kind from the reason.
    expect(cells(2).slice(2)).toEqual(["Profile picture rejected", "Profile picture", "User #cccc3333", "Reason: Not a photo: of you"]);
    // A post media decision keeps its ordinary wording and notes exactly as stored.
    expect(cells(3).slice(2)).toEqual(["Media rejected", "Media", "Media #dddd4444", "Off topic"]);
  });

  it("an appeal recorded on someone's behalf and a username review decision read by label and in words, with links as stored", async () => {
    list.mockResolvedValue(
      page([
        row({ id: "ar", action: "report.appeal_recorded", targetType: "report", targetId: "aaaa1111-0000", notes: "pending" }),
        row({
          id: "ud",
          action: "user.username_review_decided",
          targetType: "user",
          targetId: "bbbb2222-0000",
          notes: "decision=decline; username=adab; reason=Not enough detail.",
        }),
      ]),
    );
    renderPage();
    await screen.findByRole("table");
    const rows = screen.getAllByRole("row").slice(1);
    const cells = (i: number) => within(rows[i]).getAllByRole("cell").map((c) => c.textContent);
    // [time, actor, action, target type, target, notes]
    expect(cells(0).slice(2)).toEqual(["Appeal recorded", "Report", "Report #aaaa1111", "Appeal recorded, decision pending"]);
    expect(cells(1).slice(2)).toEqual([
      "Username review decided",
      "User",
      "User #bbbb2222",
      "Declined the request to restore the username “adab”. Reason: Not enough detail.",
    ]);
    expect(within(rows[0]).getByRole("link").getAttribute("href")).toBe("/moderation/reports/aaaa1111-0000");
    expect(within(rows[1]).getByRole("link").getAttribute("href")).toBe("/users/bbbb2222-0000");
  });

  it("the Action filter offers both new kinds and sends their key", async () => {
    list.mockResolvedValue(page([row()]));
    renderPage();
    await screen.findByRole("table");
    const select = screen.getByLabelText("Action kind") as HTMLSelectElement;
    const options = Array.from(select.options).map((o) => [o.value, o.textContent]);
    expect(options).toContainEqual(["report.appeal_recorded", "Appeal recorded"]);
    expect(options).toContainEqual(["user.username_review_decided", "Username review decided"]);
    fireEvent.change(select, { target: { value: "report.appeal_recorded" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filter" }));
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ limit: 20, action: "report.appeal_recorded" }));
  });

  it("an action the app does not know is shown as its key, notes as stored, a missing note as a dash", async () => {
    list.mockResolvedValue(page([row({ action: "something.new", notes: null, targetType: "odd_type" })]));
    renderPage();
    await screen.findByRole("table");
    expect(screen.getByText("something.new")).not.toBeNull();
    expect(screen.getByText("—")).not.toBeNull();
    expect(screen.getAllByText("odd_type").length).toBeGreaterThan(0);
  });

  it("the Actor dropdown lists every admin from the staff list", async () => {
    list.mockResolvedValue(page([row()]));
    renderPage();
    await screen.findByRole("table");
    const select = screen.getByLabelText("Actor") as HTMLSelectElement;
    await waitFor(() => expect(select.options.length).toBe(3));
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual(["All admins", "Amara Okafor", "Dayo Adeleke"]);
    expect(staff).toHaveBeenCalledWith({ limit: 50, cursor: undefined });
  });

  it("a failed staff list leaves the Actor dropdown with All admins only and the log unaffected", async () => {
    staff.mockRejectedValue(new Error("nope"));
    list.mockResolvedValue(page([row()]));
    renderPage();
    await screen.findByRole("table");
    const select = screen.getByLabelText("Actor") as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual(["All admins"]);
  });

  it("Apply filter sends action, actor and the dates and starts again from the first page", async () => {
    list.mockResolvedValue(page([row()]));
    renderPage();
    await screen.findByRole("table");
    await waitFor(() => expect((screen.getByLabelText("Actor") as HTMLSelectElement).options.length).toBe(3));

    fireEvent.change(screen.getByLabelText("Action kind"), { target: { value: "media.rejected" } });
    fireEvent.change(screen.getByLabelText("Actor"), { target: { value: "a2" } });
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-11-02" } });
    list.mockResolvedValue(page([row({ action: "media.rejected", targetType: "post_media" })]));
    fireEvent.click(screen.getByRole("button", { name: "Apply filter" }));

    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith({
        action: "media.rejected",
        adminId: "a2",
        from: "2026-11-01",
        to: "2026-11-02",
        limit: 20,
      }),
    );
    expect(await screen.findByText("Media rejected", { selector: "span[role=cell]" })).not.toBeNull();
  });

  it("does not offer or send anything until Apply filter is pressed", async () => {
    list.mockResolvedValue(page([row()]));
    renderPage();
    await screen.findByRole("table");
    fireEvent.change(screen.getByLabelText("Action kind"), { target: { value: "media.rejected" } });
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("an end date before the start date is refused on the page, with no request", async () => {
    list.mockResolvedValue(page([row()]));
    renderPage();
    await screen.findByRole("table");
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-11-02" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-11-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filter" }));
    expect(screen.getByText("The end date can’t be before the start date.")).not.toBeNull();
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("a server 400 on the dates (by code) shows a filter message, not the load error", async () => {
    list.mockResolvedValueOnce(page([row()]));
    renderPage();
    await screen.findByRole("table");
    list.mockRejectedValueOnce(new AdminApiError(400, "x", { code: "admin_action_log_range_invalid" }));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-11-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filter" }));
    expect(await screen.findByText("Check the dates and try again.")).not.toBeNull();
    expect(screen.queryByText("Couldn’t load the audit log")).toBeNull();
  });

  it("Load more appends the next page with the cursor and the same filter, then goes away at the end", async () => {
    list.mockResolvedValueOnce(page([row({ id: "a", notes: "n-a" })], "CUR1"));
    renderPage();
    await screen.findByText("n-a");
    list.mockResolvedValueOnce(page([row({ id: "b", notes: "n-b" })], null));
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("n-b")).not.toBeNull();
    expect(screen.getByText("n-a")).not.toBeNull();
    expect(list).toHaveBeenLastCalledWith({ cursor: "CUR1", limit: 20 });
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("a failed Load more keeps the rows and says so", async () => {
    list.mockResolvedValueOnce(page([row({ notes: "kept" })], "CUR1"));
    renderPage();
    await screen.findByText("kept");
    list.mockRejectedValueOnce(new Error("boom"));
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Couldn’t load more activity. Try again.")).not.toBeNull();
    expect(screen.getByText("kept")).not.toBeNull();
  });

  it("every action kind is offered to a child-safety-vetted admin, including the child-safety ones", async () => {
    signInAs("superadmin", { childSafetyVetted: true });
    list.mockResolvedValue(page([row()]));
    renderPage();
    await screen.findByRole("table");
    const options = Array.from((screen.getByLabelText("Action kind") as HTMLSelectElement).options).map((o) => o.value);
    expect(options).toContain("user.dob_viewed");
    expect(options).toContain("user.guardian_notices_withheld");
  });

  it("the child-safety action kinds are not offered to an admin who is not child-safety vetted", async () => {
    signInAs("superadmin", { childSafetyVetted: false });
    list.mockResolvedValue(page([row()]));
    renderPage();
    await screen.findByRole("table");
    const options = Array.from((screen.getByLabelText("Action kind") as HTMLSelectElement).options).map((o) => o.value);
    for (const hidden of [
      // TRN-3D1: the age-proof actions are child-safety rows too.
      "tournament.age_proof_viewed",
      "tournament.age_proof_file_viewed",
      "tournament.age_proof_approved",
      "tournament.age_proof_rejected",
      "tournament.player_names_set",
      "user.dob_viewed",
      "user.dob_corrected",
      "user.dob_correction_requested",
      "user.dob_correction_declined",
      "user.guardian_notices_withheld",
      "user.guardian_notices_cleared",
      "user.guardian_notices_reviewed",
      "guardian.incorrect_details_resolved",
    ]) {
      expect(options).not.toContain(hidden);
    }
    expect(options).toContain("report.actioned");
  });
});

describe("Audit log, age-proof rows (TRN-3D3)", () => {
  it("a vetted superadmin sees an age-proof row with its words and a 'Tournament player' target, never a raw key", async () => {
    signInAs("superadmin", { childSafetyVetted: true });
    list.mockResolvedValue(
      page([
        row({ action: "tournament.age_proof_rejected", targetType: "tournament_player", targetId: "abcdef12-0000-4000-8000-000000000000", notes: "reason=unreadable" }),
        row({ action: "media.suspected_illegal_set_aside", targetType: "tournament_player", targetId: "abcdef34-0000-4000-8000-000000000000", notes: "record=r1; kind=tournament_age_proof" }),
      ]),
    );
    renderPage();
    const table = within(await screen.findByRole("table"));
    // The same words are also options in the Action filter, so the rows are read inside the table.
    expect(table.getByText("Tournament age proof rejected")).not.toBeNull();
    expect(table.getByText("File set aside as suspected illegal")).not.toBeNull();
    expect(table.getAllByText("Tournament player").length).toBe(2);
    expect(table.getByText("Tournament player #abcdef12")).not.toBeNull();
    expect(document.body.textContent).not.toContain("tournament_player");
    expect(document.body.textContent).not.toContain("tournament.age_proof_rejected");
  });

  it("an unvetted admin's log, which the server returns without those rows, draws as any other log", async () => {
    signInAs("moderator", { childSafetyVetted: false });
    list.mockResolvedValue(page([row({ action: "tournament.opened", targetType: "tournament", notes: null })]));
    renderPage();
    const table = within(await screen.findByRole("table"));
    expect(table.getByText("Tournament opened")).not.toBeNull();
    expect(table.queryByText(/age proof/i)).toBeNull();
  });
});

describe("My activity (every other admin)", () => {
  beforeEach(() => signInAs("moderator"));

  it("title My activity, no ACTOR column, no Actor filter, and the staff list is never requested", async () => {
    list.mockResolvedValue(page([row()]));
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "My activity" })).not.toBeNull();
    const table = await screen.findByRole("table", { name: "My activity" });
    expect(screen.queryByRole("columnheader", { name: "Actor" })).toBeNull();
    expect(screen.queryByLabelText("Actor")).toBeNull();
    for (const header of ["Time", "Action", "Target type", "Target", "Notes"]) {
      expect(within(table).getByRole("columnheader", { name: header })).not.toBeNull();
    }
    expect(within(table).queryByText("Amara Okafor")).toBeNull();
    for (const label of ["Action kind", "From", "To"]) expect(screen.getByLabelText(label)).not.toBeNull();
    expect(staff).not.toHaveBeenCalled();
  });

  it("never sends an actor filter", async () => {
    list.mockResolvedValue(page([row()]));
    renderPage();
    await screen.findByRole("table");
    fireEvent.change(screen.getByLabelText("Action kind"), { target: { value: "report.actioned" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filter" }));
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ action: "report.actioned", limit: 20 }));
    for (const call of list.mock.calls) expect(call[0]).not.toHaveProperty("adminId");
  });

  it.each([["editor"], ["something_unknown"], [null]])("role %s gets the same smaller layout", async (role) => {
    signInAs(role);
    list.mockResolvedValue(page([row()]));
    renderPage();
    await screen.findByRole("table", { name: "My activity" });
    expect(screen.queryByRole("columnheader", { name: "Actor" })).toBeNull();
    expect(staff).not.toHaveBeenCalled();
  });
});

describe("states", () => {
  it("loading: a skeleton with an accessible label, per variant", async () => {
    list.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByRole("status", { name: "Loading the audit log" })).not.toBeNull();
    cleanup();
    signInAs("moderator");
    renderPage();
    expect(screen.getByRole("status", { name: "Loading your activity" })).not.toBeNull();
  });

  it("empty: the superadmin line", async () => {
    list.mockResolvedValue(page([]));
    renderPage();
    expect(await screen.findByText("No activity yet")).not.toBeNull();
    expect(screen.getByText("Actions taken by admins will appear here.")).not.toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("empty: the other admins' line, and nothing hints that rows are missing", async () => {
    signInAs("moderator");
    list.mockResolvedValue(page([]));
    const { container } = renderPage();
    expect(await screen.findByText("No activity yet")).not.toBeNull();
    expect(screen.getByText("Your actions will appear here.")).not.toBeNull();
    expect(container.textContent).not.toMatch(/hidden|restricted|not allowed|withheld|missing|cannot see|can.t see|permission/i);
  });

  it("a filter that matches nothing says so without saying anything is hidden", async () => {
    list.mockResolvedValueOnce(page([row()]));
    renderPage();
    await screen.findByRole("table");
    list.mockResolvedValueOnce(page([]));
    fireEvent.change(screen.getByLabelText("Action kind"), { target: { value: "media.rejected" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filter" }));
    expect(await screen.findByText("No matching activity")).not.toBeNull();
    expect(screen.getByText("Try a different filter.")).not.toBeNull();
  });

  it("load error: the banner per variant, and Try again asks again", async () => {
    list.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderPage();
    expect(await screen.findByText("Couldn’t load the audit log")).not.toBeNull();
    expect(screen.getByText(/Check the connection and try again\./)).not.toBeNull();
    expect(screen.queryByRole("table")).toBeNull();

    list.mockResolvedValueOnce(page([row()]));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table")).not.toBeNull();
    expect(list).toHaveBeenCalledTimes(2);
    cleanup();

    signInAs("moderator");
    list.mockRejectedValueOnce(new AdminApiError(500, "x"));
    renderPage();
    expect(await screen.findByText("Couldn’t load your activity")).not.toBeNull();
  });

  it("a 403 or 429 is the same plain error, never the server's text", async () => {
    list.mockRejectedValueOnce(new AdminApiError(403, "Some internal message"));
    const { container } = renderPage();
    expect(await screen.findByText("Couldn’t load the audit log")).not.toBeNull();
    expect(container.textContent).not.toMatch(/internal message/);
  });
});

describe("rendered with no session at all", () => {
  it("still renders (as My activity) and asks the server, which decides", async () => {
    signInAs(null);
    list.mockResolvedValue(page([]));
    renderPage();
    expect(await screen.findByText("No activity yet")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "My activity" })).not.toBeNull();
  });
});

describe("readable notes: a dismissed report", () => {
  it("shows the reason when one was given, and 'Dismissed.' when not", () => {
    expect(readableNotes({ action: "report.actioned", notes: "dismissed; reason=Not against the rules; = fine" })).toBe(
      "Dismissed. Reason: Not against the rules; = fine",
    );
    expect(readableNotes({ action: "report.actioned", notes: "dismissed" })).toBe("Dismissed.");
  });
});

describe("readable notes: a content removal", () => {
  const read = (notes: string) => readableNotes({ action: "report.actioned", notes });

  it("shows the reason when one was given, and 'Content removed.' when not", () => {
    expect(read("content_removed; reason=Abusive language")).toBe("Content removed. Reason: Abusive language");
    expect(read("content_removed")).toBe("Content removed.");
  });

  it("shows a reason that itself holds '; reason=' in full", () => {
    expect(read("content_removed; reason=Spam; reason=repeat = third time")).toBe(
      "Content removed. Reason: Spam; reason=repeat = third time",
    );
  });

  it("leaves a note that only starts with another key as stored", () => {
    expect(read("warning_issued; reason=x")).toBe("warning_issued; reason=x");
    expect(read("earlier content_removed; reason=x")).toBe("earlier content_removed; reason=x");
  });
});

describe("readable notes: the other moderation decisions read the same way", () => {
  it.each([
    ["report.actioned", "content_removed", "Content removed."],
    ["report.actioned", "warning_issued", "Warning issued."],
    ["report.actioned", "user_suspended", "Account suspended."],
    ["report.actioned", "room_deactivated", "Room deactivated."],
    ["report.appeal_decided", "upheld", "Appeal upheld."],
    ["report.appeal_decided", "overturned", "Appeal overturned."],
    ["report.escalated", "escalatedToAuthority=true: Rang the lead: done", "An external authority was contacted. Notes: Rang the lead: done"],
    ["report.escalated", "escalatedToAuthority=false: Told the lead", "Not yet reported to an external authority. Notes: Told the lead"],
  ])("%s %s", (action, notes, words) => {
    expect(readableNotes({ action, notes })).toBe(words);
  });

  it("shows a note that is not one of these as stored", () => {
    expect(readableNotes({ action: "report.actioned", notes: "constructor" })).toBe("constructor");
    expect(readableNotes({ action: "report.appeal_decided", notes: "something else" })).toBe("something else");
    expect(readableNotes({ action: "report.escalated", notes: "something else" })).toBe("something else");
  });
});

describe("readable notes: a refused emergency contact", () => {
  const REFUSED = "tournament.match_contact_refused";
  const read = (notes: string) => readableNotes({ action: REFUSED, notes });

  it.each([
    ["tournament_match_player_not_found", "Player not on the team sheet."],
    ["tournament_match_player_not_cleared", "Player not cleared."],
    ["tournament_match_not_found", "Match not found or cancelled."],
    ["tournament_not_found", "Tournament not found."],
    ["tournament_matches_closed", "Tournament not open or running."],
    ["tournament_match_contact_not_held", "No contact held."],
    ["a_code_added_later", "Emergency contact not shown."],
  ])("%s reads as words, with no code", (code, lead) => {
    const words = read(`player=p-1 refused=${code} reason=A player is hurt; reason=again`);
    expect(words).toBe(`${lead} Player: p-1. Reason given: A player is hurt; reason=again`);
    expect(words).not.toContain(code);
  });

  it("leaves the player out when the row has none, and prints no code from a note in another shape", () => {
    expect(read("player= refused=tournament_not_found reason=x")).toBe("Tournament not found. Reason given: x");
    expect(read("refused=tournament_not_found")).toBe("Emergency contact not shown.");
  });
});

describe("readable notes: an emergency contact that was shown", () => {
  const SHOWN = "tournament.match_contact_revealed";
  const read = (notes: string) => readableNotes({ action: SHOWN, notes });

  it("reads the player and the typed reason the way a refused row does", () => {
    expect(read("player=p-1 reason=A player is hurt; reason=again")).toBe("Player: p-1. Reason given: A player is hurt; reason=again");
    expect(read("player=p-1 reason=Line one\nline two")).toBe("Player: p-1. Reason given: Line one\nline two");
  });

  it.each(["reason=no player here", "player=p-1", "player= reason=x", "player=p-1 refused=tournament_not_found reason=x", "something else"])(
    "shows a note in another shape as stored: %s",
    (notes) => {
      expect(read(notes)).toBe(notes);
    },
  );

  it("leaves the same words on any other kind of row alone", () => {
    expect(readableNotes({ action: "tournament.match_created", notes: "player=p-1 reason=x" })).toBe("player=p-1 reason=x");
  });

  it("shows the sentence in the Notes column", async () => {
    list.mockResolvedValue(page([row({ action: SHOWN, targetType: "tournament_match", notes: "player=p-1 reason=Ankle injury" })]));
    renderPage();
    const table = await screen.findByRole("table");
    expect(within(table).getByText("Player: p-1. Reason given: Ankle injury")).not.toBeNull();
    expect(within(table).queryByText(/player=/)).toBeNull();
  });
});

describe("each value is labelled for the narrow-screen cards", () => {
  it("puts the column name on every cell, the same words as its heading", async () => {
    list.mockResolvedValue(page([row({ notes: "dismissed" })]));
    renderPage();
    const table = await screen.findByRole("table");
    const headings = within(table).getAllByRole("columnheader").map((h) => h.textContent);
    const cells = within(within(table).getAllByRole("row")[1]).getAllByRole("cell");
    expect(cells.map((c) => c.getAttribute("data-label"))).toEqual(headings);
  });
});

describe("readable notes (B-308, Decision Log #502 (b))", () => {
  const REVIEW = "user.username_review_decided";

  it("a username-review decision reads as words: the decision, the username, then the reason", async () => {
    list.mockResolvedValue(
      page([
        row({ id: "u1", action: REVIEW, targetType: "user", targetId: "aaaa1111-0000", notes: "decision=reinstate; username=nazif; reason=Checked the handle, it is fine." }),
        row({ id: "u2", action: REVIEW, targetType: "user", targetId: "bbbb2222-0000", notes: "decision=decline; username=adab_1; reason=Impersonates a club." }),
      ]),
    );
    renderPage();
    expect(await screen.findByText("Reinstated the username “nazif”. Reason: Checked the handle, it is fine.")).not.toBeNull();
    expect(screen.getByText("Declined the request to restore the username “adab_1”. Reason: Impersonates a club.")).not.toBeNull();
    // No raw key=value string anywhere on the screen.
    expect(screen.queryByText(/decision=/)).toBeNull();
    expect(screen.queryByText(/username=/)).toBeNull();
    expect(screen.queryByText(/reason=/)).toBeNull();
  });

  it("the reason is everything after reason=, even when it contains semicolons or equals signs", async () => {
    list.mockResolvedValue(
      page([row({ action: REVIEW, targetType: "user", notes: "decision=decline; username=x_y; reason=a; b=c; reason=again" })]),
    );
    renderPage();
    expect(await screen.findByText("Declined the request to restore the username “x_y”. Reason: a; b=c; reason=again")).not.toBeNull();
  });

  it("an empty reason leaves the sentence without a Reason part", async () => {
    list.mockResolvedValue(page([row({ action: REVIEW, targetType: "user", notes: "decision=reinstate; username=nazif; reason=" })]));
    renderPage();
    expect(await screen.findByText("Reinstated the username “nazif”.")).not.toBeNull();
  });

  it("an appeal-recorded row reads 'Appeal recorded, decision pending'", async () => {
    list.mockResolvedValue(page([row({ id: "ap", action: "report.appeal_recorded", targetType: "report", notes: "pending" })]));
    renderPage();
    expect(await screen.findByText("Appeal recorded, decision pending")).not.toBeNull();
    expect(screen.queryByText("pending", { exact: true })).toBeNull();
  });

  it("a note that does not parse is shown as stored", async () => {
    list.mockResolvedValue(
      page([
        row({ id: "x1", action: REVIEW, targetType: "user", notes: "something else entirely" }),
        row({ id: "x2", action: REVIEW, targetType: "user", notes: "decision=maybe; username=a; reason=b" }),
        row({ id: "x3", action: "report.appeal_recorded", targetType: "report", notes: "later" }),
      ]),
    );
    renderPage();
    expect(await screen.findByText("something else entirely")).not.toBeNull();
    expect(screen.getByText("decision=maybe; username=a; reason=b")).not.toBeNull();
    expect(screen.getByText("later")).not.toBeNull();
  });

  it("a missing note is a dash, and another kind of row keeps its stored note", async () => {
    list.mockResolvedValue(
      page([row({ id: "n1", action: REVIEW, targetType: "user", notes: null }), row({ id: "n2", notes: "Content removed" })]),
    );
    renderPage();
    expect(await screen.findByText("Content removed")).not.toBeNull();
    expect(screen.getAllByText("\u2014").length).toBeGreaterThan(0);
  });

  it("the same wording appears on My activity (a non-superadmin)", async () => {
    signInAs("moderator");
    list.mockResolvedValue(page([row({ action: "report.appeal_recorded", targetType: "report", notes: "pending" })]));
    renderPage();
    expect(await screen.findByText("Appeal recorded, decision pending")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "My activity" })).not.toBeNull();
  });
});
