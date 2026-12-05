// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import cloudflare from '@astrojs/cloudflare';

// The site's public address, used for canonical links, the sitemap, social previews and emails.
// When you connect a custom domain, change PRODUCTION_URL to it (e.g. https://northstarintelligence.com)
// and update PUBLIC_SITE_URL in wrangler.jsonc to match.
const PRODUCTION_URL = 'https://northstar-intelligence.ct-starr.workers.dev';

export default defineConfig({
  site: process.env.SITE_URL ?? PRODUCTION_URL,
  // Marketing pages are pre-rendered to static HTML. Routes that need the server
  // (audit API, reports, admin) opt out with `export const prerender = false`.
  output: 'static',
  adapter: cloudflare(),
  trailingSlash: 'ignore',
  integrations: [
    sitemap({
      filter: (page) => !/\/(admin|report|api|unsubscribe)(\/|$)/.test(new URL(page).pathname),
    }),
  ],
});
