// The CLUB search's two shapes: a bottom sheet at the compact width, the popover above it.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import ClubSearch, { type ClubOption } from "./ClubSearch";

vi.mock("../../api/clubs", async () => {
  const actual = await vi.importActual<typeof import("../../api/clubs")>("../../api/clubs");
  return { ...actual, listClubs: vi.fn() };
});
import { listClubs } from "../../api/clubs";

const club = (id: string, name: string) => ({
  id,
  name,
  league: null,
  country: null,
  logoUrl: null,
  memberCount: 1,
  joined: false,
});

const onChange = vi.fn();

function Host() {
  const [value, setValue] = useState<ClubOption | null>(null);
  return (
    <ClubSearch
      token="t"
      value={value}
      yourClub={{ id: "k1", name: "Ikoyi Rovers FC" }}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
}

beforeEach(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo; // the page lock restores the scroll position
  onChange.mockReset();
  vi.mocked(listClubs)
    .mockReset()
    .mockResolvedValue({ items: [club("k9", "Yaba Athletic")], nextCursor: null });
});
afterEach(() => {
  cleanup();
  window.innerWidth = 1024;
});

const trigger = () => screen.getByRole("button", { name: /^CLUB/ });

async function openSheet() {
  window.innerWidth = 390;
  render(<Host />);
  fireEvent.click(trigger());
  await screen.findByRole("option", { name: "Yaba Athletic" });
}

describe("compact width: bottom sheet", () => {
  it("opens a modal sheet with the same groups, moves focus into the field and locks the page", async () => {
    window.innerWidth = 820;
    render(<Host />);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(listClubs).not.toHaveBeenCalled();
    expect(trigger().textContent).toBe("All clubs");

    fireEvent.click(trigger());
    const dialog = screen.getByRole("dialog", { name: "CLUB" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "CLUB" }));
    expect(document.body.style.overflow).toBe("hidden");
    await screen.findByRole("option", { name: "Yaba Athletic" });
    expect(screen.getByRole("group", { name: "Your club" }).textContent).toContain("Ikoyi Rovers FC");
    expect(screen.getByRole("group", { name: "Clubs" }).textContent).toContain("Yaba Athletic");
  });

  it("filters and closes on a chosen club, returning focus to the CLUB control", async () => {
    await openSheet();
    fireEvent.click(screen.getByRole("option", { name: "Yaba Athletic" }));

    expect(onChange).toHaveBeenCalledWith({ id: "k9", name: "Yaba Athletic" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger().textContent).toBe("Yaba Athletic");
    expect(document.activeElement).toBe(trigger());
    expect(document.body.style.overflow).toBe("");

    fireEvent.click(screen.getByRole("button", { name: "Clear club" }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it.each([
    ["Escape in the field", () => fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" })],
    ["Escape on the close button", () => fireEvent.keyDown(screen.getByRole("button", { name: "Close" }), { key: "Escape" })],
    ["the close button", () => fireEvent.click(screen.getByRole("button", { name: "Close" }))],
    ["a tap on the backdrop", () => fireEvent.click(screen.getByRole("dialog").parentElement as HTMLElement)],
  ])("closes without choosing on %s", async (_label, dismiss) => {
    await openSheet();
    dismiss();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger());
    expect(document.body.style.overflow).toBe("");
  });

  it("stays open on a tap inside it, and keeps Tab inside", async () => {
    await openSheet();
    fireEvent.click(screen.getByRole("dialog"));
    const field = screen.getByRole("combobox");
    fireEvent.keyDown(field, { key: "Tab" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("shows the empty and failed states", async () => {
    vi.mocked(listClubs).mockRejectedValue(new Error("down"));
    window.innerWidth = 390;
    render(<Host />);
    fireEvent.click(trigger());
    expect(screen.getByText("Loading clubs…")).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
});

describe("above the compact width: popover", () => {
  it("opens under the field, with no sheet and no scroll lock", async () => {
    window.innerWidth = 821;
    render(<Host />);
    fireEvent.focus(screen.getByRole("combobox", { name: "CLUB" }));
    await screen.findByRole("option", { name: "Yaba Athletic" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });
});
