/**
 * The sales CRM / ERP as a connector. Simulated: `get_deal` reads Cat's-Eye's own data, `add_note` records nothing outside the action log.
 * Going live means pointing these two tools at the CRM, or declaring the CRM's MCP server in `MCP_SERVERS` (see `mcp.ts`).
 */
import { z } from 'zod';
import { getIndex } from '@/db/repository';
import type { Connector } from './types';

export const crm: Connector = {
  id: 'crm', name: 'CRM / ERP', mode: 'simulated',
  note: 'Stands in for Salesforce, HubSpot or the ERP. Notes are kept in the action log only.',
  tools: [
    {
      name: 'get_deal', title: 'Look up a deal', risk: 'read', roles: ['account_lead', 'staffing_manager', 'leadership'],
      schema: z.object({ dealId: z.string().min(1) }),
      async run(args) {
        const ix = getIndex();
        const deal = ix.deal.get(String(args.dealId));
        if (!deal) return { summary: 'Unknown deal' };
        const client = ix.client.get(deal.clientId);
        return {
          summary: `${deal.name} (${client?.name}), ${deal.status}, ${deal.start} to ${deal.end}`,
          data: { id: deal.id, name: deal.name, client: client?.name, status: deal.status, start: deal.start, end: deal.end, roles: (ix.rolesByDeal.get(deal.id) ?? []).length },
        };
      },
    },
    {
      name: 'add_note', title: 'Add a note to a deal record', risk: 'write', roles: ['account_lead', 'staffing_manager', 'leadership'],
      schema: z.object({ dealId: z.string().min(1), note: z.string().trim().min(1).max(1000) }),
      async run(args) {
        const deal = getIndex().deal.get(String(args.dealId));
        return { summary: `Note added to the CRM record of ${deal?.name ?? args.dealId} (simulated)` };
      },
    },
  ],
};
