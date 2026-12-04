# AI Optimization Business Website

Marketing site for an AI optimization consultancy, built with [Astro](https://astro.build).
Static HTML output, fast and SEO-friendly, deployed to GitHub Pages.

## Pages

Home · Services · Process (with FAQ) · Case studies · Pricing · Insights (blog) · About · Contact · 404

## First things to edit

1. **`src/site.config.ts`** – company name, tagline, email, social links, Formspree ID, booking link.
2. **Placeholders** – anything in a dashed yellow box on the site is a placeholder. Search the code
   for `placeholder` to find them all (About story, team, prices, case studies, results).
3. **`src/data/services.ts`** – your service list and process steps (used on several pages).
4. **`src/content/insights/`** – blog posts. Each `.md` file becomes a page. Set `draft: true` to hide one.

## Run locally

Requires Node 22+.

```bash
npm install
npm run dev       # http://localhost:4321, reloads as you edit
npm run build     # type-check + build static site into dist/
npm run preview   # serve the built site
```

## Deploying

`.github/workflows/deploy.yml` builds and publishes on every push to `main`.
One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

GitHub Pages on a **private** repo requires a paid plan (Pro/Team). On a free account, either make
the repo public or deploy to Netlify, Vercel, or Cloudflare Pages instead (connect the repo,
build command `npm run build`, output folder `dist`).

### Custom domain

Add the domain under Settings → Pages, then in `deploy.yml` replace `SITE_URL` with
`https://yourdomain.com` and `BASE_PATH` with `/`.

## Contact form

Without configuration the form opens the visitor's email app. To receive submissions directly,
create a free form at [formspree.io](https://formspree.io) and paste its ID into `formspreeId`
in `src/site.config.ts`.
