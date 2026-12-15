// Decision Log #933: the club and group member rows, the contest winner rows and the Final-week upload box draw a
// person's approved picture when the server sent one for this viewer, else the default avatar; a picture that
// fails to load falls back to it; the image is decorative and the circle keeps its size and name.
import { describe, it, expect, afterEach } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import ClubMemberRow from "../../pages/clubs/ClubMemberRow";
import GroupMemberRow from "../../pages/community-groups/GroupMemberRow";
import WinnerRow from "../../pages/contest/WinnerRow";
import FinalWeekPanel from "../../pages/community/FinalWeekPanel";
import { openContest } from "../../pages/contest/contestFixtures";
import { publishOwnPicture } from "../../lib/ownPictureCopy";

afterEach(() => {
  cleanup();
  publishOwnPicture(null);
});

const URL = "https://media.example/profile-media/u-1/a.jpg";
const inRouter = (ui: ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

function check(circleSelector: string) {
  const circle = document.querySelector(circleSelector) as HTMLElement;
  return { circle, img: () => circle.querySelector("img") as HTMLImageElement | null, silhouette: () => circle.querySelector("svg.sn-default-avatar") };
}

describe("club member row", () => {
  const row = (picture?: { url: string } | null) =>
    inRouter(
      <ul>
        <ClubMemberRow member={{ id: "u-1", publicName: "ada_9", isFollowing: false, picture }} currentUserId="me" accessToken="t" />
      </ul>,
    );

  it("shows the member's picture, decorative, with the name beside it", () => {
    row({ url: URL });
    const { circle, img, silhouette } = check(".clubs-roster__avatar");
    expect(img()?.getAttribute("src")).toBe(URL);
    expect(img()?.getAttribute("alt")).toBe("");
    expect(circle.getAttribute("aria-hidden")).toBe("true");
    expect(silhouette()).toBeNull();
    expect(document.querySelector(".clubs-roster__name")?.textContent).toBe("ada_9");
  });
  it("shows the silhouette with no picture, and after a broken image", () => {
    row(null);
    expect(check(".clubs-roster__avatar").silhouette()).not.toBeNull();
    cleanup();
    row({ url: URL });
    const c = check(".clubs-roster__avatar");
    fireEvent.error(c.img() as HTMLImageElement);
    expect(c.img()).toBeNull();
    expect(c.silhouette()).not.toBeNull();
  });
});

describe("group member row", () => {
  const row = (picture?: { url: string } | null) =>
    inRouter(
      <ul>
        <GroupMemberRow member={{ id: "u-1", publicName: "ada_9", picture }} currentUserId="me" accessToken="t" />
      </ul>,
    );
  it("shows the member's picture, or the silhouette, or the silhouette after a broken image", () => {
    row({ url: URL });
    expect(check(".groups-roster__avatar").img()?.getAttribute("src")).toBe(URL);
    fireEvent.error(check(".groups-roster__avatar").img() as HTMLImageElement);
    expect(check(".groups-roster__avatar").silhouette()).not.toBeNull();
    cleanup();
    row();
    expect(check(".groups-roster__avatar").img()).toBeNull();
    expect(check(".groups-roster__avatar").silhouette()).not.toBeNull();
  });
});

describe("contest winner row", () => {
  it("shows the winner's picture, or the silhouette, or the silhouette after a broken image", () => {
    inRouter(<ul><WinnerRow name="ada_9" label="Week 1 · 1st" to="/users/u-1" pictureUrl={URL} /></ul>);
    expect(check(".contest-winner__avatar").img()?.getAttribute("src")).toBe(URL);
    expect(check(".contest-winner__avatar").img()?.getAttribute("alt")).toBe("");
    fireEvent.error(check(".contest-winner__avatar").img() as HTMLImageElement);
    expect(check(".contest-winner__avatar").silhouette()).not.toBeNull();
    cleanup();
    inRouter(<ul><WinnerRow name="ada_9" label="Week 1 · 1st" /></ul>);
    expect(check(".contest-winner__avatar").img()).toBeNull();
    expect(check(".contest-winner__avatar").silhouette()).not.toBeNull();
    expect(document.querySelector(".contest-winner__name")?.textContent).toBe("ada_9");
  });
});

describe("Final-week upload box", () => {
  it("shows the signed-in person's own approved picture from the header's copy, else the silhouette", () => {
    const contest = openContest({ callerIsFinalist: true });
    inRouter(<FinalWeekPanel accessToken="t" contest={contest} />);
    expect(check(".composer__avatar").silhouette()).not.toBeNull();
    act(() => publishOwnPicture({ url: URL, status: "approved" }));
    expect(check(".composer__avatar").img()?.getAttribute("src")).toBe(URL);
    act(() => publishOwnPicture({ url: URL, status: "pending" }));
    expect(check(".composer__avatar").img()).toBeNull();
    expect(check(".composer__avatar").silhouette()).not.toBeNull();
  });
});
