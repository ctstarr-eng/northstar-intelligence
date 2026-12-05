// POST /api/unsubscribe: suppress future emails to the address on an audit.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getDb } from '../../server/db';
import { nowIso } from '../../server/util';

export const prerender = false;

export const POST: APIRoute = async ({ request, url, redirect }) => {
  const form = await request.formData().catch(() => null);
  const t = String(form?.get('t') ?? url.searchParams.get('t') ?? '');
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(t)) return redirect('/unsubscribe?status=invalid', 303);
  const db = await getDb(env);
  const a = await db.prepare('SELECT email, business_id FROM audits WHERE public_token = ?').bind(t).first<{ email: string; business_id: string }>();
  if (!a) return redirect('/unsubscribe?status=invalid', 303);
  await db.batch([
    db.prepare('INSERT INTO email_suppressions (email, reason, created_at) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING').bind(a.email.toLowerCase(), 'unsubscribed', nowIso()),
    db.prepare('UPDATE businesses SET marketing_consent = 0 WHERE id = ? AND lower(contact_email) = ?').bind(a.business_id, a.email.toLowerCase()),
  ]);
  // One-click unsubscribe (RFC 8058) posts here without a browser; answer plainly.
  if (!form?.get('t')) return new Response('Unsubscribed', { status: 200 });
  return redirect('/unsubscribe?status=done', 303);
};
