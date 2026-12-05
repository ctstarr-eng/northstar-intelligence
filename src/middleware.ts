// Runs for server-rendered routes (reports, API, admin). Static pages get their
// headers from public/_headers.
import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';
import { getAdmin } from './server/auth';

const PUBLIC_ADMIN = new Set(['/admin/login']);

export const onRequest = defineMiddleware(async (ctx, next) => {
  const { pathname } = ctx.url;
  const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/') || pathname.startsWith('/api/admin/');

  if (isAdmin && !PUBLIC_ADMIN.has(pathname)) {
    const admin = ctx.isPrerendered ? null : await getAdmin(env, ctx.request).catch(() => null);
    if (!admin) {
      return pathname.startsWith('/api/')
        ? new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } })
        : ctx.redirect(`/admin/login?next=${encodeURIComponent(pathname + ctx.url.search)}`, 302);
    }
    ctx.locals.admin = admin;
  }

  const res = await next();
  const h = res.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');
  if (isAdmin || pathname.startsWith('/report/') || pathname.startsWith('/api/') || pathname.startsWith('/unsubscribe')) {
    h.set('X-Robots-Tag', 'noindex, nofollow');
    h.set('Cache-Control', 'no-store');
    h.set('X-Frame-Options', 'DENY');
  }
  if (isAdmin) h.set('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'self'");
  return res;
});
