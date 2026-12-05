// Admin notifications: always recorded in the dashboard feed; emailed immediately for
// events that need attention, and batched into a daily digest for routine completions.
import { getDb } from './db';
import { newId, nowIso } from './util';
import { adminEmail, sendEmail, emailConfigured } from './email';

export type NotificationType = 'audit_complete' | 'audit_failed' | 'report_request' | 'email_failed' | 'contact';
const IMMEDIATE: NotificationType[] = ['report_request', 'audit_failed', 'email_failed', 'contact'];

export async function notify(env: Env, n: { type: NotificationType; title: string; body?: string; businessId?: string; auditId?: string; link?: string }) {
  const db = await getDb(env);
  const id = newId();
  await db.prepare('INSERT INTO notifications (id, type, title, body, business_id, audit_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, n.type, n.title, n.body ?? null, n.businessId ?? null, n.auditId ?? null, nowIso()).run();
  if (IMMEDIATE.includes(n.type) && env.ADMIN_NOTIFY_EMAIL && emailConfigured(env)) {
    const link = new URL(n.link ?? '/admin', env.PUBLIC_SITE_URL).toString();
    const m = adminEmail(n.title, (n.body ?? '').split('\n').filter(Boolean), link);
    const r = await sendEmail(env, { to: env.ADMIN_NOTIFY_EMAIL, ...m });
    if (r.status === 'sent') await db.prepare('UPDATE notifications SET emailed = 1 WHERE id = ?').bind(id).run();
  }
}

/** Daily digest of completed audits not yet emailed (run by the cron trigger). */
export async function runDailyDigest(env: Env) {
  const db = await getDb(env);
  // Housekeeping: expire old rate-limit windows and admin sessions.
  await db.batch([
    db.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(Math.floor(Date.now() / 1000) - 3 * 86400),
    db.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').bind(nowIso()),
  ]);
  if (!env.ADMIN_NOTIFY_EMAIL || !emailConfigured(env)) return;
  const { results } = await db.prepare("SELECT id, title, body FROM notifications WHERE type = 'audit_complete' AND emailed = 0 ORDER BY created_at LIMIT 200").all<{ id: string; title: string; body: string | null }>();
  if (!results.length) return;
  const m = adminEmail(`${results.length} new audit${results.length === 1 ? '' : 's'} completed`, results.map((r) => `${r.title}${r.body ? ` (${r.body.split('\n')[0]})` : ''}`), new URL('/admin/prospects?outreach=not_contacted', env.PUBLIC_SITE_URL).toString());
  const r = await sendEmail(env, { to: env.ADMIN_NOTIFY_EMAIL, ...m });
  if (r.status === 'sent') await db.batch(results.map((x) => db.prepare('UPDATE notifications SET emailed = 1 WHERE id = ?').bind(x.id)));
}
