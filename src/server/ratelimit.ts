// Fixed-window rate limiting stored in D1.
export async function hit(db: D1Database, key: string, windowSec: number): Promise<number> {
  const window = Math.floor(Date.now() / 1000 / windowSec) * windowSec;
  const row = await db.prepare(
    'INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1) ON CONFLICT(key, window_start) DO UPDATE SET count = count + 1 RETURNING count',
  ).bind(key, window).first<{ count: number }>();
  return row?.count ?? 1;
}

/** Returns true if allowed. Each rule is [key, windowSeconds, maxHits]. */
export async function allow(db: D1Database, rules: [string, number, number][]): Promise<boolean> {
  for (const [key, win, max] of rules) {
    if ((await hit(db, key, win)) > max) return false;
  }
  return true;
}

/** Optional Cloudflare Turnstile bot check. Passes when not configured. */
export async function verifyTurnstile(env: Env, token: unknown, ip: string | null): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (typeof token !== 'string' || !token) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET_KEY); body.append('response', token); if (ip) body.append('remoteip', ip);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body, signal: AbortSignal.timeout(8000) });
    const d = await r.json<{ success: boolean }>();
    return !!d.success;
  } catch { return false; }
}
