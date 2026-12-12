import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import BantsProfileCard, { bantsProfileStats } from "./BantsProfileCard";
import type { UserProfile } from "../../api/users";

afterEach(cleanup);

function profile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: "user-1",
    displayName: "Temi Titiloye",
    username: "temi",
    publicName: "temi",
    avatar: null,
    followerCount: 1234,
    followingCount: 0,
    ...overrides,
  } as UserProfile;
}

function renderCard(props: Partial<ComponentProps<typeof BantsProfileCard>> = {}) {
  return render(
    <MemoryRouter>
      <BantsProfileCard state="loaded" profile={profile()} onReload={() => {}} {...props} />
    </MemoryRouter>,
  );
}

describe("bantsProfileStats (the stat rule)", () => {
  it("is two stats, Followers and Following, with real numbers (zero is a number)", () => {
    expect(bantsProfileStats(profile())).toEqual([
      { label: "Followers", value: "1,234" },
      { label: "Following", value: "0" },
    ]);
  });

  it("is no stats when the API did not send both counts, never a dash or a Posts stat", () => {
    expect(bantsProfileStats(profile({ followerCount: undefined }))).toEqual([]);
    expect(bantsProfileStats(profile({ followingCount: undefined }))).toEqual([]);
  });
});

describe("BantsProfileCard", () => {
  it("loaded: name, @username, two stats, no Posts, no dash, no placeholder note, link to /profile", () => {
    const { container } = renderCard();
    expect(screen.getByText("temi", { selector: ".banter-profile__name" })).not.toBeNull();
    expect(screen.getByText("@temi")).not.toBeNull();
    expect(container.querySelectorAll(".banter-profile__stats > span")).toHaveLength(2);
    expect(screen.getByText("1,234")).not.toBeNull();
    expect(container.textContent).not.toMatch(/Posts|—|aren.t part of Bants/);
    expect(screen.getByRole("link", { name: "View profile" }).getAttribute("href")).toBe("/profile");
  });

  it("shows the approved picture, and initials when there is none", () => {
    const { container, rerender } = renderCard({
      profile: profile({ avatar: { url: "https://img.test/a.jpg", status: "approved", rejectionReason: null } as UserProfile["avatar"] }),
    });
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://img.test/a.jpg");
    rerender(
      <MemoryRouter>
        <BantsProfileCard state="loaded" profile={profile()} onReload={() => {}} />
      </MemoryRouter>,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".sn-header__avatar-initials")?.textContent).toBe("TT");
  });

  it("loading: a skeleton, never the word You", () => {
    const { container } = renderCard({ state: "loading", profile: null });
    expect(container.querySelector(".banter-profile__name")).toBeNull();
    expect(container.textContent).not.toMatch(/\bYou\b/);
    expect(screen.getByRole("status")).not.toBeNull();
  });

  it("load failed: one line and Try again, nothing half-empty", () => {
    const onReload = vi.fn();
    const { container } = renderCard({ state: "error", profile: null, onReload });
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t load your profile/i);
    expect(container.querySelector(".banter-profile__stats, .banter-profile__name, .banter-profile__link")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });
});
