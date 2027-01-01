// The reported post or comment on Report Detail (Decision Log #1063).
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { ReportedComment, ReportedPost } from "../../api/moderation";
import { ReportedCommentFields, ReportedPostFields } from "./ReportedPostFields";

afterEach(cleanup);
const show = (ui: ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

const POST: ReportedPost = {
  id: "p1",
  createdAt: "2026-12-30T10:00:00.000Z",
  author: { id: "u1", publicName: "ada_9" },
  contentText: "What was said <b>here</b>",
  removedByModerationAt: null,
  mediaHidden: false,
  media: [
    { id: "m1", kind: "image", status: "approved", viewUrl: "https://signed/a.jpg" },
    { id: "m2", kind: "video", status: "pending", viewUrl: null },
  ],
};

describe("ReportedPostFields", () => {
  it("shows the text as plain text, the author link and each file", () => {
    const { container } = show(<ReportedPostFields post={POST} />);
    expect(screen.getByText("What was said <b>here</b>")).not.toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(screen.getByRole("link", { name: "ada_9" }).getAttribute("href")).toBe("/users/u1");
    expect(screen.getByRole("img", { name: "Picture 1 of 2 on the reported post" }).getAttribute("src")).toBe("https://signed/a.jpg");
    expect(screen.getByText(/Video 2 of 2: can.t be opened right now/)).not.toBeNull();
  });

  it("explains why an under-18 author's files are hidden", () => {
    show(<ReportedPostFields post={{ ...POST, media: [], mediaHidden: true }} />);
    expect(screen.getByText(/shown only to a child-safety-vetted admin/)).not.toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("has a loading and a no-longer-available state", () => {
    show(<ReportedPostFields post={undefined} />);
    expect(screen.getByText("Loading the reported post…")).not.toBeNull();
    cleanup();
    show(<ReportedPostFields post={null} />);
    expect(screen.getByText("The reported post is no longer available.")).not.toBeNull();
  });
});

describe("ReportedCommentFields", () => {
  it("shows the comment and the post it was written under", () => {
    const comment: ReportedComment = {
      id: "c1",
      createdAt: "2026-12-30T10:00:00.000Z",
      author: { id: "u2", publicName: "bo_1" },
      contentText: "Rude reply",
      removedByModerationAt: null,
      post: { id: "p1", author: { publicName: "ada_9" }, contentText: "Original post" },
    };
    show(<ReportedCommentFields comment={comment} />);
    expect(screen.getByText("Rude reply")).not.toBeNull();
    expect(screen.getByText("On a post by ada_9")).not.toBeNull();
    expect(screen.getByText("Original post")).not.toBeNull();
  });
});
