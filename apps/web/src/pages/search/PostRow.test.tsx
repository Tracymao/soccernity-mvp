import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import PostRow from "./PostRow";

afterEach(cleanup);

it("opens the post from its text and the profile from the author's name", () => {
  render(
    <MemoryRouter>
      <PostRow
        post={{
          id: "p1",
          contentText: "Great goal",
          author: { id: "u1", publicName: "Ada Obi" },
          createdAt: new Date().toISOString(),
          likeCount: 1,
          commentCount: 2,
        }}
      />
    </MemoryRouter>,
  );
  expect(screen.getByRole("link", { name: "Great goal" }).getAttribute("href")).toBe("/posts/p1");
  expect(screen.getByRole("link", { name: "Ada Obi" }).getAttribute("href")).toBe("/users/u1");
});
