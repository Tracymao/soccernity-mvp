// Sign-up age step: this browser keeps, for 24 hours from the latest such entry, a note that a date of birth under 18 was
// entered. The note is an expiry time only -- never the date of birth. Where storage cannot be used, the note is held in
// memory for as long as the page stays open, and sign-up carries on as normal.
export const UNDER_18_STORAGE_KEY = "soccernity.signup.under18.v1";
export const UNDER_18_NOTE_MS = 24 * 60 * 60 * 1000;

// Only used when the note could not be written to storage.
let heldInMemory = 0;

export function rememberUnder18Entry(now: number = Date.now()): void {
  const expiresAt = now + UNDER_18_NOTE_MS;
  try {
    window.localStorage.setItem(UNDER_18_STORAGE_KEY, String(expiresAt));
    heldInMemory = 0;
  } catch {
    heldInMemory = expiresAt;
  }
}

export function hasRecentUnder18Entry(now: number = Date.now()): boolean {
  let stored = 0;
  try {
    stored = Number(window.localStorage.getItem(UNDER_18_STORAGE_KEY)) || 0;
    if (stored && stored <= now) window.localStorage.removeItem(UNDER_18_STORAGE_KEY);
  } catch {
    // Storage cannot be read: the note in memory is all there is.
  }
  return Math.max(stored, heldInMemory) > now;
}

/** Tests only: forgets the note held in memory. */
export function __resetUnder18MemoryForTests(): void {
  heldInMemory = 0;
}
