// The Follow button on a club member row starts from the same answer the profile page gives: "Requested" while the
// caller's follow request to this under-18 member is waiting (or was recently declined: the two look the same).
import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import ClubMemberRow from "./ClubMemberRow";
import type { ClubMember } from "../../api/clubs";

afterEach(cleanup);

function renderRow(member: ClubMember) {
  return render(
    <MemoryRouter>
      <ul>
        <ClubMemberRow member={member} accessToken="tok" currentUserId="user-1" />
      </ul>
    </MemoryRouter>,
  );
}

describe("ClubMemberRow: the Follow button label", () => {
  it('reads "Requested" when the member carries followRequested: true', () => {
    renderRow({ id: "user-2", publicName: "Emeka John", isFollowing: false, followRequested: true });
    expect(screen.getByRole("button", { name: "Requested" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Follow" })).toBeNull();
  });

  it('reads "Follow" when followRequested is absent (an older response)', () => {
    renderRow({ id: "user-2", publicName: "Emeka John", isFollowing: false });
    expect(screen.getByRole("button", { name: "Follow" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Requested" })).toBeNull();
  });

  it('reads "Following" when the caller follows the member', () => {
    renderRow({ id: "user-2", publicName: "Emeka John", isFollowing: true });
    expect(screen.getByRole("button", { name: "Following" })).toBeTruthy();
  });
});
