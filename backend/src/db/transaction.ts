import type pg from 'pg';
import type { Db } from './pool.js';

/** Anything that can run a query: the pool or a client inside a transaction. */
export type Queryable = Pick<pg.PoolClient, 'query'>;

/**
 * Runs `work` inside BEGIN/COMMIT on a single connection and rolls back if it
 * throws, so a failed booking or cancellation never leaves half-applied changes.
 */
export async function withTransaction<T>(db: Db, work: (client: Queryable) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
