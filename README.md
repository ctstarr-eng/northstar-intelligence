# Northstar Intelligence: Website and Audit Platform

Website for **Northstar Intelligence**, an AI Search Optimization and digital strategy consultancy,
with a built-in **free automated website audit** and a private **admin dashboard** for following up
with prospects. *A Clearer Path Through the Digital Universe.*

Built with [Astro](https://astro.build) on **Cloudflare Workers**. Marketing pages are pre-rendered
static HTML. The audit, reports, forms and admin run in the Worker, with a Cloudflare D1 database and
a Cloudflare Workflow for the background audit job. Fonts are self-hosted.

Live: https://northstar-intelligence.ct-starr.workers.dev

---

## Pages

| Page | URL | Source |
|---|---|---|
| Home, Services, Industries, Process, About | `/`, `/services/` … | `src/pages/*.astro` |
| Free audit form | `/audit/` | `src/pages/audit.astro` |
| Audit report (private link) | `/report/<token>` | `src/pages/report/[token].astro` |
| Contact | `/contact/` | `src/pages/contact.astro` |
| Privacy | `/privacy/` | `src/pages/privacy.astro` |
| Unsubscribe | `/unsubscribe?t=…` | `src/pages/unsubscribe.astro` |
| Admin | `/admin` (sign-in required) | `src/pages/admin/` |

## How the audit works

1. A visitor enters a website and email on `/audit`. The API (`src/pages/api/audit.ts`) checks the
   input, applies rate limits (5 per hour and 20 per day per visitor, 10 per day per domain, 500 per
   day overall), confirms the domain resolves to a public address, and starts a Workflow. The
   visitor is sent straight to their private report page, which shows live progress.
2. The Workflow (`src/workflows/audit.ts`) runs in small retryable steps. It fetches the homepage,
   `robots.txt`, the sitemap and `llms.txt`, then crawls up to 10 pages, samples internal links and
   optionally runs PageSpeed. Every fetch goes through SSRF protection (`src/server/ssrf.ts`): only
   public IPs are allowed, redirects are re-checked on each hop, and there are size and time limits.
3. **Scores come only from fixed rules** (`src/server/rubric.ts`): more than 50 checks across five
   categories weighted 20% each. Checks that could not run are marked *not tested* and left out of
   the score. They are never counted as zero. Change `RUBRIC_VERSION` whenever you change the rules.
4. **Gemini** (`src/server/ai.ts`) writes the summary and explains the top three findings, using
   only the rubric results and short excerpts of public page text. It cannot change scores. Its
   choices are checked against the rubric's candidates. If it fails or isn't configured, the report
   uses rule-based text. The visitor's email is never sent to Gemini.
5. Results are saved, the admin is notified, and the results email is sent through Resend (with a
   one-click unsubscribe).

What the audit does **not** do: it does not test whether a business appears in ChatGPT, Gemini or
Google AI Overviews, and it does not look at reviews or competitors. The report says so, and those
items are listed as not tested.

## Run it locally

Requires **Node.js 22+**.

```bash
npm install
npm run dev          # quick editing of the static pages (http://localhost:4321)
```

To test the audit, API and admin locally, build and run the real Worker runtime:

```bash
npm run build        # type-check + build into dist/
npx wrangler dev     # http://localhost:8787 with a local D1 database and Workflow
npm run admin:create -- --email you@example.com --local
```

Optional local settings go in a `.dev.vars` file (never committed), for example:

```
PUBLIC_SITE_URL=http://localhost:8787
IP_HASH_SALT=any-random-string
GEMINI_API_KEY=...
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
| Industry categories and industry cards | `src/data/industries.ts` |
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

## Setup checklist (production)

Everything below is optional except the admin account. The site works without the others, and each
feature reports clearly that it is off. The admin **Overview → Integrations** panel shows which
ones are configured.

Set secrets in the Cloudflare dashboard: **Workers & Pages → northstar-intelligence → Settings →
Variables and Secrets** (choose type *Secret* for keys). Never put keys in the code or in GitHub.

| Name | Type | What it does | Where to get it |
|---|---|---|---|
| `IP_HASH_SALT` | Secret | Salt for hashing visitor IPs (rate limiting). Set any long random string. | Any password generator |
| `GEMINI_API_KEY` | Secret | AI-written summaries. Without it, reports use rule-based text. | Google AI Studio → API keys |
| `RESEND_API_KEY` | Secret | Sends results emails and admin notifications. | resend.com → API Keys |
| `EMAIL_FROM` | Text | Sender, e.g. `Northstar Intelligence <reports@yourdomain.com>`. Its domain must be verified in Resend. | Your domain |
| `ADMIN_NOTIFY_EMAIL` | Text | Where admin notifications go. | Your inbox |
| `TURNSTILE_SECRET_KEY` | Secret | Bot check on the audit and contact forms. | Cloudflare dashboard → Turnstile |
| `PUBLIC_TURNSTILE_SITE_KEY` | Build variable | Public half of Turnstile. Set it under **Settings → Build → Variables** so it's included at build time. | Same Turnstile widget |
| `PAGESPEED_API_KEY` | Secret | Mobile performance score. Without it, performance is "not tested". | Google Cloud console → PageSpeed Insights API |
| `GEMINI_MODEL` | in `wrangler.jsonc` | Gemini model name (default `gemini-flash-lite-latest`). | |
| `PUBLIC_SITE_URL` | in `wrangler.jsonc` | Used in email links. Update it when the custom domain is connected. | |

**Emails need a domain.** Resend only sends from a domain you have verified, so results emails and
admin email notifications stay off until the domain is set up. Audits still work; the email status
is recorded as *not configured*, and notifications still appear in the admin dashboard.

**Gemini data note:** on Gemini's free tier, Google's terms allow it to use submitted content to
improve its products. Only public website text and rubric results are sent (no visitor details).
For stricter handling, enable billing on the Gemini project.

### Admin accounts

There is no sign-up page. Create admins from your computer (requires `npx wrangler login` once):

```bash
npm run admin:create -- --email you@example.com          # prints a strong random password once
npm run admin:create -- --email you@example.com --prompt # choose your own (14+ characters)
npm run admin:create -- --remove you@example.com
```

Running it again for an existing email resets the password and signs out that admin's sessions.
Sign in at `/admin/login`. Sessions last 12 hours.

### Custom domain

Cloudflare dashboard → the Worker → **Settings → Domains & Routes → Add → Custom domain**. Then
update `PRODUCTION_URL` in `astro.config.mjs` and `PUBLIC_SITE_URL` in `wrangler.jsonc`, and push.

## Deploy

Cloudflare **Workers Builds** is connected to this GitHub repository: every push to `main` builds
and deploys automatically. The D1 database and the Workflow are created on the first deploy.
Database tables are created automatically on first use (`src/server/schema.ts`). To change the
schema, add a new entry to `MIGRATIONS`; don't edit one that has already shipped.

## Costs and limits

Everything runs on free tiers to start. Check the providers' current pricing before relying on it:

- **Cloudflare Workers Free**: about 100,000 requests a day, with **10 ms CPU per request**. The
  audit is split into small steps to stay within that limit. If the Worker logs show "exceeded CPU"
  errors, the Workers Paid plan (about $5/month) raises the limit. Admin passwords use PBKDF2 at
  30,000 iterations, which is sized to fit the free limit.
- **D1 and Workflows**: free-tier limits are far above what a small consultancy needs.
- **Gemini Flash-Lite**: has a free tier. Paid usage costs a fraction of a cent per audit.
- **Resend**: has a free tier with daily and monthly sending limits.
- **Turnstile and PageSpeed**: free.

## Security summary

- Server-side keys only. Nothing secret is included in the browser bundle.
- Report URLs use 192-bit random tokens, not database IDs, and are marked `noindex`.
- SSRF protection on every outbound fetch. Rate limits are stored in D1. Same-origin checks and a
  honeypot protect all forms, with optional Turnstile.
- Admin: PBKDF2 password hashes. Session tokens are stored hashed and kept in an HttpOnly, Secure,
  SameSite=Strict cookie. Sign-in attempts are rate limited. A strict CSP and `X-Frame-Options:
  DENY` apply. Admin forms only accept same-origin posts.
- The outreach status in admin only *records* what you did. Nothing in the dashboard sends sales
  email on its own.

## Project structure

```
src/
  site.config.ts        ← business details, contact info, navigation
  data/                 ← services, industries, process content
  pages/                ← public pages; api/ (JSON endpoints); admin/ (dashboard); report/
  server/               ← audit engine: crawl, extract, rubric, ai, email, ssrf, auth, db schema
  workflows/audit.ts    ← the background audit job
  worker.ts             ← Worker entry (Astro + Workflow + daily digest cron)
  middleware.ts         ← admin protection and security headers
  components/, layouts/, styles/, scripts/
scripts/create-admin.mjs
wrangler.jsonc          ← Cloudflare config (D1, Workflow, cron, non-secret vars)
```

## Brand and content rules

The site follows the Northstar Intelligence Brand Guidelines. When editing copy:

- **Do not** guarantee rankings, placement in AI answers, or specific business results.
- **Do not** add testimonials, case studies, statistics or credentials unless they are real and
  verifiable. Get the client's permission before naming them.
- Describe the free audit as an **initial assessment**, not a complete technical crawl or exhaustive report.
- Prefer accurate language: *improve discoverability*, *strengthen digital visibility*,
  *optimize website information*, *identify opportunities*.
