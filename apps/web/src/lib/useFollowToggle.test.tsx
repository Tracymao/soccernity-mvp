import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { UsersApiError } from "../api/users";
import { followButtonLabel, followStateFrom, useFollowToggle } from "./useFollowToggle";

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return { ...actual, followUser: vi.fn(), unfollowUser: vi.fn() };
});
import { followUser, unfollowUser } from "../api/users";

afterEach(() => {
  cleanup();
  vi.mocked(followUser).mockReset();
  vi.mocked(unfollowUser).mockReset();
});

describe("followStateFrom / followButtonLabel", () => {
  it("names the three states", () => {
    expect(followStateFrom({ following: true })).toBe("following");
    expect(followStateFrom({ following: false, requested: true })).toBe("requested");
    expect(followStateFrom({ following: false })).toBe("none");
    expect(["none", "requested", "following"].map((s) => followButtonLabel(s as never))).toEqual(["Follow", "Requested", "Following"]);
  });
});

describe("useFollowToggle", () => {
  it("every button for the same person follows a change made by one of them, and nobody else's does", async () => {
    vi.mocked(followUser).mockResolvedValue({ following: false, requested: true });
    const { result } = renderHook(() => ({
      one: useFollowToggle("tok", "u2"),
      two: useFollowToggle("tok", "u2"),
      other: useFollowToggle("tok", "u3"),
    }));
    await act(async () => void (await result.current.one.toggle()));
    expect(result.current.two.state).toBe("requested");
    expect(result.current.other.state).toBe("none");
  });

  it("follow, then Following; press again to unfollow", async () => {
    vi.mocked(followUser).mockResolvedValue({ following: true });
    vi.mocked(unfollowUser).mockResolvedValue({ following: false });
    const { result } = renderHook(() => useFollowToggle("tok", "u2"));
    await act(async () => void (await result.current.toggle()));
    expect(result.current.state).toBe("following");
    await act(async () => void (await result.current.toggle()));
    expect(result.current.state).toBe("none");
  });

  it("a request to someone under 18 reads Requested, and pressing it cancels through unfollow", async () => {
    vi.mocked(followUser).mockResolvedValue({ following: false, requested: true });
    vi.mocked(unfollowUser).mockResolvedValue({ following: false });
    const { result } = renderHook(() => useFollowToggle("tok", "u2"));
    await act(async () => void (await result.current.toggle()));
    expect(result.current.state).toBe("requested");
    await act(async () => void (await result.current.toggle()));
    expect(unfollowUser).toHaveBeenCalledWith("tok", "u2");
    expect(result.current.state).toBe("none");
  });

  it("shows the server's own words for a 429 and leaves the state alone", async () => {
    vi.mocked(followUser).mockRejectedValue(
      new UsersApiError("You're following people too quickly. Please wait a little and try again.", { status: 429 }),
    );
    const { result } = renderHook(() => useFollowToggle("tok", "u2"));
    await act(async () => void (await result.current.toggle()));
    expect(result.current.error).toBe("You're following people too quickly. Please wait a little and try again.");
    expect(result.current.state).toBe("none");
  });

  it("uses a plain fallback for an error that is not from the server", async () => {
    vi.mocked(followUser).mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useFollowToggle("tok", "u2"));
    await act(async () => void (await result.current.toggle()));
    expect(result.current.error).toBe("Couldn't update that follow.");
  });
});
