import type { IconName } from '../components/icons';

/** Broad categories shown on the home page. */
export const industryCategories: { name: string; examples: string; icon: IconName }[] = [
  { name: 'Healthcare', examples: 'Dental, chiropractic, med spas, veterinary', icon: 'health' },
  { name: 'Home Services', examples: 'HVAC, plumbing, roofing, electrical', icon: 'home' },
  { name: 'Professional Services', examples: 'Legal, accounting, insurance, consulting', icon: 'briefcase' },
  { name: 'Real Estate', examples: 'Agencies, brokers, property management', icon: 'building' },
  { name: 'Hospitality', examples: 'Restaurants, cafés, hotels, venues', icon: 'cup' },
  { name: 'Automotive', examples: 'Repair shops, dealers, detailing', icon: 'car' },
  { name: 'Local Retail', examples: 'Specialty shops, boutiques, showrooms', icon: 'bag' },
  { name: 'Other Independent Businesses', examples: 'If customers search for you, this applies to you', icon: 'star' },
];

export interface Industry {
  id: string;
  name: string;
  icon: IconName;
  examples: string;
  application: string;
  focus: string[];
  /** Set to a path (e.g. 'industries/dental') once a dedicated page exists. */
  href?: string;
}

/**
 * Industries on the /industries page. To add a dedicated page later, create
 * src/pages/industries/<id>.astro and set `href: 'industries/<id>'` here.
 */
export const industries: Industry[] = [
  {
    id: 'healthcare',
    name: 'Dentistry and Healthcare',
    icon: 'tooth',
    examples: 'Dental practices, chiropractors, med spas, veterinarians, clinics',
    application:
      'Patients often research providers by asking detailed questions about treatments, insurance, and availability. Clear service pages, accurate practice information, and visible credentials help those questions be answered correctly.',
    focus: ['Service and treatment pages', 'Provider credentials', 'Location and hours accuracy', 'Insurance and FAQ content'],
  },
  {
    id: 'home-services',
    name: 'HVAC and Home Services',
    icon: 'thermo',
    examples: 'HVAC, electrical, landscaping, pest control, cleaning',
    application:
      'Homeowners frequently search in urgent moments and ask for options nearby. Precise service-area information, clearly described services, and consistent business details help represent what you actually offer and where.',
    focus: ['Service-area clarity', 'Emergency and seasonal services', 'Business listing consistency', 'LocalBusiness structured data'],
  },
  {
    id: 'plumbing-roofing',
    name: 'Plumbing and Roofing',
    icon: 'roof',
    examples: 'Plumbers, roofers, contractors, restoration',
    application:
      'Customers compare contractors on trust, licensing, and scope of work. Well-organized pages that explain services, materials, warranties, and licensing give search systems and customers the specifics they need.',
    focus: ['Licensing and insurance details', 'Project and service descriptions', 'Service-area pages', 'Review and reputation signals'],
  },
  {
    id: 'legal',
    name: 'Legal Services',
    icon: 'scales',
    examples: 'Law firms and solo practitioners across practice areas',
    application:
      'People often describe their legal situation in plain language. Practice-area content that addresses those situations clearly, alongside accurate attorney information, helps your firm be understood for the work it does.',
    focus: ['Practice-area pages', 'Attorney profiles', 'Plain-language explanations', 'Jurisdiction and location details'],
  },
  {
    id: 'financial',
    name: 'Accounting and Financial Services',
    icon: 'calc',
    examples: 'CPAs, bookkeepers, tax preparers, financial advisors, insurance agencies',
    application:
      'Clients look for specific expertise, such as small-business tax or a particular industry. Clearly stating specializations, credentials, and who you serve helps distinguish your firm from generalists.',
    focus: ['Specialization pages', 'Credentials and qualifications', 'Client-type clarity', 'Seasonal and deadline content'],
  },
  {
    id: 'real-estate',
    name: 'Real Estate',
    icon: 'building',
    examples: 'Agencies, independent agents, brokers, property managers',
    application:
      'Buyers and sellers research neighborhoods and agents together. Strong local content and clear descriptions of your market focus and services help connect your expertise to the areas you serve.',
    focus: ['Neighborhood and market content', 'Agent profiles', 'Service descriptions', 'Business information consistency'],
  },
  {
    id: 'hospitality',
    name: 'Hospitality and Restaurants',
    icon: 'cup',
    examples: 'Restaurants, cafés, bars, hotels, event venues',
    application:
      'Diners ask about menus, dietary options, hours, and atmosphere. Accurate, current information about what you serve and when you’re open matters to both search tools and guests.',
    focus: ['Menu and offering details', 'Hours and holiday accuracy', 'Reservation and booking information', 'Listing consistency'],
  },
  {
    id: 'automotive',
    name: 'Automotive',
    icon: 'car',
    examples: 'Repair shops, dealerships, body shops, detailing',
    application:
      'Drivers look for specific repairs, makes, and certifications. Detailed service information and clear statements of specialties help customers and search systems match your shop to their needs.',
    focus: ['Service and make/model coverage', 'Certifications', 'Pricing and estimate information', 'Location and hours'],
  },
  {
    id: 'retail',
    name: 'Retail',
    icon: 'bag',
    examples: 'Independent shops, boutiques, specialty and showroom retailers',
    application:
      'Shoppers ask where to find particular products locally. Clear descriptions of what you carry, along with accurate store information, help connect those searches to your business.',
    focus: ['Product category pages', 'Brand and inventory descriptions', 'Store information', 'Local relevance'],
  },
  {
    id: 'other',
    name: 'Other Independent Businesses',
    icon: 'star',
    examples: 'Fitness studios, salons, schools, nonprofits, specialty services, and more',
    application:
      'The fundamentals apply to any business that customers research online: clear information about what you do, accurate business details, and content that answers real questions.',
    focus: ['Business information clarity', 'Service descriptions', 'Technical foundations', 'Consistency across sources'],
  },
];

/** Options for the "Industry" field on the free-audit form. */
export const formIndustries = [
  'Dental practice',
  'Medical / healthcare clinic',
  'Chiropractic',
  'Med spa / aesthetics',
  'Veterinary',
  'HVAC',
  'Plumbing',
  'Roofing',
  'Electrical',
  'Other home services',
  'Legal services',
  'Accounting / bookkeeping',
  'Financial advisory',
  'Insurance agency',
  'Real estate',
  'Restaurant / hospitality',
  'Automotive',
  'Retail',
  'Fitness / wellness',
  'Salon / personal care',
  'Other',
];
