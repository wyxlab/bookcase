import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import type { TokenVerifier } from '../src/auth/google';
import { CoverDownloadError } from '../src/books/cover';
import type { IsbnLookup } from '../src/books/isbn-lookup';
import { APP_VERSION } from '../src/version';
import { FakeBookRepository } from './fake-repository';

// Fake sign-in: the token is "valid:<email>"; anything else is rejected.
const fakeVerifier: TokenVerifier = async (token) => {
  if (!token.startsWith('valid:')) throw new Error('bad token');
  return { email: token.slice('valid:'.length) };
};
const EDITOR = 'valid:Editor@Example.com';
const auth = { verifyToken: fakeVerifier, allowedEmails: ['editor@example.com'], webClientId: 'web-client-id' };

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);

const fakeLookup: IsbnLookup = async (isbn) =>
  isbn === '9788804367543'
    ? {
        isbn,
        title: 'Il barone rampante',
        subtitle: null,
        authors: ['Italo Calvino'],
        publisher: 'Mondadori',
        publicationYear: 1993,
        pageCount: 263,
        language: 'italiano',
        coverUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg',
        sources: ['Open Library'],
      }
    : null;

const fakeFetchCover = async (url: string) => {
  if (url === 'https://covers.openlibrary.org/b/id/1-L.jpg') return { contentType: 'image/png' as const, data: PNG };
  throw new CoverDownloadError('This address is not an allowed cover source');
};

let repo: FakeBookRepository;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  repo = new FakeBookRepository();
  app = createApp({ books: repo, corsOrigins: ['http://localhost'], auth, isbnLookup: fakeLookup, fetchCover: fakeFetchCover });
});

/** Requests sent as a signed-in, allowed user (or another token). */
const editor = (token = EDITOR) => ({
  post: (url: string) => request(app).post(url).set('Authorization', `Bearer ${token}`),
  patch: (url: string) => request(app).patch(url).set('Authorization', `Bearer ${token}`),
  delete: (url: string) => request(app).delete(url).set('Authorization', `Bearer ${token}`),
});

const calvino = {
  title: '  Il barone rampante ',
  authors: ['Italo Calvino'],
  isbn: '88-04-36754-7',
  publisher: 'Einaudi',
  publicationYear: 1957,
  location: 'Soggiorno, scaffale 2',
};

describe('POST /api/books', () => {
  it('creates a book with normalised fields', async () => {
    const res = await editor().post('/api/books').send(calvino);
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe('/api/books/1');
    expect(res.body).toMatchObject({
      id: 1,
      title: 'Il barone rampante',
      isbn: '9788804367543',
      subtitle: null,
      authors: ['Italo Calvino'],
    });
  });

  it('defaults authors to an empty list', async () => {
    const res = await editor().post('/api/books').send({ title: 'Anonimo' });
    expect(res.status).toBe(201);
    expect(res.body.authors).toEqual([]);
  });

  it('defaults volumes to 1 and keeps a given number', async () => {
    const one = await editor().post('/api/books').send({ title: 'Il nome della rosa' });
    expect(one.body.volumes).toBe(1);
    const set = await editor().post('/api/books').send({ title: 'Storia di Roma', volumes: 3 });
    expect(set.status).toBe(201);
    expect(set.body.volumes).toBe(3);
  });

  it('rejects volumes that are not a whole number from 1', async () => {
    for (const volumes of [0, -1, 1.5, null, '2']) {
      const res = await editor().post('/api/books').send({ title: 'Storia di Roma', volumes });
      expect(res.status, String(volumes)).toBe(400);
      expect(res.body.error.details.map((d: { path: string }) => d.path)).toContain('volumes');
    }
  });

  it('rejects invalid input with per-field details', async () => {
    const res = await editor()
      .post('/api/books')
      .send({ title: ' ', isbn: '123', pageCount: -4, unknownField: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['title', 'isbn', 'pageCount']));
  });

  it('rejects malformed JSON', async () => {
    const res = await editor().post('/api/books').set('Content-Type', 'application/json').send('{"title":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('entity.parse.failed');
  });

  it('returns 409 for a duplicate ISBN', async () => {
    await editor().post('/api/books').send(calvino);
    const res = await editor().post('/api/books').send({ ...calvino, isbn: '978-88-04-36754-3' });
    expect(res.status).toBe(409);
  });
});

describe('GET /api/books', () => {
  it('returns a page with the parsed filters', async () => {
    await editor().post('/api/books').send(calvino);
    const res = await request(app).get('/api/books').query({ author: 'calvino', yearFrom: '1950', limit: '5' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 1, limit: 5, offset: 0 });
    expect(res.body.items).toHaveLength(1);
    expect(repo.lastListQuery).toMatchObject({ author: 'calvino', yearFrom: 1950, sort: 'title' });
  });

  it('rejects unknown filters', async () => {
    const res = await request(app).get('/api/books').query({ autor: 'calvino' });
    expect(res.status).toBe(400);
  });
});

describe('GET/PATCH/DELETE /api/books/:id', () => {
  it('reads, updates and deletes a book', async () => {
    await editor().post('/api/books').send(calvino);

    expect((await request(app).get('/api/books/1')).body.title).toBe('Il barone rampante');

    const patched = await editor().patch('/api/books/1').send({ location: null, genre: 'Romanzo' });
    expect(patched.status).toBe(200);
    expect(patched.body).toMatchObject({ location: null, genre: 'Romanzo', publisher: 'Einaudi' });

    expect((await editor().delete('/api/books/1')).status).toBe(204);
    expect((await request(app).get('/api/books/1')).status).toBe(404);
  });

  it('changes the number of volumes, but never clears it', async () => {
    await editor().post('/api/books').send(calvino);
    const patched = await editor().patch('/api/books/1').send({ volumes: 2 });
    expect(patched.body.volumes).toBe(2);
    expect((await editor().patch('/api/books/1').send({ volumes: null })).status).toBe(400);
  });

  it('rejects an empty patch and bad ids', async () => {
    await editor().post('/api/books').send(calvino);
    expect((await editor().patch('/api/books/1').send({})).status).toBe(400);
    expect((await request(app).get('/api/books/abc')).status).toBe(400);
    expect((await editor().delete('/api/books/99')).status).toBe(404);
  });
});

describe('app', () => {
  it('answers CORS preflight for allowed origins only', async () => {
    const allowed = await request(app).options('/api/books').set('Origin', 'http://localhost');
    expect(allowed.status).toBe(204);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost');

    const other = await request(app).options('/api/books').set('Origin', 'https://evil.example');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('serves the frontend and reports unknown API paths as JSON 404', async () => {
    const page = await request(app).get('/');
    expect(page.status).toBe(200);
    expect(page.text).toContain('<title>闲人书屋</title>');

    const missing = await request(app).get('/api/nope');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('not_found');
  });

  it('reports database trouble on /api/health', async () => {
    const down = createApp({ books: repo, healthCheck: () => Promise.reject(new Error('down')) });
    expect((await request(down).get('/api/health')).status).toBe(503);
    expect((await request(app).get('/api/health')).body).toEqual({ status: 'ok' });
  });
});

describe('sign-in and permissions', () => {
  it('lets anyone read without signing in, even with a stale token', async () => {
    await editor().post('/api/books').send(calvino);
    expect((await request(app).get('/api/books')).body.total).toBe(1);
    const stale = await request(app).get('/api/books/1').set('Authorization', 'Bearer expired');
    expect(stale.status).toBe(200);
  });

  it('refuses changes without sign-in', async () => {
    const res = await request(app).post('/api/books').send(calvino);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('sign_in_required');
    expect(repo.books).toHaveLength(0);
  });

  it('refuses invalid tokens and accounts not on the allowlist', async () => {
    expect((await editor('forged').post('/api/books').send(calvino)).status).toBe(401);

    const stranger = await editor('valid:someone@example.com').post('/api/books').send(calvino);
    expect(stranger.status).toBe(403);
    expect(stranger.body.error.code).toBe('not_allowed');

    await editor().post('/api/books').send(calvino);
    expect((await editor('valid:someone@example.com').patch('/api/books/1').send({ genre: 'x' })).status).toBe(403);
    expect((await editor('valid:someone@example.com').delete('/api/books/1')).status).toBe(403);
    expect(repo.books).toHaveLength(1);
  });

  it('checks permissions before validating the body', async () => {
    expect((await request(app).post('/api/books').send({})).status).toBe(401);
  });

  it('refuses all changes when sign-in is not configured', async () => {
    const closed = createApp({ books: repo });
    const res = await request(closed).post('/api/books').set('Authorization', `Bearer ${EDITOR}`).send(calvino);
    expect(res.status).toBe(503);
    expect((await request(closed).get('/api/config')).body).toEqual({ googleClientId: null, version: APP_VERSION });
  });

  it('tells the page the client ID and who is signed in', async () => {
    expect((await request(app).get('/api/config')).body).toEqual({ googleClientId: 'web-client-id', version: APP_VERSION });
    expect((await request(app).get('/api/me')).status).toBe(401);
    const me = await request(app).get('/api/me').set('Authorization', `Bearer ${EDITOR}`);
    expect(me.body).toEqual({ email: 'Editor@Example.com', canEdit: true });
    const other = await request(app).get('/api/me').set('Authorization', 'Bearer valid:someone@example.com');
    expect(other.body.canEdit).toBe(false);
  });
});

describe('cover pictures', () => {
  const auth = (token = EDITOR) => ({ Authorization: `Bearer ${token}` });

  it('uploads, serves, replaces and removes a cover', async () => {
    await editor().post('/api/books').send(calvino);
    expect((await request(app).get('/api/books/1')).body.coverUrl).toBeNull();
    expect((await request(app).get('/api/books/1/cover')).status).toBe(404);

    const uploaded = await request(app).put('/api/books/1/cover').set(auth()).set('Content-Type', 'image/jpeg').send(JPEG);
    expect(uploaded.status).toBe(200);
    expect(uploaded.body.coverUrl).toMatch(/^\/api\/books\/1\/cover\?v=\d+$/);

    const served = await request(app).get(uploaded.body.coverUrl);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('image/jpeg');
    expect(served.headers['cache-control']).toContain('immutable');
    expect(Buffer.compare(served.body, JPEG)).toBe(0);

    // The type comes from the bytes, not from what the client claims.
    const png = await request(app).put('/api/books/1/cover').set(auth()).set('Content-Type', 'image/jpeg').send(PNG);
    expect(png.status).toBe(200);
    expect((await request(app).get('/api/books/1/cover')).headers['content-type']).toBe('image/png');

    expect((await request(app).delete('/api/books/1/cover').set(auth())).status).toBe(204);
    expect((await request(app).get('/api/books/1')).body.coverUrl).toBeNull();
    expect((await request(app).delete('/api/books/1/cover').set(auth())).status).toBe(404);
  });

  it('sets a cover from an allowed image URL', async () => {
    await editor().post('/api/books').send(calvino);
    const res = await request(app)
      .put('/api/books/1/cover')
      .set(auth())
      .send({ url: 'https://covers.openlibrary.org/b/id/1-L.jpg' });
    expect(res.status).toBe(200);
    expect(res.body.coverUrl).not.toBeNull();

    const refused = await request(app).put('/api/books/1/cover').set(auth()).send({ url: 'https://evil.example/x.jpg' });
    expect(refused.status).toBe(422);
  });

  it('rejects non-images, oversized files and unknown books', async () => {
    await editor().post('/api/books').send(calvino);
    const svg = await request(app)
      .put('/api/books/1/cover')
      .set(auth())
      .set('Content-Type', 'image/svg+xml')
      .send(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'));
    expect(svg.status).toBe(415);

    const huge = Buffer.concat([JPEG, Buffer.alloc(2 * 1024 * 1024)]);
    const tooBig = await request(app).put('/api/books/1/cover').set(auth()).set('Content-Type', 'image/jpeg').send(huge);
    expect(tooBig.status).toBe(413);

    const missing = await request(app).put('/api/books/99/cover').set(auth()).set('Content-Type', 'image/jpeg').send(JPEG);
    expect(missing.status).toBe(404);
  });

  it('lets only editors change covers', async () => {
    await editor().post('/api/books').send(calvino);
    const anon = await request(app).put('/api/books/1/cover').set('Content-Type', 'image/jpeg').send(JPEG);
    expect(anon.status).toBe(401);
    const stranger = await request(app)
      .put('/api/books/1/cover')
      .set(auth('valid:someone@example.com'))
      .set('Content-Type', 'image/jpeg')
      .send(JPEG);
    expect(stranger.status).toBe(403);
    expect((await request(app).delete('/api/books/1/cover')).status).toBe(401);
    expect(repo.covers.size).toBe(0);
  });
});

describe('GET /api/isbn/:isbn', () => {
  const auth = { Authorization: `Bearer ${EDITOR}` };

  it('returns the details found online, accepting any ISBN form', async () => {
    const res = await request(app).get('/api/isbn/88-04-36754-7').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: 'Il barone rampante', isbn: '9788804367543' });
  });

  it('answers 404 for unknown and 400 for invalid ISBNs', async () => {
    expect((await request(app).get('/api/isbn/9780306406157').set(auth)).status).toBe(404);
    expect((await request(app).get('/api/isbn/12345').set(auth)).status).toBe(400);
  });

  it('is for editors only', async () => {
    expect((await request(app).get('/api/isbn/9788804367543')).status).toBe(401);
  });

  it('passes the page language on, English unless it is a supported one', async () => {
    const asked: unknown[] = [];
    const spy: IsbnLookup = async (isbn, options) => {
      asked.push(options?.displayLanguage);
      return fakeLookup(isbn);
    };
    const spyApp = createApp({ books: repo, auth: { verifyToken: fakeVerifier, allowedEmails: ['editor@example.com'] }, isbnLookup: spy });
    for (const lang of ['zh-CN', 'it', 'fr', '']) {
      await request(spyApp).get(`/api/isbn/9788804367543?lang=${lang}`).set(auth);
    }
    await request(spyApp).get('/api/isbn/9788804367543').set(auth);
    expect(asked).toEqual(['zh-CN', 'it', 'en', 'en', 'en']);
  });
});

describe('publisher, edition and language choices', () => {
  it('lists the values in use, one spelling each, case ignored', async () => {
    await editor().post('/api/books').send({ title: 'A', publisher: 'Einaudi', language: 'italiano', edition: '1a' });
    await editor().post('/api/books').send({ title: 'B', publisher: 'Adelphi', language: 'English' });
    const res = await request(app).get('/api/books/choices');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ publisher: ['Adelphi', 'Einaudi'], edition: ['1a'], language: ['English', 'italiano'] });
  });

  it('saves a new book with the spelling already in the catalogue', async () => {
    await editor().post('/api/books').send({ title: 'A', publisher: 'Einaudi', language: 'italiano' });
    const res = await editor().post('/api/books').send({ title: 'B', publisher: '  EINAUDI ', language: 'Italiano' });
    expect(res.status).toBe(201);
    expect(res.body.publisher).toBe('Einaudi');
    expect(res.body.language).toBe('italiano');
    expect((await request(app).get('/api/books/choices')).body.publisher).toEqual(['Einaudi']);
  });

  it('keeps a new value as typed', async () => {
    const res = await editor().post('/api/books').send({ title: 'A', publisher: 'Sellerio' });
    expect(res.body.publisher).toBe('Sellerio');
  });

  it('lets an edit fix the capitals of a value only that book uses', async () => {
    await editor().post('/api/books').send({ title: 'A', publisher: 'einaudi' });
    const res = await editor().patch('/api/books/1').send({ publisher: 'Einaudi' });
    expect(res.body.publisher).toBe('Einaudi');
    await editor().post('/api/books').send({ title: 'B', publisher: 'Adelphi' });
    expect((await editor().patch('/api/books/1').send({ publisher: 'ADELPHI' })).body.publisher).toBe('Adelphi');
  });

  it('leaves out one book with ?except=, and checks it', async () => {
    await editor().post('/api/books').send({ title: 'A', publisher: 'Einaudi' });
    expect((await request(app).get('/api/books/choices?except=1')).body.publisher).toEqual([]);
    expect((await request(app).get('/api/books/choices?except=abc')).status).toBe(400);
  });
});
