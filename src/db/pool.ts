import { Pool, type PoolConfig } from 'pg';

export function createPool(config: PoolConfig): Pool {
  const pool = new Pool(config);
  // An idle client losing its connection must not crash the process.
  pool.on('error', (err) => console.error('Unexpected PostgreSQL client error', err));
  return pool;
}
