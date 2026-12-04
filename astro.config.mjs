// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// The site's public address, used for canonical links, the sitemap and social previews.
// When you connect a custom domain, change PRODUCTION_URL to it (e.g. https://northstarintelligence.com).
// SITE_URL (set by the GitHub Pages workflow or a host's settings) overrides it.
const PRODUCTION_URL = 'https://northstar-intelligence.ct-starr.workers.dev';
const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export default defineConfig({
  site: process.env.SITE_URL ?? (vercelUrl ? `https://${vercelUrl}` : PRODUCTION_URL),
  base: process.env.BASE_PATH ?? '/',
  trailingSlash: 'ignore',
  integrations: [sitemap()],
});
