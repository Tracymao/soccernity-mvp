import { clientIpKey } from './client-ip-key.util';

describe('clientIpKey', () => {
  it('leaves an IPv4 address as it is', () => {
    expect(clientIpKey('203.0.113.9')).toBe('203.0.113.9');
  });

  it('treats an IPv4-mapped IPv6 address as the IPv4 address', () => {
    expect(clientIpKey('::ffff:203.0.113.9')).toBe('203.0.113.9');
  });

  it('gives every address inside one /64 the same key', () => {
    const a = clientIpKey('2001:db8:1234:5678::1');
    const b = clientIpKey('2001:db8:1234:5678:abcd:ef01:2345:6789');
    const c = clientIpKey('2001:0db8:1234:5678:0000:0000:0000:0002');
    expect(a).toBe(b);
    expect(a).toBe(c);
    expect(a).toBe('2001:db8:1234:5678::/64');
  });

  it('keeps different /64 prefixes apart', () => {
    expect(clientIpKey('2001:db8:1234:5678::1')).not.toBe(clientIpKey('2001:db8:1234:5679::1'));
    expect(clientIpKey('2001:db8:1234:5678::1')).not.toBe(clientIpKey('2001:db8:1235:5678::1'));
  });

  it('handles the loopback and compressed forms', () => {
    expect(clientIpKey('::1')).toBe('0:0:0:0::/64');
    expect(clientIpKey('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
  });

  it('returns "unknown" for a missing address and passes through text it cannot parse', () => {
    expect(clientIpKey(undefined)).toBe('unknown');
    expect(clientIpKey('')).toBe('unknown');
    expect(clientIpKey('not-an-ip')).toBe('not-an-ip');
  });
});
