// POST /api/report-request: request a comprehensive analysis from a report page.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getDb } from '../../server/db';
import { cleanText, ipHash, isValidEmail, json, newId, nowIso, readJson, sameOrigin } from '../../server/util';
import { allow } from '../../server/ratelimit';
import { notify } from '../../server/notify';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!sameOrigin(request)) return json({ error: 'Invalid request origin.' }, 403);
  const body = await readJson(request);
  if (!body) return json({ error: 'Invalid request.' }, 400);
  if (cleanText(body.company_website_confirm, 200)) return json({ ok: true }); // honeypot: pretend success
  const token = cleanText(body.token, 64);
  const name = cleanText(body.name, 120);
  const businessName = cleanText(body.business_name, 160);
  const email = cleanText(body.email, 254).toLowerCase();
  const message = cleanText(body.message, 3000);
  const fieldErrors: Record<string, string> = {};
  if (!name) fieldErrors.name = 'Please enter your name.';
  if (!businessName) fieldErrors.business_name = 'Please enter your business name.';
  if (!isValidEmail(email)) fieldErrors.email = 'Please enter a valid email address.';
  if (Object.keys(fieldErrors).length) return json({ error: 'Please check the highlighted fields.', fieldErrors }, 422);

  const db = await getDb(env);
  if (!(await allow(db, [[`rr:ip:${await ipHash(request, env)}`, 3600, 5]]))) return json({ error: 'Too many requests. Please try again later.' }, 429);
  const audit = await db.prepare("SELECT id, business_id, requested_url FROM audits WHERE public_token = ? AND status = 'complete'").bind(token).first<{ id: string; business_id: string; requested_url: string }>();
  if (!audit) return json({ error: 'This report could not be found.' }, 404);

  const dupe = await db.prepare('SELECT 1 FROM report_requests WHERE audit_id = ? AND email = ?').bind(audit.id, email).first();
  if (dupe) return json({ ok: true, duplicate: true });

  await db.batch([
    db.prepare('INSERT INTO report_requests (id, business_id, audit_id, name, business_name, email, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(newId(), audit.business_id, audit.id, name, businessName, email, message || null, nowIso()),
    db.prepare(`UPDATE businesses SET report_requested = 1, name = CASE WHEN name IS NULL THEN ? ELSE name END,
        name_source = CASE WHEN name IS NULL THEN 'request form' ELSE name_source END WHERE id = ?`).bind(businessName, audit.business_id),
  ]);
  await notify(env, {
    type: 'report_request', title: `Comprehensive report requested: ${businessName}`,
    body: `${name} <${email}>\n${audit.requested_url}${message ? `\n\n${message}` : ''}`, businessId: audit.business_id, auditId: audit.id, link: `/admin/business/${audit.business_id}`,
  });
  return json({ ok: true });
};
