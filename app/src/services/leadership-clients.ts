/**
 * View model of the Leadership clients page: one row per client with revenue, margin, open roles and the deals behind them.
 * Leadership looks at clients, never at single people, so no person appears here.
 */
import { addDays } from '@/domain/dates';
import type { Index } from '@/domain/index';
import { isPipeline, isSigned, locationShare, revenueFigures } from '@/domain/revenue';
import type { Deal } from '@/domain/types';

export interface ClientDealLine {
  id: string;
  name: string;
  status: string;
  start: string;
  end: string;
  roles: number;
  openRoles: number;
  revenue: number;
}

export interface ClientRow {
  id: string;
  name: string;
  sector: string;
  size: string;
  region: string;
  /** Revenue of the last 12 months (restricted to a location's share when one is selected). */
  revenue: number;
  /** Share of the company's (or location's) revenue, 0..1. */
  share: number;
  marginPct: number;
  signedDeals: number;
  pipelineDeals: number;
  openRoles: number;
  /** End date of the next signed deal to finish, if any. */
  nextEnd: string | null;
  deals: ClientDealLine[];
}

export interface LeadershipClientsView {
  locationId: string | null;
  totalRevenue: number;
  clients: ClientRow[];
}

/** Roles of a deal that nobody fills. */
function openRolesOf(ix: Index, deal: Deal): number {
  return (ix.rolesByDeal.get(deal.id) ?? []).filter((r) => (ix.assignmentsByRole.get(r.id) ?? []).length === 0).length;
}

/** Builds the clients table, optionally restricted to the deals that carry revenue for one location. */
export function buildLeadershipClients(ix: Index, locationId: string | null): LeadershipClientsView {
  const today = ix.snapshot.today;
  const period = { start: addDays(today, -365), end: today };
  const deals = ix.snapshot.deals.filter((d) => d.status !== 'lost' && (!locationId || locationShare(d, locationId) > 0));
  const byClient = new Map<string, Deal[]>();
  for (const d of deals) byClient.set(d.clientId, [...(byClient.get(d.clientId) ?? []), d]);

  const rows: ClientRow[] = [];
  for (const [clientId, clientDeals] of byClient) {
    const client = ix.client.get(clientId);
    if (!client) continue;
    const signed = clientDeals.filter(isSigned);
    const figures = revenueFigures(ix, signed, period, locationId ?? undefined);
    const live = signed.filter((d) => d.status !== 'completed' && d.end >= today);
    rows.push({
      id: clientId,
      name: client.name,
      sector: ix.snapshot.sectors.find((s) => s.id === client.sectorId)?.name ?? '',
      size: client.size,
      region: client.region,
      revenue: figures.revenue,
      share: 0,
      marginPct: figures.marginPct,
      signedDeals: signed.length,
      pipelineDeals: clientDeals.filter(isPipeline).length,
      openRoles: live.reduce((n, d) => n + openRolesOf(ix, d), 0),
      nextEnd: live.map((d) => d.end).sort()[0] ?? null,
      deals: clientDeals
        .sort((a, b) => b.start.localeCompare(a.start))
        .map((d) => ({
          id: d.id, name: d.name, status: d.status, start: d.start, end: d.end,
          roles: (ix.rolesByDeal.get(d.id) ?? []).length, openRoles: d.status === 'completed' ? 0 : openRolesOf(ix, d),
          revenue: isSigned(d) ? revenueFigures(ix, [d], period, locationId ?? undefined).revenue : 0,
        })),
    });
  }
  const totalRevenue = rows.reduce((sum, r) => sum + r.revenue, 0);
  for (const r of rows) r.share = totalRevenue > 0 ? r.revenue / totalRevenue : 0;
  return { locationId, totalRevenue, clients: rows.sort((a, b) => b.revenue - a.revenue) };
}
