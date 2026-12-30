/**
 * Search by meaning (docs/10, section 3b): turns profiles, roles and missions into vectors, keeps them up to date,
 * and answers "who is close to this mission", "which missions look alike" and free-text searches.
 *
 * Only what changed is sent to the model (a text hash decides), so keeping the index fresh costs almost nothing.
 * Rights stay in code: every answer is filtered with the same helpers as the pages.
 */
import crypto from 'node:crypto';
import { getIndex } from '@/db/repository';
import { audit, deleteVectors, embeddingStamp, listRequests, loadVectorHeads, loadVectors, saveVectors, type StoredVector } from '@/db/store';
import type { Viewer } from '@/domain/alerts/engine';
import type { Index } from '@/domain/index';
import { cosine, dealText, profileText, roleText, type EmbeddingKind } from '@/domain/semantic';
import type { DealRole } from '@/domain/types';
import { mistralEmbedder, type Embedder } from '@/llm/embeddings';
import { modelFor } from '@/llm/models';
import { visibleDeals, visiblePeople } from './rights';

export interface EmbeddingItem {
  kind: EmbeddingKind;
  itemId: string;
  text: string;
}

const hashOf = (text: string): string => crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);

/** True when a Mistral key is set, so the index can be built and queries can be embedded. */
export const embeddingsConfigured = (): boolean => Boolean(process.env.MISTRAL_API_KEY);

/** Descriptions written about each mission (the text of the staffing requests linked to the deal). */
function descriptionsByDeal(): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const r of listRequests()) if (r.dealId && r.description) map.set(r.dealId, [...(map.get(r.dealId) ?? []), r.description]);
  return map;
}

/**
 * Everything that should have a vector: all profiles, and the roles and missions that are not lost or completed
 * (the others are not staffed any more, but missions stay searchable as "similar missions" while they are not lost).
 */
export function embeddingItems(ix: Index): EmbeddingItem[] {
  const notes = descriptionsByDeal();
  const items: EmbeddingItem[] = ix.snapshot.people.map((p) => ({ kind: 'person', itemId: p.id, text: profileText(ix, p) }));
  for (const deal of ix.snapshot.deals) {
    if (deal.status === 'lost') continue;
    items.push({ kind: 'deal', itemId: deal.id, text: dealText(ix, deal, notes.get(deal.id)) });
    if (deal.status === 'completed') continue;
    for (const role of ix.rolesByDeal.get(deal.id) ?? []) items.push({ kind: 'role', itemId: role.id, text: roleText(ix, role, deal, notes.get(deal.id)) });
  }
  return items;
}

const KINDS: EmbeddingKind[] = ['person', 'role', 'deal'];

export interface EmbeddingStatus {
  configured: boolean;
  model: string;
  /** Per kind: how many items exist, how many have an up-to-date vector. */
  kinds: { kind: EmbeddingKind; total: number; indexed: number }[];
  /** Items whose text changed or that have no vector yet. */
  pending: number;
}

/** How complete the index is. Reads the database, calls no model. */
export function embeddingStatus(ix: Index = getIndex()): EmbeddingStatus {
  const model = modelFor('embed');
  const items = embeddingItems(ix);
  const stored = new Map(loadVectorHeads().map((v) => [`${v.kind}:${v.itemId}`, v]));
  const fresh = (i: EmbeddingItem): boolean => { const v = stored.get(`${i.kind}:${i.itemId}`); return v?.textHash === hashOf(i.text) && v.model === model; };
  return {
    configured: embeddingsConfigured(),
    model,
    kinds: KINDS.map((kind) => ({ kind, total: items.filter((i) => i.kind === kind).length, indexed: items.filter((i) => i.kind === kind && fresh(i)).length })),
    pending: items.filter((i) => !fresh(i)).length,
  };
}

export interface SyncResult {
  embedded: number;
  unchanged: number;
  removed: number;
  /** Tokens billed by the embedding model for this run. */
  tokens: number;
}

// The vectors are kept in memory between requests. The stamp (row count and last update) tells when another process,
// such as the command-line sync, wrote new ones.
// The stamp is a database query, so it is read at most once every STAMP_CHECK_MS: it used to run for every role of every page
// (about 250 ms on the manager page). Another process can therefore take up to that long to be noticed.
const STAMP_CHECK_MS = 2000;
const cache = globalThis as unknown as {
  __catsEyeVectors?: { stamp: string; checkedAt: number; byKind: Map<EmbeddingKind, Map<string, ArrayLike<number>>> };
};

function vectorsOf(kind: EmbeddingKind): Map<string, ArrayLike<number>> {
  const nowMs = Date.now();
  if (!cache.__catsEyeVectors || nowMs - cache.__catsEyeVectors.checkedAt > STAMP_CHECK_MS) {
    const stamp = embeddingStamp();
    cache.__catsEyeVectors = cache.__catsEyeVectors?.stamp === stamp
      ? { ...cache.__catsEyeVectors, checkedAt: nowMs }
      : { stamp, checkedAt: nowMs, byKind: new Map() };
  }
  const { byKind } = cache.__catsEyeVectors;
  let map = byKind.get(kind);
  if (!map) byKind.set(kind, (map = new Map(loadVectors(kind).map((v) => [v.itemId, v.vector]))));
  return map;
}

/** True when some vectors exist, without computing anything. Pages use it to decide whether to show the "meaning" controls. */
export const indexReady = (): boolean => vectorsOf('role').size > 0 && vectorsOf('person').size > 0;

/** Forgets the vectors held in memory, so the next query reads the database again. */
export function invalidateVectors(): void {
  cache.__catsEyeVectors = undefined;
}

/**
 * Brings the index up to date: sends the model only the items that are new or whose text changed, saves their vectors,
 * and removes the vectors of items that disappeared. `onlyKinds` limits what is sent (for example only the profiles). Writes one audit entry with the counts and the tokens billed.
 */
export async function syncEmbeddings(actor: string, embedder: Embedder = mistralEmbedder(), ix: Index = getIndex(), onlyKinds?: EmbeddingKind[]): Promise<SyncResult> {
  const items = embeddingItems(ix);
  const stored = new Map(loadVectorHeads().map((v) => [`${v.kind}:${v.itemId}`, v]));
  const wanted = new Set(items.map((i) => `${i.kind}:${i.itemId}`));

  const changed = items.filter((i) => (!onlyKinds || onlyKinds.includes(i.kind))).filter((i) => { const v = stored.get(`${i.kind}:${i.itemId}`); return v?.textHash !== hashOf(i.text) || v.model !== embedder.model; });
  const { vectors, tokens } = changed.length ? await embedder.embed(changed.map((i) => i.text)) : { vectors: [], tokens: 0 };
  const rows: StoredVector[] = changed.map((i, n) => ({ kind: i.kind, itemId: i.itemId, model: embedder.model, textHash: hashOf(i.text), vector: vectors[n] }));
  saveVectors(rows);

  let removed = 0;
  for (const kind of KINDS) {
    const gone = loadVectorHeads().filter((v) => v.kind === kind && !wanted.has(`${kind}:${v.itemId}`)).map((v) => v.itemId);
    deleteVectors(kind, gone);
    removed += gone.length;
  }
  invalidateVectors();
  const result = { embedded: rows.length, unchanged: items.length - rows.length, removed, tokens };
  audit(actor, 'embeddings.sync', embedder.model, result);
  return result;
}

/** Cosine between a role and each person, or undefined when the role or the profiles have no vector yet (the score is then unchanged). */
export function closenessFor(role: DealRole): Map<string, number> | undefined {
  const roleVector = vectorsOf('role').get(role.id);
  const people = vectorsOf('person');
  if (!roleVector || people.size === 0) return undefined;
  return new Map([...people].map(([id, vector]) => [id, cosine(roleVector, vector)]));
}

export interface SimilarDeal {
  dealId: string;
  /** Cosine, 0 to 1: only good to sort, not a percentage. */
  closeness: number;
}

/** Missions that look most like a deal, among the deals the viewer may see. Empty when the index has no vector for the deal. */
export function similarDeals(viewer: Viewer, dealId: string, limit = 5, ix: Index = getIndex()): SimilarDeal[] {
  const deals = vectorsOf('deal');
  const own = deals.get(dealId);
  if (!own) return [];
  return visibleDeals(ix, viewer)
    .filter((d) => d.id !== dealId && deals.has(d.id))
    .map((d) => ({ dealId: d.id, closeness: cosine(own, deals.get(d.id) as ArrayLike<number>) }))
    .sort((a, b) => b.closeness - a.closeness)
    .slice(0, limit);
}

export interface MeaningHit {
  type: 'person' | 'deal';
  id: string;
  closeness: number;
}

/** Free-text search among people or missions the viewer may see. The query is embedded with one call to the embedding model. */
export async function searchByMeaning(
  viewer: Viewer, query: string, type: 'people' | 'missions', limit = 8, embedder: Embedder = mistralEmbedder(), ix: Index = getIndex(),
): Promise<MeaningHit[]> {
  const { vectors } = await embedder.embed([query]);
  const target = vectors[0];
  const kind: EmbeddingKind = type === 'people' ? 'person' : 'deal';
  const stored = vectorsOf(kind);
  const allowed = type === 'people' ? visiblePeople(ix, viewer).map((p) => p.id) : visibleDeals(ix, viewer).map((d) => d.id);
  return allowed
    .filter((id) => stored.has(id))
    .map((id) => ({ type: kind as 'person' | 'deal', id, closeness: cosine(target, stored.get(id) as ArrayLike<number>) }))
    .sort((a, b) => b.closeness - a.closeness)
    .slice(0, limit);
}
