import { describe, expect, it } from 'vitest';
import { normalizeIsbn } from '../src/books/isbn';

describe('normalizeIsbn', () => {
  it('keeps a valid ISBN-13, dropping hyphens and spaces', () => {
    expect(normalizeIsbn('978-0-306-40615-7')).toBe('9780306406157');
    expect(normalizeIsbn(' 978 0306406157 ')).toBe('9780306406157');
  });

  it('converts a valid ISBN-10 to ISBN-13', () => {
    expect(normalizeIsbn('0-306-40615-2')).toBe('9780306406157');
    expect(normalizeIsbn('080442957x')).toBe('9780804429573');
  });

  it('rejects wrong check digits and malformed input', () => {
    expect(normalizeIsbn('9780306406158')).toBeNull();
    expect(normalizeIsbn('0306406153')).toBeNull();
    expect(normalizeIsbn('12345')).toBeNull();
    expect(normalizeIsbn('97803064061X7')).toBeNull();
  });
});
