/**
 * Who may see what (docs/03, section 2). Every page and every assistant tool goes through these functions,
 * so the rules live in one place.
 *
 *  - Cost and margin: Leadership only.
 *  - Deal values: Leadership, and the Account lead for his own clients. Never the Staffing manager.
 *  - People: Leadership sees everybody; a Staffing manager his own location plus available people;
 *    an Account lead the people on his own deals plus available people.
 *  - Deals: an Account lead sees only his own deals.
 */
import { allocationOnDay } from '@/domain/capacity';
import { addDays } from '@/domain/dates';
import type { Viewer } from '@/domain/alerts/engine';
import type { Index } from '@/domain/index';
import type { Deal, Person } from '@/domain/types';

/** Cost and margin are visible to Leadership only. */
export const canSeeCost =(v: Viewer): boolean => v.role === 'leadership';

/** A deal's value is visible to Leadership and to the deal's own account lead; never to a staffing manager. */
export const canSeeDealValue =(v: Viewer, deal: Deal): boolean =>
  v.role === 'leadership' || (v.role === 'account_lead' && deal.accountLeadId === v.userId);

/** Free (or soon free) capacity: under 90% allocated today, or an assignment ending within 60 days. */
export function isAvailable(ix: Index, p: Person): boolean {
  const today = ix.snapshot.today;
  if (allocationOnDay(ix, p.id, today) < 90) return true;
  return (ix.assignmentsByPerson.get(p.id) ?? []).some((a) => a.end >= today && a.end <= addDays(today, 60));
}

/** Deals the viewer may see: only his own for an account lead, all of them otherwise. */
export function visibleDeals(ix: Index, v: Viewer): Deal[] {
  const all = ix.snapshot.deals;
  return v.role === 'account_lead' ? all.filter((d) => d.accountLeadId === v.userId) : all;
}

/** People the viewer may see: everybody for Leadership; own location plus available people for a staffing manager; people on own deals plus available people for an account lead. */
export function visiblePeople(ix: Index, v: Viewer): Person[] {
  const people = ix.snapshot.people;
  if (v.role === 'leadership') return people;
  if (v.role === 'staffing_manager') return people.filter((p) => p.locationId === v.locationId || isAvailable(ix, p));
  const onMyDeals = new Set<string>();
  for (const deal of visibleDeals(ix, v)) {
    for (const role of ix.rolesByDeal.get(deal.id) ?? []) {
      for (const a of ix.assignmentsByRole.get(role.id) ?? []) onMyDeals.add(a.personId);
    }
  }
  return people.filter((p) => onMyDeals.has(p.id) || isAvailable(ix, p));
}

/** True when the person is in the viewer's visible list. */
export const canSeePerson =(ix: Index, v: Viewer, personId: string): boolean => visiblePeople(ix, v).some((p) => p.id === personId);
