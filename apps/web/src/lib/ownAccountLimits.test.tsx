// What an account can't do yet, and the screens that read it (QA 2027-01-01, L4 and L5).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("../api/community-groups", async () => ({
  ...(await vi.importActual<typeof import("../api/community-groups")>("../api/community-groups")),
  listCommunityGroups: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
}));
vi.mock("../api/messaging", async () => ({
  ...(await vi.importActual<typeof import("../api/messaging")>("../api/messaging")),
  listConversations: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
}));

import CommunityGroupsPage from "../pages/CommunityGroupsPage";
import MessagesPage from "../pages/MessagesPage";
import { clearSession, seedSession } from "../test/session";
import { publishGuardianApproved, publishOwnAccountLimits, useOwnAccountLimits } from "./ownAccountLimits";

function bornYearsAgo(years: number): string {
  const d = new Date();
  return `${d.getFullYear() - years}-01-01`;
}
const child = (years: number, nextStep = "none") =>
  ({ isMinor: true, dateOfBirth: bornYearsAgo(years), nextStep }) as Parameters<typeof publishOwnAccountLimits>[0];

const enc = (v: object) => btoa(JSON.stringify(v)).replace(/=+$/, "");

beforeEach(() => seedSession(`${enc({ alg: "none" })}.${enc({ sub: "me", role: "fan" })}.sig`));
afterEach(() => {
  cleanup();
  clearSession();
  act(() => publishOwnAccountLimits(null));
});

describe("useOwnAccountLimits", () => {
  it("is empty until the profile is known, then follows it", () => {
    const { result } = renderHook(() => useOwnAccountLimits());
    expect(result.current).toEqual({ under16: false, awaitingGuardian: false });
    act(() => publishOwnAccountLimits(child(14, "restricted_pending")));
    expect(result.current).toEqual({ under16: true, awaitingGuardian: true });
    act(() => publishGuardianApproved());
    expect(result.current).toEqual({ under16: true, awaitingGuardian: false });
    act(() => publishOwnAccountLimits(child(17)));
    expect(result.current).toEqual({ under16: false, awaitingGuardian: false });
  });
});

describe("buttons an under-16 can't use are not shown", () => {
  it.each([
    ["Community Groups", CommunityGroupsPage, /create a group/i],
    ["Messages", MessagesPage, /new message/i],
  ])("%s", async (_name, Page, label) => {
    render(
      <MemoryRouter>
        <Page />
      </MemoryRouter>,
    );
    expect((await screen.findAllByRole("link", { name: label })).length).toBeGreaterThan(0);
    act(() => publishOwnAccountLimits(child(14)));
    expect(screen.queryByRole("link", { name: label })).toBeNull();
  });
});
