import { describe, expect, it } from 'vitest';
// @ts-expect-error: plain browser JavaScript, no type declarations
import { searchableIsbn } from '../public/js/isbn.js';
import { normalizeIsbn } from '../src/books/isbn';

describe('searchableIsbn (the page filter)', () => {
  it('turns a valid ISBN-10 into the ISBN-13 the server stores', () => {
    expect(searchableIsbn('0 306 40615 2')).toBe('9780306406157');
    for (const isbn10 of ['88-04-36754-7', '080442957x']) {
      expect(searchableIsbn(isbn10)).toBe(normalizeIsbn(isbn10));
    }
  });

  it('removes hyphens and spaces from an ISBN-13 or part of one', () => {
    expect(searchableIsbn('978-88-04')).toBe('9788804');
    expect(searchableIsbn('978-0-306-40615-7')).toBe('9780306406157');
  });

  it('leaves ten digits that are not a valid ISBN-10 as typed', () => {
    expect(searchableIsbn('8804367548')).toBe('8804367548');
  });
});
