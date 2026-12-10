import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import PostComposer from "./PostComposer";
import { openContest } from "../contest/contestFixtures";

afterEach(cleanup);

const UPLOAD = { kind: "final_upload", opensAt: "2026-09-22T07:00:00.000Z", revealsAt: "2026-09-24T23:00:00.000Z" } as const;

function renderComposer(over: Parameters<typeof openContest>[0] = {}) {
  return render(
    <MemoryRouter>
      <PostComposer
        accessToken="t"
        authorName="Ada Player"
        initialMode="contest"
        onCreated={() => undefined}
        contest={openContest({ calendarState: UPLOAD, callerIsFinalist: true, isAcceptingEntries: true, ...over })}
      />
    </MemoryRouter>,
  );
}

// Found by e2e spec 17 in real Chrome: the Week 4 panel has its own <form>, and a <form> inside a <form>
// sent the click to the outer (caption-less) handler, so the final entry was never submitted.
describe("PostComposer during the Week 4 upload window", () => {
  it("never nests the panel's form inside another form", async () => {
    const { container } = renderComposer();
    await screen.findByLabelText(/caption for your final entry/i);
    expect(container.querySelectorAll("form")).toHaveLength(1);
    expect(container.querySelector("form form")).toBeNull();
    // the one form is the panel's own, so the submit button belongs to it
    const submit = screen.getByRole("button", { name: /submit entry/i });
    expect(submit.closest("form")?.querySelector("#final-entry-video")).not.toBeNull();
  });

  it("is still a single form for the weekly composer", () => {
    const { container } = renderComposer({ calendarState: { kind: "week_entries", weekNumber: 1, entriesCloseAt: "2026-09-05T00:00:00.000Z" } as never, callerIsFinalist: false });
    expect(container.querySelectorAll("form")).toHaveLength(1);
  });
});

// CH-H51 (spec section 12): after the day-24 deadline the Contest tab stays, closed, for everyone.
describe("PostComposer after the final deadline (final_live)", () => {
  const LIVE = { kind: "final_live", revealedAt: "2026-09-24T23:00:00.000Z", endsAt: "2026-09-30T23:00:00.000Z" } as const;

  function renderLive(over: Parameters<typeof openContest>[0] = {}) {
    return renderComposer({ calendarState: LIVE as never, isAcceptingEntries: false, ...over });
  }

  it("keeps the tab row and shows the closed panel to a non-finalist", async () => {
    renderLive({ callerIsFinalist: false });
    expect(await screen.findByRole("tab", { name: /contest/i })).toBeTruthy();
    expect(screen.getByText("CONTEST ENTRIES CLOSED")).toBeTruthy();
    expect(screen.queryByText(/FINALISTS ONLY/)).toBeNull();
    expect(screen.queryByLabelText(/caption for your final entry/i)).toBeNull();
  });

  it("shows the same closed panel to a finalist, with nothing to upload", async () => {
    renderLive({ callerIsFinalist: true });
    expect(await screen.findByText("CONTEST ENTRIES CLOSED")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Community feed" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /submit entry/i })).toBeNull();
    expect(screen.queryByLabelText(/caption for your final entry/i)).toBeNull();
  });

  it("the Create a Post tab still works", async () => {
    renderLive({ callerIsFinalist: false });
    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(expect.arrayContaining([expect.stringMatching(/Create a Post/)]));
  });

  it.each([
    ["upcoming", { kind: "upcoming", opensAt: "2026-10-01T07:00:00.000Z" }],
    ["week_voting", { kind: "week_voting", weekNumber: 1, locksAt: "2026-09-07T19:00:00.000Z" }],
    ["no_final", { kind: "no_final" }],
    ["completed", { kind: "completed", endedAt: "2026-09-30T23:00:00.000Z" }],
  ])("keeps today's behaviour in %s: no tab row", (_name, calendarState) => {
    const { container } = renderComposer({ calendarState: calendarState as never, isAcceptingEntries: false, callerIsFinalist: false });
    expect(container.querySelector(".composer__tabs")).toBeNull();
    expect(screen.queryByText(/FINALISTS ONLY/)).toBeNull();
  });

  it("with no contest at all there is no tab row", () => {
    const { container } = render(
      <MemoryRouter>
        <PostComposer accessToken="t" authorName="Ada Player" contest={null} onCreated={() => undefined} />
      </MemoryRouter>,
    );
    expect(container.querySelector(".composer__tabs")).toBeNull();
  });
});

// CH-H54 clean-up C: the "1" badge ("One contest entry per week") sits beside the Contest tab only while an entry is
// possible. From day 25 the tab reads CONTEST ENTRIES CLOSED, so the badge goes.
describe("the Contest tab's entry badge", () => {
  const badge = (container: HTMLElement) => container.querySelector(".composer__tab-badge");
  const LIVE = { kind: "final_live", revealedAt: "2026-09-24T23:00:00.000Z", endsAt: "2026-09-30T23:00:00.000Z" } as const;

  it("is shown beside the tab while a weekly entry is possible", async () => {
    const { container } = renderComposer({
      calendarState: { kind: "week_entries", weekNumber: 1, entriesCloseAt: "2026-09-05T00:00:00.000Z" } as never,
      callerIsFinalist: false,
      callerCanEnter: true,
    });
    await screen.findByRole("tab", { name: /contest/i });
    expect(badge(container)?.textContent).toBe("1");
    expect(badge(container)?.getAttribute("title")).toBe("One contest entry per week");
  });

  it.each([
    ["a non-finalist", false],
    ["a finalist", true],
  ])("is hidden from day 25 to the month end, when the tab is CONTEST ENTRIES CLOSED, for %s", async (_who, isFinalist) => {
    const { container } = renderComposer({
      calendarState: LIVE as never,
      isAcceptingEntries: false,
      callerIsFinalist: isFinalist,
      callerCanEnter: true, // even if a stale response said so: the closed state wins
    });
    await screen.findByText("CONTEST ENTRIES CLOSED");
    expect(screen.getByRole("tab", { name: /contest/i })).toBeTruthy();
    expect(badge(container)).toBeNull();
    expect(screen.getByRole("tab", { name: /contest/i }).textContent).toBe("Contest");
  });

  it("is hidden when this caller cannot enter (already entered this week, or not a finalist during the upload)", async () => {
    const entered = renderComposer({
      calendarState: { kind: "week_entries", weekNumber: 1, entriesCloseAt: "2026-09-05T00:00:00.000Z" } as never,
      callerIsFinalist: false,
      callerCanEnter: false,
    });
    await screen.findByRole("tab", { name: /contest/i });
    expect(badge(entered.container)).toBeNull();
    cleanup();
    const nonFinalist = renderComposer({ callerIsFinalist: false, callerCanEnter: false });
    await screen.findByRole("tab", { name: /contest/i });
    expect(badge(nonFinalist.container)).toBeNull();
  });
});
