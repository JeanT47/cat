/**
 * Matching cards (doc 16): one mission role and one candidate at a time, answered Go or No go.
 * Pure rules for the walk through a deck; no database.
 *
 * - A deck is a list of roles, each with its candidates, best first.
 * - Go on a candidate puts them on the role and moves to the next role. No go moves to the next candidate of the same role.
 * - A person who got a Go is not shown again for another role of the same deck.
 * - A No go only hides the candidate for the session; the answer and its reason are kept elsewhere.
 */
export const NO_GO_REASONS = [
  { id: 'busy', label: 'Needed elsewhere' },
  { id: 'skill', label: 'Skill not strong enough' },
  { id: 'seniority', label: 'Wrong seniority' },
  { id: 'location', label: 'Wrong place or time zone' },
  { id: 'sector', label: 'No experience in the sector' },
  { id: 'client', label: 'Not right for this client' },
  { id: 'other', label: 'Other' },
] as const;

export type NoGoReason = (typeof NO_GO_REASONS)[number]['id'];
export const isNoGoReason = (value: string): value is NoGoReason => NO_GO_REASONS.some((r) => r.id === value);

export interface DeckRole<C extends { personId: string }> {
  roleId: string;
  candidates: C[];
}

export interface Position {
  roleIndex: number;
  candidateIndex: number;
}

/** The card to show next: the first role without a Go that still has a candidate who is not hidden, not already placed, not already answered. */
export function nextCard<C extends { personId: string }>(deck: DeckRole<C>[], goes: Record<string, string>, hidden: Set<string>): Position | undefined {
  const placed = new Set(Object.values(goes));
  for (let roleIndex = 0; roleIndex < deck.length; roleIndex++) {
    const role = deck[roleIndex];
    if (goes[role.roleId]) continue;
    const candidateIndex = role.candidates.findIndex((c) => !placed.has(c.personId) && !hidden.has(`${role.roleId}:${c.personId}`));
    if (candidateIndex >= 0) return { roleIndex, candidateIndex };
  }
  return undefined;
}

/** Roles that ended with nobody (everybody refused or nobody was free). */
export const unfilledRoles = <C extends { personId: string }>(deck: DeckRole<C>[], goes: Record<string, string>): string[] =>
  deck.filter((r) => !goes[r.roleId]).map((r) => r.roleId);
