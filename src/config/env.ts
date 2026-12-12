import type { PoolConfig } from 'pg';
import { z } from 'zod';

const commaList = (fallback: string) =>
  z
    .string()
    .default(fallback)
    .transform((v) =>
      v
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    );

const EnvSchema = z
  .object({
    // Either one connection URL...
    DATABASE_URL: z.string().optional(),
    // ...or the separate parts.
    DATABASE_HOST: z.string().default('localhost'),
    DATABASE_PORT: z.coerce.number().int().positive().default(5432),
    DATABASE_NAME: z.string().optional(),
    DATABASE_USER: z.string().optional(),
    DATABASE_PASSWORD: z.string().optional(),

    PORT: z.coerce.number().int().positive().default(3000),
    // Address to listen on; all interfaces by default. 127.0.0.1 behind a reverse proxy.
    HOST: z.string().optional(),
    // Comma-separated origins allowed to call the API from elsewhere.
    // Default: the Android app (Capacitor serves its pages from http://localhost).
    CORS_ORIGINS: commaList('http://localhost,https://localhost'),

    // OAuth client ID(s) from Google Cloud Console (comma-separated, e.g. web + Android).
    // Without one, nobody can sign in and all changes to the catalogue are refused.
    GOOGLE_CLIENT_ID: commaList(''),
    // Signs the editors' daily sessions (sign in once a day). Long and random, e.g.
    // "openssl rand -hex 32". Without it a random one is made at every start, so a
    // restart (an update) signs everyone out.
    SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters').optional(),
    // Google accounts allowed to add, edit and delete books.
    ALLOWED_EMAILS: commaList('').transform((emails) => emails.map((e) => e.toLowerCase())),
    // Optional Google Books API key for the ISBN lookup (keyless calls share a tiny quota).
    GOOGLE_BOOKS_API_KEY: z.string().optional(),
  })
  .refine((env) => env.DATABASE_URL || (env.DATABASE_NAME && env.DATABASE_USER), {
    message: 'Set DATABASE_URL, or DATABASE_NAME and DATABASE_USER (plus DATABASE_HOST/PORT/PASSWORD as needed)',
    path: ['DATABASE_URL'],
  });

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${problems}`);
  }
  return result.data;
}

export function databaseConfig(env: Env): PoolConfig {
  if (env.DATABASE_URL) return { connectionString: env.DATABASE_URL };
  return {
    host: env.DATABASE_HOST,
    port: env.DATABASE_PORT,
    database: env.DATABASE_NAME,
    user: env.DATABASE_USER,
    password: env.DATABASE_PASSWORD,
  };
}

/**
 * The database for the PostgreSQL tests, or null to skip them:
 * TEST_DATABASE_URL, or TEST_DATABASE_NAME on the same server and with the
 * same user as the app's database.
 */
export function testDatabaseConfig(source: NodeJS.ProcessEnv = process.env): PoolConfig | null {
  if (source.TEST_DATABASE_URL) return { connectionString: source.TEST_DATABASE_URL };
  const name = source.TEST_DATABASE_NAME;
  if (!name) return null;
  const env = loadEnv(source);
  if (env.DATABASE_URL) {
    const url = new URL(env.DATABASE_URL);
    url.pathname = `/${encodeURIComponent(name)}`;
    return { connectionString: url.toString() };
  }
  return { ...databaseConfig(env), database: name };
}
