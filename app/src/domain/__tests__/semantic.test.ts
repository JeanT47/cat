import { afterEach, describe, expect, it, vi } from 'vitest';
import { modelFor } from '@/llm/models';
import { rankCandidates, scoreMatch } from '../match';
import { cosine, dealText, percentileRank, profileText, roleText } from '../semantic';
import { makeIndex, person } from './fixture';

describe('cosine', () => {
  it('is 1 for the same direction, 0 for unrelated vectors, and 0 for empty or mismatched ones', () => {
    expect(cosine([1, 2], [2, 4])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([], [])).toBe(0);
    expect(cosine([1, 2], [1])).toBe(0);
    expect(cosine([0, 0], [1, 1])).toBe(0);
  });
});

describe('percentileRank', () => {
  it('gives 100 to the highest, 0 to the lowest and 50 to the middle', () => {
    expect(percentileRank(3, [1, 2, 3])).toBe(100);
    expect(percentileRank(1, [1, 2, 3])).toBe(0);
    expect(percentileRank(2, [1, 2, 3])).toBe(50);
  });
  it('is 50 when there is nothing to compare with, and shares a rank between equal values', () => {
    expect(percentileRank(5, [5])).toBe(50);
    expect(percentileRank(1, [1, 1])).toBe(50);
  });
});

describe('texts for the embedding model', () => {
  const ix = makeIndex({ people: [person({ background: 'Built document extraction for a retail bank.' })] });

  it('describes a profile with its skills and background, without name, email or cost', () => {
    const text = profileText(ix, ix.snapshot.people[0]);
    expect(text).toContain('Python 4/5');
    expect(text).toContain('Banking 3 years');
    expect(text).toContain('document extraction');
    for (const secret of ['Test Person', 'p1@example.test', '1000']) expect(text).not.toContain(secret);
  });

  it('describes a role and a mission with the notes written about them, and no money', () => {
    const d = ix.snapshot.deals[0];
    const r = ix.snapshot.roles[0];
    expect(roleText(ix, r, d, ['Needs a native French speaker'])).toContain('native French speaker');
    expect(roleText(ix, r, d)).toContain('senior Python');
    expect(dealText(ix, d)).toContain('Needs: senior Python');
    expect(`${roleText(ix, r, { ...d, valueUsd: 123456 })}${dealText(ix, { ...d, valueUsd: 123456 })}`).not.toContain('123456');
  });
});

describe('match score with meaning', () => {
  const ix = makeIndex();
  const [p] = ix.snapshot.people;
  const [d] = ix.snapshot.deals;
  const [r] = ix.snapshot.roles;

  it('is unchanged without meaning', () => {
    const plain = scoreMatch(ix, p, r, d);
    expect(plain.meaning).toBeUndefined();
    expect(scoreMatch(ix, p, r, d, undefined, undefined).total).toBe(plain.total);
  });

  it('blends in 15% of the meaning score and says so in the notes', () => {
    const plain = scoreMatch(ix, p, r, d).total;
    const close = scoreMatch(ix, p, r, d, undefined, 100);
    const far = scoreMatch(ix, p, r, d, undefined, 0);
    expect(close.total).toBe(Math.round(plain * 0.85 + 15));
    expect(far.total).toBe(Math.round(plain * 0.85));
    expect(close.notes).toContain('Profile very close to the mission');
    expect(far.notes).toContain('Profile far from the mission');
  });

  it('breaks a tie between two equal profiles in favour of the closer one', () => {
    const twins = makeIndex({ people: [person({ id: 'a' }), person({ id: 'b' })] });
    const week = { start: '2027-01-04', end: '2027-01-08' };
    const { people, roles, deals } = twins.snapshot;
    const ranked = rankCandidates(twins, roles[0], deals[0], people, week, 100, 5, new Map([['a', 0.2], ['b', 0.9]]));
    expect(ranked.map((c) => c.person.id)).toEqual(['b', 'a']);
    expect(ranked[0].match.meaning).toBe(100);
  });

  it('keeps the rules-based ranking when no closeness is given', () => {
    const twins = makeIndex({ people: [person({ id: 'a' }), person({ id: 'b', skills: { python: 5 } })] });
    const week = { start: '2027-01-04', end: '2027-01-08' };
    const { people, roles, deals } = twins.snapshot;
    expect(rankCandidates(twins, roles[0], deals[0], people, week, 100)[0].person.id).toBe('b');
  });
});

describe('modelFor', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('uses the setting of the job, then MISTRAL_MODEL, then the default', () => {
    vi.stubEnv('MISTRAL_MODEL', 'general-model');
    vi.stubEnv('MISTRAL_MODEL_INGEST', 'reader-model');
    vi.stubEnv('MISTRAL_MODEL_CHAT', '');
    expect(modelFor('ingest')).toBe('reader-model');
    expect(modelFor('chat')).toBe('general-model');
    vi.stubEnv('MISTRAL_MODEL', '');
    expect(modelFor('small')).toBe('mistral-large-latest');
  });

  it('never falls back to a chat model for embeddings', () => {
    vi.stubEnv('MISTRAL_MODEL', 'general-model');
    vi.stubEnv('MISTRAL_MODEL_EMBED', '');
    expect(modelFor('embed')).toBe('mistral-embed');
    vi.stubEnv('MISTRAL_MODEL_EMBED', 'my-embed');
    expect(modelFor('embed')).toBe('my-embed');
  });
});
