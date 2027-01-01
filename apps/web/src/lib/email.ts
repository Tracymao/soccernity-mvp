// A light check that something looks like an email address, used before a form is sent. The server still decides.
export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
