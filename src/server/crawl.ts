// Crawler: robots.txt, sitemap discovery, page selection, broken-link sampling
// and (optionally) Google PageSpeed Insights. All fetches go through safeFetch().
import { safeFetch, type TargetPolicy } from './ssrf';
import { extractPage, type PageFacts } from './extract';

export const CRAWL_LIMITS = {
  maxPages: 10,            // homepage + up to 9 internal pages
  pageTimeoutMs: 10_000,
  maxPageBytes: 1_500_000,
  sitemapMaxUrls: 2_000,
  linkChecks: 12,
};

export interface RobotsInfo {
  status: 'found' | 'missing' | 'error';
  url: string;
  disallowAllForAll: boolean;
  sitemaps: string[];
  blockedAiBots: string[];  // AI crawlers fully disallowed
  rules: { agents: string[]; disallow: string[]; allow: string[] }[];
}

export const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'Google-Extended', 'PerplexityBot', 'ClaudeBot', 'Claude-SearchBot', 'Applebot-Extended', 'CCBot'];

export function parseRobots(text: string, url: string): RobotsInfo {
  const rules: RobotsInfo['rules'] = [];
  const sitemaps: string[] = [];
  let cur: RobotsInfo['rules'][number] | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/).slice(0, 2000)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1]!.toLowerCase(); const val = m[2]!.trim();
    if (key === 'sitemap') { if (val) sitemaps.push(val); continue; }
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], disallow: [], allow: [] }; rules.push(cur); }
      cur.agents.push(val.toLowerCase()); lastWasAgent = true; continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === 'disallow') cur.disallow.push(val);
    else if (key === 'allow') cur.allow.push(val);
  }
  const groupFor = (agent: string) => rules.find((r) => r.agents.includes(agent.toLowerCase())) ?? null;
  const star = groupFor('*');
  const blocksAll = (g: RobotsInfo['rules'][number] | null) => !!g && g.disallow.includes('/') && !g.allow.some((a) => a === '/' || a === '/*');
  const blockedAiBots = AI_BOTS.filter((b) => { const g = groupFor(b) ?? star; return blocksAll(g); });
  return { status: 'found', url, disallowAllForAll: blocksAll(star), sitemaps, blockedAiBots, rules };
}

/** Whether our crawler may fetch a path, per the * group (longest-match, Allow wins ties). */
export function robotsAllows(robots: RobotsInfo, path: string): boolean {
  if (robots.status !== 'found') return true;
  const g = robots.rules.find((r) => r.agents.some((a) => a.startsWith('northstarauditbot'))) ?? robots.rules.find((r) => r.agents.includes('*'));
  if (!g) return true;
  const match = (pattern: string) => {
    if (!pattern) return -1;
    const re = new RegExp('^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    return re.test(path) ? pattern.length : -1;
  };
  const d = Math.max(-1, ...g.disallow.map(match));
  const a = Math.max(-1, ...g.allow.map(match));
  return d < 0 || a >= d;
}

export async function fetchRobots(origin: string, policy: TargetPolicy): Promise<RobotsInfo> {
  const url = `${origin}/robots.txt`;
  try {
    const r = await safeFetch(url, { policy, timeoutMs: 8000, maxBytes: 200_000, accept: 'text/plain,*/*' });
    if (r.status === 404 || r.status === 410) return { status: 'missing', url, disallowAllForAll: false, sitemaps: [], blockedAiBots: [], rules: [] };
    if (r.status >= 400) return { status: 'error', url, disallowAllForAll: false, sitemaps: [], blockedAiBots: [], rules: [] };
    if (/<html/i.test(r.body.slice(0, 500))) return { status: 'missing', url, disallowAllForAll: false, sitemaps: [], blockedAiBots: [], rules: [] };
    return parseRobots(r.body, url);
  } catch {
    return { status: 'error', url, disallowAllForAll: false, sitemaps: [], blockedAiBots: [], rules: [] };
  }
}

export interface SitemapInfo { status: 'found' | 'missing' | 'error'; url: string | null; urlCount: number; urls: string[] }

export async function fetchSitemap(origin: string, robots: RobotsInfo, policy: TargetPolicy): Promise<SitemapInfo> {
  const candidates = [...robots.sitemaps.slice(0, 2), `${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (seen.has(c)) continue; seen.add(c);
    try {
      const r = await safeFetch(c, { policy, timeoutMs: 8000, maxBytes: 2_000_000, accept: 'application/xml,text/xml,*/*' });
      if (r.status !== 200 || !/<(urlset|sitemapindex)[\s>]/i.test(r.body)) continue;
      let locs = [...r.body.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => m[1]!.trim());
      if (/<sitemapindex[\s>]/i.test(r.body) && locs.length) {
        // Follow the first child sitemap only, to stay within limits.
        const child = await safeFetch(locs[0]!, { policy, timeoutMs: 8000, maxBytes: 2_000_000, accept: 'application/xml,text/xml,*/*' }).catch(() => null);
        locs = child && child.status === 200 ? [...child.body.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => m[1]!.trim()) : [];
      }
      return { status: 'found', url: c, urlCount: locs.length, urls: locs.slice(0, CRAWL_LIMITS.sitemapMaxUrls) };
    } catch { /* try next */ }
  }
  return { status: 'missing', url: null, urlCount: 0, urls: [] };
}

const PRIORITY: [RegExp, number][] = [
  [/\/(about|about-us|who-we-are|our-story|company)(\/|$)/i, 100],
  [/\/(services?|what-we-do|solutions|treatments|practice-areas|products?)(\/|$)/i, 95],
  [/\/(contact|contact-us|locations?|find-us|visit)(\/|$)/i, 90],
  [/\/(faq|faqs|questions|help)(\/|$)/i, 85],
  [/\/(team|our-team|staff|doctors|attorneys|people|leadership)(\/|$)/i, 80],
  [/\/(pricing|prices|fees|rates|cost)(\/|$)/i, 70],
  [/\/(reviews|testimonials|case-studies|results|portfolio|work)(\/|$)/i, 65],
  [/\/(process|how-it-works|approach)(\/|$)/i, 60],
  [/\/(blog|news|resources|insights|articles)\/?$/i, 40],
];
const SKIP = /\.(pdf|jpe?g|png|gif|webp|svg|zip|mp4|mp3|docx?|xlsx?|pptx?|css|js|xml|txt|ics)$|\/(wp-admin|wp-login|login|signin|sign-in|account|cart|checkout|my-account|feed|tag|tags|author|category|search)(\/|$)|[?&](replytocom|add-to-cart|share)=/i;

/** Pick the most informative internal pages: known page types first, then shallow pages. */
export function choosePages(home: PageFacts, sitemap: SitemapInfo, robots: RobotsInfo, max: number): string[] {
  const homeUrl = new URL(home.finalUrl);
  const strip = (h: string) => h.replace(/^www\./, '');
  const candidates = new Map<string, { score: number; text: string }>();
  const add = (href: string, text: string, bonus: number) => {
    let u: URL; try { u = new URL(href, homeUrl); } catch { return; }
    if (strip(u.hostname) !== strip(homeUrl.hostname)) return;
    u.hash = ''; u.search = '';
    u.protocol = homeUrl.protocol; u.hostname = homeUrl.hostname;
    const key = u.toString().replace(/\/$/, '') || u.toString();
    if (key === homeUrl.toString().replace(/\/$/, '')) return;
    if (SKIP.test(u.pathname) || !robotsAllows(robots, u.pathname)) return;
    const depth = u.pathname.split('/').filter(Boolean).length;
    let score = bonus + Math.max(0, 30 - depth * 8);
    for (const [re, s] of PRIORITY) if (re.test(u.pathname) || re.test('/' + text.toLowerCase().replace(/\s+/g, '-'))) { score += s; break; }
    const prev = candidates.get(key);
    if (!prev || prev.score < score) candidates.set(key, { score, text });
  };
  home.internalLinks.forEach((l) => add(l.href, l.text, 15));
  sitemap.urls.slice(0, 500).forEach((u) => add(u, '', 0));
  return [...candidates.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, max).map(([k]) => k);
}

export async function crawlPage(url: string, policy: TargetPolicy): Promise<PageFacts | { url: string; error: string; status?: number }> {
  try {
    const r = await safeFetch(url, { policy, timeoutMs: CRAWL_LIMITS.pageTimeoutMs, maxBytes: CRAWL_LIMITS.maxPageBytes });
    const ct = r.headers.get('content-type') ?? '';
    if (r.status >= 400) return { url, error: `HTTP ${r.status}`, status: r.status };
    if (ct && !/html/i.test(ct)) return { url, error: `Not an HTML page (${ct.split(';')[0]})`, status: r.status };
    return await extractPage(r.body, { url, finalUrl: r.url, status: r.status, ms: r.ms, truncated: r.truncated, headers: r.headers });
  } catch (e) {
    return { url, error: e instanceof Error ? e.message : 'Fetch failed' };
  }
}

export interface LinkCheck { url: string; status: number | null; ok: boolean; error?: string }

/** HEAD-check a sample of internal links (GET fallback when HEAD is refused). */
export async function checkLinks(urls: string[], policy: TargetPolicy): Promise<LinkCheck[]> {
  const out: LinkCheck[] = [];
  for (const url of urls.slice(0, CRAWL_LIMITS.linkChecks)) {
    try {
      let r = await safeFetch(url, { policy, method: 'HEAD', timeoutMs: 7000 });
      if (r.status === 405 || r.status === 501) r = await safeFetch(url, { policy, timeoutMs: 7000, maxBytes: 20_000 });
      out.push({ url, status: r.status, ok: r.status < 400 });
    } catch (e) {
      out.push({ url, status: null, ok: false, error: e instanceof Error ? e.message : 'failed' });
    }
  }
  return out;
}

export interface PerfInfo { status: 'measured' | 'not_tested'; performance?: number; lcpMs?: number; cls?: number; reason?: string }

/** Google PageSpeed Insights (mobile). Requires a free API key for reliable quota. */
export async function pageSpeed(url: string, apiKey: string | undefined): Promise<PerfInfo> {
  if (!apiKey) return { status: 'not_tested', reason: 'PageSpeed API key not configured' };
  try {
    const api = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=mobile&category=performance&key=${encodeURIComponent(apiKey)}`;
    const r = await fetch(api, { signal: AbortSignal.timeout(60_000) });
    if (!r.ok) return { status: 'not_tested', reason: `PageSpeed API returned ${r.status}` };
    const d = await r.json<any>();
    const lh = d?.lighthouseResult;
    const score = lh?.categories?.performance?.score;
    if (typeof score !== 'number') return { status: 'not_tested', reason: 'No performance score returned' };
    return {
      status: 'measured', performance: Math.round(score * 100),
      lcpMs: lh?.audits?.['largest-contentful-paint']?.numericValue, cls: lh?.audits?.['cumulative-layout-shift']?.numericValue,
    };
  } catch (e) {
    return { status: 'not_tested', reason: e instanceof Error ? e.message : 'PageSpeed request failed' };
  }
}
