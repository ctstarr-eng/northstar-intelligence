// Email delivery via Resend (https://resend.com). Requires RESEND_API_KEY (secret) and
// EMAIL_FROM (e.g. "Northstar Intelligence <reports@yourdomain.com>") on a verified domain.
import { escapeHtml } from './util';
import { CATEGORIES } from './rubric';

export type SendResult = { status: 'sent'; id: string } | { status: 'not_configured' } | { status: 'failed'; error: string };

export interface EmailMessage { to: string; subject: string; html: string; text: string; replyTo?: string; headers?: Record<string, string> }

export function emailConfigured(env: Env): boolean { return !!(env.RESEND_API_KEY && env.EMAIL_FROM); }

export async function sendEmail(env: Env, msg: EmailMessage): Promise<SendResult> {
  if (!emailConfigured(env)) return { status: 'not_configured' };
  const base = env.DEV_RESEND_BASE_URL || 'https://api.resend.com';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${base}/emails`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env.EMAIL_FROM, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text, reply_to: msg.replyTo, headers: msg.headers }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) { const d = await res.json<{ id?: string }>(); return { status: 'sent', id: d.id ?? '' }; }
      const t = (await res.text()).slice(0, 300);
      if (res.status < 500 && res.status !== 429) return { status: 'failed', error: `Resend ${res.status}: ${t}` };
      if (attempt) return { status: 'failed', error: `Resend ${res.status}: ${t}` };
    } catch (e) {
      if (attempt) return { status: 'failed', error: e instanceof Error ? e.message : 'send failed' };
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  return { status: 'failed', error: 'send failed' };
}

// ---------- templates ----------

const NAVY = '#071426', ICE = '#8CCBFF', SLATE = '#617285', CLOUD = '#F7F9FC', LINE = '#DCE3EB';

function shell(title: string, bodyHtml: string, footerHtml: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:${CLOUD};font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;color:${NAVY};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CLOUD};padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${LINE};">
<tr><td style="background:${NAVY};padding:22px 28px;color:#ffffff;font-weight:700;letter-spacing:.18em;font-size:13px;">✦&nbsp; NORTHSTAR <span style="font-weight:400;color:#C7D1DC;">INTELLIGENCE</span></td></tr>
<tr><td style="padding:28px;">${bodyHtml}</td></tr>
<tr><td style="padding:18px 28px;border-top:1px solid ${LINE};font-size:12px;line-height:1.6;color:${SLATE};">${footerHtml}</td></tr>
</table></td></tr></table></body></html>`;
}

function scoreColor(n: number | null) { return n === null ? SLATE : n >= 75 ? '#1F7A55' : n >= 50 ? '#9A6B12' : '#A33B3B'; }

export interface ResultsEmailData {
  businessName: string | null; url: string; overall: number | null;
  categories: { id: string; score: number | null; limited: boolean }[];
  top: { title: string; explanation: string }[];
  reportUrl: string; unsubscribeUrl: string; contactUrl: string;
}

export function resultsEmail(d: ResultsEmailData): { subject: string; html: string; text: string } {
  const who = d.businessName ?? new URL(d.url).hostname.replace(/^www\./, '');
  const subject = `Your preliminary AI search assessment: ${who}`;
  const label = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id;
  const rows = d.categories.map((c) => `<tr><td style="padding:7px 0;border-bottom:1px solid ${LINE};font-size:14px;">${escapeHtml(label(c.id))}${c.limited ? ` <span style="color:${SLATE};font-size:12px;">(limited data)</span>` : ''}</td><td align="right" style="padding:7px 0;border-bottom:1px solid ${LINE};font-weight:700;font-size:14px;color:${scoreColor(c.score)};">${c.score ?? 'Not tested'}</td></tr>`).join('');
  const findings = d.top.map((f, i) => `<p style="margin:0 0 4px;font-weight:700;font-size:15px;">${i + 1}. ${escapeHtml(f.title)}</p><p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#2A3B52;">${escapeHtml(f.explanation)}</p>`).join('');
  const html = shell(subject, `
<p style="margin:0 0 6px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:${SLATE};">Preliminary assessment</p>
<h1 style="margin:0 0 4px;font-size:22px;line-height:1.3;">${escapeHtml(who)}</h1>
<p style="margin:0 0 22px;font-size:13px;color:${SLATE};">${escapeHtml(d.url)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 22px;"><tr>
<td style="font-size:46px;font-weight:800;color:${scoreColor(d.overall)};padding-right:12px;line-height:1;">${d.overall ?? '–'}</td>
<td style="font-size:13px;color:${SLATE};line-height:1.4;">overall score<br>out of 100</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 26px;">${rows}</table>
<p style="margin:0 0 12px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:${SLATE};">Three biggest opportunities</p>
${findings}
<p style="margin:26px 0;"><a href="${escapeHtml(d.reportUrl)}" style="background:${ICE};color:${NAVY};text-decoration:none;font-weight:700;padding:13px 20px;display:inline-block;font-size:14px;">View your full preliminary report →</a></p>
<p style="margin:0;font-size:14px;line-height:1.6;color:#2A3B52;">This is an automated initial assessment based on publicly accessible pages, not a complete audit. If you would like a comprehensive analysis with page-by-page findings and a prioritized roadmap, you can request one from your report page or <a href="${escapeHtml(d.contactUrl)}" style="color:${NAVY};">contact us</a>.</p>`,
    `You received this because this email address was entered when requesting a free assessment of ${escapeHtml(d.url)}. Scores reflect automated checks of the site at the time of the audit and do not guarantee any search or AI-platform outcome.<br><a href="${escapeHtml(d.unsubscribeUrl)}" style="color:${SLATE};">Unsubscribe from Northstar emails</a>`);
  const text = `${subject}

${who} (${d.url})
Overall score: ${d.overall ?? 'n/a'}/100

${d.categories.map((c) => `${label(c.id)}: ${c.score ?? 'not tested'}${c.limited ? ' (limited data)' : ''}`).join('\n')}

Three biggest opportunities:
${d.top.map((f, i) => `${i + 1}. ${f.title}\n   ${f.explanation}`).join('\n\n')}

View your full preliminary report: ${d.reportUrl}

This is an automated initial assessment based on publicly accessible pages, not a complete audit.

Unsubscribe: ${d.unsubscribeUrl}`;
  return { subject, html, text };
}

export function adminEmail(title: string, lines: string[], link: string): { subject: string; html: string; text: string } {
  const html = shell(title, `<h1 style="margin:0 0 14px;font-size:19px;">${escapeHtml(title)}</h1>${lines.map((l) => `<p style="margin:0 0 8px;font-size:14px;line-height:1.6;">${escapeHtml(l)}</p>`).join('')}<p style="margin:20px 0 0;"><a href="${escapeHtml(link)}" style="background:${NAVY};color:#fff;text-decoration:none;font-weight:600;padding:11px 18px;display:inline-block;font-size:14px;">Open in admin →</a></p>`, 'Northstar admin notification.');
  return { subject: `[Northstar] ${title}`, html, text: `${title}\n\n${lines.join('\n')}\n\n${link}` };
}
