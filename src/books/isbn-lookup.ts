/**
 * Looks up a book's details by ISBN in two free public services:
 * Open Library (Internet Archive) and Google Books. Both are asked at once;
 * Open Library's answer wins where both have a value, Google Books fills gaps.
 */

export interface IsbnLookupResult {
  isbn: string;
  title: string | null;
  subtitle: string | null;
  authors: string[];
  publisher: string | null;
  publicationYear: number | null;
  pageCount: number | null;
  language: string | null;
  /** A cover picture on the services' image servers, if they have one. */
  coverUrl: string | null;
  /** Which services answered, e.g. ["Open Library", "Google Books"]. */
  sources: string[];
}

/** Languages the page is shown in; the book's language is named in one of them. */
export const DISPLAY_LANGUAGES = ['en', 'it', 'zh-CN'] as const;
export type DisplayLanguage = (typeof DISPLAY_LANGUAGES)[number];

export interface IsbnLookupOptions {
  /** Language to name the book's language in: "Italian" (en), "italiano" (it), "意大利语" (zh-CN). Default en. */
  displayLanguage?: DisplayLanguage;
}

export type IsbnLookup = (isbn13: string, options?: IsbnLookupOptions) => Promise<IsbnLookupResult | null>;

export class IsbnLookupUnavailableError extends Error {}

type Found = Omit<IsbnLookupResult, 'isbn' | 'sources'>;

const TIMEOUT_MS = 6000;
const HEADERS = { 'User-Agent': 'bookcase/1.0 (personal book catalogue)' };

const yearOf = (date: unknown) => {
  const match = typeof date === 'string' ? /\b(\d{4})\b/.exec(date) : null;
  return match ? Number(match[1]) : null;
};
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);
const positiveInt = (value: unknown) => (Number.isInteger(value) && (value as number) > 0 ? (value as number) : null);

/** A language code as a name in the page's language: "it" -> "Italian", "italiano" or "意大利语". */
function languageName(code: unknown, displayLanguage: DisplayLanguage): string | null {
  if (typeof code !== 'string' || !code) return null;
  try {
    return new Intl.DisplayNames([displayLanguage], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}

async function getJson(url: string, fetchFn: typeof fetch): Promise<unknown> {
  const res = await fetchFn(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
  return res.json();
}

/* eslint-disable @typescript-eslint/no-explicit-any -- external JSON, checked field by field */

async function fromOpenLibrary(isbn: string, fetchFn: typeof fetch): Promise<Found | null> {
  const key = `ISBN:${isbn}`;
  const data = (await getJson(
    `https://openlibrary.org/api/books?bibkeys=${key}&format=json&jscmd=data`,
    fetchFn,
  )) as Record<string, any>;
  const book = data?.[key];
  if (!book) return null;
  return {
    title: text(book.title),
    subtitle: text(book.subtitle),
    authors: Array.isArray(book.authors) ? book.authors.map((a: any) => text(a?.name)).filter(Boolean) : [],
    publisher: Array.isArray(book.publishers) ? text(book.publishers[0]?.name) : null,
    publicationYear: yearOf(book.publish_date),
    pageCount: positiveInt(book.number_of_pages),
    language: null, // not in this Open Library response
    coverUrl: text(book.cover?.large) ?? text(book.cover?.medium),
  };
}

async function fromGoogleBooks(
  isbn: string,
  fetchFn: typeof fetch,
  displayLanguage: DisplayLanguage,
  apiKey?: string,
): Promise<Found | null> {
  // Without a key, Google Books shares one small daily quota among all callers.
  const key = apiKey ? `&key=${encodeURIComponent(apiKey)}` : '';
  const data = (await getJson(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}${key}`, fetchFn)) as any;
  const info = Array.isArray(data?.items) ? data.items[0]?.volumeInfo : null;
  if (!info) return null;
  const thumbnail = text(info.imageLinks?.thumbnail) ?? text(info.imageLinks?.smallThumbnail);
  return {
    title: text(info.title),
    subtitle: text(info.subtitle),
    authors: Array.isArray(info.authors) ? info.authors.map(text).filter(Boolean) : [],
    publisher: text(info.publisher),
    publicationYear: yearOf(info.publishedDate),
    pageCount: positiveInt(info.pageCount),
    language: languageName(info.language, displayLanguage),
    // Google gives http:// links with a page-curl effect; ask for https and a plain image.
    coverUrl: thumbnail ? thumbnail.replace(/^http:/, 'https:').replace(/&edge=curl/, '') : null,
  };
}

/* eslint-enable @typescript-eslint/no-explicit-any */

export function createIsbnLookup(fetchFn: typeof fetch = fetch, googleBooksApiKey?: string): IsbnLookup {
  return async (isbn, { displayLanguage = 'en' } = {}) => {
    const [ol, gb] = await Promise.allSettled([
      fromOpenLibrary(isbn, fetchFn),
      fromGoogleBooks(isbn, fetchFn, displayLanguage, googleBooksApiKey),
    ]);
    if (ol.status === 'rejected' && gb.status === 'rejected') {
      throw new IsbnLookupUnavailableError('Open Library and Google Books could not be reached');
    }
    const found: [string, Found][] = [];
    if (ol.status === 'fulfilled' && ol.value) found.push(['Open Library', ol.value]);
    if (gb.status === 'fulfilled' && gb.value) found.push(['Google Books', gb.value]);
    if (found.length === 0) return null;

    const pick = <K extends keyof Found>(field: K): Found[K] => {
      for (const [, result] of found) {
        const value = result[field];
        if (Array.isArray(value) ? value.length > 0 : value !== null) return value;
      }
      return found[0][1][field];
    };
    return {
      isbn,
      title: pick('title'),
      subtitle: pick('subtitle'),
      authors: pick('authors'),
      publisher: pick('publisher'),
      publicationYear: pick('publicationYear'),
      pageCount: pick('pageCount'),
      language: pick('language'),
      coverUrl: pick('coverUrl'),
      sources: found.map(([name]) => name),
    };
  };
}
