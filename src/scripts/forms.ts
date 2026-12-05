// Client-side helpers shared by the site's forms. The server validates everything
// again; this only gives fast, accessible feedback.

export type FieldErrors = Record<string, string>;

export function setFieldErrors(form: HTMLFormElement, errors: FieldErrors) {
  form.querySelectorAll<HTMLElement>('[data-err-for]').forEach((el) => {
    const name = el.dataset.errFor!;
    const input = form.elements.namedItem(name) as HTMLElement | null;
    const msg = errors[name];
    el.textContent = msg ?? '';
    el.hidden = !msg;
    if (input) msg ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid');
  });
  const first = Object.keys(errors)[0];
  if (first) (form.elements.namedItem(first) as HTMLElement | null)?.focus();
}

export function setBusy(btn: HTMLButtonElement, busy: boolean, busyLabel: string) {
  const label = btn.querySelector<HTMLElement>('[data-label]');
  if (label) { label.dataset.idle ??= label.textContent ?? ''; label.textContent = busy ? busyLabel : label.dataset.idle; }
  btn.disabled = busy;
  btn.classList.toggle('loading', busy);
  btn.closest('form')?.setAttribute('aria-busy', String(busy));
}

export function showFormError(box: HTMLElement, message: string | null) {
  box.textContent = message ?? '';
  box.hidden = !message;
}

export async function postJson<T = Record<string, unknown>>(url: string, data: unknown): Promise<{ ok: boolean; status: number; body: T & { error?: string; fieldErrors?: FieldErrors } }> {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal: AbortSignal.timeout(20_000) });
    const body = (await res.json().catch(() => ({}))) as T & { error?: string; fieldErrors?: FieldErrors };
    return { ok: res.ok, status: res.status, body };
  } catch {
    return { ok: false, status: 0, body: { error: 'We couldn’t reach the server. Please check your connection and try again.' } as never };
  }
}

export const val = (form: HTMLFormElement, name: string) => ((form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? '').trim();
export const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(v);
export const looksLikeDomain = (v: string) => /^(https?:\/\/)?[^\s/.]+\.[^\s]{2,}$/i.test(v.trim());

/** Turnstile token if the widget is on the page. */
export function turnstileToken(form: HTMLFormElement): string | undefined {
  return (form.querySelector('input[name="cf-turnstile-response"]') as HTMLInputElement | null)?.value || undefined;
}
