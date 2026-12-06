import { describe, expect, it } from 'vitest';
import { createIsbnLookup, IsbnLookupUnavailableError } from '../src/books/isbn-lookup';

const ISBN = '9788804367543';
const OPEN_LIBRARY = `https://openlibrary.org/api/books?bibkeys=ISBN:${ISBN}&format=json&jscmd=data`;
const GOOGLE_BOOKS = `https://www.googleapis.com/books/v1/volumes?q=isbn:${ISBN}`;

const openLibraryAnswer = {
  [`ISBN:${ISBN}`]: {
    title: 'Il barone rampante',
    authors: [{ name: 'Italo Calvino' }],
    publishers: [{ name: 'Mondadori' }],
    publish_date: 'Oct 1993',
    number_of_pages: 263,
    cover: { large: 'https://covers.openlibrary.org/b/id/1-L.jpg' },
  },
};
const googleAnswer = {
  items: [
    {
      volumeInfo: {
        title: 'Il Barone Rampante',
        subtitle: 'Romanzo',
        authors: ['Italo Calvino'],
        publisher: 'Oscar Mondadori',
        publishedDate: '1993-10-01',
        language: 'it',
        imageLinks: { thumbnail: 'http://books.google.com/books/content?id=x&printsec=frontcover&img=1&zoom=1&edge=curl' },
      },
    },
  ],
};

function fetchReturning(answers: Record<string, unknown | Error>): typeof fetch {
  return (async (input: string | URL | Request) => {
    const answer = answers[String(input)];
    if (answer instanceof Error) throw answer;
    return new Response(JSON.stringify(answer ?? {}), { headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
}

describe('createIsbnLookup', () => {
  it('merges both services, preferring Open Library and filling gaps from Google Books', async () => {
    const lookup = createIsbnLookup(fetchReturning({ [OPEN_LIBRARY]: openLibraryAnswer, [GOOGLE_BOOKS]: googleAnswer }));
    expect(await lookup(ISBN, { displayLanguage: 'it' })).toEqual({
      isbn: ISBN,
      title: 'Il barone rampante',
      subtitle: 'Romanzo',
      authors: ['Italo Calvino'],
      publisher: 'Mondadori',
      publicationYear: 1993,
      pageCount: 263,
      language: 'italiano',
      coverUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg',
      sources: ['Open Library', 'Google Books'],
    });
  });

  it('names the book’s language in the page language, English by default', async () => {
    const lookup = createIsbnLookup(fetchReturning({ [OPEN_LIBRARY]: {}, [GOOGLE_BOOKS]: googleAnswer }));
    expect((await lookup(ISBN))?.language).toBe('Italian');
    expect((await lookup(ISBN, { displayLanguage: 'zh-CN' }))?.language).toBe('意大利语');
  });

  it('uses Google Books alone, with an https cover link', async () => {
    const lookup = createIsbnLookup(fetchReturning({ [OPEN_LIBRARY]: {}, [GOOGLE_BOOKS]: googleAnswer }));
    const result = await lookup(ISBN);
    expect(result?.sources).toEqual(['Google Books']);
    expect(result?.coverUrl).toBe('https://books.google.com/books/content?id=x&printsec=frontcover&img=1&zoom=1');
    expect(result?.pageCount).toBeNull();
  });

  it('still answers when one service is down', async () => {
    const lookup = createIsbnLookup(fetchReturning({ [OPEN_LIBRARY]: new Error('timeout'), [GOOGLE_BOOKS]: googleAnswer }));
    expect((await lookup(ISBN))?.title).toBe('Il Barone Rampante');
  });

  it('returns null when neither service knows the ISBN', async () => {
    const lookup = createIsbnLookup(fetchReturning({ [OPEN_LIBRARY]: {}, [GOOGLE_BOOKS]: { totalItems: 0 } }));
    expect(await lookup(ISBN)).toBeNull();
  });

  it('reports when both services are unreachable', async () => {
    const down = new Error('offline');
    const lookup = createIsbnLookup(fetchReturning({ [OPEN_LIBRARY]: down, [GOOGLE_BOOKS]: down }));
    await expect(lookup(ISBN)).rejects.toBeInstanceOf(IsbnLookupUnavailableError);
  });
});
