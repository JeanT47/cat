/** Prints a few figures after seeding, so we can check the demo looks realistic before opening the app. */
import { addDays, quarterLabel, quarterOf } from '../domain/dates';
import { isSigned, revenueFigures } from '../domain/revenue';
import { fillFigures, staffingBy, staffingFigures } from '../domain/staffing';
import { getIndex } from '../db/repository';
import { TODAY } from './config';

const percent = (x: number) => `${(x * 100).toFixed(0)}%`;

export function printReport(): void {
  const ix = getIndex();
  const s = ix.snapshot;

  console.log(`\nPeople ${s.people.length} | clients ${s.clients.length} | deals ${s.deals.length} | roles ${s.roles.length} | assignments ${s.assignments.length} | travel legs ${s.travel.length}`);
  const byStatus: Record<string, number> = {};
  for (const d of s.deals) byStatus[d.status] = (byStatus[d.status] ?? 0) + 1;
  console.log('Deals by status', byStatus);

  console.log('\nStaffing rate by quarter (all people)');
  for (let q = '2025-04-01'; q <= '2027-10-01'; q = addDays(quarterOf(q).end, 1)) {
    const f = staffingFigures(ix, s.people, quarterOf(q));
    const fill = fillFigures(ix, s.deals.filter(isSigned), quarterOf(q));
    console.log(`  ${quarterLabel(q)}  staffed ${percent(f.rate)}  role fill ${percent(fill.rate)}`);
  }

  const now = quarterOf(TODAY);
  console.log(`\nBy location, ${quarterLabel(TODAY)}`);
  for (const [loc, f] of staffingBy(ix, s.people, now, (p) => p.locationId)) {
    const rev = revenueFigures(ix, s.deals.filter(isSigned), now, loc);
    console.log(`  ${loc.padEnd(14)} people ${String(f.people).padStart(3)}  staffed ${percent(f.rate)}  revenue $${Math.round(rev.revenue / 1000)}k  margin ${percent(rev.marginPct)}`);
  }
  const total = revenueFigures(ix, s.deals.filter(isSigned), now);
  console.log(`  total revenue $${Math.round(total.revenue / 1000)}k  margin ${percent(total.marginPct)}  avg rate $${Math.round(total.avgRate)}`);
}
