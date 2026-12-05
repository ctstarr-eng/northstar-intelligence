// Extracts structured facts from a page's HTML using Cloudflare's streaming
// HTMLRewriter (native, low CPU). Output is plain data for the scoring rubric.

export interface Heading { level: number; text: string }
export interface Link { href: string; text: string }

export interface JsonLdSummary {
  types: string[];
  names: string[];
  sameAs: string[];
  telephones: string[];
  hasAddress: boolean;
  faqQuestions: number;
  hasPerson: boolean;
  parseErrors: number;
}

export interface PageFacts {
  url: string;
  finalUrl: string;
  status: number;
  ms: number;
  bytes: number;
  truncated: boolean;
  contentType: string;
  xRobotsTag: string;
  lang: string;
  title: string;
  metaDescription: string;
  metaRobots: string;
  canonical: string;
  viewport: string;
  ogSiteName: string;
  ogTitle: string;
  headings: Heading[];
  internalLinks: Link[];
  externalLinks: string[];
  telLinks: string[];
  mailtoLinks: string[];
  images: number;
  imagesMissingAlt: number;
  forms: number;
  scripts: number;
  spaRoot: boolean;     // an empty app-shell mount point (#root, #app, #__next…) was found
  jsonLd: JsonLdSummary;
  text: string;          // visible text (capped)
  wordCount: number;
}

const TEXT_CAP = 30_000;

function sameSite(a: URL, b: URL): boolean {
  const strip = (h: string) => h.replace(/^www\./, '');
  return strip(a.hostname) === strip(b.hostname);
}

function collectJsonLd(raw: string[], into: JsonLdSummary) {
  const visit = (node: unknown, depth: number) => {
    if (!node || typeof node !== 'object' || depth > 8) return;
    if (Array.isArray(node)) { node.forEach((n) => visit(n, depth + 1)); return; }
    const o = node as Record<string, unknown>;
    const t = o['@type'];
    const types = (Array.isArray(t) ? t : t ? [t] : []).map(String);
    into.types.push(...types);
    if (types.some((x) => /^(Organization|LocalBusiness|Corporation|ProfessionalService|.*Business|.*Store|.*Practice|Dentist|Physician|Attorney|LegalService|Restaurant|.*Contractor|.*Agency|MedicalClinic|HomeAndConstructionBusiness)$/i.test(x))) {
      if (typeof o.name === 'string') into.names.push(o.name.trim());
      const sa = o.sameAs; if (Array.isArray(sa)) into.sameAs.push(...sa.map(String)); else if (typeof sa === 'string') into.sameAs.push(sa);
      if (typeof o.telephone === 'string') into.telephones.push(o.telephone);
      if (o.address) into.hasAddress = true;
    }
    if (types.includes('Person')) into.hasPerson = true;
    if (types.includes('FAQPage')) {
      const me = o.mainEntity; into.faqQuestions += Array.isArray(me) ? me.length : me ? 1 : 0;
    }
    if (types.includes('WebSite') && typeof o.name === 'string') into.names.push(o.name.trim());
    for (const [k, v] of Object.entries(o)) if (k !== '@context' && typeof v === 'object') visit(v, depth + 1);
  };
  for (const r of raw) {
    try { visit(JSON.parse(r), 0); } catch { into.parseErrors++; }
  }
}

export async function extractPage(html: string, meta: { url: string; finalUrl: string; status: number; ms: number; truncated: boolean; headers: Headers }): Promise<PageFacts> {
  const base = new URL(meta.finalUrl);
  const f: PageFacts = {
    url: meta.url, finalUrl: meta.finalUrl, status: meta.status, ms: meta.ms, bytes: html.length, truncated: meta.truncated,
    contentType: meta.headers.get('content-type') ?? '', xRobotsTag: meta.headers.get('x-robots-tag') ?? '',
    lang: '', title: '', metaDescription: '', metaRobots: '', canonical: '', viewport: '', ogSiteName: '', ogTitle: '',
    headings: [], internalLinks: [], externalLinks: [], telLinks: [], mailtoLinks: [],
    images: 0, imagesMissingAlt: 0, forms: 0, scripts: 0, spaRoot: false,
    jsonLd: { types: [], names: [], sameAs: [], telephones: [], hasAddress: false, faqQuestions: 0, hasPerson: false, parseErrors: 0 },
    text: '', wordCount: 0,
  };

  let skipDepth = 0;
  let inTitle = false;
  let heading: Heading | null = null;
  let link: Link | null = null;
  let ld: string | null = null;
  const ldRaw: string[] = [];
  const textParts: string[] = [];
  let textLen = 0;
  const seenInternal = new Set<string>();

  const rewriter = new HTMLRewriter()
    .on('html', { element(e) { f.lang = (e.getAttribute('lang') ?? '').trim(); } })
    .on('title', {
      element(e) { inTitle = !f.title; e.onEndTag(() => { inTitle = false; }); },
      text(t) { if (inTitle) f.title += t.text; },
    })
    .on('meta', {
      element(e) {
        const name = (e.getAttribute('name') ?? e.getAttribute('property') ?? '').toLowerCase();
        const content = (e.getAttribute('content') ?? '').trim();
        if (name === 'description' && !f.metaDescription) f.metaDescription = content;
        else if (name === 'robots') f.metaRobots = content.toLowerCase();
        else if (name === 'viewport') f.viewport = content;
        else if (name === 'og:site_name') f.ogSiteName = content;
        else if (name === 'og:title') f.ogTitle = content;
      },
    })
    .on('link[rel]', {
      element(e) {
        if ((e.getAttribute('rel') ?? '').toLowerCase().split(/\s+/).includes('canonical') && !f.canonical) {
          f.canonical = e.getAttribute('href') ?? '';
        }
      },
    })
    .on('script', {
      element(e) {
        f.scripts++;
        if ((e.getAttribute('type') ?? '').toLowerCase() === 'application/ld+json' && ldRaw.length < 8) {
          ld = '';
          e.onEndTag(() => { if (ld !== null) ldRaw.push(ld.slice(0, 50_000)); ld = null; });
        }
      },
      text(t) { if (ld !== null && ld.length < 50_000) ld += t.text; },
    })
    .on('script, style, noscript, template, svg, iframe', {
      element(e) { skipDepth++; e.onEndTag(() => { skipDepth--; }); },
    })
    .on('h1, h2, h3, h4, h5, h6', {
      element(e) {
        const h: Heading = { level: Number(e.tagName.slice(1)), text: '' };
        heading = h;
        e.onEndTag(() => { h.text = h.text.replace(/\s+/g, ' ').trim(); if (f.headings.length < 80) f.headings.push(h); if (heading === h) heading = null; });
      },
    })
    .on('a[href]', {
      element(e) {
        const href = (e.getAttribute('href') ?? '').trim();
        if (/^tel:/i.test(href)) { f.telLinks.push(href.slice(4)); return; }
        if (/^mailto:/i.test(href)) { f.mailtoLinks.push(href.slice(7).split('?')[0]!); return; }
        if (!href || href.startsWith('#') || /^(javascript|data):/i.test(href)) return;
        let u: URL;
        try { u = new URL(href, base); } catch { return; }
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
        u.hash = '';
        if (sameSite(u, base)) {
          const key = u.toString();
          const l: Link = { href: key, text: '' };
          if (!seenInternal.has(key) && f.internalLinks.length < 300) { seenInternal.add(key); f.internalLinks.push(l); link = l; e.onEndTag(() => { l.text = l.text.replace(/\s+/g, ' ').trim().slice(0, 120); link = null; }); }
        } else if (f.externalLinks.length < 200) {
          f.externalLinks.push(u.toString());
        }
      },
    })
    .on('div#root, div#app, div#__next, div#__nuxt, div#___gatsby, div#svelte, app-root', { element() { f.spaRoot = true; } })
    .on('img', { element(e) { f.images++; if (!e.hasAttribute('alt')) f.imagesMissingAlt++; } })
    .on('form', { element() { f.forms++; } })
    .on('body', {
      text(t) {
        if (skipDepth > 0) return;
        const s = t.text;
        if (heading) heading.text += s;
        if (link && link.text.length < 200) link.text += s;
        if (textLen < TEXT_CAP) { textParts.push(s); textLen += s.length; }
      },
    });

  await rewriter.transform(new Response(html, { headers: { 'content-type': 'text/html' } })).arrayBuffer();

  f.title = f.title.replace(/\s+/g, ' ').trim();
  f.text = textParts.join(' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, TEXT_CAP);
  f.wordCount = f.text ? f.text.split(' ').filter((w) => /[a-z0-9]/i.test(w)).length : 0;
  collectJsonLd(ldRaw, f.jsonLd);
  f.jsonLd.types = [...new Set(f.jsonLd.types)];
  f.jsonLd.names = [...new Set(f.jsonLd.names.filter(Boolean))];
  f.jsonLd.sameAs = [...new Set(f.jsonLd.sameAs)];
  return f;
}
