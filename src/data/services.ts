import type { IconName } from '../components/icons';

/** Six service areas summarized on the home page. `anchor` links into /services. */
export const serviceSummaries: { title: string; text: string; icon: IconName; anchor: string }[] = [
  {
    title: 'AI Search Visibility Audits',
    text: 'Find out how your business is currently described, what is missing or wrong, and what to fix first.',
    icon: 'audit',
    anchor: 'ai-search-audits',
  },
  {
    title: 'Website Content Optimization',
    text: 'Pages that clearly explain what you do, who you serve and where, so people and AI tools can describe you accurately.',
    icon: 'content',
    anchor: 'content-optimization',
  },
  {
    title: 'Technical SEO and Structured Data',
    text: 'Remove the hidden problems that stop search tools reading your site, and label your key facts in a format they understand.',
    icon: 'code',
    anchor: 'technical-seo',
  },
  {
    title: 'Business Information and Authority',
    text: 'Make sure your name, address, hours and expertise read the same everywhere your business appears online.',
    icon: 'authority',
    anchor: 'business-authority',
  },
  {
    title: 'Competitor and Search Landscape Analysis',
    text: 'See how competitors are presented for the searches that matter to you, and where you can stand out.',
    icon: 'compass',
    anchor: 'competitor-analysis',
  },
  {
    title: 'Implementation Strategy and Oversight',
    text: 'A clear, prioritized plan, coordinated with your team or website provider until the work is done.',
    icon: 'route',
    anchor: 'implementation',
  },
];

export interface ServiceDetail {
  id: string;
  icon: IconName;
  title: string;
  /** One-line, plain-language summary. */
  lede: string;
  /** The problem the service addresses, in a business owner's terms. */
  problem: string;
  involves: string[];
  receive: string[];
  /** Optional availability note, e.g. for features that are planned but not yet offered. */
  note?: string;
}

/** Full service descriptions used on the /services page. */
export const serviceDetails: ServiceDetail[] = [
  {
    id: 'ai-search-audits',
    icon: 'audit',
    title: 'AI Search Audits',
    lede: 'A clear, evidence-based picture of where your business stands today, before anything is changed.',
    problem:
      'Most business owners have no idea how AI tools and search engines currently describe them, or whether that description is accurate. Without a baseline, it is impossible to know what to fix first or whether later changes helped.',
    involves: [
      'Running agreed searches on AI tools and search engines, and recording exactly what each one said about you and when',
      'Reviewing your website’s content, structure and technical health page by page',
      'Checking that your business details match across your website, listings and directories',
      'Comparing how you want to be understood with how you are actually presented',
    ],
    receive: [
      'A plain-language findings report, with the evidence behind each finding',
      'A prioritized list of issues and opportunities',
      'A walkthrough call to discuss the results and next steps',
    ],
  },
  {
    id: 'content-optimization',
    icon: 'content',
    title: 'Website Content Optimization',
    lede: 'Content that answers the questions your customers are actually asking.',
    problem:
      'Many websites describe services in a sentence or two, skip the questions customers ask most, or bury key details. When a page is vague, people leave and AI tools have little to go on, so your business is described vaguely too.',
    involves: [
      'Reviewing your service, location and about pages for clarity and completeness',
      'Listing the questions customers ask before choosing a business like yours, and where each should be answered',
      'Recommending how each page should be organized: headings, short summaries, FAQs and supporting detail',
      'Editing or drafting copy that stays accurate to your business',
    ],
    receive: [
      'Page-by-page content recommendations',
      'Suggested outlines for your most important pages',
      'Revised copy, where included in the agreed scope',
    ],
  },
  {
    id: 'technical-seo',
    icon: 'code',
    title: 'Technical SEO',
    lede: 'A website that search tools can reach, read and understand without obstacles.',
    problem:
      'Good content can be invisible if search tools cannot reach or read it. Common culprits are pages blocked by accident, missing page titles, broken links, slow mobile pages and text that only appears after scripts run. None of these are obvious from looking at your site.',
    involves: [
      'Checking that search tools are allowed to visit and index your important pages',
      'Reviewing page titles, descriptions, headings and links between pages',
      'Finding speed and mobile problems that frustrate visitors',
      'Flagging errors such as broken links, faulty redirects and duplicate pages',
    ],
    receive: [
      'A list of technical issues, ranked by impact and effort',
      'Step-by-step fix instructions your website provider can follow',
      'A check that each fix works once it is made',
    ],
  },
  {
    id: 'structured-data',
    icon: 'schema',
    title: 'Schema Markup and Structured Data',
    lede: 'Your key business facts, labelled in a standard format search tools can read directly.',
    problem:
      'People read your website; machines have to interpret it. Structured data is a small, invisible label on your pages that states your business name, address, hours, services and more in a standard format. Without it, search tools have to guess. It does not guarantee any placement, but it removes the guesswork.',
    involves: [
      'Checking any labels your site already has for errors and gaps',
      'Choosing the right label types for your business, such as LocalBusiness, Service and FAQ',
      'Preparing labels that match your real business details exactly',
      'Testing the labels before and after they go live',
    ],
    receive: [
      'A plan for which pages need which labels',
      'Ready-to-install code for your website provider',
      'Test results confirming the labels are read correctly',
    ],
  },
  {
    id: 'business-authority',
    icon: 'authority',
    title: 'Business Authority and Expertise',
    lede: 'Consistent details and visible expertise wherever your business is mentioned.',
    problem:
      'AI tools draw on far more than your website: maps listings, directories, review sites and articles. If your hours, phone number or services differ between them, or your qualifications are hard to find, it is harder for anyone, person or machine, to trust the information.',
    involves: [
      'Checking your name, address, phone number and hours across major listings and directories',
      'Reviewing how your experience, credentials and team are presented on your site',
      'Identifying third-party sites where accurate information matters most for your industry',
      'Recommending ways to show expertise using real, verifiable information',
    ],
    receive: [
      'A consistency report across the sources that matter',
      'A list of corrections and updates to make',
      'Guidance on presenting your expertise credibly',
    ],
  },
  {
    id: 'competitor-analysis',
    icon: 'compass',
    title: 'Competitor Analysis',
    lede: 'Context for your decisions: how others in your market are presented.',
    problem:
      'Visibility is relative. Knowing what competitors explain well, and where they fall short, shows you where effort is most likely to make a difference, instead of copying what everyone else does.',
    involves: [
      'Identifying the competitors that appear for the searches that matter to you',
      'Comparing the depth and clarity of their websites and business information with yours',
      'Recording how AI tools describe competitors for the same searches',
      'Highlighting gaps and opportunities specific to your market',
    ],
    receive: [
      'A summary of your competitive landscape',
      'Side-by-side comparisons on the factors that matter',
      'Opportunities ranked by relevance to your goals',
    ],
  },
  {
    id: 'implementation',
    icon: 'route',
    title: 'Implementation Coordination',
    lede: 'Recommendations that actually get done, without changing who manages your website.',
    problem:
      'Reports often sit unread because no one has time to turn them into tasks. Most businesses already have a web developer, agency or in-house person; the gap is a clear plan and someone to check the work.',
    involves: [
      'Turning findings into a step-by-step plan in a sensible order',
      'Writing clear task instructions for your team or website provider',
      'Working with your provider directly, where that helps',
      'Checking that each change was completed as intended',
    ],
    receive: [
      'A prioritized action plan',
      'Task-by-task instructions',
      'Progress updates and completion checks',
    ],
  },
  {
    id: 'visibility-reviews',
    icon: 'orbit',
    title: 'Ongoing Visibility Reviews',
    lede: 'Periodic check-ins as search tools, your market and your business change.',
    problem:
      'Search tools change often, and so do businesses: new services, new staff, new hours. Information that was accurate last year can drift out of date without anyone noticing.',
    involves: [
      'Repeating the agreed searches and recording what has changed since your baseline',
      'Checking for new technical issues or inconsistent business details',
      'Updating recommendations as platforms and your services change',
    ],
    receive: [
      'A summary after each review',
      'Observed changes compared with your baseline',
      'Updated recommendations',
    ],
    note: 'Reviews are carried out by us, by hand, on an agreed schedule. Automated, continuous visibility monitoring is planned but not available yet.',
  },
];
