// POST /api/audit: start a preliminary audit. Returns { token } for /report/<token>.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getDb } from '../../server/db';
import { cleanText, ipHash, isValidEmail, json, newId, nowIso, randomToken, readJson, sameOrigin } from '../../server/util';
import { validateUrlShape, assertPublicHost, targetPolicy, BlockedTargetError } from '../../server/ssrf';
import { allow, verifyTurnstile } from '../../server/ratelimit';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!sameOrigin(request)) return json({ error: 'Invalid request origin.' }, 403);
  const body = await readJson(request);
  if (!body) return json({ error: 'Invalid request.' }, 400);
  if (cleanText(body.company_website_confirm, 200)) return json({ error: 'Invalid request.' }, 400); // honeypot

  const email = cleanText(body.email, 254).toLowerCase();
  const website = cleanText(body.website, 300);
  const consent = body.marketing_consent === true;
  const fieldErrors: Record<string, string> = {};
  if (!isValidEmail(email)) fieldErrors.email = 'Please enter a valid email address.';
  let target: URL | null = null;
  const policy = targetPolicy(env);
  try { target = validateUrlShape(website, policy); } catch (e) { fieldErrors.website = e instanceof BlockedTargetError ? e.message : 'Please enter a valid website address.'; }
  if (Object.keys(fieldErrors).length) return json({ error: 'Please check the highlighted fields.', fieldErrors }, 422);

  const db = await getDb(env);
  const ip = await ipHash(request, env);
  if (!(await verifyTurnstile(env, body.turnstile, request.headers.get('cf-connecting-ip')))) return json({ error: 'The security check did not complete. Please try again.' }, 400);
  const domain = target!.hostname.replace(/^www\./, '');
  const ok = await allow(db, [
    [`audit:ip:${ip}`, 3600, 5], [`audit:ip-day:${ip}`, 86400, 20], [`audit:domain:${domain}`, 86400, 10], ['audit:global', 86400, 500],
  ]);
  if (!ok) return json({ error: 'You have reached the limit for free audits right now. Please try again later, or contact us directly.' }, 429);

  try { await assertPublicHost(target!.hostname, policy); }
  catch (e) { return json({ error: 'Please check the highlighted fields.', fieldErrors: { website: e instanceof BlockedTargetError ? e.message : 'That website could not be reached.' } }, 422); }

  const now = nowIso();
  // One business record per domain; repeat audits attach to it and keep history.
  let business = await db.prepare('SELECT id, contact_email FROM businesses WHERE domain = ?').bind(domain).first<{ id: string; contact_email: string | null }>();
  if (!business) {
    business = { id: newId(), contact_email: email };
    await db.prepare('INSERT INTO businesses (id, domain, website_url, contact_email, marketing_consent, marketing_consent_at, first_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(domain) DO NOTHING')
      .bind(business.id, domain, target!.origin, email, consent ? 1 : 0, consent ? now : null, now).run();
    business = (await db.prepare('SELECT id, contact_email FROM businesses WHERE domain = ?').bind(domain).first<{ id: string; contact_email: string | null }>())!;
  } else {
    await db.prepare(`UPDATE businesses SET contact_email = ?, website_url = ?,
        marketing_consent = CASE WHEN ? = 1 THEN 1 ELSE marketing_consent END,
        marketing_consent_at = CASE WHEN ? = 1 THEN ? ELSE marketing_consent_at END WHERE id = ?`)
      .bind(email, target!.origin, consent ? 1 : 0, consent ? 1 : 0, now, business.id).run();
  }

  // If an audit of this site by the same person is already running, return it instead of starting another.
  const running = await db.prepare("SELECT public_token FROM audits WHERE business_id = ? AND email = ? AND status IN ('queued','running') AND created_at > ? ORDER BY created_at DESC LIMIT 1")
    .bind(business.id, email, new Date(Date.now() - 15 * 60_000).toISOString()).first<{ public_token: string }>();
  if (running) return json({ token: running.public_token, reused: true });

  const auditId = newId();
  const token = randomToken();
  await db.prepare('INSERT INTO audits (id, business_id, public_token, requested_url, email, status, progress, message, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(auditId, business.id, token, target!.toString(), email, 'queued', 2, 'Queued', ip, now).run();
  try {
    await env.AUDIT_WORKFLOW.create({ id: auditId, params: { auditId } });
  } catch (e) {
    await db.prepare("UPDATE audits SET status = 'failed', error = ? WHERE id = ?").bind(`Could not start: ${e instanceof Error ? e.message : 'unknown'}`, auditId).run();
    return json({ error: 'The audit service is temporarily unavailable. Please try again in a few minutes.' }, 503);
  }
  return json({ token });
};
