/**
 * Where a name on a page may link to, for one viewer. A link is only offered when the viewer is allowed to open the page,
 * so a table never points to a page that answers "not found".
 */
import type { Viewer } from '@/domain/alerts/engine';
import type { Index } from '@/domain/index';
import { href } from '@/lib/format';
import { visibleDeals, visiblePeople } from './rights';

/** Each function returns a path, or undefined when this viewer may not open that page. */
export interface Linker {
  deal(dealId: string): string | undefined;
  person(personId: string): string | undefined;
  /** Client page: Leadership only. */
  client(clientId: string): string | undefined;
  /** Planning page (staffing manager and Leadership only), with optional filters such as `q`, `client`, `focus`, `skill`, `location`. */
  planning(params?: Record<string, string | undefined>): string | undefined;
}

/** Builds the linker of a viewer. The lists of visible deals and people are computed once, and only when first needed. */
export function makeLinker(ix: Index, viewer: Viewer): Linker {
  let deals: Set<string> | undefined;
  let people: Set<string> | undefined;
  return {
    deal(dealId) {
      deals ??= new Set(visibleDeals(ix, viewer).map((d) => d.id));
      return deals.has(dealId) ? `/deals/${dealId}` : undefined;
    },
    person(personId) {
      people ??= new Set(visiblePeople(ix, viewer).map((p) => p.id));
      return people.has(personId) ? `/people/${personId}` : undefined;
    },
    client(clientId) {
      return viewer.role === 'leadership' ? href('/leadership/clients', { client: clientId }) : undefined;
    },
    planning(params = {}) {
      return viewer.role === 'account_lead' ? undefined : href('/planning', params);
    },
  };
}
