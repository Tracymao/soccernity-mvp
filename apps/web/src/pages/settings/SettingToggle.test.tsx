// SettingToggle: busy, describedBy, disabled and the kept markup (Decision Log #776).
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import SettingToggle, { SettingSwitchIndicator } from "./SettingToggle";

afterEach(cleanup);

function Harness({ busy, onChange }: { busy?: boolean; onChange: () => void }) {
  return (
    <div>
      <p id="label">Label</p>
      <p id="desc">Description</p>
      <SettingToggle labelledBy="label" describedBy="desc" checked={false} busy={busy} onChange={onChange} />
    </div>
  );
}

describe("SettingToggle", () => {
  it("is a role=switch button named by labelledBy and described by describedBy", () => {
    render(<Harness onChange={() => {}} />);
    const sw = screen.getByRole("switch", { name: "Label" });
    expect(sw.tagName).toBe("BUTTON");
    expect(sw.getAttribute("aria-describedby")).toBe("desc");
    expect(sw.getAttribute("aria-checked")).toBe("false");
  });

  it("busy: stays focusable (not disabled), sets aria-busy, and a press does nothing", () => {
    const onChange = vi.fn();
    render(<Harness busy onChange={onChange} />);
    const sw = screen.getByRole("switch", { name: "Label" }) as HTMLButtonElement;
    expect(sw.disabled).toBe(false);
    expect(sw.getAttribute("aria-busy")).toBe("true");
    sw.focus();
    fireEvent.click(sw);
    expect(onChange).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(sw);
  });

  it("not busy: a press calls onChange, and aria-busy is absent", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const sw = screen.getByRole("switch", { name: "Label" });
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(sw.getAttribute("aria-busy")).toBeNull();
  });

  it("Space leaves focus on the switch through a save that turns busy on and off", async () => {
    function Saving() {
      const [on, setOn] = useState(false);
      const [busy, setBusy] = useState(false);
      return (
        <div>
          <p id="l">Row</p>
          <SettingToggle
            labelledBy="l"
            checked={on}
            busy={busy}
            onChange={() => {
              setOn(true);
              setBusy(true);
              setTimeout(() => setBusy(false), 0);
            }}
          />
        </div>
      );
    }
    render(<Saving />);
    const sw = screen.getByRole("switch", { name: "Row" });
    sw.focus();
    // A browser turns Space on a button into a click on keyup; jsdom does not, so send it.
    fireEvent.keyDown(sw, { key: " ", code: "Space" });
    fireEvent.keyUp(sw, { key: " ", code: "Space" });
    fireEvent.click(sw);
    expect(sw.getAttribute("aria-busy")).toBe("true");
    expect(document.activeElement).toBe(sw);
    await new Promise((r) => setTimeout(r, 10));
    expect(sw.getAttribute("aria-busy")).toBeNull();
    expect(document.activeElement).toBe(sw);
    expect(sw.getAttribute("aria-checked")).toBe("true");
  });

  it("disabled stays disabled (the static switches)", () => {
    const onChange = vi.fn();
    render(<SettingToggle labelledBy="x" checked disabled onChange={onChange} />);
    const sw = document.querySelector("button[role=switch]") as HTMLButtonElement;
    expect(sw.disabled).toBe(true);
    expect(sw.getAttribute("aria-checked")).toBe("true");
    expect(sw.className).toContain("setting-toggle--on");
  });
});

describe("SettingSwitchIndicator (Decision Log #816)", () => {
  it("is a role=img span with the given label: not a button, no aria-checked", () => {
    render(<SettingSwitchIndicator checked={false} label="Authenticator app: off" />);
    const el = screen.getByRole("img", { name: "Authenticator app: off" });
    expect(el.tagName).toBe("SPAN");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(el.hasAttribute("aria-checked")).toBe(false);
  });

  it("is not focusable and not in the tab order", () => {
    render(<SettingSwitchIndicator checked label="Authenticator app: on" />);
    const el = screen.getByRole("img", { name: "Authenticator app: on" });
    expect(el.hasAttribute("tabindex")).toBe(false);
    el.focus();
    expect(document.activeElement).not.toBe(el);
  });

  it("carries setting-toggle--on only when checked, and always the indicator modifier and the knob", () => {
    const { rerender } = render(<SettingSwitchIndicator checked={false} label="x" />);
    let el = screen.getByRole("img", { name: "x" });
    expect(el.className).toContain("setting-toggle setting-toggle--indicator");
    expect(el.className).not.toContain("setting-toggle--on");
    expect(el.querySelector(".setting-toggle__knob")).not.toBeNull();
    rerender(<SettingSwitchIndicator checked label="x" />);
    el = screen.getByRole("img", { name: "x" });
    expect(el.className).toContain("setting-toggle--on");
  });

  it("leaves SettingToggle itself alone: still a role=switch button, never the indicator class", () => {
    render(<SettingToggle labelledBy="x" checked onChange={() => {}} />);
    const sw = document.querySelector("button[role=switch]") as HTMLButtonElement;
    expect(sw.className).not.toContain("setting-toggle--indicator");
    expect(sw.getAttribute("aria-checked")).toBe("true");
  });
});
