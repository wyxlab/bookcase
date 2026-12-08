import { z } from 'zod';
import { cleanIsbn, normalizeIsbn } from './isbn';

/** Optional free text: trimmed, and an empty string is stored as null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

const isbnField = z
  .string()
  .nullable()
  .optional()
  .transform((value, ctx) => {
    if (value === undefined) return undefined;
    if (value === null || value.trim() === '') return null;
    const isbn = normalizeIsbn(value);
    if (!isbn) {
      ctx.addIssue({ code: 'custom', message: 'Not a valid ISBN-10 or ISBN-13' });
      return z.NEVER;
    }
    return isbn;
  });

const authorsField = z.array(z.string().trim().min(1).max(200)).max(50);

const bookFields = {
  title: z.string().trim().min(1).max(500),
  subtitle: optionalText(500),
  authors: authorsField,
  isbn: isbnField,
  publisher: optionalText(300),
  publicationYear: z
    .number()
    .int()
    .min(-3000)
    .refine((y) => y <= new Date().getFullYear() + 1, 'Publication year is in the future')
    .nullable()
    .optional(),
  edition: optionalText(100),
  language: optionalText(50),
  genre: optionalText(100),
  pageCount: z.number().int().positive().max(100_000).nullable().optional(),
  /** How many volumes (a set in several books); never empty. */
  volumes: z.number().int().min(1).max(1000).optional(),
  location: optionalText(200),
  notes: optionalText(5000),
};

/** Body of POST /api/books. */
export const BookCreateSchema = z.strictObject({
  ...bookFields,
  authors: authorsField.default([]),
  volumes: z.number().int().min(1).max(1000).default(1),
});

/** Body of PATCH /api/books/:id: any subset of the fields, at least one. */
export const BookUpdateSchema = z
  .strictObject(bookFields)
  .partial()
  .refine((patch) => Object.values(patch).some((v) => v !== undefined), 'Provide at least one field to update');

const filterText = z.string().trim().min(1).max(200).optional();

/** A year filter; left empty (?yearFrom=) it is no filter, not the year 0. */
const filterYear = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.coerce.number().int().optional(),
);

/** Query string of GET /api/books. */
export const BookListQuerySchema = z
  .strictObject({
    q: filterText,
    title: filterText,
    author: filterText,
    publisher: filterText,
    genre: filterText,
    language: filterText,
    location: filterText,
    isbn: z
      .string()
      .transform(cleanIsbn)
      .pipe(z.string().regex(/^[0-9X]{1,13}$/, 'ISBN filter may only contain digits, X, hyphens and spaces'))
      .optional(),
    yearFrom: filterYear,
    yearTo: filterYear,
    sort: z.enum(['title', 'author', 'year', 'createdAt']).default('title'),
    order: z.enum(['asc', 'desc']).default('asc'),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .refine((q) => q.yearFrom === undefined || q.yearTo === undefined || q.yearFrom <= q.yearTo, {
    message: 'yearFrom must not be greater than yearTo',
    path: ['yearFrom'],
  });

export const BookIdSchema = z.coerce.number().int().positive().max(2_147_483_647);

export type BookCreate = z.output<typeof BookCreateSchema>;
export type BookUpdate = z.output<typeof BookUpdateSchema>;
export type BookListQuery = z.output<typeof BookListQuerySchema>;

export interface Book {
  id: number;
  title: string;
  subtitle: string | null;
  authors: string[];
  isbn: string | null;
  publisher: string | null;
  publicationYear: number | null;
  edition: string | null;
  language: string | null;
  genre: string | null;
  pageCount: number | null;
  volumes: number;
  location: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  /** Path of the cover picture (relative to the API server), or null. */
  coverUrl: string | null;
}
