// Submits a free-audit request to the configured endpoint.
// This is the single integration point: replace or extend it later to call an
// automated audit service without changing the form UI.

export interface AuditRequest {
  business_name: string;
  website: string;
  contact_name: string;
  email: string;
  phone: string;
  industry: string;
  additional_information: string;
  _subject: string;
  source: string;
  submitted_at: string;
}

export type SubmitResult = { ok: true } | { ok: false; reason: 'not-configured' | 'network' | 'rejected' | 'timeout'; message?: string };

export async function submitAuditRequest(endpoint: string, data: AuditRequest, timeoutMs = 15000): Promise<SubmitResult> {
  if (!endpoint) return { ok: false, reason: 'not-configured' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(data),
      signal: controller.signal,
    });
    if (res.ok) return { ok: true };
    let message: string | undefined;
    try {
      const body = await res.json();
      // Formspree-style error payloads: { errors: [{ message }] }
      message = body?.errors?.map((e: { message?: string }) => e.message).filter(Boolean).join(' ') || body?.error || undefined;
    } catch { /* non-JSON error body */ }
    return { ok: false, reason: 'rejected', message };
  } catch (err) {
    return { ok: false, reason: (err as Error)?.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}
