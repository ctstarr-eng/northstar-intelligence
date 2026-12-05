// POST /api/contact: general contact form.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getDb } from '../../server/db';
import { cleanText, ipHash, isValidEmail, json, newId, nowIso, readJson, sameOrigin } from '../../server/util';
import { allow, verifyTurnstile } from '../../server/ratelimit';
import { notify } from '../../server/notify';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!sameOrigin(request)) return json({ error: 'Invalid request origin.' }, 403);
  const body = await readJson(request);
  if (!body) return json({ error: 'Invalid request.' }, 400);
  if (cleanText(body.company_website_confirm, 200)) return json({ ok: true });
  const name = cleanText(body.name, 120);
  const email = cleanText(body.email, 254).toLowerCase();
  const businessName = cleanText(body.business_name, 160);
  const website = cleanText(body.website, 300);
  const message = cleanText(body.message, 5000);
  const fieldErrors: Record<string, string> = {};
  if (!name) fieldErrors.name = 'Please enter your name.';
  if (!isValidEmail(email)) fieldErrors.email = 'Please enter a valid email address.';
  if (message.length < 10) fieldErrors.message = 'Please include a short message (at least 10 characters).';
  if (Object.keys(fieldErrors).length) return json({ error: 'Please check the highlighted fields.', fieldErrors }, 422);

  const db = await getDb(env);
  if (!(await verifyTurnstile(env, body.turnstile, request.headers.get('cf-connecting-ip')))) return json({ error: 'The security check did not complete. Please try again.' }, 400);
  if (!(await allow(db, [[`contact:ip:${await ipHash(request, env)}`, 3600, 5]]))) return json({ error: 'Too many messages. Please try again later.' }, 429);
  await db.prepare('INSERT INTO contact_messages (id, name, email, business_name, website, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(newId(), name, email, businessName || null, website || null, message, nowIso()).run();
  await notify(env, { type: 'contact', title: `New message from ${name}`, body: `${email}${businessName ? ` · ${businessName}` : ''}${website ? ` · ${website}` : ''}\n\n${message}`, link: '/admin/messages' });
  return json({ ok: true });
};
