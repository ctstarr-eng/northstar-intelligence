# Northstar Intelligence: Website

Marketing and lead-generation website for **Northstar Intelligence**, an AI Search Optimization
and digital strategy consultancy. *A Clearer Path Through the Digital Universe.*

Built with [Astro](https://astro.build). Every page is pre-rendered to static HTML, so it is fast and
search-engine friendly. It needs no server and no database. Fonts are self-hosted, with no calls
to Google Fonts.

---

## Pages

| Page | URL | Source file |
|---|---|---|
| Home | `/` | `src/pages/index.astro` |
| Services | `/services/` | `src/pages/services.astro` |
| Industries | `/industries/` | `src/pages/industries.astro` |
| Our Process | `/process/` | `src/pages/process.astro` |
| About | `/about/` | `src/pages/about.astro` |
| Contact / Free Audit | `/contact/` | `src/pages/contact.astro` |
| 404 | any unknown URL | `src/pages/404.astro` |

## Run the website locally

Requires **Node.js 22+**.

```bash
npm install        # first time only
npm run dev        # http://localhost:4321, live-reloads while you edit
npm run build      # type-check + build the static site into dist/
npm run preview    # serve the built site locally
```

## Edit contact information and business details

Everything business-specific lives in **`src/site.config.ts`**:

- `contact.email`, `contact.phone`, `contact.location`: shown in the footer and on the contact page.
  Blank values appear as clearly marked placeholders.
- `contact.responseTime`: optional, for example `'within 3 business days'`. Only fill this in if
  you can reliably meet it.
- `social`: LinkedIn, X, Facebook and Instagram URLs. Blank ones are hidden.
- `name`, `tagline`, `positioning`, `description`: brand text used site-wide and in search metadata.

## Edit website content

| What | Where |
|---|---|
| Service summaries (home) and full service descriptions (Services page) | `src/data/services.ts` |
| Industry categories, industry cards, and the form's industry list | `src/data/industries.ts` |
| Process steps (home: 4 steps; Process page: 6 stages) | `src/data/process.ts` |
| Page-specific text | the page's file in `src/pages/` |
| Navigation links | `nav` in `src/site.config.ts` |
| Colors, fonts, spacing, buttons | `src/styles/global.css` |
| Logo and star symbol | `src/components/Logo.astro`, `src/components/StarMark.astro`, `public/favicon.svg` |

**Placeholders to replace:** the founder profile and company story on the About page
(`src/pages/about.astro`), plus the contact details above. On the live site they appear in dashed
gold boxes.

**Adding a dedicated industry page later:** create `src/pages/industries/<id>.astro`, for example
`dental.astro`, then add `href: 'industries/dental'` to that industry in `src/data/industries.ts`.
The industry card and the footer link will point to the new page automatically.

**Social sharing image:** `public/og-image.png` (1200×630) is shown when the site is shared on
LinkedIn, iMessage, Slack and similar. Replace it with your own image if you like, keeping the same size.

## Connect the contact form

The Free Audit form validates everything in the browser, then sends the request as **JSON** in a
`POST` to the URL in the **`PUBLIC_FORM_ENDPOINT`** environment variable.

> Until an endpoint is set, the form does **not** pretend to work. It tells visitors that online
> requests aren't connected yet and that nothing was sent. If `contact.email` is set, it also
> offers that email address.

### Option A: Formspree (simplest, no code)

1. Create an account at [formspree.io](https://formspree.io). It has a free plan; check its current
   submission limits. Create a new form and verify the email address that should receive requests.
2. Copy the form's endpoint, which looks like `https://formspree.io/f/abcdwxyz`.
3. On GitHub, open the repo's **Settings → Secrets and variables → Actions → Variables** tab, click
   **New repository variable**, name it `PUBLIC_FORM_ENDPOINT`, and paste the URL.
4. Re-run the deploy: **Actions → Deploy to GitHub Pages → Run workflow**.
5. Submit a test request on the live site and confirm the email arrives.

Formspree uses the `email` field as the reply-to address and `_subject` as the email subject, and
it ignores the `_gotcha` spam honeypot field.

### Option B: your own endpoint or another service

Any HTTPS endpoint that accepts a JSON `POST` and returns a 2xx status works. If it lives on another
domain, it must allow CORS from your site. The request body looks like this:

```json
{
  "business_name": "Example Dental",
  "website": "https://exampledental.com",
  "contact_name": "Jane Doe",
  "email": "jane@exampledental.com",
  "phone": "(555) 123-4567",
  "industry": "Dental practice",
  "additional_information": "…",
  "_subject": "Free AI Search Audit request: Example Dental",
  "source": "northstar-website/free-audit",
  "submitted_at": "2026-12-04T22:00:00.000Z"
}
```

Submission logic lives in `src/lib/audit-request.ts`, and validation rules are in
`src/lib/validation.ts`. If you later build an automated audit service, point the endpoint at it or
extend `submitAuditRequest()`. The form UI doesn't need to change.

### Security note

`PUBLIC_` variables are compiled into the site and **visible to anyone**. That is expected for a
form endpoint URL, but **never** put an API key, password or other secret in a `PUBLIC_` variable or
in `src/site.config.ts`. A service that needs a secret key must be called from a server-side function,
not from this static site.

### Local development

Copy `.env.example` to `.env`, then set `PUBLIC_FORM_ENDPOINT=...`. `.env` is git-ignored.

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `PUBLIC_FORM_ENDPOINT` | For the form to submit | URL that receives Free Audit requests (public, not secret) |
| `SITE_URL` | Set automatically in CI | The site's origin, used for canonical URLs, sitemap and social tags |
| `BASE_PATH` | Set automatically in CI | Sub-path the site is served from (`/northstar-intelligence/` on GitHub Pages) |

## Deploy

### GitHub Pages (current setup)

`.github/workflows/deploy.yml` builds and publishes the site on every push to `main`. The site is
live at `https://ctstarr-eng.github.io/northstar-intelligence/`.

One-time setup, already done: **Settings → Pages → Source: GitHub Actions**.

### Custom domain (recommended before sharing widely)

1. Buy the domain from any registrar.
2. In **Settings → Pages → Custom domain**, enter it and follow GitHub's DNS instructions.
3. In `.github/workflows/deploy.yml`, replace the `SITE_URL` and `BASE_PATH` values with:
   ```yaml
   SITE_URL: https://yourdomain.com
   BASE_PATH: /
   ```
4. Push. Canonical URLs, the sitemap and social tags will then use the new domain.

### Other hosts (Netlify, Cloudflare Pages)

Connect the repository, set the build command to `npm run build` and the output directory to
`dist`, and add the `PUBLIC_FORM_ENDPOINT` environment variable in the host's settings. Note that
Vercel's free Hobby plan does not allow commercial use.

## Project structure

```
src/
  site.config.ts        ← business details, contact info, form endpoint
  data/                 ← services, industries, process content
  pages/                ← one file per page
  components/           ← Header, Footer, Logo, StarMark, Icon, Sky (animated starfield), RevealText, PageHero, AuditCTA; home/ holds the home-page visuals
  lib/                  ← URL helper, form validation, form submission
  styles/global.css     ← design system (brand colors, typography, buttons)
public/                 ← favicon, social image, robots.txt
```

## Brand and content rules

The site follows the Northstar Intelligence Brand Guidelines. When editing copy:

- **Do not** guarantee rankings, placement in AI answers, or specific business results.
- **Do not** add testimonials, case studies, statistics or credentials unless they are real and
  verifiable. Get the client's permission before naming them.
- Describe the free audit as an **initial assessment**, not a complete technical crawl or exhaustive report.
- Prefer accurate language: *improve discoverability*, *strengthen digital visibility*,
  *optimize website information*, *identify opportunities*.
