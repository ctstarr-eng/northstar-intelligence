// SSRF protection for the crawler. Every outbound request to a visitor-supplied
// website goes through safeFetch(), which:
//  - allows only http/https on the default ports, with no credentials in the URL
//  - rejects IP-literal hosts and internal hostnames
//  - resolves the hostname over DNS-over-HTTPS and rejects private, loopback,
//    link-local, metadata and other reserved addresses (IPv4 and IPv6)
//  - follows redirects manually (max 5), re-validating every hop
//  - enforces a timeout and a maximum response size

export class BlockedTargetError extends Error {
  constructor(message: string) { super(message); this.name = 'BlockedTargetError'; }
}

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.intranet', '.lan', '.home', '.corp', '.localdomain', '.arpa', '.test', '.invalid', '.example'];
const BLOCKED_HOSTS = new Set(['localhost', 'metadata', 'metadata.google.internal', 'instance-data', 'kubernetes.default']);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

const V4_BLOCKED: [string, number][] = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
];

export function isBlockedIPv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  if (n === null) return true;
  return V4_BLOCKED.some(([base, bits]) => {
    const b = ipv4ToInt(base)!;
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return ((n & mask) >>> 0) === ((b & mask) >>> 0);
  });
}

function expandIPv6(ip: string): number[] | null {
  let s = ip.toLowerCase().replace(/^\[|\]$/g, '');
  const zone = s.indexOf('%'); if (zone >= 0) s = s.slice(0, zone);
  // Embedded IPv4 (e.g. ::ffff:1.2.3.4)
  const v4 = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const n = ipv4ToInt(v4[1]!); if (n === null) return null;
    s = s.slice(0, -v4[1]!.length) + ((n >>> 16) & 0xffff).toString(16) + ':' + (n & 0xffff).toString(16);
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 && missing !== 0) return null;
  if (missing < 0) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill('0'), ...tail];
  if (groups.length !== 8) return null;
  const out: number[] = [];
  for (const g of groups) { if (!/^[0-9a-f]{1,4}$/.test(g)) return null; out.push(parseInt(g, 16)); }
  return out;
}

export function isBlockedIPv6(ip: string): boolean {
  const g = expandIPv6(ip);
  if (!g) return true;
  const allZeroPrefix = (n: number) => g.slice(0, n).every((x) => x === 0);
  if (allZeroPrefix(8)) return true;                                  // ::
  if (allZeroPrefix(7) && g[7] === 1) return true;                    // ::1
  if (allZeroPrefix(5) && g[5] === 0xffff) {                          // ::ffff:a.b.c.d (IPv4-mapped)
    return isBlockedIPv4(`${g[6]! >> 8}.${g[6]! & 255}.${g[7]! >> 8}.${g[7]! & 255}`);
  }
  if (allZeroPrefix(6)) return true;                                  // ::a.b.c.d (deprecated IPv4-compatible)
  if (g[0] === 0x64 && g[1] === 0xff9b) {                             // 64:ff9b::/96 NAT64 → check embedded v4
    return isBlockedIPv4(`${g[6]! >> 8}.${g[6]! & 255}.${g[7]! >> 8}.${g[7]! & 255}`);
  }
  const first = g[0]!;
  if ((first & 0xfe00) === 0xfc00) return true;                       // fc00::/7 unique local
  if ((first & 0xffc0) === 0xfe80) return true;                       // fe80::/10 link-local
  if ((first & 0xffc0) === 0xfec0) return true;                       // fec0::/10 site-local
  if ((first & 0xff00) === 0xff00) return true;                       // ff00::/8 multicast
  if (first === 0x2001 && g[1] === 0x0db8) return true;               // 2001:db8::/32 documentation
  if (first === 0x2001 && g[1]! < 0x0200) return true;                // 2001::/23 IETF special (incl. Teredo)
  if (first === 0x2002) return true;                                  // 6to4 (can embed private v4)
  if ((first & 0xe000) !== 0x2000) return true;                       // outside 2000::/3 global unicast
  return false;
}

function isIpLiteral(host: string): boolean {
  return /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':') || /^\[.*\]$/.test(host);
}

export interface TargetPolicy { allowPrivate: boolean }

/** Parse and statically validate a URL (no network). Returns the normalized URL. */
export function validateUrlShape(raw: string, policy: TargetPolicy = { allowPrivate: false }): URL {
  let input = raw.trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(input)) input = `https://${input}`;
  let url: URL;
  try { url = new URL(input); } catch { throw new BlockedTargetError('That does not look like a valid web address.'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new BlockedTargetError('Only http and https websites can be audited.');
  if (url.username || url.password) throw new BlockedTargetError('Web addresses with login details are not supported.');
  if (url.port && url.port !== '80' && url.port !== '443') {
    if (!(policy.allowPrivate && (url.hostname === 'localhost' || url.hostname === '127.0.0.1'))) {
      throw new BlockedTargetError('Only websites on standard ports can be audited.');
    }
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (policy.allowPrivate && (host === 'localhost' || host === '127.0.0.1')) return url;
  if (isIpLiteral(host)) throw new BlockedTargetError('Please enter a domain name rather than an IP address.');
  if (!host.includes('.') || BLOCKED_HOSTS.has(host) || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new BlockedTargetError('That website address cannot be audited.');
  }
  if (host.length > 253 || !/^[a-z0-9.-]+$/.test(host)) throw new BlockedTargetError('That does not look like a valid public domain.');
  url.hash = '';
  return url;
}

const dnsCache = new Map<string, Promise<void>>();

async function dohLookup(host: string, type: 'A' | 'AAAA'): Promise<{ addrs: string[]; cnames: string[] }> {
  const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, {
    headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new BlockedTargetError('Could not look up that website’s address.');
  const data = await res.json<{ Status: number; Answer?: { type: number; data: string }[] }>();
  if (data.Status !== 0 && data.Status !== 3) throw new BlockedTargetError('Could not look up that website’s address.');
  const want = type === 'A' ? 1 : 28;
  const answers = data.Answer ?? [];
  return { addrs: answers.filter((a) => a.type === want).map((a) => a.data), cnames: answers.filter((a) => a.type === 5).map((a) => a.data) };
}

/** Resolve the host and ensure every address is public. Cached per host for the isolate. */
export function assertPublicHost(host: string, policy: TargetPolicy): Promise<void> {
  if (policy.allowPrivate && (host === 'localhost' || host === '127.0.0.1')) return Promise.resolve();
  const key = host.toLowerCase();
  let p = dnsCache.get(key);
  if (!p) {
    p = (async () => {
      const [a, aaaa] = await Promise.all([dohLookup(key, 'A'), dohLookup(key, 'AAAA')]);
      const all = [...a.addrs, ...aaaa.addrs];
      if (all.length === 0) throw new BlockedTargetError('That website could not be found. Please check the address.');
      for (const ip of a.addrs) if (isBlockedIPv4(ip)) throw new BlockedTargetError('That website address points to a private network and cannot be audited.');
      for (const ip of aaaa.addrs) if (isBlockedIPv6(ip)) throw new BlockedTargetError('That website address points to a private network and cannot be audited.');
      for (const c of [...a.cnames, ...aaaa.cnames]) {
        const ch = c.toLowerCase().replace(/\.$/, '');
        if (BLOCKED_HOSTS.has(ch) || BLOCKED_HOST_SUFFIXES.some((s) => ch.endsWith(s))) throw new BlockedTargetError('That website address cannot be audited.');
      }
    })();
    dnsCache.set(key, p);
    p.catch(() => dnsCache.delete(key));
  }
  return p;
}

export interface SafeResponse {
  url: string;            // final URL after redirects
  status: number;
  headers: Headers;
  body: string;           // decoded text, truncated to maxBytes
  truncated: boolean;
  redirects: string[];
  ms: number;
}

export const USER_AGENT = 'NorthstarAuditBot/1.0 (+preliminary website assessment; respects robots.txt)';

export async function safeFetch(
  rawUrl: string,
  opts: { policy: TargetPolicy; method?: 'GET' | 'HEAD'; timeoutMs?: number; maxBytes?: number; accept?: string; maxRedirects?: number },
): Promise<SafeResponse> {
  const { policy, method = 'GET', timeoutMs = 10_000, maxBytes = 1_500_000, accept = 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5', maxRedirects = 5 } = opts;
  const started = Date.now();
  const redirects: string[] = [];
  let current = validateUrlShape(rawUrl, policy);
  for (let hop = 0; ; hop++) {
    await assertPublicHost(current.hostname, policy);
    const res = await fetch(current.toString(), {
      method,
      redirect: 'manual',
      headers: { 'User-Agent': USER_AGENT, Accept: accept, 'Accept-Language': 'en' },
      signal: AbortSignal.timeout(Math.max(1000, timeoutMs - (Date.now() - started))),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      if (hop >= maxRedirects) throw new BlockedTargetError('Too many redirects.');
      const next = new URL(res.headers.get('location')!, current);
      redirects.push(next.toString());
      current = validateUrlShape(next.toString(), policy);
      await res.body?.cancel();
      continue;
    }
    let body = '';
    let truncated = false;
    if (method === 'GET' && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) { truncated = true; body += decoder.decode(value.slice(0, value.byteLength - (size - maxBytes))); await reader.cancel(); break; }
        body += decoder.decode(value, { stream: true });
      }
    } else {
      await res.body?.cancel();
    }
    return { url: current.toString(), status: res.status, headers: res.headers, body, truncated, redirects, ms: Date.now() - started };
  }
}

/** Development-only escape hatch, honoured only when the site itself runs on localhost. */
export function targetPolicy(env: Env): TargetPolicy {
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(env.PUBLIC_SITE_URL ?? '');
  return { allowPrivate: local && env.DEV_ALLOW_PRIVATE_TARGETS === 'true' };
}
