// The Follow button on a Community Group roster row starts from the caller's own follow state for the member, the same
// answer the profile page gives: "Requested" while the caller's follow request to this under-18 member is waiting (or
// was recently declined: the two look the same), "Following" when the caller follows them, else "Follow".
import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import GroupMemberRow from "./GroupMemberRow";
import type { CommunityGroupMember } from "../../api/community-groups";

afterEach(cleanup);

function renderRow(member: CommunityGroupMember) {
  return render(
    <ul>
      <GroupMemberRow member={member} accessToken="tok" currentUserId="user-1" />
    </ul>,
  );
}

describe("GroupMemberRow: the Follow button label", () => {
  it('reads "Requested" when the member carries followRequested: true', () => {
    renderRow({ id: "user-2", publicName: "Emeka John", isFollowing: false, followRequested: true });
    expect(screen.getByRole("button", { name: "Requested" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Follow" })).toBeNull();
  });

  it('reads "Following" when the member carries isFollowing: true', () => {
    renderRow({ id: "user-2", publicName: "Emeka John", isFollowing: true, followRequested: false });
    expect(screen.getByRole("button", { name: "Following" })).toBeTruthy();
  });

  it('reads "Follow" when the fields are absent (an older response)', () => {
    renderRow({ id: "user-2", publicName: "Emeka John" });
    expect(screen.getByRole("button", { name: "Follow" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Requested" })).toBeNull();
  });
});
