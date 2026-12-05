import type { IconName } from '../components/icons';

/** Six service areas summarized on the home page. `anchor` links into /services. */
export const serviceSummaries: { title: string; text: string; icon: IconName; anchor: string }[] = [
  {
    title: 'AI Search Visibility Audits',
    text: 'A structured review of how your business is presented and described across AI-assisted and traditional search.',
    icon: 'audit',
    anchor: 'ai-search-audits',
  },
  {
    title: 'Website Content Optimization',
    text: 'Clear, well-organized content that explains what you do, who you serve, and why customers choose you.',
    icon: 'content',
    anchor: 'content-optimization',
  },
  {
    title: 'Technical SEO and Structured Data',
    text: 'A sound technical foundation and machine-readable business information that search systems can interpret reliably.',
    icon: 'code',
    anchor: 'technical-seo',
  },
  {
    title: 'Business Information and Authority',
    text: 'Consistent business details and clear evidence of expertise across your website and the wider web.',
    icon: 'authority',
    anchor: 'business-authority',
  },
  {
    title: 'Competitor and Search Landscape Analysis',
    text: 'An evidence-based view of how competitors are represented and where opportunities exist in your market.',
    icon: 'compass',
    anchor: 'competitor-analysis',
  },
  {
    title: 'Implementation Strategy and Oversight',
    text: 'Prioritized recommendations, coordinated with your team or website provider through to completion.',
    icon: 'route',
    anchor: 'implementation',
  },
];

export interface ServiceDetail {
  id: string;
  icon: IconName;
  title: string;
  lede: string;
  involves: string[];
  matters: string;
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
    lede: 'A clear picture of where your business stands today, before anything is changed.',
    involves: [
      'Reviewing how your business is described in a sample of AI-assisted and traditional search results',
      'Assessing your website’s content, structure, and technical health',
      'Checking the accuracy and consistency of your business information across key sources',
      'Identifying gaps between how you want to be understood and how you currently appear',
    ],
    matters:
      'AI-assisted tools summarize businesses from the information available to them. If that information is incomplete, outdated, or inconsistent, the summary can be too. An audit establishes a documented baseline so later work can be evaluated against it.',
    receive: [
      'A written findings report in plain language',
      'A prioritized list of opportunities and issues',
      'A walkthrough call to discuss the findings',
    ],
  },
  {
    id: 'content-optimization',
    icon: 'content',
    title: 'Website Content Optimization',
    lede: 'Content that answers the questions your customers are actually asking.',
    involves: [
      'Reviewing service, location, and about pages for clarity and completeness',
      'Mapping common customer questions to the pages that should answer them',
      'Recommending structure: headings, summaries, FAQs, and supporting detail',
      'Editing or drafting copy that stays accurate to your business',
    ],
    matters:
      'Both people and AI systems need to understand what you offer, where, and for whom. Clear, specific, well-organized pages are easier to interpret, quote, and trust than vague or thin ones.',
    receive: [
      'Page-by-page content recommendations',
      'Suggested outlines and question coverage for priority pages',
      'Revised copy where included in scope',
    ],
  },
  {
    id: 'technical-seo',
    icon: 'code',
    title: 'Technical SEO',
    lede: 'A website that search systems can reach, read, and interpret without obstacles.',
    involves: [
      'Checking crawlability, indexing, and site architecture',
      'Reviewing page titles, meta descriptions, headings, and internal links',
      'Identifying performance and mobile usability issues',
      'Flagging errors such as broken links, redirects, and duplicate pages',
    ],
    matters:
      'Strong content can be undermined by technical problems that prevent it from being found or understood. Technical fundamentals remain the foundation for both traditional and AI-assisted search.',
    receive: [
      'A technical issues list ranked by impact and effort',
      'Clear fix instructions your website provider can follow',
      'Verification once changes are made',
    ],
  },
  {
    id: 'structured-data',
    icon: 'schema',
    title: 'Schema Markup and Structured Data',
    lede: 'Machine-readable facts about your business, stated precisely.',
    involves: [
      'Auditing any existing structured data for errors and gaps',
      'Recommending appropriate schema types, such as Organization, LocalBusiness, Service, and FAQ',
      'Preparing markup that reflects your real business details accurately',
      'Validating markup before and after implementation',
    ],
    matters:
      'Structured data gives search systems an unambiguous, standardized description of who you are and what you offer. It does not guarantee any particular placement, but it removes guesswork from how your information can be read.',
    receive: [
      'A structured data plan for your key pages',
      'Ready-to-implement markup',
      'Validation results',
    ],
  },
  {
    id: 'business-authority',
    icon: 'authority',
    title: 'Business Authority and Expertise',
    lede: 'Consistent information and visible expertise, wherever your business is mentioned.',
    involves: [
      'Checking name, address, phone, and hours across major listings and directories',
      'Reviewing how credentials, experience, and qualifications are presented on your site',
      'Identifying relevant third-party sources where accurate representation matters',
      'Recommending ways to demonstrate expertise with real, verifiable information',
    ],
    matters:
      'AI-assisted search draws on more than your website. Conflicting details across the web create uncertainty, while clear, consistent, verifiable information strengthens credibility.',
    receive: [
      'A consistency report across key sources',
      'A list of corrections and recommended updates',
      'Guidance on presenting expertise credibly',
    ],
  },
  {
    id: 'competitor-analysis',
    icon: 'compass',
    title: 'Competitor Analysis',
    lede: 'Context for your decisions: how others in your market are represented.',
    involves: [
      'Identifying the competitors that appear for the searches that matter to you',
      'Comparing content depth, structure, and business information',
      'Observing how competitors are described in AI-assisted results',
      'Highlighting gaps and opportunities specific to your market',
    ],
    matters:
      'Visibility is relative. Understanding what others in your market are doing well, and where they fall short, helps focus effort where it is most likely to make a difference.',
    receive: [
      'A competitive landscape summary',
      'Side-by-side comparisons on key factors',
      'Opportunities ranked by relevance to your goals',
    ],
  },
  {
    id: 'implementation',
    icon: 'route',
    title: 'Implementation Coordination',
    lede: 'Recommendations that actually get completed, with or without changing who manages your site.',
    involves: [
      'Turning findings into a sequenced, practical action plan',
      'Preparing clear specifications for your team or website provider',
      'Coordinating directly with your provider where helpful',
      'Checking that changes were completed as intended',
    ],
    matters:
      'Recommendations only matter once they are implemented correctly. Many businesses already have a website provider; we work alongside them rather than requiring a rebuild or a move.',
    receive: [
      'A prioritized implementation roadmap',
      'Task-level specifications',
      'Progress tracking and completion checks',
    ],
  },
  {
    id: 'visibility-reviews',
    icon: 'orbit',
    title: 'Ongoing Visibility Reviews',
    lede: 'Periodic check-ins as search platforms, your market, and your business evolve.',
    involves: [
      'Re-reviewing how your business is represented in AI-assisted and traditional search',
      'Monitoring observed changes against the original baseline',
      'Checking for new technical issues or information inconsistencies',
      'Adjusting recommendations as platforms and your services change',
    ],
    matters:
      'Search platforms change frequently, and so do businesses. Regular reviews help catch problems early and keep your information accurate over time.',
    receive: [
      'Periodic review summaries',
      'Observed changes compared with your baseline',
      'Updated recommendations',
    ],
    note: 'Reviews are carried out by us, by hand, on an agreed schedule. Automated, continuous visibility monitoring is planned but not available yet.',
  },
];
