import 'dotenv/config';
import { createApp } from './app';
import { googleTokenVerifier } from './auth/google';
import { createIsbnLookup } from './books/isbn-lookup';
import { PgBookRepository } from './books/book.repository';
import { databaseConfig, loadEnv } from './config/env';
import { createPool } from './db/pool';

const env = loadEnv();
const pool = createPool(databaseConfig(env));

const app = createApp({
  books: new PgBookRepository(pool),
  healthCheck: async () => {
    await pool.query('SELECT 1');
  },
  corsOrigins: env.CORS_ORIGINS,
  isbnLookup: createIsbnLookup(fetch, env.GOOGLE_BOOKS_API_KEY || undefined),
  auth: {
    verifyToken: env.GOOGLE_CLIENT_ID.length ? googleTokenVerifier(env.GOOGLE_CLIENT_ID) : undefined,
    allowedEmails: env.ALLOWED_EMAILS,
    webClientId: env.GOOGLE_CLIENT_ID[0],
    sessionSecret: env.SESSION_SECRET,
  },
});

if (!env.GOOGLE_CLIENT_ID.length) {
  console.warn('GOOGLE_CLIENT_ID is not set: sign-in is off, so books can be read but not added, edited or deleted.');
} else if (!env.ALLOWED_EMAILS.length) {
  console.warn('ALLOWED_EMAILS is empty: nobody can add, edit or delete books.');
} else if (!env.SESSION_SECRET) {
  console.warn('SESSION_SECRET is not set: editors are signed out whenever the server restarts.');
}

const onListening = () => console.log(`Bookcase is listening at http://${env.HOST ?? 'localhost'}:${env.PORT}`);
// HOST unset: every interface, as Node does by default.
const server = env.HOST ? app.listen(env.PORT, env.HOST, onListening) : app.listen(env.PORT, onListening);

function shutdown() {
  server.close(() => {
    pool.end().finally(() => process.exit(0));
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
