import express, { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { HttpError, notFound } from '../http/errors';
import type { BookRepository } from './book.repository';
import { BookCreateSchema, BookIdSchema, BookListQuerySchema, BookUpdateSchema } from './book.schema';
import { withCanonicalChoices } from './choices';
import { CoverDownloadError, type CoverImage, detectImageType, downloadCover, MAX_COVER_BYTES } from './cover';
import { normalizeIsbn } from './isbn';
import { DISPLAY_LANGUAGES, type IsbnLookup, IsbnLookupUnavailableError } from './isbn-lookup';

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw new HttpError(400, 'validation_error', 'The request is not valid', details);
  }
  return result.data;
}

const CoverFromUrlSchema = z.strictObject({ url: z.string().url().max(2000) });
const ChoicesQuerySchema = z.strictObject({ except: BookIdSchema.optional() });

export interface BooksRouterDeps {
  books: BookRepository;
  requireEditor: RequestHandler;
  /** Downloads a cover from an allowed image host (replaceable in tests). */
  fetchCover?: (url: string) => Promise<CoverImage>;
}

/** Reading is open to everyone; changes go through requireEditor. */
export function booksRouter({ books, requireEditor, fetchCover = (url) => downloadCover(url) }: BooksRouterDeps): Router {
  const router = Router();

  router.post('/', requireEditor, async (req, res) => {
    // "mondadori" is saved as the "Mondadori" already in the catalogue (same for edition and language).
    const input = withCanonicalChoices(parse(BookCreateSchema, req.body), await books.choices());
    const book = await books.create(input);
    res.status(201).location(`${req.baseUrl}/${book.id}`).json(book);
  });

  router.get('/', async (req, res) => {
    const query = parse(BookListQuerySchema, req.query);
    const { items, total } = await books.list(query);
    res.json({ items, total, limit: query.limit, offset: query.offset });
  });

  /** Publishers, editions and languages already in use, for the form's pick-or-type lists. */
  router.get('/choices', async (req, res) => {
    // ?except=<id>: without that book (the one being edited, so its capitals can be fixed).
    const { except } = parse(ChoicesQuerySchema, req.query);
    res.json(await books.choices(except));
  });

  router.get('/:id', async (req, res) => {
    const book = await books.findById(parse(BookIdSchema, req.params.id));
    if (!book) throw notFound('Book not found');
    res.json(book);
  });

  router.patch('/:id', requireEditor, async (req, res) => {
    const id = parse(BookIdSchema, req.params.id);
    const book = await books.update(id, withCanonicalChoices(parse(BookUpdateSchema, req.body), await books.choices(id)));
    if (!book) throw notFound('Book not found');
    res.json(book);
  });

  router.delete('/:id', requireEditor, async (req, res) => {
    const deleted = await books.delete(parse(BookIdSchema, req.params.id));
    if (!deleted) throw notFound('Book not found');
    res.status(204).end();
  });

  // ---------- cover picture ----------

  router.get('/:id/cover', async (req, res) => {
    const cover = await books.getCover(parse(BookIdSchema, req.params.id));
    if (!cover) throw notFound('This book has no cover');
    res.set({
      'Content-Type': cover.contentType,
      'Last-Modified': cover.updatedAt.toUTCString(),
      // Versioned URLs (?v=...) never change; plain ones are re-checked daily.
      'Cache-Control': req.query.v ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(cover.data);
  });

  /**
   * Sets the cover from either the image itself (Content-Type: image/jpeg,
   * image/png or image/webp) or, as JSON { "url": ... }, a picture on the ISBN
   * services' image servers. Answers with the updated book.
   */
  router.put(
    '/:id/cover',
    requireEditor,
    express.raw({ type: 'image/*', limit: MAX_COVER_BYTES }),
    async (req, res) => {
      const id = parse(BookIdSchema, req.params.id);
      let cover: CoverImage;
      if (Buffer.isBuffer(req.body)) {
        const contentType = detectImageType(req.body);
        if (!contentType) throw new HttpError(415, 'unsupported_image', 'Send a JPEG, PNG or WebP image');
        cover = { contentType, data: req.body };
      } else if (req.is('application/json')) {
        const { url } = parse(CoverFromUrlSchema, req.body);
        try {
          cover = await fetchCover(url);
        } catch (err) {
          if (err instanceof CoverDownloadError) throw new HttpError(422, 'cover_download_failed', err.message);
          throw new HttpError(502, 'cover_download_failed', 'The cover could not be downloaded');
        }
      } else {
        throw new HttpError(415, 'unsupported_image', 'Send an image (JPEG, PNG, WebP) or JSON { "url": ... }');
      }
      if (!(await books.setCover(id, cover))) throw notFound('Book not found');
      res.json(await books.findById(id));
    },
  );

  router.delete('/:id/cover', requireEditor, async (req, res) => {
    const deleted = await books.deleteCover(parse(BookIdSchema, req.params.id));
    if (!deleted) throw notFound('This book has no cover');
    res.status(204).end();
  });

  return router;
}

/** GET /api/isbn/:isbn: details from Open Library and Google Books, for the insert form. */
export function isbnLookupRouter(lookup: IsbnLookup, requireEditor: RequestHandler): Router {
  const router = Router();
  router.get('/:isbn', requireEditor, async (req, res) => {
    const isbn = normalizeIsbn(String(req.params.isbn));
    if (!isbn) {
      throw new HttpError(400, 'validation_error', 'The request is not valid', [
        { path: 'isbn', message: 'Not a valid ISBN-10 or ISBN-13' },
      ]);
    }
    let result;
    try {
      // ?lang= names the book's language in the page's language; English otherwise.
      const lang = DISPLAY_LANGUAGES.find((l) => l === req.query.lang) ?? 'en';
      result = await lookup(isbn, { displayLanguage: lang });
    } catch (err) {
      if (err instanceof IsbnLookupUnavailableError) throw new HttpError(502, 'lookup_unavailable', err.message);
      throw err;
    }
    if (!result) throw new HttpError(404, 'isbn_not_found', 'No book with this ISBN was found online');
    res.json(result);
  });
  return router;
}
