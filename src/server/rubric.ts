// Northstar preliminary audit rubric.
//
// Every check is deterministic: it looks only at evidence the crawler collected and
// returns pass / partial / fail / not_tested with a 0–1 score and a plain-language
// detail string. The AI never sets or changes scores.
//
// Category score = 100 × (earned points ÷ points available among TESTED checks),
// floored at 1. Checks that could not be tested are excluded rather than scored 0.
// If less than half of a category's weight could be tested it is flagged "limited data".
// The overall score is the weighted mean of the categories (20% each by default),
// re-normalised over categories that have any tested checks.
//
// To adjust: change CATEGORY_WEIGHTS, a check's `weight`, or thresholds below, and bump
// RUBRIC_VERSION so stored audits record which rubric produced them.

import type { PageFacts } from './extract';
import type { RobotsInfo, SitemapInfo, LinkCheck, PerfInfo } from './crawl';

export const RUBRIC_VERSION = '2026.12-1';

export type CategoryId = 'technical' | 'content' | 'authority' | 'ai_visibility' | 'competitive';

export const CATEGORIES: { id: CategoryId; label: string; short: string; description: string }[] = [
  { id: 'technical', label: 'Technical Foundation', short: 'Technical', description: 'Whether search engines and AI systems can reliably reach, read and index the site.' },
  { id: 'content', label: 'Content Quality', short: 'Content', description: 'How clearly and usefully the site explains what the business does and answers customer questions.' },
  { id: 'authority', label: 'Business Authority', short: 'Authority', description: 'Publicly visible signals that the business is real, identifiable and trustworthy.' },
  { id: 'ai_visibility', label: 'AI Search Readiness', short: 'AI readiness', description: 'How well the site is prepared to be understood and referenced by AI-powered search. This measures readiness, not verified appearance on any AI platform.' },
  { id: 'competitive', label: 'Competitive Positioning', short: 'Positioning', description: 'How specifically the site communicates its services, location and differentiation, judged from the site itself.' },
];

export const CATEGORY_WEIGHTS: Record<CategoryId, number> = {
  technical: 0.2, content: 0.2, authority: 0.2, ai_visibility: 0.2, competitive: 0.2,
};

export type Status = 'pass' | 'partial' | 'fail' | 'not_tested';
export type Severity = 'high' | 'medium' | 'low' | 'info';

export interface Evidence {
  requestedUrl: string;
  pages: PageFacts[];                          // successfully crawled pages; [0] is the homepage
  failedPages: { url: string; error: string; status?: number }[];
  robots: RobotsInfo;
  sitemap: SitemapInfo;
  linkChecks: LinkCheck[];
  perf: PerfInfo;
  httpRedirectsToHttps: boolean | null;        // null = not tested
  llmsTxt: boolean | null;
}

export interface CheckResult {
  id: string;
  category: CategoryId;
  title: string;            // what was checked
  status: Status;
  score: number;            // 0–1 (ignored when not_tested)
  weight: number;
  severity: Severity;
  detail: string;           // evidence in plain language
  sourceUrl?: string;
  problem: string;          // short problem statement when not passing
  why: string;              // why it matters
  fix: string;              // recommendation (admin / full report)
}

export interface CategoryScore {
  id: CategoryId;
  label: string;
  score: number | null;      // 1–100, null when nothing could be tested
  testedWeight: number;
  totalWeight: number;
  coverage: number;          // tested ÷ total weight
  limited: boolean;
  checks: { pass: number; partial: number; fail: number; not_tested: number };
}

export interface ScoreResult {
  rubricVersion: string;
  overall: number | null;
  categories: CategoryScore[];
  checks: CheckResult[];
  candidates: CheckResult[];  // failing/partial checks ranked by impact (for the top-3)
  businessName: string | null;
  businessNameSource: string | null;
  stats: { pagesCrawled: number; pagesFailed: number; checksRun: number; checksNotTested: number };
}

// ---------- helpers ----------

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const have = (n: number) => (n === 1 ? 'has' : 'have');
const path = (u: string) => { try { const p = new URL(u).pathname; return p === '' ? '/' : p; } catch { return u; } };

function fractionCheck(frac: number, passAt: number, partialAt: number): { status: Status; score: number } {
  if (frac >= passAt) return { status: 'pass', score: 1 };
  if (frac >= partialAt) return { status: 'partial', score: clamp01(frac) };
  return { status: 'fail', score: clamp01(frac * 0.5) };
}

const PHONE_RE = /(?:\+?1[\s.-]?)?\(?\b[2-9]\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b|\+\d{1,3}[\s.-]?\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}/g;
const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const ADDRESS_RE = /\b\d{1,6}\s+(?:[NSEW]\.?\s+)?[A-Z][A-Za-z0-9.'-]*(?:\s+[A-Z][A-Za-z0-9.'-]*){0,3}\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Ct|Court|Pl|Place|Pkwy|Parkway|Hwy|Highway|Suite|Ste|Cir|Circle|Ter|Terrace|Trl|Trail|Sq|Square)\b/;
const ZIP_STATE_RE = /\b(?:A[LKZR]|C[AOT]|D[EC]|FL|GA|HI|I[DLNA]|K[SY]|LA|M[EDAINSOT]|N[EVHJMYCD]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[TA]|W[AVIY])\s+\d{5}(?:-\d{4})?\b/;
const US_STATES = /\b(Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming)\b/;

const PAGE_TYPE: Record<string, RegExp> = {
  about: /\/(about|about-us|who-we-are|our-story|company)(\/|$)/i,
  services: /\/(services?|what-we-do|solutions|treatments|practice-areas|products?|offerings?)(\/|$)/i,
  contact: /\/(contact|contact-us|get-in-touch|locations?|find-us)(\/|$)/i,
  team: /\/(team|our-team|staff|doctors|attorneys|people|leadership|meet-)/i,
  faq: /\/(faq|faqs|questions)(\/|$)/i,
  pricing: /\/(pricing|prices|fees|rates|cost|plans)(\/|$)/i,
  process: /\/(process|how-it-works|approach|what-to-expect)(\/|$)/i,
  proof: /\/(reviews|testimonials|case-studies|case-study|results|portfolio|our-work|projects|success-stories)(\/|$)/i,
};
const isType = (p: PageFacts, t: keyof typeof PAGE_TYPE) => PAGE_TYPE[t]!.test(new URL(p.finalUrl).pathname);
const linksTo = (pages: PageFacts[], t: keyof typeof PAGE_TYPE) =>
  pages.some((p) => p.internalLinks.some((l) => { try { return PAGE_TYPE[t]!.test(new URL(l.href).pathname); } catch { return false; } }));

function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length <= 3) return 1;
  const m = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g);
  return Math.max(1, m ? m.length : 1);
}

export function fleschReadingEase(text: string): number | null {
  const sentences = text.split(/[.!?]+\s/).filter((s) => s.trim().split(/\s+/).length >= 3);
  const words = text.split(/\s+/).filter((w) => /[a-z]/i.test(w));
  if (words.length < 150 || sentences.length < 5) return null;
  const syl = words.reduce((n, w) => n + syllables(w), 0);
  return 206.835 - 1.015 * (words.length / sentences.length) - 84.6 * (syl / words.length);
}

function normPhone(p: string): string { const d = p.replace(/\D/g, ''); return d.length === 11 && d.startsWith('1') ? d.slice(1) : d; }

const SOCIAL_RE = /(linkedin\.com|facebook\.com|instagram\.com|twitter\.com|x\.com|youtube\.com|tiktok\.com|yelp\.com|google\.com\/maps|g\.page|maps\.app\.goo\.gl|bbb\.org|houzz\.com|healthgrades\.com|avvo\.com|zocdoc\.com|angi\.com|thumbtack\.com|nextdoor\.com|pinterest\.com)/i;

const GENERIC_HEADINGS = /^(home|welcome|about|about us|services|our services|contact|contact us|learn more|read more|menu|blog|news|faq|faqs|get started|hello|overview|more|links|follow us|quick links|navigation)$/i;

function businessName(pages: PageFacts[]): { name: string | null; source: string | null } {
  const home = pages[0]!;
  const bad = (n: string) => !n || n.length < 2 || n.length > 80 || /^(home|homepage|welcome)$/i.test(n);
  const schema = pages.flatMap((p) => p.jsonLd.names).find((n) => !bad(n));
  if (schema) return { name: schema, source: 'structured data' };
  if (!bad(home.ogSiteName)) return { name: home.ogSiteName, source: 'og:site_name' };
  return { name: null, source: null };
}

// ---------- the checks ----------

type CheckDef = Omit<CheckResult, 'status' | 'score' | 'detail' | 'sourceUrl'> & {
  run: (e: Evidence, ctx: Ctx) => { status: Status; score?: number; detail: string; sourceUrl?: string };
};

interface Ctx {
  home: PageFacts;
  pages: PageFacts[];
  allText: string;
  questionHeadings: number;
  faqSchemaQuestions: number;
  phones: string[];
  hasEmail: boolean;
  hasAddress: boolean;
  orgSchema: boolean;
  anySchema: boolean;
  name: { name: string | null; source: string | null };
  servicePages: PageFacts[];
}

function buildCtx(e: Evidence): Ctx {
  const pages = e.pages;
  const home = pages[0]!;
  const allText = pages.map((p) => p.text).join(' \n ');
  const questionHeadings = pages.reduce((n, p) => n + p.headings.filter((h) => h.level >= 2 && /\?\s*$/.test(h.text)).length, 0);
  const faqSchemaQuestions = pages.reduce((n, p) => n + p.jsonLd.faqQuestions, 0);
  const phones = [...new Set([
    ...pages.flatMap((p) => p.telLinks.map(normPhone)),
    ...pages.flatMap((p) => p.jsonLd.telephones.map(normPhone)),
    ...[...allText.matchAll(PHONE_RE)].map((m) => normPhone(m[0])),
  ].filter((d) => d.length >= 10 && d.length <= 13))];
  const hasEmail = pages.some((p) => p.mailtoLinks.length > 0) || EMAIL_RE.test(allText);
  const hasAddress = pages.some((p) => p.jsonLd.hasAddress) || ADDRESS_RE.test(allText) || ZIP_STATE_RE.test(allText);
  const orgSchema = pages.some((p) => p.jsonLd.names.length > 0 && p.jsonLd.types.some((t) => !/^(WebSite|WebPage|BreadcrumbList|ImageObject|SiteNavigationElement|SearchAction|ReadAction|EntryPoint|ListItem|Person|FAQPage|Question|Answer)$/i.test(t)));
  const anySchema = pages.some((p) => p.jsonLd.types.length > 0);
  const servicePages = pages.slice(1).filter((p) => isType(p, 'services') || /service|treatment|solution|what we do/i.test(p.headings.find((h) => h.level === 1)?.text ?? ''));
  return { home, pages, allText, questionHeadings, faqSchemaQuestions, phones, hasEmail, hasAddress, orgSchema, anySchema, name: businessName(pages), servicePages };
}

const CHECKS: CheckDef[] = [
  // ===== Technical Foundation =====
  {
    id: 'tech.https', category: 'technical', title: 'Secure connection (HTTPS)', weight: 8, severity: 'high',
    problem: 'The website is not served over a secure HTTPS connection.',
    why: 'Browsers label non-HTTPS sites as “Not secure”, which erodes visitor trust, and search engines treat HTTPS as a baseline quality signal.',
    fix: 'Install a TLS certificate (most hosts provide one free) and redirect all http:// traffic to https://.',
    run: (_e, c) => c.home.finalUrl.startsWith('https://')
      ? { status: 'pass', detail: 'The homepage is served over HTTPS.', sourceUrl: c.home.finalUrl }
      : { status: 'fail', detail: 'The homepage loaded over plain HTTP.', sourceUrl: c.home.finalUrl },
  },
  {
    id: 'tech.http_redirect', category: 'technical', title: 'HTTP redirects to HTTPS', weight: 3, severity: 'medium',
    problem: 'The insecure http:// version of the site does not redirect to https://.',
    why: 'Without a redirect, visitors and crawlers can land on an insecure duplicate of the site, splitting signals between two versions.',
    fix: 'Add a permanent (301) redirect from every http:// URL to its https:// equivalent.',
    run: (e) => e.httpRedirectsToHttps === null ? { status: 'not_tested', detail: 'The http:// version could not be checked.' }
      : e.httpRedirectsToHttps ? { status: 'pass', detail: 'http:// requests are redirected to https://.' }
      : { status: 'fail', detail: 'The http:// version did not redirect to https://.' },
  },
  {
    id: 'tech.page_status', category: 'technical', title: 'Pages load successfully', weight: 6, severity: 'high',
    problem: 'Some important pages returned errors when we tried to load them.',
    why: 'Pages that fail to load cannot be read by search engines or AI systems, and visitors who reach them leave.',
    fix: 'Fix or redirect the failing URLs and update any links that point to them.',
    run: (e) => {
      const errs = e.failedPages.filter((f) => (f.status ?? 0) >= 400 || !f.status);
      const total = e.pages.length + errs.length;
      const frac = e.pages.length / Math.max(1, total);
      const r = fractionCheck(frac, 1, 0.75);
      return { ...r, detail: errs.length ? `${plural(errs.length, 'page')} of ${total} failed to load (e.g. ${path(errs[0]!.url)}: ${errs[0]!.error}).` : total === 1 ? 'The homepage loaded successfully.' : `All ${total} pages we requested loaded successfully.`, sourceUrl: errs[0]?.url };
    },
  },
  {
    id: 'tech.robots', category: 'technical', title: 'robots.txt configuration', weight: 6, severity: 'high',
    problem: 'The robots.txt file blocks search engines from the entire website.',
    why: 'A site-wide block tells search engines not to crawl the site, which can remove it from search results entirely.',
    fix: 'Remove the “Disallow: /” rule for all user agents unless the site is intentionally private.',
    run: (e) => e.robots.status === 'missing' ? { status: 'partial', score: 0.8, detail: 'No robots.txt file was found. Crawlers will assume everything is allowed, but there is no place to point them to a sitemap.', sourceUrl: e.robots.url }
      : e.robots.status === 'error' ? { status: 'not_tested', detail: 'robots.txt could not be retrieved.' }
      : e.robots.disallowAllForAll ? { status: 'fail', detail: 'robots.txt contains “Disallow: /” for all crawlers.', sourceUrl: e.robots.url }
      : { status: 'pass', detail: 'robots.txt is present and does not block the site.', sourceUrl: e.robots.url },
  },
  {
    id: 'tech.sitemap', category: 'technical', title: 'XML sitemap', weight: 6, severity: 'medium',
    problem: 'No XML sitemap could be found.',
    why: 'A sitemap lists the pages you want discovered. Without one, search engines rely only on links and may miss or delay important pages.',
    fix: 'Generate an XML sitemap (most website platforms can do this automatically) and reference it in robots.txt.',
    run: (e) => e.sitemap.status === 'found'
      ? { status: 'pass', detail: `A sitemap was found listing ${plural(e.sitemap.urlCount, 'URL')}.`, sourceUrl: e.sitemap.url ?? undefined }
      : { status: 'fail', detail: 'No sitemap was found at the locations listed in robots.txt or at /sitemap.xml.' },
  },
  {
    id: 'tech.indexable', category: 'technical', title: 'Pages are allowed in search results', weight: 8, severity: 'high',
    problem: 'Important pages are marked “noindex”, which tells search engines to leave them out of results.',
    why: 'A noindex directive removes a page from search results and from the sources AI search tools typically draw on.',
    fix: 'Remove the noindex meta tag or X-Robots-Tag header from pages that should be found.',
    run: (_e, c) => {
      const noindex = c.pages.filter((p) => /noindex/i.test(p.metaRobots) || /noindex/i.test(p.xRobotsTag));
      if (noindex.some((p) => p === c.home)) return { status: 'fail', detail: 'The homepage is marked noindex.', sourceUrl: c.home.finalUrl };
      if (noindex.length) return { status: 'partial', score: 1 - noindex.length / c.pages.length, detail: `${plural(noindex.length, 'page')} marked noindex (e.g. ${path(noindex[0]!.finalUrl)}).`, sourceUrl: noindex[0]!.finalUrl };
      return { status: 'pass', detail: c.pages.length === 1 ? 'The homepage is not marked noindex.' : `None of the ${c.pages.length} pages reviewed are marked noindex.` };
    },
  },
  {
    id: 'tech.titles', category: 'technical', title: 'Page titles', weight: 7, severity: 'medium',
    problem: 'Several pages are missing titles or have titles that are too short or too long.',
    why: 'The page title is the headline shown in search results and one of the strongest signals of what a page is about.',
    fix: 'Give every page a unique, descriptive title of roughly 30–60 characters that names the topic and, where relevant, the location.',
    run: (_e, c) => {
      const good = c.pages.filter((p) => p.title.length >= 10 && p.title.length <= 65);
      const missing = c.pages.filter((p) => !p.title);
      const r = fractionCheck(good.length / c.pages.length, 0.9, 0.5);
      return { ...r, detail: `${good.length} of ${c.pages.length} pages have a title of a useful length${missing.length ? `; ${plural(missing.length, 'page')} ${have(missing.length)} no title` : ''}. Homepage title: “${c.home.title.slice(0, 90) || 'none'}”.`, sourceUrl: (missing[0] ?? c.pages.find((p) => !good.includes(p)))?.finalUrl };
    },
  },
  {
    id: 'tech.unique_titles', category: 'technical', title: 'Unique page titles', weight: 3, severity: 'low',
    problem: 'Multiple pages share the same title.',
    why: 'Duplicate titles make it harder for search engines to tell pages apart and choose the right one for a query.',
    fix: 'Write a distinct title for each page that reflects its specific content.',
    run: (_e, c) => {
      const titled = c.pages.filter((p) => p.title);
      if (titled.length < 2) return { status: 'not_tested', detail: 'Too few titled pages to compare.' };
      const counts = new Map<string, number>(); titled.forEach((p) => counts.set(p.title.toLowerCase(), (counts.get(p.title.toLowerCase()) ?? 0) + 1));
      const dupes = [...counts.values()].filter((n) => n > 1).reduce((a, b) => a + b, 0);
      return dupes ? { status: dupes / titled.length > 0.3 ? 'fail' : 'partial', score: 1 - dupes / titled.length, detail: `${dupes} of ${titled.length} titled pages share a title with another page.` }
        : { status: 'pass', detail: `All ${titled.length} titled pages have unique titles.` };
    },
  },
  {
    id: 'tech.meta_descriptions', category: 'technical', title: 'Meta descriptions', weight: 5, severity: 'low',
    problem: 'Many pages have no meta description, or one that is too short to be useful.',
    why: 'Meta descriptions are often used as the snippet under your listing in search results and help summarise each page for automated systems.',
    fix: 'Add a specific 70–160 character description to each important page.',
    run: (_e, c) => {
      const good = c.pages.filter((p) => p.metaDescription.length >= 50 && p.metaDescription.length <= 180);
      return { ...fractionCheck(good.length / c.pages.length, 0.8, 0.4), detail: `${good.length} of ${c.pages.length} pages have a meta description of a useful length.` };
    },
  },
  {
    id: 'tech.h1', category: 'technical', title: 'Main page headings (H1)', weight: 5, severity: 'medium',
    problem: 'Some pages have no main (H1) heading, or several competing ones.',
    why: 'A single clear H1 tells readers and machines what the page is about at a glance.',
    fix: 'Give each page exactly one H1 that states its topic.',
    run: (_e, c) => {
      const counts = c.pages.map((p) => p.headings.filter((h) => h.level === 1).length);
      const one = counts.filter((n) => n === 1).length;
      const none = counts.filter((n) => n === 0).length;
      return { ...fractionCheck(one / c.pages.length, 0.8, 0.5), detail: `${one} of ${c.pages.length} pages have exactly one H1${none ? `; ${plural(none, 'page')} ${have(none)} none` : ''}. Homepage H1: “${c.home.headings.find((h) => h.level === 1)?.text.slice(0, 90) ?? 'none'}”.` };
    },
  },
  {
    id: 'tech.viewport', category: 'technical', title: 'Mobile viewport configured', weight: 6, severity: 'high',
    problem: 'The homepage is not configured for mobile screens.',
    why: 'Without a mobile viewport setting, phones display a shrunken desktop page. Google indexes the mobile version of sites first.',
    fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> and make sure the layout is responsive.',
    run: (_e, c) => /width\s*=\s*device-width/i.test(c.home.viewport)
      ? { status: 'pass', detail: 'The homepage declares a responsive mobile viewport. (Full visual mobile testing is part of the comprehensive review.)' }
      : { status: 'fail', detail: c.home.viewport ? `Viewport is set but not to device width (“${c.home.viewport}”).` : 'No mobile viewport meta tag was found on the homepage.', sourceUrl: c.home.finalUrl },
  },
  {
    id: 'tech.canonical', category: 'technical', title: 'Canonical tags', weight: 3, severity: 'low',
    problem: 'Pages are missing canonical tags, or point them at a different website.',
    why: 'Canonical tags tell search engines which URL is the main version of a page, preventing duplicate-content confusion.',
    fix: 'Add a self-referencing canonical tag to each page and check that none point to another domain.',
    run: (_e, c) => {
      const host = new URL(c.home.finalUrl).hostname.replace(/^www\./, '');
      const offsite = c.pages.filter((p) => { try { return p.canonical && new URL(p.canonical, p.finalUrl).hostname.replace(/^www\./, '') !== host; } catch { return false; } });
      if (offsite.length) return { status: 'fail', detail: `${plural(offsite.length, 'page')} declare a canonical URL on a different domain (e.g. ${offsite[0]!.canonical}).`, sourceUrl: offsite[0]!.finalUrl };
      const has = c.pages.filter((p) => p.canonical).length;
      return { ...fractionCheck(has / c.pages.length, 0.8, 0.3), detail: `${has} of ${c.pages.length} pages declare a canonical URL.` };
    },
  },
  {
    id: 'tech.structured_data', category: 'technical', title: 'Structured data (schema markup)', weight: 6, severity: 'medium',
    problem: 'The site has no structured data (schema markup).',
    why: 'Structured data describes your business, services and content in a machine-readable format that search engines and AI systems can use directly.',
    fix: 'Add JSON-LD schema for your organisation or local business, and for FAQs, services or articles where relevant.',
    run: (_e, c) => {
      const types = [...new Set(c.pages.flatMap((p) => p.jsonLd.types))];
      const errors = c.pages.reduce((n, p) => n + p.jsonLd.parseErrors, 0);
      if (!types.length) return { status: 'fail', detail: errors ? `Structured data blocks were found but ${plural(errors, 'block')} could not be parsed.` : 'No JSON-LD structured data was found on the pages reviewed.' };
      return errors ? { status: 'partial', score: 0.6, detail: `Schema types found: ${types.slice(0, 8).join(', ')}. ${plural(errors, 'block')} contained invalid JSON.` }
        : { status: 'pass', detail: `Schema types found: ${types.slice(0, 8).join(', ')}.` };
    },
  },
  {
    id: 'tech.internal_links', category: 'technical', title: 'Internal linking from the homepage', weight: 4, severity: 'low',
    problem: 'The homepage links to very few other pages on the site.',
    why: 'Internal links are how crawlers discover pages and understand which ones matter most.',
    fix: 'Link from the homepage and navigation to every key service, about and contact page using descriptive link text.',
    run: (_e, c) => {
      const n = c.home.internalLinks.length;
      return n >= 10 ? { status: 'pass', detail: `The homepage links to ${n} internal pages.` }
        : n >= 4 ? { status: 'partial', score: 0.6, detail: `The homepage links to only ${n} internal pages.` }
        : { status: 'fail', detail: `The homepage links to only ${plural(n, 'internal page')} in its HTML. Navigation built only with JavaScript may be invisible to some crawlers.` };
    },
  },
  {
    id: 'tech.broken_links', category: 'technical', title: 'Broken internal links', weight: 6, severity: 'medium',
    problem: 'Some internal links lead to pages that return errors.',
    why: 'Broken links waste crawler attention, interrupt visitors, and signal an unmaintained site.',
    fix: 'Update or remove links to missing pages, or redirect the old URLs to relevant live pages.',
    run: (e) => {
      if (!e.linkChecks.length) return { status: 'not_tested', detail: 'No internal links were available to sample.' };
      const broken = e.linkChecks.filter((l) => l.status !== null && l.status >= 400);
      const checked = e.linkChecks.filter((l) => l.status !== null).length;
      if (!checked) return { status: 'not_tested', detail: 'Sampled links could not be checked.' };
      return broken.length ? { status: broken.length / checked > 0.15 ? 'fail' : 'partial', score: 1 - broken.length / checked, detail: `${broken.length} of ${checked} sampled internal links returned errors (e.g. ${path(broken[0]!.url)} → ${broken[0]!.status}).`, sourceUrl: broken[0]!.url }
        : { status: 'pass', detail: `All ${checked} sampled internal links returned successfully.` };
    },
  },
  {
    id: 'tech.performance', category: 'technical', title: 'Mobile page performance', weight: 8, severity: 'medium',
    problem: 'The homepage scores poorly on Google’s mobile performance test.',
    why: 'Slow pages lose visitors, particularly on phones, and page experience is part of how Google evaluates sites.',
    fix: 'Compress and properly size images, reduce unused JavaScript, and use caching. The comprehensive review identifies the specific causes.',
    run: (e) => e.perf.status !== 'measured' ? { status: 'not_tested', detail: `Mobile performance was not measured (${e.perf.reason ?? 'unavailable'}).` }
      : e.perf.performance! >= 90 ? { status: 'pass', detail: `Google PageSpeed mobile performance score: ${e.perf.performance}/100.` }
      : { status: e.perf.performance! >= 50 ? 'partial' : 'fail', score: e.perf.performance! / 100, detail: `Google PageSpeed mobile performance score: ${e.perf.performance}/100${e.perf.lcpMs ? `; largest content appeared after ${(e.perf.lcpMs / 1000).toFixed(1)}s` : ''}.` },
  },
  {
    id: 'tech.response_time', category: 'technical', title: 'Server response time', weight: 4, severity: 'low',
    problem: 'The homepage was slow to respond.',
    why: 'Slow server responses delay everything else on the page and can limit how much of the site crawlers fetch.',
    fix: 'Review hosting, caching and any slow plugins or server-side code.',
    run: (_e, c) => {
      const ms = c.home.ms;
      return ms < 1200 ? { status: 'pass', detail: `The homepage HTML was fully received in ${ms} ms.` }
        : ms < 3000 ? { status: 'partial', score: 0.6, detail: `The homepage HTML took ${(ms / 1000).toFixed(1)}s to download.` }
        : { status: 'fail', detail: `The homepage HTML took ${(ms / 1000).toFixed(1)}s to download.` };
    },
  },
  {
    id: 'tech.image_alt', category: 'technical', title: 'Image alternative text', weight: 3, severity: 'low',
    problem: 'Many images have no alternative (alt) text.',
    why: 'Alt text makes images accessible to people using screen readers and explains image content to search engines.',
    fix: 'Add short, descriptive alt text to meaningful images (and empty alt="" to purely decorative ones).',
    run: (_e, c) => {
      const imgs = c.pages.reduce((n, p) => n + p.images, 0);
      if (imgs < 3) return { status: 'not_tested', detail: 'Too few images to assess.' };
      const missing = c.pages.reduce((n, p) => n + p.imagesMissingAlt, 0);
      return { ...fractionCheck(1 - missing / imgs, 0.9, 0.6), detail: `${imgs - missing} of ${imgs} images have an alt attribute.` };
    },
  },
  {
    id: 'tech.lang', category: 'technical', title: 'Page language declared', weight: 2, severity: 'low',
    problem: 'The homepage does not declare its language.',
    why: 'The language attribute helps search engines, translation tools and screen readers interpret the page correctly.',
    fix: 'Add a lang attribute to the <html> element, for example lang="en".',
    run: (_e, c) => c.home.lang ? { status: 'pass', detail: `Language declared: “${c.home.lang}”.` } : { status: 'fail', detail: 'No lang attribute on the homepage <html> element.' },
  },

  // ===== Content Quality =====
  {
    id: 'content.home_depth', category: 'content', title: 'Homepage explains the business', weight: 7, severity: 'high',
    problem: 'The homepage has very little readable text.',
    why: 'Search engines and AI systems rely on text to understand what a business does. A sparse homepage gives them little to work with.',
    fix: 'Expand the homepage with clear sections describing who you serve, what you offer, where, and why customers choose you.',
    run: (_e, c) => {
      const w = c.home.wordCount;
      return w >= 400 ? { status: 'pass', detail: `The homepage contains about ${w} words of readable text.` }
        : w >= 200 ? { status: 'partial', score: 0.6, detail: `The homepage contains only about ${w} words of readable text.` }
        : { status: 'fail', score: w / 400, detail: `The homepage contains only about ${w} words of readable text in its HTML.` };
    },
  },
  {
    id: 'content.thin_pages', category: 'content', title: 'Depth of key pages', weight: 6, severity: 'medium',
    problem: 'Several key pages have very little content.',
    why: 'Thin pages rarely rank or get cited because they do not answer questions in enough depth.',
    fix: 'Build out the key pages with specific details, examples and answers to the questions customers actually ask.',
    run: (_e, c) => {
      const inner = c.pages.slice(1);
      if (!inner.length) return { status: 'not_tested', detail: 'Only the homepage could be reviewed.' };
      const deep = inner.filter((p) => p.wordCount >= 300);
      const thin = inner.filter((p) => p.wordCount < 150);
      return { ...fractionCheck(deep.length / inner.length, 0.7, 0.4), detail: `${deep.length} of ${inner.length} inner pages have 300+ words${thin.length ? `; ${plural(thin.length, 'page')} ${have(thin.length)} under 150 (e.g. ${path(thin[0]!.finalUrl)})` : ''}.`, sourceUrl: thin[0]?.finalUrl };
    },
  },
  {
    id: 'content.heading_hierarchy', category: 'content', title: 'Logical heading structure', weight: 4, severity: 'low',
    problem: 'Headings skip levels or are out of order on several pages.',
    why: 'A clean heading outline makes content easier to scan and helps machines understand how topics relate.',
    fix: 'Use one H1, then H2s for main sections and H3s beneath them, without skipping levels.',
    run: (_e, c) => {
      const ok = c.pages.filter((p) => {
        let prev = 0;
        for (const h of p.headings) { if (prev && h.level > prev + 1) return false; prev = h.level; }
        return p.headings.length > 0;
      });
      return { ...fractionCheck(ok.length / c.pages.length, 0.8, 0.5), detail: `${ok.length} of ${c.pages.length} pages have a heading outline without skipped levels.` };
    },
  },
  {
    id: 'content.sections', category: 'content', title: 'Content organised into sections', weight: 4, severity: 'low',
    problem: 'Pages are not broken into clear sections with subheadings.',
    why: 'Subheadings make pages scannable for people and let search and AI systems pick out specific answers.',
    fix: 'Break longer pages into sections with descriptive H2/H3 subheadings.',
    run: (_e, c) => {
      const ok = c.pages.filter((p) => p.headings.filter((h) => h.level === 2 || h.level === 3).length >= 2);
      return { ...fractionCheck(ok.length / c.pages.length, 0.75, 0.4), detail: `${ok.length} of ${c.pages.length} pages use at least two subheadings.` };
    },
  },
  {
    id: 'content.readability', category: 'content', title: 'Readability', weight: 5, severity: 'low',
    problem: 'The writing is dense and difficult to read.',
    why: 'Hard-to-read copy loses visitors and is harder for AI systems to summarise accurately.',
    fix: 'Use shorter sentences, plain words and short paragraphs, especially on service pages.',
    run: (_e, c) => {
      const f = fleschReadingEase(c.allText.slice(0, 20_000));
      if (f === null) return { status: 'not_tested', detail: 'Not enough running text to measure readability.' };
      const s = Math.round(f);
      return s >= 50 ? { status: 'pass', detail: `Flesch reading-ease score ≈ ${s} (fairly easy to read).` }
        : s >= 30 ? { status: 'partial', score: 0.6, detail: `Flesch reading-ease score ≈ ${s} (difficult).` }
        : { status: 'fail', detail: `Flesch reading-ease score ≈ ${s} (very difficult).` };
    },
  },
  {
    id: 'content.customer_questions', category: 'content', title: 'Answers to common customer questions', weight: 6, severity: 'medium',
    problem: 'The site does not directly answer common customer questions.',
    why: 'People increasingly search in full questions. Pages that state the question and answer it clearly are more likely to be surfaced and quoted.',
    fix: 'Add an FAQ section or page covering pricing, process, timing, eligibility and other questions customers ask before buying.',
    run: (_e, c) => {
      const n = c.questionHeadings + c.faqSchemaQuestions;
      return n >= 5 ? { status: 'pass', detail: `Found ${n} question-and-answer items (question headings or FAQ markup).` }
        : n >= 1 ? { status: 'partial', score: 0.5, detail: `Found only ${plural(n, 'question-style heading or FAQ item')}.` }
        : { status: 'fail', detail: 'No question-style headings or FAQ markup were found on the pages reviewed.' };
    },
  },
  {
    id: 'content.services', category: 'content', title: 'Service information', weight: 7, severity: 'high',
    problem: 'Services are not described on dedicated, detailed pages.',
    why: 'Each distinct service needs its own clear description to be found by people (and AI tools) looking for that specific service.',
    fix: 'Create a dedicated page for each main service explaining what it is, who it is for, what is included and how to get started.',
    run: (_e, c) => {
      const detailed = c.servicePages.filter((p) => p.wordCount >= 250);
      return detailed.length >= 2 ? { status: 'pass', detail: `Found ${detailed.length} detailed service pages (e.g. ${path(detailed[0]!.finalUrl)}).` }
        : detailed.length === 1 ? { status: 'partial', score: 0.6, detail: `Found one detailed service page (${path(detailed[0]!.finalUrl)}).`, sourceUrl: detailed[0]!.finalUrl }
        : c.servicePages.length ? { status: 'partial', score: 0.35, detail: `Service pages exist but are brief (e.g. ${path(c.servicePages[0]!.finalUrl)}, ${c.servicePages[0]!.wordCount} words).`, sourceUrl: c.servicePages[0]!.finalUrl }
        : { status: 'fail', detail: 'No dedicated service pages were found among the pages reviewed.' };
    },
  },
  {
    id: 'content.location', category: 'content', title: 'Location and service-area information', weight: 5, severity: 'medium',
    problem: 'The site does not clearly state where the business is located or which areas it serves.',
    why: 'For local and regional businesses, location details are essential to appearing in “near me” and city-specific searches.',
    fix: 'State your address and service areas in text on the homepage, contact page and relevant service pages. Online-only businesses can disregard this.',
    run: (_e, c) => c.hasAddress ? { status: 'pass', detail: 'A street address or postal location appears on the site.' }
      : US_STATES.test(c.allText) ? { status: 'partial', score: 0.5, detail: 'A region is mentioned, but no street address or postal location was found.' }
      : { status: 'fail', detail: 'No address, postal location or service area was found in the text reviewed.' },
  },
  {
    id: 'content.duplication', category: 'content', title: 'Duplicate content', weight: 4, severity: 'low',
    problem: 'Several pages repeat the same text or descriptions.',
    why: 'Duplicated pages compete with each other and dilute the value of each one.',
    fix: 'Rewrite duplicated sections so each page has unique, specific content and its own description.',
    run: (_e, c) => {
      if (c.pages.length < 3) return { status: 'not_tested', detail: 'Too few pages to compare.' };
      // Compare pages by their distinctive sentences, ignoring boilerplate (navigation,
      // footers) that appears on at least half the pages.
      const sentencesOf = (p: PageFacts) => new Set(p.text.split(/(?<=[.!?])\s+/).map((x) => x.trim().toLowerCase()).filter((x) => x.length >= 40));
      const sets = c.pages.filter((p) => p.wordCount > 120).map(sentencesOf);
      const freq = new Map<string, number>(); sets.forEach((st) => st.forEach((x) => freq.set(x, (freq.get(x) ?? 0) + 1)));
      const boiler = (x: string) => sets.length >= 3 && (freq.get(x) ?? 0) >= Math.ceil(sets.length / 2);
      const own = sets.map((st) => new Set([...st].filter((x) => !boiler(x))));
      const dupIdx = new Set<number>();
      for (let i = 0; i < own.length; i++) for (let j = i + 1; j < own.length; j++) {
        const a = own[i]!, b = own[j]!;
        if (a.size < 5 || b.size < 5) continue;
        const inter = [...a].filter((x) => b.has(x)).length;
        if (inter / (a.size + b.size - inter) >= 0.8) { dupIdx.add(i); dupIdx.add(j); }
      }
      const dupBodies = dupIdx.size;
      const descs = c.pages.map((p) => p.metaDescription).filter(Boolean);
      const dupDescs = descs.length - new Set(descs).size;
      const issues = dupBodies + dupDescs;
      return issues === 0 ? { status: 'pass', detail: 'No duplicated page bodies or meta descriptions were detected among the pages reviewed.' }
        : { status: issues > 2 ? 'fail' : 'partial', score: 1 - issues / c.pages.length, detail: `${dupBodies ? `${dupBodies} pages share near-identical body text. ` : ''}${dupDescs ? `${plural(dupDescs, 'meta description')} repeated.` : ''}`.trim() };
    },
  },
  {
    id: 'content.expertise', category: 'content', title: 'Evidence of expertise', weight: 5, severity: 'medium',
    problem: 'The site shows little evidence of expertise or experience.',
    why: 'Search engines and AI systems favour sources that demonstrate real-world experience and qualifications.',
    fix: 'Describe qualifications, years in business, specialisations and real examples of work, accurately and specifically.',
    run: (_e, c) => {
      const signals = [
        /\b(certified|certification)\b/i, /\blicensed\b/i, /\baccredit/i, /\b(board[- ]certified)\b/i, /\b\d{1,3}\+?\s+years\b/i,
        /\b(since|established|founded)\s+(in\s+)?(19|20)\d{2}\b/i, /\baward/i, /\b(degree|graduate[d]?|university)\b/i, /\bspeciali[sz]/i, /\bmember of\b/i,
      ].filter((re) => re.test(c.allText)).length;
      return signals >= 3 ? { status: 'pass', detail: `Found ${signals} distinct kinds of experience or credential language. (Claims were not independently verified.)` }
        : signals >= 1 ? { status: 'partial', score: 0.5, detail: `Found ${plural(signals, 'kind')} of experience or credential language.` }
        : { status: 'fail', detail: 'No mentions of experience, qualifications, certifications or specialisations were found.' };
    },
  },

  // ===== Business Authority =====
  {
    id: 'authority.identity', category: 'authority', title: 'Clear business identity', weight: 8, severity: 'high',
    problem: 'The business name is not clearly and consistently identified on the site.',
    why: 'Search and AI systems need to connect your website to a specific, named business before they can recommend it.',
    fix: 'Use the exact business name in the site name, homepage title, logo text and Organization schema.',
    run: (_e, c) => {
      if (c.name.name) {
        const inTitle = c.home.title.toLowerCase().includes(c.name.name.toLowerCase().slice(0, 12));
        return inTitle ? { status: 'pass', detail: `Business name “${c.name.name}” is declared (${c.name.source}) and appears in the homepage title.` }
          : { status: 'partial', score: 0.7, detail: `Business name “${c.name.name}” is declared (${c.name.source}) but not in the homepage title.` };
      }
      return c.home.title ? { status: 'partial', score: 0.35, detail: `No business name is declared in structured data or site metadata; only the page title (“${c.home.title.slice(0, 80)}”) hints at it.` }
        : { status: 'fail', detail: 'No business name could be identified from the site’s metadata.' };
    },
  },
  {
    id: 'authority.about', category: 'authority', title: 'About page', weight: 7, severity: 'medium',
    problem: 'There is no substantial About page.',
    why: 'An About page explains who is behind the business, which is a core trust signal for visitors and for systems assessing credibility.',
    fix: 'Publish an About page covering your history, the people involved, your approach and credentials.',
    run: (_e, c) => {
      const about = c.pages.find((p) => isType(p, 'about'));
      if (about) return about.wordCount >= 200 ? { status: 'pass', detail: `About page found (${path(about.finalUrl)}, ~${about.wordCount} words).`, sourceUrl: about.finalUrl }
        : { status: 'partial', score: 0.5, detail: `About page is brief (${path(about.finalUrl)}, ~${about.wordCount} words).`, sourceUrl: about.finalUrl };
      return linksTo(c.pages, 'about') ? { status: 'partial', score: 0.4, detail: 'An About link exists but the page could not be reviewed.' }
        : { status: 'fail', detail: 'No About page was found.' };
    },
  },
  {
    id: 'authority.contact', category: 'authority', title: 'Contact options', weight: 6, severity: 'high',
    problem: 'It is not easy to find how to contact the business.',
    why: 'Visible contact details are a basic legitimacy signal and the main way visitors become customers.',
    fix: 'Add a contact page and show a phone number and/or email in the header or footer of every page.',
    run: (_e, c) => {
      const page = c.pages.some((p) => isType(p, 'contact')) || linksTo(c.pages, 'contact');
      const methods = [c.phones.length > 0, c.hasEmail, c.pages.some((p) => p.forms > 0)].filter(Boolean).length;
      return page && methods >= 2 ? { status: 'pass', detail: `A contact page and ${methods} contact methods (phone, email or form) were found.` }
        : page || methods ? { status: 'partial', score: 0.5, detail: `${page ? 'A contact page exists' : 'No contact page was found'}; ${methods} contact method${methods === 1 ? '' : 's'} found.` }
        : { status: 'fail', detail: 'No contact page, phone number, email address or contact form was found.' };
    },
  },
  {
    id: 'authority.nap', category: 'authority', title: 'Name, address and phone (NAP) consistency', weight: 6, severity: 'medium',
    problem: 'Core business details (name, address, phone) are incomplete or inconsistent.',
    why: 'Consistent business details across your site and listings help search engines trust that information about your business is accurate.',
    fix: 'Show the same name, address and phone number in the same format across the site and match it to your business listings.',
    run: (_e, c) => {
      const found = [!!c.name.name, c.hasAddress, c.phones.length > 0].filter(Boolean).length;
      if (c.phones.length > 2) return { status: 'partial', score: 0.5, detail: `${c.phones.length} different phone numbers appear across the site, which may confuse automated systems (unless they are separate departments or locations).` };
      return found === 3 ? { status: 'pass', detail: 'Business name, an address and a consistent phone number were all found.' }
        : { status: found === 2 ? 'partial' : 'fail', score: found / 3, detail: `Found: ${[c.name.name && 'name', c.hasAddress && 'address', c.phones.length && 'phone'].filter(Boolean).join(', ') || 'none of name, address or phone'}.` };
    },
  },
  {
    id: 'authority.org_schema', category: 'authority', title: 'Organisation details in structured data', weight: 6, severity: 'medium',
    problem: 'The business is not described in Organization or LocalBusiness structured data.',
    why: 'This markup states your official name, contact details, location and profiles in a format machines can rely on.',
    fix: 'Add Organization or the most specific LocalBusiness schema with name, URL, logo, phone, address and sameAs profile links.',
    run: (_e, c) => {
      if (!c.orgSchema) return { status: 'fail', detail: 'No Organization or LocalBusiness schema with a name was found.' };
      const extra = [c.pages.some((p) => p.jsonLd.telephones.length), c.pages.some((p) => p.jsonLd.hasAddress), c.pages.some((p) => p.jsonLd.sameAs.length)].filter(Boolean).length;
      return extra >= 2 ? { status: 'pass', detail: 'Organisation schema includes a name plus contact, address and/or profile details.' }
        : { status: 'partial', score: 0.6, detail: 'Organisation schema is present but missing phone, address or profile links.' };
    },
  },
  {
    id: 'authority.people', category: 'authority', title: 'People behind the business', weight: 5, severity: 'medium',
    problem: 'The site does not show who runs the business or provides the service.',
    why: 'Named, qualified people are a strong trust signal, especially for professional, medical, legal and financial services.',
    fix: 'Add a team section or page with names, roles, photos and relevant qualifications.',
    run: (_e, c) => {
      const team = c.pages.some((p) => isType(p, 'team')) || linksTo(c.pages, 'team');
      const person = c.pages.some((p) => p.jsonLd.hasPerson);
      const words = /\b(founder|owner|our team|meet the team|meet our|principal|director|Dr\.|Esq\.|CEO|president)\b/.test(c.allText);
      const n = [team, person, words].filter(Boolean).length;
      return n >= 2 ? { status: 'pass', detail: 'The site identifies the people behind the business.' }
        : n === 1 ? { status: 'partial', score: 0.5, detail: 'There is some reference to the people behind the business, but limited detail.' }
        : { status: 'fail', detail: 'No team page, named staff or founder information was found.' };
    },
  },
  {
    id: 'authority.trust_pages', category: 'authority', title: 'Privacy policy and terms', weight: 4, severity: 'low',
    problem: 'No privacy policy or terms page could be found.',
    why: 'Policy pages are expected on legitimate business sites, and a privacy policy is legally required in many places if you collect personal data.',
    fix: 'Publish a privacy policy (and terms where appropriate) and link to it from the footer.',
    run: (_e, c) => {
      const all = [...c.pages.flatMap((p) => p.internalLinks.map((l) => l.href + ' ' + l.text)), ...c.pages.flatMap((p) => p.externalLinks)];
      const privacy = all.some((l) => /privacy/i.test(l));
      const terms = all.some((l) => /terms|conditions|legal/i.test(l));
      return privacy ? { status: terms ? 'pass' : 'partial', score: terms ? 1 : 0.7, detail: `Found a privacy policy link${terms ? ' and terms/legal link' : ' but no terms page'}.` }
        : { status: 'fail', detail: 'No privacy policy link was found.' };
    },
  },
  {
    id: 'authority.profiles', category: 'authority', title: 'Linked business profiles', weight: 4, severity: 'low',
    problem: 'The site does not link to the business’s profiles elsewhere.',
    why: 'Links to official profiles (Google Business Profile, LinkedIn, industry directories) help connect your website to your wider presence.',
    fix: 'Link to your active official profiles from the footer and list them as sameAs in your Organization schema.',
    run: (_e, c) => {
      const hosts = new Set([...c.pages.flatMap((p) => p.externalLinks), ...c.pages.flatMap((p) => p.jsonLd.sameAs)].map((u) => u.match(SOCIAL_RE)?.[1]?.toLowerCase()).filter(Boolean));
      return hosts.size >= 2 ? { status: 'pass', detail: `Links to ${hosts.size} external profiles (${[...hosts].slice(0, 5).join(', ')}).` }
        : hosts.size === 1 ? { status: 'partial', score: 0.5, detail: `Links to one external profile (${[...hosts][0]}).` }
        : { status: 'fail', detail: 'No links to external business profiles were found.' };
    },
  },
  {
    id: 'authority.onsite_proof', category: 'authority', title: 'Testimonials or reviews on the site', weight: 3, severity: 'low',
    problem: 'The site shows no customer testimonials, reviews or examples of work.',
    why: 'Real customer feedback and examples reassure visitors who are comparing options.',
    fix: 'Add genuine testimonials (with permission) or link to your public reviews.',
    run: (_e, c) => /\b(testimonials?|reviews?|what (our )?(clients|customers|patients) say|case stud(y|ies)|rated \d|stars?)\b/i.test(c.allText) || c.pages.some((p) => isType(p, 'proof'))
      ? { status: 'pass', detail: 'Testimonials, reviews or examples of work are referenced on the site. (Their authenticity was not verified.)' }
      : { status: 'fail', detail: 'No testimonials, reviews or case studies were found on the pages reviewed.' },
  },
  {
    id: 'authority.external_reputation', category: 'authority', title: 'External reviews and citations', weight: 8, severity: 'info',
    problem: '', why: 'Third-party reviews, citations and mentions are strong authority signals.', fix: 'Reviewed in the comprehensive analysis.',
    run: () => ({ status: 'not_tested', detail: 'External reviews, directory listings and mentions on other websites are not checked in the preliminary audit.' }),
  },

  // ===== AI Search Readiness =====
  {
    id: 'ai.crawler_access', category: 'ai_visibility', title: 'AI crawlers allowed', weight: 10, severity: 'high',
    problem: 'robots.txt blocks AI search crawlers.',
    why: 'If AI crawlers are blocked, AI search tools cannot read your current content and must rely on other, possibly outdated, sources.',
    fix: 'Review robots.txt and allow the AI crawlers you want to be visible to, such as OAI-SearchBot, PerplexityBot and Google-Extended.',
    run: (e) => {
      if (e.robots.status === 'error') return { status: 'not_tested', detail: 'robots.txt could not be retrieved.' };
      const b = e.robots.blockedAiBots;
      if (!b.length) return { status: 'pass', detail: e.robots.status === 'missing' ? 'No robots.txt restrictions apply to AI crawlers.' : 'robots.txt does not block the major AI crawlers.', sourceUrl: e.robots.url };
      const searchBots = b.filter((x) => /OAI-SearchBot|PerplexityBot|Claude-SearchBot|ChatGPT-User/.test(x));
      return { status: searchBots.length ? 'fail' : 'partial', score: searchBots.length ? 0 : 0.6, detail: `robots.txt blocks: ${b.join(', ')}.${searchBots.length ? '' : ' (These are mainly training crawlers; AI search crawlers are allowed.)'}`, sourceUrl: e.robots.url };
    },
  },
  {
    id: 'ai.server_rendered', category: 'ai_visibility', title: 'Content readable without JavaScript', weight: 10, severity: 'high',
    problem: 'Most of the homepage content only appears after JavaScript runs.',
    why: 'Many AI crawlers do not run JavaScript. If content is not in the page’s HTML, those systems may see an almost empty page.',
    fix: 'Use server-side rendering or pre-rendering so the main content is present in the initial HTML.',
    run: (_e, c) => {
      const w = c.home.wordCount;
      const jsHeavy = c.home.spaRoot || c.home.scripts >= 8;
      if (w >= 150) return { status: 'pass', detail: `About ${w} words of homepage content are present in the HTML before any JavaScript runs.` };
      if (!jsHeavy) return { status: 'pass', detail: `The homepage content is present in its HTML and does not depend on JavaScript (though there is little of it: about ${w} words, see Content Quality).` };
      return w >= 50
        ? { status: 'partial', score: 0.5, detail: `Only about ${w} words are present in the homepage HTML before JavaScript runs${c.home.spaRoot ? '; the page uses a JavaScript application shell' : ''}.` }
        : { status: 'fail', detail: `Only about ${w} words are present in the homepage HTML before JavaScript runs, and the page ${c.home.spaRoot ? 'uses a JavaScript application shell' : `loads ${c.home.scripts} scripts`}. The content is most likely built in the browser.` };
    },
  },
  {
    id: 'ai.entity_markup', category: 'ai_visibility', title: 'Business described as a clear entity', weight: 8, severity: 'medium',
    problem: 'The business is not described as a distinct entity in machine-readable form.',
    why: 'AI systems build an understanding of “entities” (businesses, people, places). Clear entity markup reduces the chance of being confused with others.',
    fix: 'Add Organization or LocalBusiness schema with your exact name, URL, location and official profile links.',
    run: (_e, c) => c.orgSchema ? { status: 'pass', detail: 'The business is described in Organization/LocalBusiness structured data.' }
      : c.anySchema ? { status: 'partial', score: 0.4, detail: 'Some structured data exists, but none describes the business itself.' }
      : { status: 'fail', detail: 'No structured data describing the business was found.' },
  },
  {
    id: 'ai.name_consistency', category: 'ai_visibility', title: 'Consistent business name signals', weight: 6, severity: 'medium',
    problem: 'Different parts of the site name the business differently, or not at all.',
    why: 'Inconsistent naming makes it harder for AI systems to be confident that information belongs to your business.',
    fix: 'Use one exact business name in the site title, og:site_name, schema and footer.',
    run: (_e, c) => {
      const names = [c.home.ogSiteName, ...c.pages.flatMap((p) => p.jsonLd.names)].filter(Boolean).map((n) => n.toLowerCase().replace(/[^a-z0-9]/g, ''));
      if (!names.length) return { status: 'fail', detail: 'The business name is not declared in site metadata or structured data.' };
      const first = names[0]!.slice(0, 10);
      const consistent = names.every((n) => n.includes(first) || first.includes(n.slice(0, 10)));
      const inTitle = c.home.title.toLowerCase().replace(/[^a-z0-9]/g, '').includes(first);
      return consistent && inTitle ? { status: 'pass', detail: 'The business name is declared consistently and appears in the homepage title.' }
        : { status: 'partial', score: 0.5, detail: consistent ? 'The declared name does not appear in the homepage title.' : 'The business name is declared in more than one form.' };
    },
  },
  {
    id: 'ai.direct_answers', category: 'ai_visibility', title: 'Question-and-answer formatted content', weight: 8, severity: 'medium',
    problem: 'Little content is written as direct answers to specific questions.',
    why: 'AI search tools assemble answers from passages that clearly state a question and answer it. Q&A-formatted content is easier to quote accurately.',
    fix: 'Add concise question-and-answer content on key pages and mark up FAQs with FAQPage schema where appropriate.',
    run: (_e, c) => {
      const n = c.questionHeadings + c.faqSchemaQuestions;
      return n >= 5 ? { status: 'pass', detail: `Found ${n} question-and-answer items.` }
        : n >= 2 ? { status: 'partial', score: 0.5, detail: `Found ${n} question-and-answer items.` }
        : { status: 'fail', detail: n ? 'Found only one question-and-answer item.' : 'No question-and-answer formatted content was found.' };
    },
  },
  {
    id: 'ai.service_clarity', category: 'ai_visibility', title: 'Well-organised service information', weight: 7, severity: 'medium',
    problem: 'Services are not organised into clearly separated, descriptive pages or sections.',
    why: 'When each service has its own clearly labelled description, AI tools can match your business to specific requests.',
    fix: 'Give each service its own page or section with a descriptive heading and a plain-language explanation.',
    run: (_e, c) => {
      const svcHeadings = c.pages.flatMap((p) => p.headings).filter((h) => h.level >= 2 && h.level <= 3 && h.text.split(' ').length >= 2 && !GENERIC_HEADINGS.test(h.text)).length;
      return c.servicePages.length >= 2 ? { status: 'pass', detail: `${c.servicePages.length} dedicated service pages were found.` }
        : c.servicePages.length === 1 || svcHeadings >= 8 ? { status: 'partial', score: 0.5, detail: c.servicePages.length ? 'One service page was found; other services are not separated.' : 'Services appear as sections rather than dedicated pages.' }
        : { status: 'fail', detail: 'Service information is not separated into clearly labelled pages or sections.' };
    },
  },
  {
    id: 'ai.descriptive_headings', category: 'ai_visibility', title: 'Descriptive headings', weight: 5, severity: 'low',
    problem: 'Many headings are generic (“Welcome”, “Our Services”) rather than descriptive.',
    why: 'Descriptive headings act as labels that help AI systems locate the right passage for a question.',
    fix: 'Rewrite headings to state the topic specifically, for example “Emergency plumbing repairs in Austin” instead of “Services”.',
    run: (_e, c) => {
      const hs = c.pages.flatMap((p) => p.headings).filter((h) => h.level >= 1 && h.level <= 3 && h.text);
      if (hs.length < 4) return { status: 'fail', detail: `Only ${plural(hs.length, 'heading')} found across the pages reviewed.` };
      const good = hs.filter((h) => h.text.split(/\s+/).length >= 3 && !GENERIC_HEADINGS.test(h.text));
      return { ...fractionCheck(good.length / hs.length, 0.6, 0.35), detail: `${good.length} of ${hs.length} headings are specific and descriptive (3+ words, not generic).` };
    },
  },
  {
    id: 'ai.llms_txt', category: 'ai_visibility', title: 'llms.txt file', weight: 2, severity: 'info',
    problem: 'No llms.txt file was found.',
    why: 'llms.txt is an emerging, optional convention for summarising a site for AI tools. It is not required and does not guarantee visibility.',
    fix: 'Optional: publish a short /llms.txt describing the business and linking to key pages.',
    run: (e) => e.llmsTxt === null ? { status: 'not_tested', detail: 'Could not check for llms.txt.' }
      : e.llmsTxt ? { status: 'pass', detail: 'An llms.txt file is present. (This alone does not guarantee AI visibility.)' }
      : { status: 'partial', score: 0.5, detail: 'No llms.txt file was found. This is a minor, optional signal.' },
  },
  {
    id: 'ai.platform_presence', category: 'ai_visibility', title: 'Verified appearance in AI platforms', weight: 0, severity: 'info',
    problem: '', why: 'Readiness does not guarantee appearance in any AI platform.', fix: 'Platform testing is part of the comprehensive analysis.',
    run: () => ({ status: 'not_tested', detail: 'Whether this business currently appears in ChatGPT, Gemini, Perplexity or Google AI Overviews was not tested. This category measures readiness only.' }),
  },

  // ===== Competitive Positioning (on-site indicators) =====
  {
    id: 'position.service_specificity', category: 'competitive', title: 'Specific, distinct service offerings', weight: 8, severity: 'medium',
    problem: 'Services are described in broad terms rather than as specific offerings.',
    why: 'Specific services let you compete for specific searches. Generic descriptions compete with everyone.',
    fix: 'Name and describe each specific service you offer, including who it is for and what makes your version different.',
    run: (_e, c) => {
      const specific = new Set(c.pages.flatMap((p) => p.headings).filter((h) => h.level >= 2 && h.level <= 3 && h.text.split(/\s+/).length >= 2 && h.text.split(/\s+/).length <= 10 && !GENERIC_HEADINGS.test(h.text) && !/\?$/.test(h.text)).map((h) => h.text.toLowerCase())).size;
      const s = c.servicePages.length * 3 + Math.min(specific, 15);
      return s >= 12 ? { status: 'pass', detail: `${c.servicePages.length} service pages and ${specific} specific section headings were found.` }
        : s >= 6 ? { status: 'partial', score: s / 12, detail: `${c.servicePages.length} service pages and ${specific} specific section headings were found.` }
        : { status: 'fail', detail: 'Few specific service offerings are described.' };
    },
  },
  {
    id: 'position.geography', category: 'competitive', title: 'Geographic targeting', weight: 6, severity: 'medium',
    problem: 'The location the business serves is not reflected in its key headlines and titles.',
    why: 'For local competition, naming your city or region in titles and headings is one of the clearest relevance signals.',
    fix: 'Include your primary city or region naturally in the homepage title, main heading and relevant service pages.',
    run: (_e, c) => {
      const prominent = `${c.home.title} ${c.home.metaDescription} ${c.home.headings.filter((h) => h.level <= 2).map((h) => h.text).join(' ')}`;
      const geoInProminent = US_STATES.test(prominent) || ZIP_STATE_RE.test(prominent) || /\b(in|near|serving|across)\s+(the\s+)?[A-Z][a-z]+(?:\s[A-Z][a-z]+)?(,\s?[A-Z]{2})?\b/.test(prominent);
      if (!c.hasAddress && !US_STATES.test(c.allText)) return { status: 'not_tested', detail: 'No location information was found, so geographic targeting could not be assessed (this may be an online or national business).' };
      return geoInProminent ? { status: 'pass', detail: 'A location is referenced in the homepage title, description or main headings.' }
        : { status: 'partial', score: 0.4, detail: 'The business has a location, but it does not appear in the homepage title, description or main headings.' };
    },
  },
  {
    id: 'position.differentiation', category: 'competitive', title: 'Stated differentiation', weight: 7, severity: 'medium',
    problem: 'The site does not clearly explain why a customer should choose this business over others.',
    why: 'When options look interchangeable, people (and AI summaries) default to whoever is better known. Clear differentiation gives them a reason to choose you.',
    fix: 'Add a specific “why choose us” section with concrete, verifiable differences such as specialisations, guarantees, process or experience.',
    run: (_e, c) => {
      const signals = [
        /\bwhy (choose|work with|us)\b/i, /\bwhat (sets|makes) us\b/i, /\bunlike (other|many|most)\b/i, /\bonly\b[^.]{0,40}\b(in|that|to)\b/i,
        /\bguarantee/i, /\bspeciali[sz]/i, /\b\d{2,}[+,]?\d*\s+(clients|customers|patients|projects|homes|reviews)\b/i, /\b(family[- ]owned|locally owned|independent)\b/i, /\bour (approach|process|promise|difference)\b/i,
      ].filter((re) => re.test(c.allText)).length;
      return signals >= 3 ? { status: 'pass', detail: `Found ${signals} kinds of differentiation language (e.g. why-choose-us sections, specialisations, guarantees).` }
        : signals >= 1 ? { status: 'partial', score: 0.45, detail: `Found ${plural(signals, 'kind')} of differentiation language.` }
        : { status: 'fail', detail: 'No clear statement of what makes this business different was found.' };
    },
  },
  {
    id: 'position.topic_coverage', category: 'competitive', title: 'Breadth of topic coverage', weight: 5, severity: 'low',
    problem: 'The site covers a narrow range of topics around its services.',
    why: 'Broader, well-organised coverage of the questions and topics in your field gives you more ways to be found than competitors with thinner sites.',
    fix: 'Plan content that covers the full set of questions customers research before choosing a provider.',
    run: (_e, c) => {
      const topics = new Set(c.pages.flatMap((p) => p.headings).filter((h) => h.level >= 2 && h.level <= 3 && h.text.length > 6).map((h) => h.text.toLowerCase())).size;
      return topics >= 25 ? { status: 'pass', detail: `${topics} distinct topics (subheadings) across the pages reviewed.` }
        : topics >= 10 ? { status: 'partial', score: topics / 25, detail: `${topics} distinct topics (subheadings) across the pages reviewed.` }
        : { status: 'fail', detail: `Only ${plural(topics, 'distinct subheading')} across the pages reviewed.` };
    },
  },
  {
    id: 'position.calls_to_action', category: 'competitive', title: 'Clear next steps for customers', weight: 5, severity: 'medium',
    problem: 'The homepage does not give visitors a clear next step.',
    why: 'Even well-found sites lose business if visitors are not invited to call, book or request a quote.',
    fix: 'Add a prominent, specific call to action (e.g. “Book a consultation”) near the top of the homepage and on every service page.',
    run: (_e, c) => {
      const ctas = c.home.internalLinks.filter((l) => /\b(contact|book|schedule|appointment|quote|estimate|call|request|consult|get started|enquire|inquire|order|buy|shop|sign up|free)\b/i.test(l.text)).length + c.home.telLinks.length + c.home.forms;
      return ctas >= 2 ? { status: 'pass', detail: `Found ${ctas} calls to action on the homepage (links, phone links or forms).` }
        : ctas === 1 ? { status: 'partial', score: 0.5, detail: 'Found one call to action on the homepage.' }
        : { status: 'fail', detail: 'No clear call to action was found on the homepage.' };
    },
  },
  {
    id: 'position.proof', category: 'competitive', title: 'Examples of work or results', weight: 5, severity: 'low',
    problem: 'There are no case studies, portfolio pages or examples of results.',
    why: 'Concrete examples of past work are among the most persuasive differentiators when customers compare providers.',
    fix: 'Publish genuine examples of work or outcomes, with client permission.',
    run: (_e, c) => c.pages.some((p) => isType(p, 'proof')) || linksTo(c.pages, 'proof')
      ? { status: 'pass', detail: 'A portfolio, case-study, results or testimonials page exists.' }
      : { status: 'fail', detail: 'No portfolio, case study or results page was found.' },
  },
  {
    id: 'position.transparency', category: 'competitive', title: 'Pricing or process transparency', weight: 4, severity: 'low',
    problem: 'The site gives no indication of pricing or how working together works.',
    why: 'Pricing guidance and a clear process remove uncertainty, which is often what decides between similar providers.',
    fix: 'Explain your process step by step and give pricing guidance (ranges or “starting at”) where possible.',
    run: (_e, c) => {
      const pricing = c.pages.some((p) => isType(p, 'pricing')) || linksTo(c.pages, 'pricing') || /\$\s?\d|\bstarting at\b|\bpricing\b|\bfree (estimate|quote|consultation)\b/i.test(c.allText);
      const process = c.pages.some((p) => isType(p, 'process')) || linksTo(c.pages, 'process') || /\b(how it works|our process|what to expect|step \d|first visit)\b/i.test(c.allText);
      return pricing && process ? { status: 'pass', detail: 'Both pricing information and a description of the process were found.' }
        : pricing || process ? { status: 'partial', score: 0.5, detail: `${pricing ? 'Pricing information' : 'A process description'} was found, but not ${pricing ? 'a process description' : 'pricing information'}.` }
        : { status: 'fail', detail: 'Neither pricing guidance nor a description of the process was found.' };
    },
  },
  {
    id: 'position.competitor_comparison', category: 'competitive', title: 'Comparison with competitors', weight: 0, severity: 'info',
    problem: '', why: 'Positioning is relative to competitors.', fix: 'Competitor benchmarking is part of the comprehensive analysis.',
    run: () => ({ status: 'not_tested', detail: 'No competitors were identified or compared. This category reflects how clearly the site positions itself, not how it ranks against specific competitors.' }),
  },
];

const SEVERITY_FACTOR: Record<Severity, number> = { high: 1.5, medium: 1, low: 0.6, info: 0 };

export function scoreAudit(e: Evidence): ScoreResult {
  if (!e.pages.length) throw new Error('No pages were crawled successfully');
  const ctx = buildCtx(e);
  const checks: CheckResult[] = CHECKS.map((def) => {
    let r: ReturnType<CheckDef['run']>;
    try { r = def.run(e, ctx); } catch (err) { r = { status: 'not_tested', detail: `Check could not run (${err instanceof Error ? err.message : 'error'}).` }; }
    const score = r.status === 'pass' ? 1 : r.status === 'not_tested' ? 0 : clamp01(r.score ?? (r.status === 'partial' ? 0.5 : 0));
    const { run: _run, ...meta } = def;
    return { ...meta, status: r.status, score, detail: r.detail, sourceUrl: r.sourceUrl };
  });

  const categories: CategoryScore[] = CATEGORIES.map((cat) => {
    const cs = checks.filter((c) => c.category === cat.id);
    const total = cs.reduce((n, c) => n + c.weight, 0);
    const tested = cs.filter((c) => c.status !== 'not_tested');
    const testedWeight = tested.reduce((n, c) => n + c.weight, 0);
    const earned = tested.reduce((n, c) => n + c.weight * c.score, 0);
    const score = testedWeight > 0 ? Math.max(1, Math.round((100 * earned) / testedWeight)) : null;
    const coverage = total ? testedWeight / total : 0;
    return {
      id: cat.id, label: cat.label, score, testedWeight, totalWeight: total, coverage, limited: coverage < 0.5,
      checks: {
        pass: cs.filter((c) => c.status === 'pass').length, partial: cs.filter((c) => c.status === 'partial').length,
        fail: cs.filter((c) => c.status === 'fail').length, not_tested: cs.filter((c) => c.status === 'not_tested').length,
      },
    };
  });

  const scored = categories.filter((c) => c.score !== null);
  const wsum = scored.reduce((n, c) => n + CATEGORY_WEIGHTS[c.id], 0);
  const overall = scored.length ? Math.max(1, Math.round(scored.reduce((n, c) => n + c.score! * CATEGORY_WEIGHTS[c.id], 0) / wsum)) : null;

  const candidates = checks
    .filter((c) => (c.status === 'fail' || c.status === 'partial') && c.severity !== 'info' && c.problem)
    .map((c) => ({ c, impact: c.weight * (1 - c.score) * SEVERITY_FACTOR[c.severity] * CATEGORY_WEIGHTS[c.category] * 5 }))
    .sort((a, b) => b.impact - a.impact)
    .map((x) => x.c);

  return {
    rubricVersion: RUBRIC_VERSION, overall, categories, checks, candidates,
    businessName: ctx.name.name, businessNameSource: ctx.name.source,
    stats: { pagesCrawled: e.pages.length, pagesFailed: e.failedPages.length, checksRun: checks.filter((c) => c.status !== 'not_tested').length, checksNotTested: checks.filter((c) => c.status === 'not_tested').length },
  };
}

export interface TopFinding { checkId: string; category: CategoryId; title: string; explanation: string; source: 'ai' | 'rubric' }

/** Deterministic top-3 used when AI interpretation is unavailable. Picks across categories where possible. */
export function rubricTopFindings(r: ScoreResult): TopFinding[] {
  const picked: CheckResult[] = [];
  for (const c of r.candidates) { if (picked.length >= 3) break; if (!picked.some((p) => p.category === c.category)) picked.push(c); }
  for (const c of r.candidates) { if (picked.length >= 3) break; if (!picked.includes(c)) picked.push(c); }
  return picked.map((c) => ({ checkId: c.id, category: c.category, title: c.problem, explanation: `${c.detail} ${c.why}`, source: 'rubric' }));
}
