// Decision Log #928: the own-avatar signal. Small and dependency-free; these are its three promises.
import { describe, it, expect, vi } from "vitest";
import { emitOwnAvatar, subscribeOwnAvatar } from "./ownAvatarSignal";
import type { ProfileImage } from "../api/users";

const PIC: ProfileImage = { url: "https://public/a.jpg", status: "approved" };

describe("ownAvatarSignal", () => {
  it("hands each subscriber the avatar value itself, and null for no picture", () => {
    const a = vi.fn();
    const b = vi.fn();
    const offA = subscribeOwnAvatar(a);
    const offB = subscribeOwnAvatar(b);
    emitOwnAvatar(PIC);
    emitOwnAvatar(null);
    expect(a.mock.calls).toEqual([[PIC], [null]]);
    expect(b.mock.calls).toEqual([[PIC], [null]]);
    offA();
    offB();
  });

  it("stops calling a subscriber once it unsubscribes", () => {
    const listener = vi.fn();
    const off = subscribeOwnAvatar(listener);
    off();
    emitOwnAvatar(PIC);
    expect(listener).not.toHaveBeenCalled();
  });

  it("does nothing, and does not throw, when nobody is subscribed", () => {
    expect(() => emitOwnAvatar(PIC)).not.toThrow();
    expect(() => emitOwnAvatar(null)).not.toThrow();
  });
});
