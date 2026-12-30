import { describe, expect, it } from 'vitest';
import { isNoGoReason, nextCard, unfilledRoles } from '../matching';

const deck = [
  { roleId: 'r1', candidates: [{ personId: 'a' }, { personId: 'b' }] },
  { roleId: 'r2', candidates: [{ personId: 'a' }, { personId: 'c' }] },
  { roleId: 'r3', candidates: [] },
];

describe('walking through a deck', () => {
  it('starts on the first candidate of the first role', () => {
    expect(nextCard(deck, {}, new Set())).toEqual({ roleIndex: 0, candidateIndex: 0 });
  });

  it('a no go shows the next candidate of the same role', () => {
    expect(nextCard(deck, {}, new Set(['r1:a']))).toEqual({ roleIndex: 0, candidateIndex: 1 });
  });

  it('a go moves to the next role, and the placed person is not shown again', () => {
    expect(nextCard(deck, { r1: 'a' }, new Set())).toEqual({ roleIndex: 1, candidateIndex: 1 });
  });

  it('ends when every role is placed or has nobody left', () => {
    expect(nextCard(deck, { r1: 'a', r2: 'c' }, new Set())).toBeUndefined();
    expect(nextCard(deck, {}, new Set(['r1:a', 'r1:b', 'r2:a', 'r2:c']))).toBeUndefined();
  });

  it('lists the roles that stay unfilled', () => {
    expect(unfilledRoles(deck, { r1: 'a' })).toEqual(['r2', 'r3']);
  });

  it('knows the reasons it offers', () => {
    expect(isNoGoReason('skill')).toBe(true);
    expect(isNoGoReason('because')).toBe(false);
  });
});
