// getTabStops — the real Tab order of the Report dialog (Decision Log #824).
import { describe, it, expect, afterEach } from "vitest";
import { getTabStops } from "./reportFocus";

afterEach(() => {
  document.body.innerHTML = "";
});

function mount(html: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.appendChild(root);
  return root;
}

const radios = (checked: number | null) =>
  [0, 1, 2]
    .map((i) => `<input type="radio" name="reason" id="r${i}" ${checked === i ? "checked" : ""} />`)
    .join("");

describe("getTabStops", () => {
  it("with the third radio checked, the stops start at that radio and the first radio is not a stop", () => {
    const root = mount(`${radios(2)}<button id="cancel">Cancel</button><button id="send">Send</button>`);
    expect(getTabStops(root).map((n) => n.id)).toEqual(["r2", "cancel", "send"]);
  });

  it("with none checked, the group's first radio is a stop and the others are not", () => {
    const root = mount(`${radios(null)}<button id="cancel">Cancel</button>`);
    expect(getTabStops(root).map((n) => n.id)).toEqual(["r0", "cancel"]);
  });

  it("keeps the details field and buttons in document order", () => {
    const root = mount(`${radios(1)}<textarea id="d"></textarea><button id="cancel">Cancel</button>`);
    expect(getTabStops(root).map((n) => n.id)).toEqual(["r1", "d", "cancel"]);
  });

  it("skips disabled, hidden, display:none, visibility:hidden and tabindex=-1 elements", () => {
    const root = mount(
      `<button id="a">a</button>
       <button id="dis" disabled>x</button>
       <button id="hid" hidden>x</button>
       <div style="display:none"><button id="none">x</button></div>
       <button id="vis" style="visibility:hidden">x</button>
       <button id="neg" tabindex="-1">x</button>
       <input id="hidden-input" type="hidden" />
       <fieldset disabled><button id="fs">x</button></fieldset>
       <button id="z">z</button>`,
    );
    expect(getTabStops(root).map((n) => n.id)).toEqual(["a", "z"]);
  });

  it("treats a checked radio that is disabled as no stop, and falls back to the first enabled radio", () => {
    const root = mount(
      `<input type="radio" name="g" id="r0" /><input type="radio" name="g" id="r1" checked disabled /><button id="b">b</button>`,
    );
    expect(getTabStops(root).map((n) => n.id)).toEqual(["r0", "b"]);
  });

  it("checkboxes are each a stop", () => {
    const root = mount(`<input type="checkbox" id="c0" /><input type="checkbox" id="c1" /><button id="b">b</button>`);
    expect(getTabStops(root).map((n) => n.id)).toEqual(["c0", "c1", "b"]);
  });
});
