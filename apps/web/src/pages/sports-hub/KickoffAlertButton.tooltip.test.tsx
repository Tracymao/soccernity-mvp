// Tooltip on the kickoff-alert bell (icon variant): its text per state, shown on hover and keyboard focus, a tap on
// the Started bell shows its label for about 2.5s without calling the API, and the toggle still PUTs / DELETEs.
// Signed-out visitors getting no control at all is covered in SportsHubPage.kickoffAlert.test.tsx.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { KickoffAlertButton, STARTED_TIP_MS, useKickoffAlert, type KickoffAlertStyle } from "./KickoffAlertButton";

vi.mock("../../api/sports", async () => {
  const actual = await vi.importActual<typeof import("../../api/sports")>("../../api/sports");
  return { ...actual, setKickoffAlert: vi.fn() };
});
import { setKickoffAlert } from "../../api/sports";

function Harness({
  started = false,
  finished = false,
  initialOn = false,
  variant = "icon",
}: {
  started?: boolean;
  finished?: boolean;
  initialOn?: boolean;
  variant?: KickoffAlertStyle;
}) {
  const alert = useKickoffAlert({ matchId: "m1", initialOn, started, finished });
  return <KickoffAlertButton alert={alert} variant={variant} />;
}

const tip = () => screen.queryByTestId("ka-tip");
const flush = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(setKickoffAlert).mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("tooltip text per state", () => {
  it("Off: 'Alert me at kickoff'", () => {
    render(<Harness />);
    expect(tip()).toBeNull();
    fireEvent.pointerEnter(screen.getByRole("button"));
    expect(tip()?.textContent).toBe("Alert me at kickoff");
  });

  it("On: 'Alert on' with a second line 'Click to turn off'", () => {
    render(<Harness initialOn />);
    fireEvent.pointerEnter(screen.getByRole("button"));
    const lines = Array.from(tip()?.querySelectorAll(".ka__tip-line") ?? []).map((l) => l.textContent);
    expect(lines).toEqual(["Alert on", "Click to turn off"]);
  });

  it("Loading: 'Saving…'", async () => {
    vi.mocked(setKickoffAlert).mockReturnValue(new Promise(() => {}));
    render(<Harness />);
    const button = screen.getByRole("button");
    fireEvent.pointerEnter(button);
    fireEvent.click(button);
    await flush();
    expect(tip()?.textContent).toBe("Saving…");
  });

  it("Error: 'Try again'", async () => {
    vi.mocked(setKickoffAlert).mockRejectedValue(new Error("nope"));
    render(<Harness />);
    const button = screen.getByRole("button");
    fireEvent.pointerEnter(button);
    fireEvent.click(button);
    await flush();
    expect(tip()?.textContent).toBe("Try again");
  });

  it("Started: 'Match started'", () => {
    render(<Harness started />);
    fireEvent.pointerEnter(screen.getByRole("button"));
    expect(tip()?.textContent).toBe("Match started");
  });

  it("Started and finished: 'Match finished'", () => {
    render(<Harness started finished />);
    fireEvent.pointerEnter(screen.getByRole("button"));
    expect(tip()?.textContent).toBe("Match finished");
  });

  it("finished does nothing for a match that has not started", () => {
    render(<Harness finished />);
    fireEvent.pointerEnter(screen.getByRole("button"));
    expect(tip()?.textContent).toBe("Alert me at kickoff");
  });
});

describe("when it shows", () => {
  it("shows on hover and hides when the pointer leaves", () => {
    render(<Harness />);
    const button = screen.getByRole("button");
    fireEvent.pointerEnter(button);
    expect(tip()).not.toBeNull();
    fireEvent.pointerLeave(button);
    expect(tip()).toBeNull();
  });

  it("shows on keyboard focus, hides on blur, and Escape dismisses it", () => {
    render(<Harness />);
    const button = screen.getByRole("button");
    act(() => button.focus());
    expect(tip()?.textContent).toBe("Alert me at kickoff");
    fireEvent.keyDown(button, { key: "Escape" });
    expect(tip()).toBeNull();
    act(() => button.blur());
    act(() => button.focus());
    expect(tip()).not.toBeNull();
    act(() => button.blur());
    expect(tip()).toBeNull();
  });

  it("a touch pointer entering is not a hover", () => {
    render(<Harness />);
    // jsdom has no PointerEvent, so carry the pointer type on a plain event.
    const touch = new Event("pointerover", { bubbles: true });
    Object.defineProperty(touch, "pointerType", { value: "touch" });
    fireEvent(screen.getByRole("button"), touch);
    expect(tip()).toBeNull();
  });

  it("the labelled variant has no tooltip (it already prints its label)", () => {
    render(<Harness variant="labelled" />);
    const button = screen.getByRole("button");
    fireEvent.pointerEnter(button);
    act(() => button.focus());
    expect(tip()).toBeNull();
    expect(button.textContent).toBe("Alert me at kickoff");
  });

  it("keeps the existing aria-labels", () => {
    const { rerender } = render(<Harness />);
    expect(screen.getByRole("button", { name: "Alert me at kickoff" })).not.toBeNull();
    rerender(<Harness started />);
    expect(screen.getByRole("button", { name: "Match started" })).not.toBeNull();
    rerender(<Harness started finished />);
    expect(screen.getByRole("button", { name: "Match finished" })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Match started" })).toBeNull();
  });
});

describe("Started", () => {
  it("is aria-disabled (not disabled), takes focus, and a tap shows the label for ~2.5s without an API call", () => {
    render(<Harness started />);
    const button = screen.getByRole("button", { name: "Match started" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.getAttribute("aria-pressed")).toBeNull();

    fireEvent.click(button);
    expect(tip()?.textContent).toBe("Match started");
    act(() => {
      vi.advanceTimersByTime(STARTED_TIP_MS - 1);
    });
    expect(tip()).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(tip()).toBeNull();
    expect(setKickoffAlert).not.toHaveBeenCalled();
    expect(button.getAttribute("aria-label")).toBe("Match started");
  });
});

describe("Started and finished", () => {
  it("is aria-disabled, and the tooltip, aria-label and tap label all read 'Match finished'", () => {
    render(<Harness started finished />);
    const button = screen.getByRole("button", { name: "Match finished" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(button.getAttribute("aria-disabled")).toBe("true");
    act(() => button.focus());
    expect(tip()?.textContent).toBe("Match finished");
    act(() => button.blur());
    expect(tip()).toBeNull();

    fireEvent.click(button);
    expect(tip()?.textContent).toBe("Match finished");
    act(() => {
      vi.advanceTimersByTime(STARTED_TIP_MS);
    });
    expect(tip()).toBeNull();
    expect(setKickoffAlert).not.toHaveBeenCalled();
  });

  it("the labelled variant prints 'Match finished'", () => {
    render(<Harness started finished variant="labelled" />);
    expect(screen.getByRole("button").textContent).toBe("Match finished");
  });
});

describe("a first hover shows the tooltip", () => {
  it("shows on the very first pointer enter of a Started bell, and again on the second", () => {
    render(<Harness started />);
    const button = screen.getByRole("button");
    fireEvent.pointerEnter(button);
    expect(tip()?.textContent).toBe("Match started");
    fireEvent.pointerLeave(button);
    expect(tip()).toBeNull();
    fireEvent.pointerEnter(button);
    expect(tip()?.textContent).toBe("Match started");
  });

  it("a bell that turns Started after mount (409) shows its tooltip on the next first hover", async () => {
    const { SportsApiError, MATCH_ALREADY_STARTED_CODE } = await import("../../api/sports");
    vi.mocked(setKickoffAlert).mockRejectedValue(
      new SportsApiError("started", { status: 409, code: MATCH_ALREADY_STARTED_CODE }),
    );
    render(<Harness />);
    const button = screen.getByRole("button");
    fireEvent.pointerEnter(button);
    fireEvent.click(button);
    await flush();
    expect(tip()?.textContent).toBe("Match started");
    fireEvent.pointerLeave(button);
    fireEvent.pointerEnter(button);
    expect(tip()?.textContent).toBe("Match started");
  });
});

describe("toggle is unchanged", () => {
  it("Off -> PUT -> On, and On -> DELETE -> Off", async () => {
    vi.mocked(setKickoffAlert).mockImplementation(async (_id: string, on: boolean) => on);
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Alert me at kickoff" }));
    await flush();
    expect(setKickoffAlert).toHaveBeenLastCalledWith("m1", true);
    const on = screen.getByRole("button", { name: "Alert on" });
    expect(on.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(on);
    await flush();
    expect(setKickoffAlert).toHaveBeenLastCalledWith("m1", false);
    expect(screen.getByRole("button", { name: "Alert me at kickoff" }).getAttribute("aria-pressed")).toBe("false");
    expect(setKickoffAlert).toHaveBeenCalledTimes(2);
  });
});
