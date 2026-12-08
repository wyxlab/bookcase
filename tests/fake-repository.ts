import type { BookPage, BookRepository } from '../src/books/book.repository';
import type { Book, BookCreate, BookListQuery, BookUpdate } from '../src/books/book.schema';
import { CHOICE_FIELDS, type Choices, countValues, distinctChoices } from '../src/books/choices';
import type { CoverImage, StoredCover } from '../src/books/cover';
import { conflict } from '../src/http/errors';

/** In-memory stand-in for PgBookRepository, for testing the HTTP layer. */
export class FakeBookRepository implements BookRepository {
  books: Book[] = [];
  lastListQuery: BookListQuery | null = null;
  covers = new Map<number, StoredCover>();
  private nextId = 1;

  async create(input: BookCreate): Promise<Book> {
    if (input.isbn && this.books.some((b) => b.isbn === input.isbn)) {
      throw conflict('A book with this ISBN is already in the bookcase');
    }
    const now = new Date();
    const book: Book = {
      id: this.nextId++,
      title: input.title,
      subtitle: input.subtitle ?? null,
      authors: input.authors,
      isbn: input.isbn ?? null,
      publisher: input.publisher ?? null,
      publicationYear: input.publicationYear ?? null,
      edition: input.edition ?? null,
      language: input.language ?? null,
      genre: input.genre ?? null,
      pageCount: input.pageCount ?? null,
      volumes: input.volumes,
      location: input.location ?? null,
      notes: input.notes ?? null,
      createdAt: now,
      updatedAt: now,
      coverUrl: null,
    };
    this.books.push(book);
    return book;
  }

  async findById(id: number): Promise<Book | null> {
    return this.books.find((b) => b.id === id) ?? null;
  }

  async list(query: BookListQuery): Promise<BookPage> {
    this.lastListQuery = query;
    return { items: this.books.slice(query.offset, query.offset + query.limit), total: this.books.length };
  }

  async update(id: number, patch: BookUpdate): Promise<Book | null> {
    const book = await this.findById(id);
    if (!book) return null;
    const defined = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    Object.assign(book, defined, { updatedAt: new Date() });
    return book;
  }

  async delete(id: number): Promise<boolean> {
    const before = this.books.length;
    this.books = this.books.filter((b) => b.id !== id);
    return this.books.length < before;
  }

  async setCover(id: number, cover: CoverImage): Promise<boolean> {
    const book = await this.findById(id);
    if (!book) return false;
    const updatedAt = new Date();
    this.covers.set(id, { ...cover, updatedAt });
    book.coverUrl = `/api/books/${id}/cover?v=${updatedAt.getTime()}`;
    return true;
  }

  async getCover(id: number): Promise<StoredCover | null> {
    return this.covers.get(id) ?? null;
  }

  async deleteCover(id: number): Promise<boolean> {
    const book = await this.findById(id);
    if (book) book.coverUrl = null;
    return this.covers.delete(id);
  }

  async choices(exceptBookId?: number): Promise<Choices> {
    const books = this.books.filter((b) => b.id !== exceptBookId);
    const result = {} as Choices;
    for (const field of CHOICE_FIELDS) result[field] = distinctChoices(countValues(books.map((b) => b[field])));
    return result;
  }
}
