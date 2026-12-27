// The mailbox an address delivers to, for the one question "are these two addresses the same inbox?". Used to refuse a
// guardian address that is the child's own.
//   - lower-case and trimmed;
//   - anything from the first `+` in the local part is dropped (name+tag@x.com delivers to name@x.com);
//   - for gmail.com and googlemail.com, dots in the local part are removed and the two domains count as one.
// It is deliberately only for comparing. Never store or send to the canonical form.
const GMAIL_DOMAINS: ReadonlySet<string> = new Set(['gmail.com', 'googlemail.com']);

export function canonicalMailbox(address: string): string {
  const lowered = String(address ?? '').trim().toLowerCase();
  const at = lowered.lastIndexOf('@');
  if (at < 0) return lowered;
  let local = lowered.slice(0, at);
  let domain = lowered.slice(at + 1);
  const plus = local.indexOf('+');
  if (plus >= 0) local = local.slice(0, plus);
  if (GMAIL_DOMAINS.has(domain)) {
    local = local.replace(/\./g, '');
    domain = 'gmail.com';
  }
  return `${local}@${domain}`;
}

export function isSameMailbox(a: string, b: string): boolean {
  return canonicalMailbox(a) === canonicalMailbox(b);
}
