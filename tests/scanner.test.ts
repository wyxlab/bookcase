import { describe, expect, it } from 'vitest';
// @ts-expect-error: plain browser JavaScript, no type declarations
import { isbnFromBarcode } from '../public/js/scanner.js';

describe('isbnFromBarcode', () => {
  it('accepts a book barcode (978 or 979) with the right check digit', () => {
    expect(isbnFromBarcode('9780306406157')).toBe('9780306406157');
    expect(isbnFromBarcode('9791032305690')).toBe('9791032305690');
  });

  it('ignores spaces and dashes', () => {
    expect(isbnFromBarcode('978-0-306-40615-7')).toBe('9780306406157');
  });

  it('rejects a misread check digit', () => {
    expect(isbnFromBarcode('9780306406158')).toBeNull();
  });

  it('rejects barcodes that are not books', () => {
    expect(isbnFromBarcode('4006381333931')).toBeNull(); // a shop product (EAN-13)
    expect(isbnFromBarcode('978030640615')).toBeNull(); // too short
    expect(isbnFromBarcode('')).toBeNull();
    expect(isbnFromBarcode(undefined)).toBeNull();
  });
});
