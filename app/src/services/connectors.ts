/**
 * Catalogue of the tools Cat's-Eye connects to. Each entry says what the connection does, whether it works today
 * and how to switch it on. Only the *presence* of a setting is reported, never its value.
 */
import { llmConfigured } from '@/llm/mistral';
import { MODEL_SETTING } from '@/llm/models';
import { realSendConfigured } from './email';
import { slackRealConfigured } from './slack';

/**
 * - connected: working with real settings
 * - needs-setup: the code exists, the settings are missing
 * - demo: works in the demo with pasted text or simulated messages, no live link
 * - planned: not built yet
 */
export type ConnectorStatus = 'connected' | 'needs-setup' | 'demo' | 'planned';

export type ConnectorCategory = 'Sales CRM / ERP' | 'Meetings' | 'Notes and documents' | 'Messaging' | 'Email' | 'HR and calendar' | 'AI model';

export interface Connector {
  id: string;
  name: string;
  category: ConnectorCategory;
  /** What flows: into Cat's-Eye, out of it, or both. */
  direction: 'in' | 'out' | 'both';
  /** What the connection does for the user. */
  purpose: string;
  status: ConnectorStatus;
  /** Settings it needs, with whether each is present. */
  settings: { name: string; present: boolean }[];
  /** Steps to switch it on (or the design, when planned). */
  steps: string[];
  /** Where to use it in the app, when it works today. */
  usedAt?: { href: string; label: string };
}

const isSet = (name: string) => Boolean(process.env[name]);

/** Status of a connector that only needs settings: connected when all are present, else needs-setup. */
const byConfig = (ok: boolean): ConnectorStatus => (ok ? 'connected' : 'needs-setup');

/** The catalogue as it stands now (reads the environment on every call). */
export function listConnectors(): Connector[] {
  const emailFrom = isSet('EMAIL_FROM') || isSet('FROM_EMAIL');
  return [
    {
      id: 'mistral', name: 'Mistral', category: 'AI model', direction: 'both',
      purpose: 'Runs the assistant, the skills, and the reading of emails and meeting transcripts.',
      status: byConfig(llmConfigured()),
      settings: [
        { name: 'MISTRAL_API_KEY', present: isSet('MISTRAL_API_KEY') },
        { name: 'MISTRAL_MODEL (optional, default for every job)', present: isSet('MISTRAL_MODEL') },
        ...Object.values(MODEL_SETTING).map((name) => ({ name: `${name} (optional)`, present: isSet(name) })),
      ],
      steps: ['Create an API key in your Mistral account.', 'Put it in app/.env.local as MISTRAL_API_KEY.', 'Restart the app.', 'Another provider needs one adapter file like llm/mistral.ts.'],
      usedAt: { href: '/home', label: 'Chat on the home page' },
    },
    {
      id: 'slack-channel', name: 'Slack channel', category: 'Messaging', direction: 'out',
      purpose: 'Posts "deal signed" to #new-deals (no money in the text), after a confirmation.',
      status: slackRealConfigured() ? 'connected' : 'demo',
      settings: [{ name: 'SLACK_WEBHOOK_URL', present: slackRealConfigured() }],
      steps: ['In Slack, create an app with an incoming webhook for one channel (needs your security team\'s approval).', 'Put the webhook URL in app/.env.local as SLACK_WEBHOOK_URL.', 'Restart the app. Without it, messages stay drafts and the simulated feed.'],
      usedAt: { href: '/slack', label: 'Slack drafts and feed' },
    },
    {
      id: 'slack-dm', name: 'Slack direct messages', category: 'Messaging', direction: 'out',
      purpose: 'Tells a person they have been staffed on a deal.',
      status: 'demo', settings: [],
      steps: ['Simulated only today: the message is a draft shown in the Slack page.', 'Real sending needs a Slack bot with the right to message people; to design with your security team.'],
      usedAt: { href: '/slack', label: 'Slack drafts and feed' },
    },
    {
      id: 'email', name: 'Email (Resend)', category: 'Email', direction: 'out',
      purpose: 'Sends drafts. In this version a real send only goes to one test inbox, after a confirmation for each message.',
      status: realSendConfigured() ? 'connected' : 'demo',
      settings: [
        { name: 'RESEND_API_KEY', present: isSet('RESEND_API_KEY') },
        { name: 'EMAIL_FROM (or FROM_EMAIL)', present: emailFrom },
        { name: 'TEST_EMAIL_TO', present: isSet('TEST_EMAIL_TO') },
      ],
      steps: ['Create a Resend API key and verify the sending domain.', 'Set the three settings in app/.env.local.', 'Restart the app. Without them, emails stay drafts or "simulated".'],
      usedAt: { href: '/outbox', label: 'Outbox' },
    },
    {
      id: 'meetings-paste', name: 'Meeting transcripts (paste)', category: 'Meetings', direction: 'in',
      purpose: 'Reads a pipeline meeting and proposes changes: deal signed, lost, slipping, extension, leave, staffing request.',
      status: 'demo', settings: [],
      steps: ['Open the Inbox, paste a transcript (or use the sample meeting), and review the proposals.', 'Respect your recording rules: no confidential or financial meetings, no executive meetings, no Q&A sessions.'],
      usedAt: { href: '/ingest', label: 'Inbox' },
    },
    {
      id: 'zoom', name: 'Zoom', category: 'Meetings', direction: 'in',
      purpose: 'Takes the transcript of the weekly pipeline meeting automatically.',
      status: 'planned', settings: [],
      steps: ['Design: a Zoom app that reads transcripts of chosen recurring meetings only.', 'Each transcript lands in the Inbox as proposals; nothing changes until a person accepts.'],
    },
    {
      id: 'teams', name: 'Microsoft Teams', category: 'Meetings', direction: 'in',
      purpose: 'Same as Zoom, for Teams meetings.',
      status: 'planned', settings: [],
      steps: ['Design: Microsoft Graph with read access to the transcripts of chosen meetings.'],
    },
    {
      id: 'crm', name: 'Sales CRM / ERP (Salesforce, HubSpot, other)', category: 'Sales CRM / ERP', direction: 'in',
      purpose: 'Takes the deals from the sales tool, so nobody types them twice: status, dates, roles, account lead.',
      status: 'planned', settings: [],
      steps: ['Design: one-way, read-only sync; the sales tool stays the source of truth for deals.', 'Each deal is linked by its CRM identifier; Cat\'s-Eye adds people, staffing and alerts on top.', 'Changes in the CRM (signed, lost, new dates) update the deal and raise the same proposals as a meeting would.'],
    },
    {
      id: 'notion', name: 'Notion', category: 'Notes and documents', direction: 'both',
      purpose: 'Reads meeting notes as an input, and can publish the staffing plan of a deal as a page.',
      status: 'planned', settings: [],
      steps: ['Design: a Notion integration limited to chosen pages or databases.'],
    },
    {
      id: 'email-in', name: 'Email in (Gmail, Outlook)', category: 'Email', direction: 'in',
      purpose: 'Reads forwarded emails and proposes changes, like the pasted text today.',
      status: 'demo', settings: [],
      steps: ['Today: paste the email text in the Inbox.', 'Planned: a shared mailbox that Cat\'s-Eye reads.'],
      usedAt: { href: '/ingest', label: 'Inbox' },
    },
    {
      id: 'hr', name: 'HR system and calendars (Workday, Google, Outlook)', category: 'HR and calendar', direction: 'in',
      purpose: 'Takes the people, contracts and leave from the HR tool instead of the demo data.',
      status: 'planned', settings: [],
      steps: ['Design: one-way sync of people, location, contract percentage and absences. Costs stay out of Cat\'s-Eye except for Leadership.'],
    },
  ];
}
