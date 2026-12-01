import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import CompetitionRulesModal from "./CompetitionRulesModal";
import { COMPETITION_RULES_COPY } from "./competitionCopy";

afterEach(cleanup);

describe("CompetitionRulesModal", () => {
  it("is a labelled dialog with every rules section, focused on Close", () => {
    render(<CompetitionRulesModal onClose={() => undefined} />);
    expect(screen.getByRole("dialog", { name: "Competition rules" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(
      COMPETITION_RULES_COPY.sections.map((s) => s.heading),
    );
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
  });

  it("closes on Close, on Escape and on the scrim, not on the card", () => {
    const onClose = vi.fn();
    render(<CompetitionRulesModal onClose={onClose} />);
    fireEvent.click(screen.getByRole("dialog"));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByTestId("competition-rules-overlay"));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("keeps Tab inside the dialog and returns focus when it goes away", () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    const { unmount } = render(<CompetitionRulesModal onClose={() => undefined} />);
    const close = screen.getByRole("button", { name: "Close" });
    fireEvent.keyDown(close, { key: "Tab" });
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(close);
    fireEvent.keyDown(document.activeElement!, { key: "Tab" });
    expect(document.activeElement).toBe(close);
    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});
