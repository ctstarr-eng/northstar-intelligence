// ─────────────────────────────────────────────────────────────────────────────
// Northstar Intelligence: site-wide settings.
// Business details, contact info and social links live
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

  // Founder profile on the About page. It is shown only when name and bio are filled in.
  // Use real, verifiable details only. photo: a path in public/, e.g. '/founder.jpg'.
  founder: {
    name: '',
    role: '', // e.g. 'Founder'
    bio: '',
    photo: '',
    linkedin: '',
  },

  social: {
    linkedin: '',
    x: '',
    facebook: '',
    instagram: '',
  },

};

export const nav = [
  { label: 'Services', href: 'services' },
  { label: 'Industries', href: 'industries' },
  { label: 'Process', href: 'process' },
  { label: 'About', href: 'about' },
  { label: 'Contact', href: 'contact' },
];

export const auditCta = { label: 'Run a Free AI Search Audit', href: 'audit' };
