import { describe, expect, it } from 'vitest';
import { canonicalChoice, countValues, distinctChoices, withCanonicalChoices } from '../src/books/choices';

describe('choices', () => {
  it('merges values that differ only in case, keeping the most used spelling', () => {
    const uses = countValues(['mondadori', 'Mondadori', 'Mondadori', 'Adelphi', null, '', 'einaudi']);
    expect(distinctChoices(uses)).toEqual(['Adelphi', 'einaudi', 'Mondadori']);
  });

  it('breaks a tie alphabetically', () => {
    expect(distinctChoices([['italiano', 1], ['Italiano', 1]])).toEqual(['Italiano']);
  });

  it('finds the catalogue spelling, or keeps the new value', () => {
    expect(canonicalChoice(' MONDADORI', ['Mondadori'])).toBe('Mondadori');
    expect(canonicalChoice('Sellerio', ['Mondadori'])).toBe('Sellerio');
  });

  it('fixes only the choice fields, and leaves null alone', () => {
    const out = withCanonicalChoices(
      { title: 'x', publisher: 'adelphi', language: null },
      { publisher: ['Adelphi'], edition: [], language: ['italiano'] },
    );
    expect(out).toEqual({ title: 'x', publisher: 'Adelphi', language: null });
  });
});
