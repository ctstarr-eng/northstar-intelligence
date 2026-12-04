// Form validation helpers. Kept framework-free so they can be reused by a
// future automated audit flow or server-side handler.

/** Accepts "example.com", "www.example.com/path" or full URLs. Returns a normalized https URL or null. */
export function normalizeWebsite(input: string): string | null {
  let value = input.trim();
  if (!value || /\s/.test(value)) return null;
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(value)) value = `https://${value}`;
  let u: URL;
  try { u = new URL(value); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const host = u.hostname;
  // Require a dot and a plausible top-level domain (letters, at least 2).
  if (!/^(?=.{4,253}$)([a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/i.test(host)) return null;
  return `${u.origin}${u.pathname === '/' ? '' : u.pathname}${u.search}`;
}

export function isValidEmail(input: string): boolean {
  const v = input.trim();
  return v.length <= 254 && /^[^\s@"(),:;<>[\]\\]+@([a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/i.test(v);
}

/** Optional phone: if present, must contain 7–15 digits and only phone-like characters. */
export function isValidPhone(input: string): boolean {
  const v = input.trim();
  if (!v) return true;
  if (!/^[\d\s()+.\-x]+$/i.test(v)) return false;
  const digits = v.replace(/\D/g, '').length;
  return digits >= 7 && digits <= 15;
}
