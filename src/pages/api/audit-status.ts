// GET /api/audit-status?t=<token>: progress for the report page while an audit runs.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getDb } from '../../server/db';
import { json } from '../../server/util';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const t = url.searchParams.get('t') ?? '';
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(t)) return json({ error: 'not found' }, 404);
  const db = await getDb(env);
  const a = await db.prepare('SELECT status, stage, progress, message, error, created_at FROM audits WHERE public_token = ?').bind(t).first<{ status: string; stage: string | null; progress: number; message: string | null; error: string | null; created_at: string }>();
  if (!a) return json({ error: 'not found' }, 404);
  // Surface a stall rather than spinning forever.
  const stalled = (a.status === 'queued' || a.status === 'running') && Date.now() - Date.parse(a.created_at) > 15 * 60_000;
  return json({ status: stalled ? 'failed' : a.status, stage: a.stage, progress: a.progress, message: stalled ? 'This audit took too long and was stopped.' : a.status === 'failed' ? a.error : a.message });
};
