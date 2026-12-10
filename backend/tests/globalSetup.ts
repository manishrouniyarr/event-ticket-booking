import pg from 'pg';
import { runMigrations } from '../src/db/migrations.js';

/** Rebuilds the test database schema once before the whole test run. */
export default async function setup() {
  const url =
    process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/ticketing_test';
  const pool = new pg.Pool({ connectionString: url });
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await runMigrations(pool);
  await pool.end();
}
