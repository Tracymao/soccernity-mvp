import { isIPv6 } from 'net';

// The address a per-IP limit counts against. An IPv4 address is used as it is. An IPv6 address is cut to its /64 prefix
// (the first four groups): one household or one device normally holds a whole /64, and a person on IPv6 can otherwise
// switch address for every request. An IPv4-mapped IPv6 address (::ffff:1.2.3.4) counts as the IPv4 address.
export function clientIpKey(ip: string | undefined | null): string {
  if (!ip) return 'unknown';
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped) return mapped[1];
  const bare = ip.split('%')[0];
  if (!isIPv6(bare)) return ip;
  const groups = expandIpv6(bare);
  if (!groups) return ip;
  return `${groups.slice(0, 4).join(':')}::/64`;
}

function expandIpv6(address: string): string[] | null {
  let text = address.toLowerCase();
  // A dotted IPv4 tail (::ffff:1.2.3.4 style) takes the place of two groups.
  const tail = /(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
  if (tail) {
    const [a, b, c, d] = tail.slice(1).map(Number);
    text = text.slice(0, tail.index) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const rest = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 1 ? head.length !== 8 : missing < 0) return null;
  const all = halves.length === 1 ? head : [...head, ...Array<string>(missing).fill('0'), ...rest];
  return all.map((g) => g.replace(/^0+(?=.)/, ''));
}
