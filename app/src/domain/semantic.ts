/**
 * Search by meaning: the texts that describe profiles and missions, and the maths to compare their vectors.
 * The vectors themselves come from an embedding model (llm/embeddings.ts); nothing here talks to it.
 *
 * What is described: skills, levels, sectors, background, mission name and descriptions.
 * What is never put in a text: names, emails, costs, margins, deal values.
 */
import type { Index } from './index';
import type { Deal, DealRole, Person } from './types';

export type EmbeddingKind = 'person' | 'role' | 'deal';

/** Cosine of the angle between two vectors: 1 means the same direction, 0 unrelated. 0 when a vector is empty or has no length. */
export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

/**
 * Where a value stands among others, 0 to 100: 100 is above all of them, 0 below all, 50 in the middle.
 * Raw cosines depend on the model, so a rank inside the group being compared is easier to read and to blend into a score.
 */
export function percentileRank(value: number, values: number[]): number {
  if (values.length <= 1) return 50;
  const below = values.filter((v) => v < value).length;
  const equal = values.filter((v) => v === value).length;
  return Math.round(((below + (equal - 1) / 2) / (values.length - 1)) * 100);
}

const skillList = (ix: Index, skills: Record<string, number>): string =>
  Object.entries(skills).sort((a, b) => b[1] - a[1]).map(([id, level]) => `${ix.skill.get(id)?.name ?? id} ${level}/5`).join(', ');

/** Text of a profile: function, seniority, skills with levels, sectors, background. */
export function profileText(ix: Index, p: Person): string {
  const sectors = Object.entries(p.sectors).sort((a, b) => b[1] - a[1]).map(([id, years]) => `${ix.snapshot.sectors.find((s) => s.id === id)?.name ?? id} ${years} years`).join(', ');
  return `${p.fn}, ${p.seniority}, ${p.yearsExperience} years of experience. Skills: ${skillList(ix, p.skills)}. Sectors: ${sectors || 'none'}. ${p.background}`.trim();
}

/** Free text written about a mission (staffing request descriptions linked to the deal). */
const notes = (descriptions: string[]): string => (descriptions.length ? ` Notes: ${descriptions.join(' ')}` : '');

const sectorOf = (ix: Index, deal: Deal): string => {
  const client = ix.client.get(deal.clientId);
  return ix.snapshot.sectors.find((s) => s.id === client?.sectorId)?.name ?? '';
};

/** Text of one role on a mission: what is asked, on which mission, in which sector. */
export function roleText(ix: Index, role: DealRole, deal: Deal, descriptions: string[] = []): string {
  const skill = ix.skill.get(role.skillId);
  const onSite = role.onSiteDaysPerWeek ? `, ${role.onSiteDaysPerWeek} days a week on site` : ', remote';
  return `Role: ${role.seniority} ${skill?.name ?? role.skillId} (${skill?.domain ?? ''}), level ${role.minLevel} or more${onSite}. Mission: ${deal.name}. Client sector: ${sectorOf(ix, deal)}.${notes(descriptions)}`;
}

/** Text of a whole mission: its name, sector, delivery mode, the roles it needs and the notes written about it. */
export function dealText(ix: Index, deal: Deal, descriptions: string[] = []): string {
  const client = ix.client.get(deal.clientId);
  const needs = (ix.rolesByDeal.get(deal.id) ?? []).map((r) => `${r.seniority} ${ix.skill.get(r.skillId)?.name ?? r.skillId}`).join(', ');
  return `Mission: ${deal.name}. Client sector: ${sectorOf(ix, deal)}, region ${client?.region ?? ''}. Delivery: ${deal.mode}. Needs: ${needs || 'no role yet'}.${notes(descriptions)}`;
}
