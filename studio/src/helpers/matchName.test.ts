import { describe, expect, it } from 'vitest';
import { matchName, rankByName } from './matchName.ts';

describe('matchName', () => {
  it('matches a case-insensitive subsequence', () => {
    expect(matchName('ACL', 'acid line')?.indices).toEqual([0, 1, 5]);
  });

  it('ignores spaces in the query', () => {
    expect(matchName('acid l', 'acid line')?.indices).toEqual([0, 1, 2, 3, 5]);
  });

  it('rejects names missing a query character', () => {
    expect(matchName('acx', 'acid line')).toBeNull();
  });

  it('matches everything on an empty query', () => {
    expect(matchName('', 'acid line')?.indices).toEqual([]);
  });
});

describe('rankByName', () => {
  const items = [{ name: 'broken beat' }, { name: 'bass' }, { name: '909 bass' }, { name: 'pad chords' }];

  it('puts contiguous and early matches first', () => {
    expect(rankByName('bas', items).map((r) => r.item.name)).toEqual(['bass', '909 bass']);
  });

  it('keeps the given order on an empty query', () => {
    expect(rankByName('', items).map((r) => r.item)).toEqual(items);
  });
});
