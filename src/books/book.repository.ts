import type { Pool } from 'pg';
import { conflict } from '../http/errors';
import type { Book, BookCreate, BookListQuery, BookUpdate } from './book.schema';
import { CHOICE_FIELDS, type Choices, distinctChoices } from './choices';
import type { CoverImage, StoredCover } from './cover';
import { normalizeIsbn } from './isbn';

export interface BookPage {
  items: Book[];
  total: number;
}

export interface BookRepository {
  create(input: BookCreate): Promise<Book>;
  findById(id: number): Promise<Book | null>;
  list(query: BookListQuery): Promise<BookPage>;
  update(id: number, patch: BookUpdate): Promise<Book | null>;
  delete(id: number): Promise<boolean>;
  /** Stores or replaces the cover; false if the book does not exist. */
  setCover(id: number, cover: CoverImage): Promise<boolean>;
  getCover(id: number): Promise<StoredCover | null>;
  deleteCover(id: number): Promise<boolean>;
  /**
   * The publishers, editions and languages in use, one spelling each (case ignored).
   * exceptBookId leaves one book out, so editing it can change its own capitals.
   */
  choices(exceptBookId?: number): Promise<Choices>;
}

/** API field name -> column name, for every writable field. */
const COLUMNS = {
  title: 'title',
  subtitle: 'subtitle',
  authors: 'authors',
  isbn: 'isbn',
  publisher: 'publisher',
  publicationYear: 'publication_year',
  edition: 'edition',
  language: 'language',
  genre: 'genre',
  pageCount: 'page_count',
  volumes: 'volumes',
  location: 'location',
  notes: 'notes',
} as const;

type Field = keyof typeof COLUMNS;
const FIELDS = Object.keys(COLUMNS) as Field[];

const SORT_EXPRESSIONS: Record<BookListQuery['sort'], string> = {
  title: 'lower(title)',
  author: 'lower(authors[1])',
  year: 'publication_year',
  createdAt: 'created_at',
};

/**
 * After the chosen sort: by title, then books with the same title by subtitle
 * (the one without a subtitle first) and by date added, oldest first.
 */
const TIE_BREAK = 'lower(title) ASC, subtitle IS NOT NULL, lower(subtitle) ASC, created_at ASC, id ASC';

interface BookRow {
  id: number;
  title: string;
  subtitle: string | null;
  authors: string[];
  isbn: string | null;
  publisher: string | null;
  publication_year: number | null;
  edition: string | null;
  language: string | null;
  genre: string | null;
  page_count: number | null;
  volumes: number;
  location: string | null;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
  cover_updated_at: Date | null;
}

function toBook(row: BookRow): Book {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    authors: row.authors,
    isbn: row.isbn,
    publisher: row.publisher,
    publicationYear: row.publication_year,
    edition: row.edition,
    language: row.language,
    genre: row.genre,
    pageCount: row.page_count,
    volumes: row.volumes,
    location: row.location,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    // The version parameter changes with every new cover, so browsers can cache each one.
    coverUrl: row.cover_updated_at ? `/api/books/${row.id}/cover?v=${row.cover_updated_at.getTime()}` : null,
  };
}

/** Escapes LIKE wildcards so user text is matched literally. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

/**
 * Builds the WHERE and ORDER BY clauses for a book search. Every user value is
 * passed as a bind parameter; only fixed column names are put into the SQL.
 */
export function buildListQuery(query: BookListQuery): { where: string; orderBy: string; params: unknown[] } {
  const params: unknown[] = [];
  const conditions: string[] = [];
  const param = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  const contains = (text: string) => `%${escapeLike(text)}%`;
  const anyAuthorMatches = (p: string) => `EXISTS (SELECT 1 FROM unnest(authors) AS a WHERE a ILIKE ${p})`;

  if (query.q) {
    const p = param(contains(query.q));
    conditions.push(
      `(title ILIKE ${p} OR subtitle ILIKE ${p} OR publisher ILIKE ${p} OR notes ILIKE ${p} OR ${anyAuthorMatches(p)})`,
    );
  }
  if (query.title) {
    const p = param(contains(query.title));
    conditions.push(`(title ILIKE ${p} OR subtitle ILIKE ${p})`);
  }
  if (query.author) conditions.push(anyAuthorMatches(param(contains(query.author))));
  if (query.publisher) conditions.push(`publisher ILIKE ${param(contains(query.publisher))}`);
  if (query.genre) conditions.push(`genre ILIKE ${param(contains(query.genre))}`);
  if (query.language) conditions.push(`language ILIKE ${param(contains(query.language))}`);
  if (query.location) conditions.push(`location ILIKE ${param(contains(query.location))}`);
  if (query.isbn) {
    // A complete ISBN (either form) matches exactly; anything shorter is a prefix search.
    const full = normalizeIsbn(query.isbn);
    conditions.push(full ? `isbn = ${param(full)}` : `isbn LIKE ${param(escapeLike(query.isbn) + '%')}`);
  }
  if (query.yearFrom !== undefined) conditions.push(`publication_year >= ${param(query.yearFrom)}`);
  if (query.yearTo !== undefined) conditions.push(`publication_year <= ${param(query.yearTo)}`);

  const direction = query.order === 'desc' ? 'DESC' : 'ASC';
  return {
    where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    orderBy: `ORDER BY ${SORT_EXPRESSIONS[query.sort]} ${direction} NULLS LAST, ${TIE_BREAK}`,
    params,
  };
}

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

/** When the book's cover last changed (null: no cover), without loading the image. */
const COVER_COLUMN = '(SELECT c.updated_at FROM book_covers c WHERE c.book_id = books.id) AS cover_updated_at';

function rethrow(err: unknown): never {
  if ((err as { code?: string }).code === UNIQUE_VIOLATION) {
    throw conflict('A book with this ISBN is already in the bookcase');
  }
  throw err;
}

export class PgBookRepository implements BookRepository {
  constructor(private readonly pool: Pool) {}

  async create(input: BookCreate): Promise<Book> {
    const columns = FIELDS.map((f) => COLUMNS[f]);
    const values = FIELDS.map((f) => input[f] ?? null);
    const placeholders = values.map((_, i) => `$${i + 1}`);
    try {
      const { rows } = await this.pool.query<BookRow>(
        `INSERT INTO books (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *, ${COVER_COLUMN}`,
        values,
      );
      return toBook(rows[0]);
    } catch (err) {
      rethrow(err);
    }
  }

  async findById(id: number): Promise<Book | null> {
    const { rows } = await this.pool.query<BookRow>(`SELECT books.*, ${COVER_COLUMN} FROM books WHERE id = $1`, [id]);
    return rows[0] ? toBook(rows[0]) : null;
  }

  async list(query: BookListQuery): Promise<BookPage> {
    const { where, orderBy, params } = buildListQuery(query);
    const [count, page] = await Promise.all([
      this.pool.query<{ total: number }>(`SELECT count(*)::int AS total FROM books ${where}`, params),
      this.pool.query<BookRow>(
        `SELECT books.*, ${COVER_COLUMN} FROM books ${where} ${orderBy} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, query.limit, query.offset],
      ),
    ]);
    return { items: page.rows.map(toBook), total: count.rows[0].total };
  }

  async update(id: number, patch: BookUpdate): Promise<Book | null> {
    const params: unknown[] = [];
    const assignments: string[] = [];
    for (const field of FIELDS) {
      const value = patch[field];
      if (value === undefined) continue;
      params.push(value);
      assignments.push(`${COLUMNS[field]} = $${params.length}`);
    }
    if (assignments.length === 0) return this.findById(id);

    params.push(id);
    try {
      const { rows } = await this.pool.query<BookRow>(
        `UPDATE books SET ${assignments.join(', ')}, updated_at = now() WHERE id = $${params.length} RETURNING *, ${COVER_COLUMN}`,
        params,
      );
      return rows[0] ? toBook(rows[0]) : null;
    } catch (err) {
      rethrow(err);
    }
  }

  async delete(id: number): Promise<boolean> {
    const { rowCount } = await this.pool.query('DELETE FROM books WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }

  async setCover(id: number, cover: CoverImage): Promise<boolean> {
    try {
      await this.pool.query(
        `INSERT INTO book_covers (book_id, content_type, data) VALUES ($1, $2, $3)
         ON CONFLICT (book_id) DO UPDATE
           SET content_type = EXCLUDED.content_type, data = EXCLUDED.data, updated_at = now()`,
        [id, cover.contentType, cover.data],
      );
      return true;
    } catch (err) {
      if ((err as { code?: string }).code === FOREIGN_KEY_VIOLATION) return false;
      throw err;
    }
  }

  async getCover(id: number): Promise<StoredCover | null> {
    const { rows } = await this.pool.query<{ content_type: StoredCover['contentType']; data: Buffer; updated_at: Date }>(
      'SELECT content_type, data, updated_at FROM book_covers WHERE book_id = $1',
      [id],
    );
    const row = rows[0];
    return row ? { contentType: row.content_type, data: row.data, updatedAt: row.updated_at } : null;
  }

  async deleteCover(id: number): Promise<boolean> {
    const { rowCount } = await this.pool.query('DELETE FROM book_covers WHERE book_id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }

  async choices(exceptBookId?: number): Promise<Choices> {
    // How often each exact spelling is used; distinctChoices merges the ones that differ only in case.
    const sql = CHOICE_FIELDS.map(
      (field) => `SELECT '${field}' AS field, ${COLUMNS[field]} AS value, count(*)::int AS uses
         FROM books WHERE ${COLUMNS[field]} IS NOT NULL AND id IS DISTINCT FROM $1 GROUP BY ${COLUMNS[field]}`,
    ).join(' UNION ALL ');
    const { rows } = await this.pool.query<{ field: keyof Choices; value: string; uses: number }>(sql, [
      exceptBookId ?? null,
    ]);
    const result = {} as Choices;
    for (const field of CHOICE_FIELDS) {
      result[field] = distinctChoices(rows.filter((r) => r.field === field).map((r) => [r.value, r.uses] as const));
    }
    return result;
  }
}
