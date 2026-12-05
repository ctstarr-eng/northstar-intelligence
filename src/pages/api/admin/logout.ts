// POST /api/admin/logout: end the session and clear the cookie.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { clearCookie, destroySession } from '../../../server/auth';
import { sameOrigin } from '../../../server/util';

export const prerender = false;

export const POST: APIRoute = async ({ request, url }) => {
  if (!sameOrigin(request)) return new Response('Invalid request origin.', { status: 403 });
  await destroySession(env, request);
  return new Response(null, { status: 303, headers: { Location: '/admin/login?signed_out=1', 'Set-Cookie': clearCookie(url.protocol === 'https:') } });
};
