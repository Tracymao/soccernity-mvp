// CH-H27 -- the one-step "Back" on the Match Centre. A match opened from a row carries this in its
// router state. The value is new on every page load, so a reload (the browser keeps history state)
// shows no Back link, and neither does a direct visit or a link from outside.
const PAGE_LOAD = `${Date.now()}-${Math.random()}`;

export const fromMatchState = { fromMatch: PAGE_LOAD };

export const cameFromMatch = (state: unknown): boolean =>
  (state as { fromMatch?: unknown } | null)?.fromMatch === PAGE_LOAD;
