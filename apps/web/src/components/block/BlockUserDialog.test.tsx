// The Block dialog's keyboard behaviour: it takes focus, Escape closes it without calling the API, and focus
// goes back to the button that opened it.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import BlockUserDialog from "./BlockUserDialog";

vi.mock("../../api/users", async () => {
  const actual = await vi.importActual<typeof import("../../api/users")>("../../api/users");
  return { ...actual, blockUser: vi.fn() };
});
import { blockUser } from "../../api/users";

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(blockUser).mockReset();
});

function Opener() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        open
      </button>
      {open && (
        <BlockUserDialog
          accessToken="t"
          userId="u2"
          name="Chidi"
          onClose={() => setOpen(false)}
          onBlocked={() => setOpen(false)}
        />
      )}
    </>
  );
}

function openDialog() {
  render(<Opener />);
  const opener = screen.getByRole("button", { name: "open" });
  opener.focus();
  fireEvent.click(opener);
  return opener;
}

describe("BlockUserDialog focus", () => {
  it("focuses Cancel when it opens", () => {
    openDialog();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  });

  it("Escape closes it without blocking and returns focus to the opener", () => {
    const opener = openDialog();
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(blockUser).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(opener);
  });

  it("Cancel returns focus to the opener", () => {
    const opener = openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(document.activeElement).toBe(opener);
  });

  it("Escape does nothing while the block request is running", () => {
    vi.mocked(blockUser).mockReturnValue(new Promise(() => {}));
    openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Block" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("dialog")).not.toBeNull();
  });
});
