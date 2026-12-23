/** The calendar as a connector. Simulated: the event is recorded in the action log only. */
import { z } from 'zod';
import type { Connector } from './types';

export const calendar: Connector = {
  id: 'calendar', name: 'Calendar', mode: 'simulated',
  note: 'Stands in for Google Calendar or Outlook. Going live needs the calendar tool of an MCP server or an OAuth app.',
  tools: [{
    name: 'create_event', title: 'Create a calendar event', risk: 'write', roles: ['account_lead', 'staffing_manager', 'leadership'],
    schema: z.object({
      title: z.string().trim().min(1).max(200), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/),
      minutes: z.number().int().min(5).max(480), attendees: z.array(z.string()).max(20),
    }),
    async run(args) {
      return { summary: `Event "${args.title}" created on ${args.date} at ${args.time} for ${(args.attendees as string[]).join(', ') || 'you'} (simulated)` };
    },
  }],
};
