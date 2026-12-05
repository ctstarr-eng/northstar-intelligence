// Shared helpers for the private admin dashboard.
import { sameOrigin } from './util';

export const OUTREACH_STATUSES = [
  ['not_contacted', 'Not Contacted'],
  ['ready', 'Ready for Outreach'],
  ['contacted', 'Contacted'],
  ['responded', 'Responded'],
  ['interested', 'Interested'],
  ['not_interested', 'Not Interested'],
  ['client', 'Client'],
] as const;
export type OutreachStatus = (typeof OUTREACH_STATUSES)[number][0];
export const OUTREACH_IDS = OUTREACH_STATUSES.map(([id]) => id) as readonly string[];
export const outreachLabel = (id: string | null | undefined) => OUTREACH_STATUSES.find(([k]) => k === id)?.[1] ?? 'Not Contacted';

export const REQUEST_STATUSES = [
  ['new', 'New'], ['in_progress', 'In progress'], ['delivered', 'Delivered'], ['declined', 'Declined'],
] as const;
export const requestLabel = (id: string) => REQUEST_STATUSES.find(([k]) => k === id)?.[1] ?? id;

export const MESSAGE_STATUSES = [['new', 'New'], ['replied', 'Replied'], ['archived', 'Archived']] as const;

export function fmtDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  return d.toLocaleString('en-US', withTime
    ? { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' }
    : { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function relTime(iso: string | null | undefined): string {
  if (!iso) return '–';
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 14) return `${Math.floor(s / 86400)} d ago`;
  return fmtDate(iso);
}

/** YYYY-MM-DD or null. */
export function dateOnly(v: FormDataEntryValue | null): string | null {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

/** Parse a POSTed admin form after a same-origin check. Returns null if the request is not acceptable. */
export async function adminForm(req: Request): Promise<FormData | null> {
  if (req.method !== 'POST' || !sameOrigin(req)) return null;
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > 64_000) return null;
  try { return await req.formData(); } catch { return null; }
}

export const scoreBand = (n: number | null | undefined) => n == null ? 'na' : n >= 75 ? 'good' : n >= 50 ? 'fair' : 'low';

/** Only allow redirects back into the admin area. */
export function safeNext(v: string | null): string {
  return v && /^\/admin(\/[A-Za-z0-9/_?=&%.-]*)?$/.test(v) && !v.startsWith('//') ? v : '/admin';
}
