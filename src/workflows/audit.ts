// The audit pipeline, run as a Cloudflare Workflow so each stage is retried
// independently and a slow site or AI hiccup doesn't lose the whole audit.
//
//   validate → homepage → site files → inner pages (one step each) → link sample
//   → performance → score (deterministic) → AI interpretation → save → email
//
// Progress is written to the audits table so the report page can show live status.
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep, type WorkflowStepConfig } from 'cloudflare:workers';
import { NonRetryableError } from 'cloudflare:workflows';
import { getDb } from '../server/db';
import { nowIso, newId } from '../server/util';
import { validateUrlShape, assertPublicHost, safeFetch, targetPolicy, BlockedTargetError } from '../server/ssrf';
import { crawlPage, fetchRobots, fetchSitemap, choosePages, checkLinks, pageSpeed, CRAWL_LIMITS, type RobotsInfo, type SitemapInfo, type LinkCheck, type PerfInfo } from '../server/crawl';
import type { PageFacts } from '../server/extract';
import { scoreAudit, rubricTopFindings, CATEGORIES, type Evidence, type ScoreResult, type TopFinding } from '../server/rubric';
import { getAiProvider, AiError } from '../server/ai';
import { sendEmail, resultsEmail } from '../server/email';
import { notify } from '../server/notify';

export interface AuditParams { auditId: string }
interface AuditRow { id: string; business_id: string; requested_url: string; email: string; public_token: string }

type PageResult = PageFacts | { url: string; error: string; status?: number };
const isPage = (p: PageResult): p is PageFacts => 'finalUrl' in p;

const RETRY_FETCH: WorkflowStepConfig = { retries: { limit: 2, delay: '3 seconds', backoff: 'exponential' as const }, timeout: '60 seconds' };
const RETRY_PAGE: WorkflowStepConfig = { retries: { limit: 1, delay: '3 seconds', backoff: 'exponential' }, timeout: '60 seconds' };
const RETRY_DB: WorkflowStepConfig = { retries: { limit: 3, delay: '2 seconds', backoff: 'exponential' as const }, timeout: '30 seconds' };

function summaryFromRubric(s: ScoreResult): string {
  const scored = s.categories.filter((c) => c.score !== null).sort((a, b) => b.score! - a.score!);
  if (!scored.length) return 'Too little of the site could be tested to give a meaningful summary.';
  const best = scored[0]!, worst = scored[scored.length - 1]!;
  const level = (s.overall ?? 0) >= 75 ? 'a solid foundation' : (s.overall ?? 0) >= 50 ? 'a reasonable foundation with clear gaps' : 'significant gaps';
  return `Based on ${s.stats.pagesCrawled === 1 ? 'the homepage (the only page we could review)' : `${s.stats.pagesCrawled} publicly accessible pages`}, the site shows ${level}. Its strongest area is ${best.label} (${best.score}/100) and the area with the most room for improvement is ${worst.label} (${worst.score}/100). The three findings below are the issues most likely to be limiting how clearly search engines and AI tools understand the business.`;
}

export class AuditWorkflow extends WorkflowEntrypoint<Env, AuditParams> {
  async run(event: WorkflowEvent<AuditParams>, step: WorkflowStep) {
    const { auditId } = event.payload;
    const env = this.env;
    const policy = targetPolicy(env);
    const started = Date.now();

    const progress = (stage: string, pct: number, message: string) =>
      step.do(`progress:${stage}`, RETRY_DB, async () => {
        const db = await getDb(env);
        await db.prepare("UPDATE audits SET stage = ?, progress = ?, message = ?, status = 'running', started_at = COALESCE(started_at, ?) WHERE id = ?").bind(stage, pct, message, nowIso(), auditId).run();
      });

    const fail = async (reason: string) => {
      await step.do('mark-failed', RETRY_DB, async () => {
        const db = await getDb(env);
        await db.prepare("UPDATE audits SET status = 'failed', error = ?, message = ?, completed_at = ?, duration_ms = ? WHERE id = ?").bind(reason, reason, nowIso(), Date.now() - started, auditId).run();
        const a = await db.prepare('SELECT business_id, requested_url FROM audits WHERE id = ?').bind(auditId).first<{ business_id: string; requested_url: string }>();
        await notify(env, { type: 'audit_failed', title: `Audit failed: ${a?.requested_url ?? auditId}`, body: reason, businessId: a?.business_id, auditId, link: a ? `/admin/business/${a.business_id}` : '/admin' });
      });
    };

    const audit: AuditRow = await step.do('load', RETRY_DB, async (): Promise<AuditRow> => {
      const db = await getDb(env);
      const a = await db.prepare('SELECT id, business_id, requested_url, email, public_token FROM audits WHERE id = ?').bind(auditId).first<AuditRow>();
      if (!a) throw new NonRetryableError('Audit not found');
      return a;
    });

    try {
      // 1. Validate the target (shape + DNS → public IPs only).
      await progress('validate', 5, 'Checking the website address');
      const target = await step.do('validate', RETRY_FETCH, async () => {
        try {
          const u = validateUrlShape(audit.requested_url, policy);
          await assertPublicHost(u.hostname, policy);
          return u.toString();
        } catch (e) {
          if (e instanceof BlockedTargetError) throw new NonRetryableError(e.message);
          throw e;
        }
      });

      // 2. Homepage.
      await progress('homepage', 12, 'Loading the homepage');
      const home = await step.do('homepage', RETRY_FETCH, async () => {
        const p = await crawlPage(target, policy);
        if (!isPage(p)) {
          if (p.status === 401 || p.status === 403 || p.status === 429) throw new NonRetryableError(`The website refused our automated review (${p.error}). Some sites block automated tools; you can still contact us for a manual assessment.`);
          if (p.status && p.status >= 400 && p.status < 500) throw new NonRetryableError(`The homepage returned an error (${p.error}).`);
          throw new Error(`The homepage could not be loaded (${p.error}).`);
        }
        return p;
      });
      const origin = new URL(home.finalUrl).origin;

      // 3. robots.txt, sitemap, llms.txt, http→https.
      await progress('site-files', 22, 'Reading robots.txt and the sitemap');
      const files = await step.do('site-files', RETRY_FETCH, async () => {
        const robots = await fetchRobots(origin, policy);
        const sitemap = await fetchSitemap(origin, robots, policy);
        let llmsTxt: boolean | null = null;
        try { const r = await safeFetch(`${origin}/llms.txt`, { policy, timeoutMs: 6000, maxBytes: 50_000, accept: 'text/plain,text/markdown,*/*' }); llmsTxt = r.status === 200 && !/<html/i.test(r.body.slice(0, 400)) && r.body.trim().length > 20; } catch { llmsTxt = null; }
        let httpRedirectsToHttps: boolean | null = null;
        if (origin.startsWith('https://')) {
          try { const r = await safeFetch(origin.replace(/^https:/, 'http:') + '/', { policy, method: 'HEAD', timeoutMs: 6000 }); httpRedirectsToHttps = r.url.startsWith('https://'); } catch { httpRedirectsToHttps = null; }
        }
        return { robots, sitemap: { ...sitemap, urls: sitemap.urls.slice(0, 500) }, llmsTxt, httpRedirectsToHttps };
      });

      // 4. Choose and crawl inner pages, one step each (keeps each step small).
      const toCrawl = choosePages(home, files.sitemap as SitemapInfo, files.robots as RobotsInfo, CRAWL_LIMITS.maxPages - 1);
      const pages: PageFacts[] = [home];
      const failedPages: { url: string; error: string; status?: number }[] = [];
      for (let i = 0; i < toCrawl.length; i++) {
        await progress(`page-${i}`, 25 + Math.round((i / Math.max(1, toCrawl.length)) * 40), `Reviewing page ${i + 2} of ${toCrawl.length + 1}: ${new URL(toCrawl[i]!).pathname}`);
        const r = await step.do(`page:${i}`, RETRY_PAGE, async () => crawlPage(toCrawl[i]!, policy));
        if (isPage(r)) {
          if (!pages.some((p) => p.finalUrl === r.finalUrl)) pages.push(r);
        } else failedPages.push(r);
      }

      // 5. Broken-link sample (internal links we did not crawl).
      await progress('links', 68, 'Checking a sample of internal links');
      const crawled = new Set(pages.map((p) => p.finalUrl.replace(/\/$/, '')));
      const linkSample = [...new Set(pages.flatMap((p) => p.internalLinks.map((l) => l.href.split('#')[0]!)))]
        .filter((u) => !crawled.has(u.replace(/\/$/, '')) && !/\.(pdf|jpe?g|png|gif|webp|zip|mp4)$/i.test(u))
        .slice(0, CRAWL_LIMITS.linkChecks);
      const linkChecks = await step.do('links', RETRY_FETCH, async () => checkLinks(linkSample, policy)) as LinkCheck[];

      // 6. Mobile performance (Google PageSpeed Insights; skipped without an API key).
      await progress('performance', 74, 'Measuring mobile performance');
      const perf = await step.do('performance', { retries: { limit: 1, delay: '5 seconds', backoff: 'constant' }, timeout: '90 seconds' }, async () => pageSpeed(home.finalUrl, env.PAGESPEED_API_KEY)) as PerfInfo;

      // 7. Deterministic scoring + save findings.
      await progress('score', 82, 'Calculating scores');
      const evidence: Evidence = {
        requestedUrl: audit.requested_url, pages, failedPages, robots: files.robots as RobotsInfo, sitemap: files.sitemap as SitemapInfo,
        linkChecks, perf, httpRedirectsToHttps: files.httpRedirectsToHttps, llmsTxt: files.llmsTxt,
      };
      const score = scoreAudit(evidence);
      await step.do('save-scores', RETRY_DB, async () => {
        const db = await getDb(env);
        const cat = (id: string) => score.categories.find((c) => c.id === id)?.score ?? null;
        const crawlSummary = {
          pages: pages.map((p) => ({ url: p.finalUrl, status: p.status, words: p.wordCount, title: p.title.slice(0, 120), ms: p.ms })),
          failed: failedPages, robots: { status: files.robots.status, blockedAiBots: files.robots.blockedAiBots, sitemaps: files.robots.sitemaps },
          sitemap: { status: files.sitemap.status, url: files.sitemap.url, urlCount: files.sitemap.urlCount }, perf, linkChecks,
        };
        await db.batch([
          db.prepare('DELETE FROM audit_findings WHERE audit_id = ?').bind(auditId),
          ...score.checks.map((c) => db.prepare(
            'INSERT INTO audit_findings (id, audit_id, check_id, category, title, description, status, severity, points, max_points, evidence, source_url, recommendation, verification) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          ).bind(newId(), auditId, c.id, c.category, c.title, c.status === 'pass' || c.status === 'not_tested' ? null : `${c.problem} ${c.why}`, c.status, c.severity, c.status === 'not_tested' ? null : c.weight * c.score, c.weight, c.detail, c.sourceUrl ?? null, c.status === 'pass' ? null : c.fix, c.status === 'not_tested' ? 'not_tested' : 'automated')),
          db.prepare(`UPDATE audits SET overall_score = ?, score_technical = ?, score_content = ?, score_authority = ?, score_ai_visibility = ?, score_competitive = ?,
            category_json = ?, rubric_version = ?, pages_crawled = ?, crawl_json = ? WHERE id = ?`).bind(
            score.overall, cat('technical'), cat('content'), cat('authority'), cat('ai_visibility'), cat('competitive'),
            JSON.stringify(score.categories), score.rubricVersion, pages.length, JSON.stringify(crawlSummary).slice(0, 200_000), auditId),
        ]);
      });

      // 8. AI interpretation (never changes scores; failure is recorded, not fatal).
      await progress('ai', 88, 'Writing your summary');
      const ai = await step.do('ai', { retries: { limit: 1, delay: '10 seconds', backoff: 'constant' }, timeout: '3 minutes' }, async () => {
        const provider = getAiProvider(env);
        if (!provider) return { status: 'not_configured' as const, error: 'No AI API key configured' };
        if (!score.candidates.length) return { status: 'skipped' as const, error: 'No issues to interpret' };
        try {
          const out = await provider.interpret({ url: home.finalUrl, businessName: score.businessName, score, home, pagePaths: pages.map((p) => new URL(p.finalUrl).pathname) });
          return { status: 'complete' as const, ...out };
        } catch (e) {
          return { status: 'failed' as const, error: e instanceof AiError ? `${e.kind}: ${e.message}` : e instanceof Error ? e.message : 'AI interpretation failed' };
        }
      });

      const top: TopFinding[] = ai.status === 'complete' ? ai.top : rubricTopFindings(score);
      const summary = ai.status === 'complete' ? ai.summary : summaryFromRubric(score);

      // 9. Finalise.
      await step.do('finalize', RETRY_DB, async () => {
        const db = await getDb(env);
        const home0 = pages[0]!;
        const info = {
          phones: [...new Set(pages.flatMap((p) => p.telLinks))].slice(0, 5),
          emails: [...new Set(pages.flatMap((p) => p.mailtoLinks))].slice(0, 5),
          profiles: [...new Set(pages.flatMap((p) => p.jsonLd.sameAs))].slice(0, 10),
          title: home0.title.slice(0, 200), description: home0.metaDescription.slice(0, 300),
        };
        await db.batch([
          db.prepare(`UPDATE audits SET status = 'complete', stage = 'complete', progress = 100, message = 'Complete', top_findings_json = ?, summary = ?,
            ai_status = ?, ai_error = ?, ai_model = ?, ai_input_tokens = ?, ai_output_tokens = ?, completed_at = ?, duration_ms = ? WHERE id = ?`).bind(
            JSON.stringify(top), summary, ai.status, 'error' in ai ? ai.error : null, 'model' in ai ? ai.model : null,
            'inputTokens' in ai ? ai.inputTokens : null, 'outputTokens' in ai ? ai.outputTokens : null, nowIso(), Date.now() - started, auditId),
          db.prepare(`UPDATE businesses SET last_audited_at = ?, info_json = ?,
            name = CASE WHEN name_source = 'manual' THEN name ELSE COALESCE(?, name) END,
            name_source = CASE WHEN name_source = 'manual' THEN name_source ELSE COALESCE(?, name_source) END WHERE id = ?`).bind(
            nowIso(), JSON.stringify(info), score.businessName, score.businessNameSource, audit.business_id),
        ]);
        await notify(env, {
          type: 'audit_complete', title: `${score.businessName ?? new URL(home.finalUrl).hostname}: ${score.overall ?? '–'}/100`,
          body: `${audit.email}\n${CATEGORIES.map((c) => `${c.short} ${score.categories.find((x) => x.id === c.id)?.score ?? '–'}`).join(' · ')}`,
          businessId: audit.business_id, auditId, link: `/admin/business/${audit.business_id}`,
        });
      });

      // 10. Results email (a backup to the results page, which is already live).
      await step.do('email', { retries: { limit: 0, delay: '1 second' }, timeout: '1 minute' }, async () => {
        const db = await getDb(env);
        const suppressed = await db.prepare('SELECT 1 FROM email_suppressions WHERE email = ?').bind(audit.email.toLowerCase()).first();
        if (suppressed) { await db.prepare("UPDATE audits SET email_status = 'suppressed' WHERE id = ?").bind(auditId).run(); return; }
        const site = env.PUBLIC_SITE_URL;
        const m = resultsEmail({
          businessName: score.businessName, url: home.finalUrl, overall: score.overall,
          categories: score.categories.map((c) => ({ id: c.id, score: c.score, limited: c.limited })), top,
          reportUrl: new URL(`/report/${audit.public_token}`, site).toString(),
          unsubscribeUrl: new URL(`/unsubscribe?t=${audit.public_token}`, site).toString(),
          contactUrl: new URL('/contact', site).toString(),
        });
        const r = await sendEmail(env, {
          to: audit.email, ...m,
          headers: {
            'List-Unsubscribe': `<${new URL(`/api/unsubscribe?t=${audit.public_token}`, site)}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          },
        });
        await db.prepare('UPDATE audits SET email_status = ?, email_error = ? WHERE id = ?').bind(r.status, r.status === 'failed' ? r.error : null, auditId).run();
        if (r.status === 'failed') {
          await notify(env, { type: 'email_failed', title: `Results email failed: ${audit.email}`, body: r.error, businessId: audit.business_id, auditId, link: `/admin/business/${audit.business_id}` });
        }
      });
    } catch (e) {
      const msg = (e instanceof Error ? e.message : 'The audit could not be completed.').replace(/^\w*Error:\s*/, '');
      await fail(/could not|returned|address|redirect|private|valid|found|supported|audited|ports/i.test(msg) ? msg : `The audit could not be completed (${msg.slice(0, 200)}).`);
    }
  }
}
