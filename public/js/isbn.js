// ISBN helpers for the page. The server stores every ISBN as a bare ISBN-13,
// so text typed in a filter is brought to that form before comparing.

function isbn13CheckDigit(first12) {
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(first12[i]) * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

function isValidIsbn10(s) {
  let sum = 0;
  for (let i = 0; i < 10; i += 1) sum += (s[i] === 'X' ? 10 : Number(s[i])) * (10 - i);
  return sum % 11 === 0;
}

/**
 * ISBN text as it can be found in a stored ISBN: spaces and hyphens removed,
 * and a complete, valid ISBN-10 turned into its ISBN-13 ("88-04-36754-7" ->
 * "9788804367543"). Anything else is returned cleaned but otherwise as typed.
 */
export function searchableIsbn(text) {
  const s = String(text ?? '').replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(s) && isValidIsbn10(s)) {
    const base = `978${s.slice(0, 9)}`;
    return base + isbn13CheckDigit(base);
  }
  return s;
}
