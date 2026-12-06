import 'dotenv/config';
import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PgBookRepository } from '../src/books/book.repository';
import { BookCreateSchema, BookListQuerySchema } from '../src/books/book.schema';
import { migrate } from '../src/db/migrate';
import { createPool } from '../src/db/pool';
import { testDatabaseConfig } from '../src/config/env';

// Runs only when TEST_DATABASE_URL or TEST_DATABASE_NAME names a disposable database:
// the books table is emptied before every test.
const dbConfig = testDatabaseConfig();

describe.skipIf(!dbConfig)('PgBookRepository (PostgreSQL)', () => {
  let pool: Pool;
  let repo: PgBookRepository;
  const add = (book: Record<string, unknown>) => repo.create(BookCreateSchema.parse(book));
  const list = (params: Record<string, string> = {}) => repo.list(BookListQuerySchema.parse(params));

  beforeAll(async () => {
    pool = createPool(dbConfig!);
    await migrate(pool, () => {});
    repo = new PgBookRepository(pool);
  });
  beforeEach(async () => {
    await pool.query('TRUNCATE books RESTART IDENTITY CASCADE');
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('stores and filters books', async () => {
    await add({ title: 'Il barone rampante', authors: ['Italo Calvino'], publicationYear: 1957, genre: 'Romanzo' });
    await add({ title: 'Le città invisibili', authors: ['Italo Calvino'], publicationYear: 1972 });
    await add({ title: 'Il nome della rosa', authors: ['Umberto Eco'], publicationYear: 1980, location: 'Studio' });

    expect((await list()).total).toBe(3);
    expect((await list({ author: 'calvino' })).items.map((b) => b.title)).toEqual([
      'Il barone rampante',
      'Le città invisibili',
    ]);
    expect((await list({ q: 'ROSA' })).items[0].authors).toEqual(['Umberto Eco']);
    expect((await list({ yearFrom: '1960', sort: 'year', order: 'desc' })).items.map((b) => b.publicationYear)).toEqual([
      1980, 1972,
    ]);
    expect((await list({ q: '%' })).total).toBe(0);

    const page = await list({ limit: '2', offset: '2' });
    expect(page).toMatchObject({ total: 3 });
    expect(page.items).toHaveLength(1);
  });

  it('enforces unique ISBNs across ISBN-10 and ISBN-13', async () => {
    await add({ title: 'A', isbn: '0-306-40615-2' });
    await expect(add({ title: 'B', isbn: '9780306406157' })).rejects.toMatchObject({ status: 409 });
  });

  it('updates and deletes', async () => {
    const book = await add({ title: 'Senza autore', location: 'Cantina' });
    const updated = await repo.update(book.id, { location: null, authors: ['Qualcuno'] });
    expect(updated).toMatchObject({ location: null, authors: ['Qualcuno'], title: 'Senza autore' });
    expect(updated!.updatedAt.getTime()).toBeGreaterThanOrEqual(book.updatedAt.getTime());
    expect(await repo.delete(book.id)).toBe(true);
    expect(await repo.findById(book.id)).toBeNull();
  });

  it('stores covers apart from the book and drops them with it', async () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const book = await add({ title: 'Con copertina' });
    expect(book.coverUrl).toBeNull();

    expect(await repo.setCover(book.id, { contentType: 'image/jpeg', data: jpeg })).toBe(true);
    const stored = await repo.getCover(book.id);
    expect(stored?.contentType).toBe('image/jpeg');
    expect(Buffer.compare(stored!.data, jpeg)).toBe(0);

    const withCover = await repo.findById(book.id);
    expect(withCover?.coverUrl).toBe(`/api/books/${book.id}/cover?v=${stored!.updatedAt.getTime()}`);
    expect((await list()).items[0].coverUrl).toBe(withCover?.coverUrl);
    expect((await repo.update(book.id, { genre: 'x' }))?.coverUrl).toBe(withCover?.coverUrl);

    expect(await repo.setCover(9999, { contentType: 'image/jpeg', data: jpeg })).toBe(false);

    await repo.delete(book.id);
    expect(await repo.getCover(book.id)).toBeNull();
  });
});
