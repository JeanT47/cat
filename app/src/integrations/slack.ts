/** Slack as a connector. Direct messages stay simulated: a webhook cannot post them (see `services/slack.ts`). */
import { z } from 'zod';
import { saveSlackDraft } from '@/db/store';
import { simulatePost } from '@/services/slack';
import type { Connector } from './types';

export const slack: Connector = {
  id: 'slack', name: 'Slack', mode: 'simulated',
  note: 'Direct messages are shown in the Slack page only. Going live needs a Slack app with a bot token that may write and read direct messages.',
  tools: [{
    name: 'send_dm', title: 'Send a direct message', risk: 'write', roles: ['account_lead', 'staffing_manager', 'leadership'],
    schema: z.object({ to: z.string().min(1), text: z.string().trim().min(1).max(2000), dealId: z.string().optional(), link: z.string().optional() }),
    async run(args, ctx) {
      const message = saveSlackDraft(ctx.actor, { channel: `@${args.to}`, text: String(args.text), dealId: args.dealId as string | undefined, link: args.link as string | undefined });
      simulatePost(ctx.actor, message.id);
      return { summary: `Slack message to ${args.to} sent (simulated)`, data: { messageId: message.id } };
    },
  }],
};
