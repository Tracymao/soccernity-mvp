// OwnPostMenu with the keyboard (Decision Log #721): opening moves focus into the menu, Escape closes every step,
// and focus goes back to the "Post options" trigger. The post's behaviour (comment settings, delete) is covered in
// PostCard.test.tsx and CommunityPage.test.tsx.
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import OwnPostMenu from "./OwnPostMenu";

afterEach(cleanup);

function renderMenu() {
  render(
    <OwnPostMenu
      accessToken="tok"
      postId="p1"
      commentPermission="everyone"
      onCommentPermissionChange={vi.fn()}
      onDeleted={vi.fn()}
    />,
  );
}

function openTrigger() {
  const trigger = screen.getByRole("button", { name: "Post options" });
  trigger.focus();
  fireEvent.click(trigger);
}

describe("OwnPostMenu — keyboard", () => {
  it("opening moves focus to the first item; Escape closes the menu and returns focus to the trigger", () => {
    renderMenu();
    openTrigger();
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Manage comment settings" }));
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Post options" }));
  });

  it("Escape also closes the comment-settings step and the delete confirmation, each returning focus to the trigger", () => {
    renderMenu();
    openTrigger();
    fireEvent.click(screen.getByRole("menuitem", { name: "Manage comment settings" }));
    fireEvent.keyDown(screen.getByText("Comment settings").closest("div") as HTMLElement, { key: "Escape" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Post options" }));

    openTrigger();
    fireEvent.click(screen.getByRole("menuitem", { name: /Delete post/ }));
    const confirm = screen.getByRole("alertdialog", { name: "Confirm delete post" });
    // The confirmation takes focus on the dialog itself, not on the destructive button.
    expect(document.activeElement).toBe(confirm);
    fireEvent.keyDown(confirm, { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Post options" }));
  });
});
