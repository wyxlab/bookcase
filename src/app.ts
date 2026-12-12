import path from 'node:path';
import express from 'express';
import type { TokenVerifier } from './auth/google';
import { createAuth } from './auth/middleware';
import type { BookRepository } from './books/book.repository';
import { booksRouter, isbnLookupRouter } from './books/book.routes';
import type { CoverImage } from './books/cover';
import { createIsbnLookup, type IsbnLookup } from './books/isbn-lookup';
import { cors, errorHandler, notFoundHandler } from './http/middleware';
import { APP_VERSION } from './version';

export interface AppDeps {
  books: BookRepository;
  /** Throws when the database cannot be reached. */
  healthCheck?: () => Promise<void>;
  corsOrigins?: string[];
  /** ISBN lookup and cover download; the real services by default (replaced in tests). */
  isbnLookup?: IsbnLookup;
  fetchCover?: (url: string) => Promise<CoverImage>;
  auth?: {
    /** Verifies Google ID tokens; undefined disables sign-in (and so all changes). */
    verifyToken?: TokenVerifier;
    allowedEmails: string[];
    /** OAuth client ID the web page signs in with; sent to the page by /api/config. */
    webClientId?: string;
    /** Signs the daily sessions (POST /api/session); random, so sessions end on restart, when not given. */
    sessionSecret?: string;
  };
}

// The web frontend; the Android app is built from the same folder.
const PUBLIC_DIR = path.resolve(__dirname, '../public');

export function createApp({
  books,
  healthCheck,
  corsOrigins = [],
  auth = { allowedEmails: [] },
  isbnLookup = createIsbnLookup(),
  fetchCover,
}: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  const { requireEditor, me, startSession } = createAuth(auth);

  app.use('/api', cors(corsOrigins), express.json({ limit: '100kb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await healthCheck?.();
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });
  app.get('/api/config', (_req, res) => {
    res.json({
      googleClientId: auth.verifyToken ? (auth.webClientId ?? null) : null,
      version: APP_VERSION,
    });
  });
  app.get('/api/me', me);
  app.post('/api/session', startSession);
  app.use('/api/books', booksRouter({ books, requireEditor, fetchCover }));
  app.use('/api/isbn', isbnLookupRouter(isbnLookup, requireEditor));
  app.use('/api', notFoundHandler);

  app.use(express.static(PUBLIC_DIR));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
