/** Removes spaces and hyphens and upper-cases a trailing "x". */
export function cleanIsbn(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase();
}

function isbn13CheckDigit(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}

function isValidIsbn10(s: string): boolean {
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (s[i] === 'X' ? 10 : Number(s[i])) * (10 - i);
  return sum % 11 === 0;
}

/**
 * Validates an ISBN-10 or ISBN-13 (hyphens and spaces allowed) and returns it
 * as a bare ISBN-13, or null when it is not a valid ISBN.
 */
export function normalizeIsbn(raw: string): string | null {
  const s = cleanIsbn(raw);
  if (/^\d{9}[\dX]$/.test(s)) {
    if (!isValidIsbn10(s)) return null;
    const base = '978' + s.slice(0, 9);
    return base + isbn13CheckDigit(base);
  }
  if (/^\d{13}$/.test(s)) {
    return isbn13CheckDigit(s.slice(0, 12)) === Number(s[12]) ? s : null;
  }
  return null;
}
