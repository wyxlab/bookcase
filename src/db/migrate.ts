import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Pool } from 'pg';
import { databaseConfig, loadEnv } from '../config/env';
import { createPool } from './pool';

// Resolves to <project>/migrations from both src/db and dist/db.
const MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations');

/**
 * Applies every migrations/*.sql file not applied yet, in file-name order,
 * each in its own transaction. Applied files are recorded in schema_migrations.
 */
export async function migrate(pool: Pool, log: (msg: string) => void = console.log): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name       text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map((r) => r.name));

    const files = (await fs.readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        log(`Applied migration ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed: ${(err as Error).message}`);
      }
    }
  } finally {
    client.release();
  }
}

if (require.main === module) {
  const pool = createPool(databaseConfig(loadEnv()));
  migrate(pool)
    .then(() => console.log('Database schema is up to date.'))
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
