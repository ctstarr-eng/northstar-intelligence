interface ImportMetaEnv {
  /** Cloudflare Turnstile site key (public). Optional; enables the bot check on forms. */
  readonly PUBLIC_TURNSTILE_SITE_KEY?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// Secrets and optional settings (set in the Cloudflare dashboard or .dev.vars; never committed).
// Declared on Cloudflare.Env so both `env` from 'cloudflare:workers' and the global Env see them.
interface NorthstarSecrets {
    GEMINI_API_KEY?: string;
    RESEND_API_KEY?: string;
    TURNSTILE_SECRET_KEY?: string;
    PAGESPEED_API_KEY?: string;
    IP_HASH_SALT?: string;
    /** Sender for outgoing email, e.g. "Northstar Intelligence <reports@yourdomain.com>" (domain verified in Resend). */
    EMAIL_FROM?: string;
    /** Where admin notifications are emailed. */
    ADMIN_NOTIFY_EMAIL?: string;
    /** Development only: lets the crawler reach localhost test sites. Never set in production. */
    DEV_ALLOW_PRIVATE_TARGETS?: string;
    /** Development/testing only: override API base URLs to point at local stand-ins. */
    DEV_GEMINI_BASE_URL?: string;
    DEV_RESEND_BASE_URL?: string;
}
declare namespace Cloudflare { interface Env extends NorthstarSecrets {} }
interface Env extends NorthstarSecrets {}

declare namespace App {
  interface Locals {
    admin?: import('./server/auth').Admin;
  }
}
