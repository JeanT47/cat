/** Email as a connector: tools only prepare a draft in the Outbox. Sending stays a separate, confirmed step there. */
import { z } from 'zod';
import { saveDraft } from '@/db/store';
import type { Connector } from './types';

export const email: Connector = {
  id: 'email', name: 'Email', mode: 'simulated',
  note: 'Drafts go to the Outbox. A real send (Resend, test address only) is confirmed there, never from an alert.',
  tools: [{
    name: 'draft_email', title: 'Prepare an email draft', risk: 'write', roles: ['account_lead', 'staffing_manager', 'leadership'],
    schema: z.object({ to: z.string().min(1), subject: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(5000) }),
    async run(args, ctx) {
      const draft = saveDraft(ctx.actor, String(args.to), String(args.subject), String(args.body));
      return { summary: `Email draft to ${args.to} saved in the Outbox`, data: { messageId: draft.id } };
    },
  }],
};
