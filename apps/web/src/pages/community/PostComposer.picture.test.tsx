// Decision Log #934: the post box shows the signed-in person's OWN approved picture, taken from the header's
// profile copy (lib/ownPictureCopy.ts), with the header's rule (approved only) and no request of its own.
import { describe, it, expect, afterEach } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import PostComposer from "./PostComposer";
import { publishOwnPicture } from "../../lib/ownPictureCopy";
import type { ProfileImage } from "../../api/users";

afterEach(() => {
  cleanup();
  publishOwnPicture(null);
});

const URL_OWN = "https://media.example/profile-media/me/a.jpg";
const image = (status: ProfileImage["status"]): ProfileImage => ({ url: URL_OWN, status });

function renderComposer() {
  return render(
    <MemoryRouter>
      <PostComposer accessToken="t" onCreated={() => undefined} contest={null} />
    </MemoryRouter>,
  );
}
const avatar = () => document.querySelector(".composer__avatar") as HTMLElement;

describe("PostComposer: the signed-in person's own picture (Decision Log #934)", () => {
  it("shows the default silhouette until the header's copy has an approved picture", () => {
    renderComposer();
    expect(avatar().querySelector("svg.sn-default-avatar")).not.toBeNull();
    expect(avatar().querySelector("img")).toBeNull();
  });

  it("shows the person's own approved picture, decorative, in the same circle", () => {
    publishOwnPicture(image("approved"));
    renderComposer();
    const img = avatar().querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe(URL_OWN);
    expect(img.getAttribute("alt")).toBe("");
    expect(avatar().getAttribute("aria-hidden")).toBe("true");
  });

  it("never shows a pending or rejected picture (the header's rule)", () => {
    renderComposer();
    for (const status of ["pending", "rejected"] as const) {
      act(() => publishOwnPicture(image(status)));
      expect(avatar().querySelector("img")).toBeNull();
      expect(avatar().querySelector("svg.sn-default-avatar")).not.toBeNull();
    }
  });

  it("follows the header's copy as it changes, with no reload", () => {
    renderComposer();
    act(() => publishOwnPicture(image("approved")));
    expect(avatar().querySelector("img")).not.toBeNull();
    act(() => publishOwnPicture(null));
    expect(avatar().querySelector("img")).toBeNull();
    expect(avatar().querySelector("svg.sn-default-avatar")).not.toBeNull();
  });

  it("falls back to the silhouette when its own picture fails to load", () => {
    publishOwnPicture(image("approved"));
    renderComposer();
    act(() => {
      avatar().querySelector("img")?.dispatchEvent(new Event("error"));
    });
    expect(avatar().querySelector("img")).toBeNull();
    expect(avatar().querySelector("svg.sn-default-avatar")).not.toBeNull();
  });
});
