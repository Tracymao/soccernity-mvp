// Decision Log #924: a pending profile picture or cover photo updates by itself when the check finishes.
// Fake timers throughout; getUser is mocked, so nothing here touches the network.
import type { ComponentProps } from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import ProfileImageControl from "./ProfileImageControl";
import {
  PROFILE_IMAGE_POLL_FAST_MS,
  PROFILE_IMAGE_POLL_MAX_MS,
  PROFILE_IMAGE_POLL_SLOW_MS,
  UsersApiError,
  type ProfileImage,
  type UserProfile,
} from "../../api/users";

vi.mock("../../api/users", async () => {
  const actual = await vi.importActual<typeof import("../../api/users")>("../../api/users");
  return { ...actual, getUser: vi.fn(), uploadProfileImage: vi.fn(), deleteProfileImage: vi.fn() };
});
import { getUser, uploadProfileImage } from "../../api/users";

const PENDING: ProfileImage = { url: "https://signed/pending.png", status: "pending" };
const APPROVED: ProfileImage = { url: "https://public/approved.png", status: "approved" };
const REJECTED: ProfileImage = { url: "https://signed/pending.png", status: "rejected", rejectionReason: "Not a clear photo of you" };

function record(fields: Partial<Pick<UserProfile, "avatar" | "cover">>): UserProfile {
  return { avatar: null, cover: null, ...fields } as UserProfile;
}

// The browser's image loader, so the approved picture "loads" (or fails) on demand.
let imageLoads = true;
const preloaded: string[] = [];
class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(url: string) {
    preloaded.push(url);
    queueMicrotask(() => (imageLoads ? this.onload?.() : this.onerror?.()));
  }
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (hidden ? "hidden" : "visible") });
  document.dispatchEvent(new Event("visibilitychange"));
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function renderControl(props: Partial<ComponentProps<typeof ProfileImageControl>> = {}) {
  return render(
    <ProfileImageControl kind="avatar" accessToken="tok" userId="u1" image={PENDING} onChange={vi.fn()} {...props} />,
  );
}

const quietBar = () => screen.queryByRole("progressbar", { name: /Checking/ });
const shown = () => document.querySelector(".profile-image__preview")?.getAttribute("src");

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(getUser).mockReset();
  vi.mocked(uploadProfileImage).mockReset();
  imageLoads = true;
  preloaded.length = 0;
  vi.stubGlobal("Image", FakeImage);
  setHidden(false);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a pending picture decides by itself", () => {
  it("pending then approved: the quiet bar goes, the public URL is shown, onChange is called once, nothing speaks", async () => {
    const onChange = vi.fn();
    vi.mocked(getUser)
      .mockResolvedValueOnce(record({ avatar: PENDING }))
      .mockResolvedValue(record({ avatar: APPROVED }));
    renderControl({ onChange });
    expect(quietBar()).not.toBeNull();
    expect(shown()).toBe(PENDING.url);

    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(quietBar()).not.toBeNull(); // still pending: nothing changes
    expect(onChange).not.toHaveBeenCalled();

    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(quietBar()).toBeNull();
    expect(shown()).toBe(APPROVED.url);
    expect(preloaded).toEqual([APPROVED.url]); // loaded in the background before it was swapped in
    expect(screen.getByRole("button", { name: "Replace picture" })).not.toBeNull();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(APPROVED);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();

    // watching is over: no further calls, no second onChange
    const calls = vi.mocked(getUser).mock.calls.length;
    await advance(120_000);
    expect(vi.mocked(getUser).mock.calls.length).toBe(calls);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("pending then rejected: shows the existing rejected state with the owner's reason", async () => {
    const onChange = vi.fn();
    vi.mocked(getUser).mockResolvedValue(record({ avatar: REJECTED }));
    renderControl({ onChange });
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(quietBar()).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe("This picture wasn’t approved.");
    expect(screen.getByTestId("profile-image-avatar-reason").textContent).toBe("Reason: Not a clear photo of you");
    expect(screen.getByRole("button", { name: "Choose another picture" })).not.toBeNull();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(REJECTED);
  });

  it("a picture just uploaded is watched too, and is not asked about before the upload lands", async () => {
    vi.mocked(uploadProfileImage).mockResolvedValue(PENDING);
    vi.mocked(getUser).mockResolvedValue(record({ avatar: APPROVED }));
    const onChange = vi.fn();
    renderControl({ image: null, onChange });
    fireEvent.change(screen.getByTestId("profile-image-avatar-input"), {
      target: { files: [new File(["x"], "me.png", { type: "image/png" })] },
    });
    await advance(0);
    expect(quietBar()).not.toBeNull();
    expect(getUser).not.toHaveBeenCalled();
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(getUser).toHaveBeenCalledWith("tok", "u1");
    expect(shown()).toBe(APPROVED.url);
    expect(onChange).toHaveBeenLastCalledWith(APPROVED);
  });

  it("an approved picture is never watched, and neither is an empty control", async () => {
    vi.mocked(getUser).mockResolvedValue(record({ avatar: APPROVED }));
    renderControl({ image: APPROVED });
    renderControl({ image: null });
    await advance(PROFILE_IMAGE_POLL_MAX_MS);
    expect(getUser).not.toHaveBeenCalled();
  });

  it("an approved picture that cannot be loaded yet keeps the signed preview and is tried again", async () => {
    imageLoads = false;
    vi.mocked(getUser).mockResolvedValue(record({ avatar: APPROVED }));
    const onChange = vi.fn();
    renderControl({ onChange });
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(shown()).toBe(PENDING.url);
    expect(quietBar()).not.toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    imageLoads = true;
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(shown()).toBe(APPROVED.url);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe("the cadence", () => {
  it("every 4 s for the first 60 s, then every 30 s", async () => {
    vi.mocked(getUser).mockResolvedValue(record({ avatar: PENDING }));
    renderControl();
    await advance(PROFILE_IMAGE_POLL_FAST_MS - 1);
    expect(getUser).toHaveBeenCalledTimes(0);
    await advance(1);
    expect(getUser).toHaveBeenCalledTimes(1);
    await advance(56_000); // t = 60 s: polls at 4, 8, ... 60
    expect(getUser).toHaveBeenCalledTimes(15);
    await advance(PROFILE_IMAGE_POLL_SLOW_MS - 1);
    expect(getUser).toHaveBeenCalledTimes(15);
    await advance(1); // t = 90 s
    expect(getUser).toHaveBeenCalledTimes(16);
    await advance(PROFILE_IMAGE_POLL_SLOW_MS * 2); // t = 150 s
    expect(getUser).toHaveBeenCalledTimes(18);
  });

  it("stops after 15 minutes and stays pending", async () => {
    vi.mocked(getUser).mockResolvedValue(record({ avatar: PENDING }));
    renderControl();
    await advance(PROFILE_IMAGE_POLL_MAX_MS - 1);
    const calls = vi.mocked(getUser).mock.calls.length;
    expect(calls).toBeGreaterThan(15);
    await advance(PROFILE_IMAGE_POLL_MAX_MS * 2);
    expect(vi.mocked(getUser).mock.calls.length).toBe(calls);
    expect(quietBar()).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("the tab", () => {
  it("pauses while hidden, checks straight away when visible again, then carries on", async () => {
    vi.mocked(getUser).mockResolvedValue(record({ avatar: PENDING }));
    renderControl();
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(getUser).toHaveBeenCalledTimes(1);

    setHidden(true);
    await advance(10 * 60_000);
    expect(getUser).toHaveBeenCalledTimes(1);

    setHidden(false);
    await advance(0);
    expect(getUser).toHaveBeenCalledTimes(2); // straight away
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(getUser).toHaveBeenCalledTimes(3);
  });

  it("time spent hidden does not use up the 15 minutes", async () => {
    vi.mocked(getUser).mockResolvedValue(record({ avatar: PENDING }));
    renderControl();
    setHidden(true);
    await advance(PROFILE_IMAGE_POLL_MAX_MS * 2);
    expect(getUser).not.toHaveBeenCalled();
    setHidden(false);
    await advance(0);
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("a control that mounts on a hidden tab does not ask until the tab is shown", async () => {
    setHidden(true);
    vi.mocked(getUser).mockResolvedValue(record({ avatar: APPROVED }));
    renderControl();
    await advance(60_000);
    expect(getUser).not.toHaveBeenCalled();
    setHidden(false);
    await advance(0);
    expect(shown()).toBe(APPROVED.url);
  });
});

describe("it stops", () => {
  it("on unmount, and a decision that lands after is ignored", async () => {
    let answer: (v: UserProfile) => void = () => undefined;
    vi.mocked(getUser).mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const onChange = vi.fn();
    const view = renderControl({ onChange });
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(getUser).toHaveBeenCalledTimes(1);
    view.unmount();
    await act(async () => answer(record({ avatar: APPROVED })));
    await advance(PROFILE_IMAGE_POLL_MAX_MS);
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("when a new upload starts, and an answer still in flight is ignored", async () => {
    let answer: (v: UserProfile) => void = () => undefined;
    vi.mocked(getUser).mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    let finishUpload: (v: ProfileImage) => void = () => undefined;
    vi.mocked(uploadProfileImage).mockImplementation(() => new Promise((resolve) => (finishUpload = resolve)));
    const onChange = vi.fn();
    renderControl({ onChange });
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(getUser).toHaveBeenCalledTimes(1); // asked about the OLD picture

    fireEvent.change(screen.getByTestId("profile-image-avatar-input"), {
      target: { files: [new File(["x"], "new.png", { type: "image/png" })] },
    });
    await advance(0);
    await act(async () => answer(record({ avatar: APPROVED }))); // the old picture's decision arrives mid-upload
    expect(onChange).not.toHaveBeenCalled();
    await advance(PROFILE_IMAGE_POLL_FAST_MS * 5);
    expect(getUser).toHaveBeenCalledTimes(1); // nothing asked while uploading

    const fresh = { url: "https://signed/new.png", status: "pending" as const };
    await act(async () => finishUpload(fresh));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(fresh);
    expect(shown()).toBe(fresh.url);
    // the new picture is watched from the start
    vi.mocked(getUser).mockResolvedValue(record({ avatar: APPROVED }));
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(getUser).toHaveBeenCalledTimes(2);
    expect(shown()).toBe(APPROVED.url);
  });

  it("when Remove starts (the confirm step)", async () => {
    vi.mocked(getUser).mockResolvedValue(record({ avatar: PENDING }));
    renderControl();
    fireEvent.click(screen.getByRole("button", { name: "Remove picture" }));
    await advance(PROFILE_IMAGE_POLL_MAX_MS);
    expect(getUser).not.toHaveBeenCalled();
  });

  it("on a 401 that survived the silent refresh, quietly", async () => {
    vi.mocked(getUser).mockRejectedValue(new UsersApiError("Couldn't load that profile (401).", { status: 401 }));
    renderControl();
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(getUser).toHaveBeenCalledTimes(1);
    await advance(PROFILE_IMAGE_POLL_MAX_MS);
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(quietBar()).not.toBeNull();
  });
});

describe("a failed poll", () => {
  it("shows nothing and is tried again at the next interval, until it works", async () => {
    vi.mocked(getUser)
      .mockRejectedValueOnce(new UsersApiError("Couldn't reach the Soccernity server."))
      .mockRejectedValueOnce(new UsersApiError("Couldn't load that profile (503).", { status: 503 }))
      .mockResolvedValue(record({ avatar: APPROVED }));
    const onChange = vi.fn();
    renderControl({ onChange });
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(quietBar()).not.toBeNull();
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(getUser).toHaveBeenCalledTimes(2);
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(getUser).toHaveBeenCalledTimes(3);
    expect(shown()).toBe(APPROVED.url);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe("each picture reads its own field", () => {
  it("the avatar control reads `avatar`, not `cover`", async () => {
    vi.mocked(getUser).mockResolvedValue(record({ avatar: PENDING, cover: APPROVED }));
    renderControl({ kind: "avatar" });
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(quietBar()).not.toBeNull();
    expect(shown()).toBe(PENDING.url);
  });

  it("the cover control reads `cover`, not `avatar`", async () => {
    const onChange = vi.fn();
    vi.mocked(getUser).mockResolvedValue(record({ avatar: PENDING, cover: APPROVED }));
    renderControl({ kind: "cover", onChange });
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(shown()).toBe(APPROVED.url);
    expect(onChange).toHaveBeenCalledWith(APPROVED);
  });

  it("two controls on one page each settle on their own picture", async () => {
    const onAvatar = vi.fn();
    const onCover = vi.fn();
    vi.mocked(getUser).mockResolvedValue(record({ avatar: APPROVED, cover: REJECTED }));
    render(
      <>
        <ProfileImageControl kind="cover" accessToken="tok" userId="u1" image={PENDING} onChange={onCover} />
        <ProfileImageControl kind="avatar" accessToken="tok" userId="u1" image={PENDING} onChange={onAvatar} />
      </>,
    );
    await advance(PROFILE_IMAGE_POLL_FAST_MS);
    expect(onAvatar).toHaveBeenCalledWith(APPROVED);
    expect(onCover).toHaveBeenCalledWith(REJECTED);
    expect(screen.getByTestId("profile-image-cover-reason")).not.toBeNull();
  });
});
