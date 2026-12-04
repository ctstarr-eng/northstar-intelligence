// ─────────────────────────────────────────────────────────────────────────────
// Northstar Intelligence: site-wide settings.
// Business details, contact info, social links and the form endpoint all live
// here. Edit this file first. Empty strings are hidden or shown as placeholders.
// ─────────────────────────────────────────────────────────────────────────────

export const site = {
  name: 'Northstar Intelligence',
  shortName: 'Northstar',
  tagline: 'A Clearer Path Through the Digital Universe.',
  positioning: 'Strategic clarity. Intelligent optimization. Better digital visibility.',
  description:
    'Northstar Intelligence is an AI Search Optimization and digital strategy consultancy helping businesses strengthen their visibility and credibility across AI-powered and traditional search.',

  contact: {
    email: '', // e.g. 'hello@northstarintelligence.com'
    phone: '', // e.g. '(555) 123-4567'
    location: '', // e.g. 'Based in Austin, Texas · Serving businesses nationwide'
    // Shown on the contact page under "What happens next". Leave blank until you
    // know a turnaround you can reliably meet.
    responseTime: '', // e.g. 'within 3 business days'
  },

  social: {
    linkedin: '',
    x: '',
    facebook: '',
    instagram: '',
  },

  form: {
    // The free-audit form POSTs JSON to this URL. Set it with the
    // PUBLIC_FORM_ENDPOINT environment variable (see README). Never put an API
    // key or secret here: everything in this file is visible in the browser.
    endpoint: import.meta.env.PUBLIC_FORM_ENDPOINT ?? '',
  },
};

export const nav = [
  { label: 'Services', href: 'services' },
  { label: 'Industries', href: 'industries' },
  { label: 'Process', href: 'process' },
  { label: 'About', href: 'about' },
];

export const auditCta = { label: 'Request a Free AI Search Audit', href: 'contact' };
