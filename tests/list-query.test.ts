import { describe, expect, it } from 'vitest';
import { buildListQuery, escapeLike } from '../src/books/book.repository';
import { BookListQuerySchema } from '../src/books/book.schema';

const query = (params: Record<string, string> = {}) => BookListQuerySchema.parse(params);

describe('buildListQuery', () => {
  it('has no WHERE clause without filters and sorts by title', () => {
    const q = buildListQuery(query());
    expect(q.where).toBe('');
    expect(q.params).toEqual([]);
    expect(q.orderBy).toBe(
      'ORDER BY lower(title) ASC NULLS LAST, lower(title) ASC, subtitle IS NOT NULL, lower(subtitle) ASC, created_at ASC, id ASC',
    );
  });

  it('binds every filter value as a parameter', () => {
    const q = buildListQuery(query({ author: 'Calvino', genre: 'Romanzo', yearFrom: '1950', yearTo: '1980' }));
    expect(q.params).toEqual(['%Calvino%', '%Romanzo%', 1950, 1980]);
    expect(q.where).toContain('EXISTS (SELECT 1 FROM unnest(authors) AS a WHERE a ILIKE $1)');
    expect(q.where).toContain('genre ILIKE $2');
    expect(q.where).toContain('publication_year >= $3');
    expect(q.where).toContain('publication_year <= $4');
    expect(q.where).not.toContain('Calvino');
  });

  it('treats an empty year filter as no filter, not the year 0', () => {
    const q = buildListQuery(query({ yearFrom: '', yearTo: ' ' }));
    expect(q.where).toBe('');
    expect(q.params).toEqual([]);
  });

  it('reuses one parameter across the columns of a free-text search', () => {
    const q = buildListQuery(query({ q: 'barone' }));
    expect(q.params).toEqual(['%barone%']);
    expect(q.where.match(/\$1/g)?.length).toBeGreaterThan(3);
  });

  it('matches a complete ISBN exactly and a partial one as a prefix', () => {
    expect(buildListQuery(query({ isbn: '0-306-40615-2' }))).toMatchObject({
      where: 'WHERE isbn = $1',
      params: ['9780306406157'],
    });
    expect(buildListQuery(query({ isbn: '978-88' }))).toMatchObject({
      where: 'WHERE isbn LIKE $1',
      params: ['97888%'],
    });
  });

  it('maps sort keys to fixed SQL expressions', () => {
    expect(buildListQuery(query({ sort: 'year', order: 'desc' })).orderBy).toBe(
      'ORDER BY publication_year DESC NULLS LAST, lower(title) ASC, subtitle IS NOT NULL, lower(subtitle) ASC, created_at ASC, id ASC',
    );
  });

  it('orders books with the same title by subtitle, then by date added', () => {
    // Whatever the direction: no subtitle first, then by subtitle, then oldest first.
    expect(buildListQuery(query({ sort: 'title', order: 'desc' })).orderBy).toBe(
      'ORDER BY lower(title) DESC NULLS LAST, lower(title) ASC, subtitle IS NOT NULL, lower(subtitle) ASC, created_at ASC, id ASC',
    );
  });

  it('escapes LIKE wildcards in user text', () => {
    expect(escapeLike('100%_a\\b')).toBe('100\\%\\_a\\\\b');
  });
});

describe('BookListQuerySchema', () => {
  it('applies paging defaults and rejects bad values', () => {
    expect(query()).toMatchObject({ limit: 20, offset: 0, sort: 'title', order: 'asc' });
    expect(BookListQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
    expect(BookListQuerySchema.safeParse({ sort: 'id; DROP TABLE books' }).success).toBe(false);
    expect(BookListQuerySchema.safeParse({ yearFrom: '2000', yearTo: '1990' }).success).toBe(false);
    expect(BookListQuerySchema.safeParse({ titel: 'typo' }).success).toBe(false);
  });
});
