/** Reference data: locations, sectors, the skills catalogue and which skills each function has. */
import type { Location, PersonFunction, Sector, Skill } from '../domain/types';

export const LOCATIONS: Location[] = [
  { id: 'paris', name: 'Paris', country: 'France', tz: 'Europe/Paris', lat: 48.86, lon: 2.35 },
  { id: 'london', name: 'London', country: 'United Kingdom', tz: 'Europe/London', lat: 51.51, lon: -0.13 },
  { id: 'new-york', name: 'New York', country: 'United States', tz: 'America/New_York', lat: 40.71, lon: -74.0 },
  { id: 'san-francisco', name: 'San Francisco', country: 'United States', tz: 'America/Los_Angeles', lat: 37.77, lon: -122.42 },
  { id: 'singapore', name: 'Singapore', country: 'Singapore', tz: 'Asia/Singapore', lat: 1.35, lon: 103.82 },
];

export const SECTORS: Sector[] = [
  { id: 'banking', name: 'Banking' },
  { id: 'insurance', name: 'Insurance' },
  { id: 'energy', name: 'Energy & utilities' },
  { id: 'public', name: 'Public sector & defence' },
  { id: 'healthcare', name: 'Healthcare & pharma' },
  { id: 'retail', name: 'Retail & e-commerce' },
  { id: 'telecom', name: 'Telecom' },
  { id: 'industry', name: 'Industry & manufacturing' },
];

const s = (id: string, name: string, domain: string): Skill => ({ id, name, domain });

export const SKILLS: Skill[] = [
  s('discovery', 'Discovery & requirements', 'Product'),
  s('roadmap', 'Roadmap & prioritisation', 'Product'),
  s('delivery-mgmt', 'Delivery management', 'Product'),
  s('ux-design', 'UX / design', 'Product'),
  s('stakeholder-mgmt', 'Stakeholder management', 'Product'),

  s('python', 'Python', 'Back end'),
  s('java-kotlin', 'Java / Kotlin', 'Back end'),
  s('go', 'Go', 'Back end'),
  s('nodejs', 'Node.js', 'Back end'),
  s('api-design', 'API design', 'Back end'),
  s('databases', 'Databases (SQL / NoSQL)', 'Back end'),
  s('event-streaming', 'Event streaming', 'Back end'),
  s('data-pipelines', 'Data pipelines', 'Back end'),

  s('react-ts', 'React / TypeScript', 'Front end'),
  s('mobile', 'Mobile (iOS / Android)', 'Front end'),
  s('design-systems', 'Design systems', 'Front end'),
  s('dataviz', 'Data visualisation', 'Front end'),
  s('accessibility', 'Accessibility', 'Front end'),

  s('appsec', 'Application security', 'Cybersecurity'),
  s('cloud-security', 'Cloud security', 'Cybersecurity'),
  s('iam', 'Identity & access (IAM / SSO)', 'Cybersecurity'),
  s('threat-modelling', 'Threat modelling', 'Cybersecurity'),
  s('compliance', 'Compliance (ISO 27001, SOC 2, sector rules)', 'Cybersecurity'),
  s('pentest', 'Pentest / red team', 'Cybersecurity'),
  s('secure-ai', 'Secure AI (prompt injection, data leakage)', 'Cybersecurity'),

  s('linux-admin', 'Linux administration', 'On-premise & infra'),
  s('k8s-onprem', 'Kubernetes / OpenShift on-prem', 'On-premise & infra'),
  s('airgapped', 'Air-gapped deployment', 'On-premise & infra'),
  s('virtualisation', 'Virtualisation (VMware)', 'On-premise & infra'),
  s('networking', 'Networking', 'On-premise & infra'),
  s('gpu-hpc', 'GPU / HPC clusters', 'On-premise & infra'),

  s('aws', 'AWS', 'Cloud'),
  s('azure', 'Azure', 'Cloud'),
  s('gcp', 'GCP', 'Cloud'),
  s('iac', 'Infrastructure as code', 'Cloud'),
  s('observability', 'Observability', 'Cloud'),
  s('finops', 'FinOps', 'Cloud'),

  s('data-eng', 'Data engineering', 'Data'),
  s('lakehouse', 'Data warehouse / lakehouse', 'Data'),
  s('data-governance', 'Data governance & quality', 'Data'),
  s('streaming', 'Streaming data', 'Data'),
  s('bi', 'BI & reporting', 'Data'),

  s('llm-apps', 'LLM application development', 'AI / LLM - building'),
  s('rag', 'RAG & vector search', 'AI / LLM - building'),
  s('agents-mcp', 'Agents & tool use (incl. MCP)', 'AI / LLM - building'),
  s('prompt-eng', 'Prompt engineering', 'AI / LLM - building'),
  s('fine-tuning', 'Fine-tuning & distillation', 'AI / LLM - building'),
  s('multimodal', 'Multimodal (vision, speech, documents)', 'AI / LLM - building'),
  s('structured-extraction', 'Structured extraction', 'AI / LLM - building'),

  s('llmops', 'LLMOps', 'AI / LLM - running'),
  s('llm-eval', 'LLM evaluation & testing', 'AI / LLM - running'),
  s('guardrails', 'Guardrails & safety', 'AI / LLM - running'),
  s('inference-serving', 'Inference serving & optimisation', 'AI / LLM - running'),
  s('onprem-llm', 'On-prem / air-gapped LLM deployment', 'AI / LLM - running'),
  s('llm-cost', 'LLM cost & latency optimisation', 'AI / LLM - running'),

  s('ai-governance', 'AI governance & responsible AI', 'AI / LLM - enterprise'),
  s('ai-regulation', 'AI regulation (e.g. EU AI Act)', 'AI / LLM - enterprise'),
  s('ai-product', 'AI product management', 'AI / LLM - enterprise'),
  s('adoption', 'Change management & adoption', 'AI / LLM - enterprise'),
  s('copilot-integration', 'Enterprise integration (copilots)', 'AI / LLM - enterprise'),

  s('forecasting', 'Forecasting', 'Classical ML'),
  s('classification', 'Classification / scoring', 'Classical ML'),
  s('nlp', 'NLP', 'Classical ML'),
  s('computer-vision', 'Computer vision', 'Classical ML'),
  s('mlops', 'MLOps', 'Classical ML'),
];

/** Skills a function masters (core, level 3-5) and knows reasonably well (secondary, level 2-4). */
export const FUNCTION_SKILLS: Record<PersonFunction, { core: string[]; secondary: string[] }> = {
  'FDE - Backend': {
    core: ['python', 'java-kotlin', 'go', 'nodejs', 'api-design', 'databases'],
    secondary: ['event-streaming', 'data-pipelines', 'aws', 'azure', 'iac', 'observability', 'appsec', 'llm-apps'],
  },
  'FDE - Frontend': {
    core: ['react-ts', 'mobile', 'design-systems', 'dataviz', 'accessibility'],
    secondary: ['ux-design', 'nodejs', 'api-design', 'llm-apps', 'copilot-integration'],
  },
  'FDE - AI / LLM': {
    core: ['llm-apps', 'rag', 'agents-mcp', 'prompt-eng', 'llm-eval', 'llmops', 'structured-extraction'],
    secondary: ['fine-tuning', 'multimodal', 'guardrails', 'inference-serving', 'llm-cost', 'python', 'mlops', 'nlp', 'onprem-llm', 'copilot-integration'],
  },
  'FDE - Security': {
    core: ['appsec', 'cloud-security', 'iam', 'threat-modelling', 'compliance', 'pentest'],
    secondary: ['secure-ai', 'networking', 'linux-admin', 'aws', 'azure', 'ai-governance'],
  },
  'FDE - On-premise / Infra': {
    core: ['linux-admin', 'k8s-onprem', 'airgapped', 'virtualisation', 'networking', 'gpu-hpc'],
    secondary: ['iac', 'observability', 'onprem-llm', 'inference-serving', 'aws', 'azure', 'appsec'],
  },
  'FDE - Data': {
    core: ['data-eng', 'lakehouse', 'data-governance', 'streaming', 'bi', 'data-pipelines'],
    secondary: ['python', 'databases', 'forecasting', 'classification', 'mlops', 'gcp', 'aws', 'rag'],
  },
  'Product / Engagement manager': {
    core: ['discovery', 'roadmap', 'delivery-mgmt', 'stakeholder-mgmt'],
    secondary: ['ux-design', 'ai-product', 'adoption', 'ai-governance', 'ai-regulation', 'copilot-integration'],
  },
};

/** The scarce skill used for the "skill shortage" demo scenario. */
export const SCARCE_SKILL = 'onprem-llm';
