/** True when the date of birth ("2011-04-09", with or without a time) is at least 16 years ago. False when it can't be read. */
export function isAtLeast16(dateOfBirth: string | undefined): boolean {
  const [y, m, d] = (dateOfBirth ?? "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return false;
  const now = new Date();
  return now >= new Date(y + 16, m - 1, d);
}
