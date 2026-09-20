import { describe, it, expect } from 'vitest';
import { fuzzyMatch, fuzzyFilter } from '../utils/fuzzyMatch';

describe('fuzzyMatch', () => {
  it('returns 0 for empty query', () => {
    expect(fuzzyMatch('', 'anything')).toBe(0);
  });

  it('scores substring matches high', () => {
    const score = fuzzyMatch('read', 'README.md');
    expect(score).not.toBeNull();
    expect(score!).toBeGreaterThan(50);
  });

  it('gives prefix matches a bonus', () => {
    const prefix = fuzzyMatch('re', 'readme.md');
    const mid = fuzzyMatch('re', 'notes/are.md');
    expect(prefix!).toBeGreaterThan(mid!);
  });

  it('matches subsequences (fuzzy)', () => {
    expect(fuzzyMatch('rm', 'readme.md')).not.toBeNull();
    expect(fuzzyMatch('qd', 'readme.md')).toBeNull();
  });

  it('is case-insensitive', () => {
    expect(fuzzyMatch('READ', 'readme.md')).not.toBeNull();
    expect(fuzzyMatch('read', 'README.md')).not.toBeNull();
  });
});

describe('fuzzyFilter', () => {
  const files = [
    'docs/getting-started.md',
    'docs/api.md',
    'README.md',
    'notes/reading-list.md',
  ];

  it('ranks substring matches above scattered ones', () => {
    const ranked = fuzzyFilter('api', files, (f) => f);
    expect(ranked[0]).toBe('docs/api.md');
  });

  it('limits results', () => {
    const ranked = fuzzyFilter('', files, (f) => f, 2);
    expect(ranked).toHaveLength(2);
  });

  it('filters out non-matches', () => {
    const ranked = fuzzyFilter('zzz', files, (f) => f);
    expect(ranked).toHaveLength(0);
  });

  it('returns all items for empty query', () => {
    expect(fuzzyFilter('', files, (f) => f, 10)).toHaveLength(files.length);
  });
});
