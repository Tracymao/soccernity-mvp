// The real Tab order of the Report dialog, used by its focus trap (Decision Log #824).
//
// A browser puts only ONE radio of a group in the Tab order: the checked one, or, when none is checked, the first
// going forward and the last going back. A trap that treats every radio as a stop believes the first stop is the
// group's first radio, so with a later reason chosen Shift+Tab on the checked radio is not caught and focus leaves
// the dialog. This helper returns the stops the browser really uses, so the trap's first and last are the true edges.

const FOCUSABLE = 'button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])';

function isHidden(el: HTMLElement, root: HTMLElement): boolean {
  for (let node: HTMLElement | null = el; node && node !== root.parentElement; node = node.parentElement) {
    if (node.hasAttribute("hidden")) return true;
    const style = getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden") return true;
  }
  return false;
}

export function getTabStops(root: HTMLElement): HTMLElement[] {
  const candidates = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) =>
      !el.matches(":disabled") &&
      el.getAttribute("tabindex") !== "-1" &&
      !(el instanceof HTMLInputElement && el.type === "hidden") &&
      !isHidden(el, root),
  );

  // One stop per radio group: the checked radio, else the group's first. A radio with no name is its own group.
  const groups = new Map<string, HTMLInputElement[]>();
  for (const el of candidates) {
    if (el instanceof HTMLInputElement && el.type === "radio" && el.name) {
      const key = el.name;
      groups.set(key, [...(groups.get(key) ?? []), el]);
    }
  }
  const radioStop = new Map<string, HTMLInputElement>();
  groups.forEach((radios, key) => radioStop.set(key, radios.find((r) => r.checked) ?? radios[0]));

  return candidates.filter((el) => {
    if (el instanceof HTMLInputElement && el.type === "radio" && el.name) return radioStop.get(el.name) === el;
    return true;
  });
}
