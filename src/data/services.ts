export const services = [
  {
    slug: 'cost',
    icon: '$',
    title: 'AI cost reduction',
    summary: 'Cut model and infrastructure spend without hurting output quality.',
    points: [
      'Usage and spend audit across every model, endpoint, and team',
      'Model routing: send easy requests to smaller, cheaper models',
      'Prompt caching, batching, and token trimming',
      'Right-sizing self-hosted GPU and inference infrastructure',
    ],
  },
  {
    slug: 'performance',
    icon: '⚡',
    title: 'Latency & performance',
    summary: 'Make AI features feel instant to your users.',
    points: [
      'End-to-end latency profiling (model, retrieval, network, app)',
      'Streaming, parallel tool calls, and speculative pre-fetching',
      'Caching layers for repeated and near-duplicate queries',
      'Throughput tuning and rate-limit planning for peak load',
    ],
  },
  {
    slug: 'quality',
    icon: '◎',
    title: 'Quality & accuracy',
    summary: 'Fewer wrong answers, hallucinations, and support tickets.',
    points: [
      'Prompt and system-instruction engineering',
      'Retrieval (RAG) tuning: chunking, ranking, and source grounding',
      'Structured outputs and guardrails for reliable downstream use',
      'Model selection backed by side-by-side testing on your data',
    ],
  },
  {
    slug: 'evals',
    icon: '∑',
    title: 'Evaluation & monitoring',
    summary: 'Know when quality drops before your customers tell you.',
    points: [
      'Custom evaluation sets built from your real traffic',
      'Automated regression tests that run on every prompt or model change',
      'Production dashboards: cost, latency, and quality per feature',
      'Alerting on drift, error spikes, and runaway spend',
    ],
  },
  {
    slug: 'automation',
    icon: '↻',
    title: 'Workflow automation',
    summary: 'Turn repetitive manual work into reliable AI-assisted processes.',
    points: [
      'Process mapping to find the highest-ROI automation targets',
      'Agent and tool-use design with human review where it matters',
      'Integration with your existing tools, CRM, and data',
      'Rollout plan with measurable before/after metrics',
    ],
  },
  {
    slug: 'strategy',
    icon: '◇',
    title: 'AI strategy & training',
    summary: 'Help your team make good AI decisions on their own.',
    points: [
      'Build-vs-buy and vendor selection guidance',
      'Governance, data privacy, and usage policies',
      'Hands-on workshops for engineers and non-technical staff',
      'Quarterly roadmap reviews',
    ],
  },
];

export const process = [
  { step: '01', title: 'Audit', time: 'Week 1', text: 'We instrument your current AI usage and measure baseline cost, latency, and quality. You get a written findings report, even if you stop there.' },
  { step: '02', title: 'Plan', time: 'Week 2', text: 'We rank opportunities by impact and effort and agree on target metrics with you before any build work starts.' },
  { step: '03', title: 'Optimize', time: 'Weeks 3–6', text: 'We implement the changes alongside your team: routing, prompts, caching, retrieval, and evaluations, each one tested against the baseline.' },
  { step: '04', title: 'Measure & hand off', time: 'Ongoing', text: 'Dashboards, documentation, and training so your team owns the gains. Optional monthly retainer for continued tuning.' },
];
