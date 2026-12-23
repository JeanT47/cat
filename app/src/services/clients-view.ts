/** What an account lead sees on "My clients": his clients with their deals, and people who could be proposed. */
import { getIndex } from '@/db/repository';
import type { Viewer } from '@/domain/alerts/engine';
import { rollOffs } from '@/domain/forecast';
import { isPipeline, isSigned } from '@/domain/revenue';
import { addDays } from '@/domain/dates';
import type { Deal, Person } from '@/domain/types';
import { isAvailable, visibleDeals } from './rights';

const ROLL_OFF_WINDOW_DAYS = 90;
const AVAILABLE_SHOWN = 12;

export interface ClientRow {
  clientId: string;
  name: string;
  sector: string;
  signed: Deal[];
  pipeline: Deal[];
  openRoles: number;
}

/** Builds the "My clients" page data: clients of the viewer's visible deals (most open roles first), roll-offs in the next 90 days, and a short list of available people. */
export function buildClientsView(viewer: Viewer) {
  const ix = getIndex();
  const today = ix.snapshot.today;
  const deals = visibleDeals(ix, viewer).filter((d) => d.status !== 'lost' && d.status !== 'completed');
  const byClient = new Map<string, ClientRow>();

  for (const deal of deals) {
    const client = ix.client.get(deal.clientId);
    if (!client) continue;
    const row = byClient.get(client.id) ?? {
      clientId: client.id, name: client.name, sector: ix.snapshot.sectors.find((s) => s.id === client.sectorId)?.name ?? '', signed: [], pipeline: [], openRoles: 0,
    };
    if (isSigned(deal)) {
      row.signed.push(deal);
      row.openRoles += (ix.rolesByDeal.get(deal.id) ?? []).filter((r) => (ix.assignmentsByRole.get(r.id) ?? []).length === 0).length;
    } else if (isPipeline(deal)) row.pipeline.push(deal);
    byClient.set(client.id, row);
  }

  const myDealIds = new Set(deals.map((d) => d.id));
  const upcomingRollOffs = rollOffs(ix, today, addDays(today, ROLL_OFF_WINDOW_DAYS)).filter((r) => myDealIds.has(r.deal.id));
  const allAvailable = ix.snapshot.people.filter((p) => isAvailable(ix, p));

  return {
    clients: [...byClient.values()].sort((a, b) => b.openRoles - a.openRoles || a.name.localeCompare(b.name)),
    rollOffs: upcomingRollOffs,
    available: spreadAcrossLocations(allAvailable, AVAILABLE_SHOWN),
    availableTotal: allAvailable.length,
  };
}

/** Takes people in turn from each location, so the short list is not made of a single office. */
function spreadAcrossLocations(people: Person[], count: number): Person[] {
  const byLocation = new Map<string, Person[]>();
  for (const p of people) byLocation.set(p.locationId, [...(byLocation.get(p.locationId) ?? []), p]);
  const queues = [...byLocation.values()];
  const picked: Person[] = [];
  for (let round = 0; picked.length < count && queues.some((q) => q.length > round); round++) {
    for (const queue of queues) if (queue[round] && picked.length < count) picked.push(queue[round]);
  }
  return picked;
}
